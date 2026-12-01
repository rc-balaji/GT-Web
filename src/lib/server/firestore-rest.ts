import "server-only";
import { randomUUID } from "node:crypto";
import { ApiError, type AuthenticatedUser } from "@/lib/server/http";

type FirestoreValue = Record<string, unknown>;
type FirestoreDocument = {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
  updateTime?: string;
};
type FirestoreErrorBody = { error?: { status?: string; message?: string } };

const BASE = "https://firestore.googleapis.com/v1";
const COLLECTIONS = new Set(["workouts", "weights"]);

function projectId(): string {
  const value = process.env.FIREBASE_PROJECT_ID?.trim();
  if (!value) throw new ApiError(503, "FIREBASE_PROJECT_ID is missing from the Next.js environment.");
  return value;
}

function collectionPath(uid: string, collection: string): string {
  if (!COLLECTIONS.has(collection)) throw new ApiError(400, "Unknown data collection.");
  return `projects/${projectId()}/databases/(default)/documents/users/${encodeURIComponent(uid)}/${collection}`;
}

function toFirestoreValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new ApiError(400, "A numeric field has an invalid value.");
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  if (typeof value === "object") {
    return { mapValue: { fields: toFirestoreFields(value as Record<string, unknown>) } };
  }
  throw new ApiError(400, "A field has an unsupported value.");
}

function toFirestoreFields(record: Record<string, unknown>): Record<string, FirestoreValue> {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, toFirestoreValue(value)]));
}

function fromFirestoreValue(value: FirestoreValue): unknown {
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) {
    const array = value.arrayValue as { values?: FirestoreValue[] };
    return (array.values || []).map(fromFirestoreValue);
  }
  if ("mapValue" in value) {
    const map = value.mapValue as { fields?: Record<string, FirestoreValue> };
    return fromFirestoreFields(map.fields || {});
  }
  return null;
}

function fromFirestoreFields(fields: Record<string, FirestoreValue>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, fromFirestoreValue(value)]));
}

function documentFromWire(document: FirestoreDocument) {
  const id = document.name?.split("/").at(-1) || "";
  return { id, ...fromFirestoreFields(document.fields || {}) };
}

async function firestoreFetch(
  user: AuthenticatedUser,
  url: string,
  init: RequestInit = {},
): Promise<unknown> {
  let response: Response;
  try {
    const headers = new Headers(init.headers);
    headers.set("authorization", `Bearer ${user.idToken}`);
    headers.set("content-type", "application/json");
    response = await fetch(url, {
      ...init,
      headers,
      cache: "no-store",
    });
  } catch (error) {
    console.error("[Firestore REST network error]", error);
    throw new ApiError(502, "Could not reach Cloud Firestore. Check that the Firestore API is enabled.");
  }

  const data = await response.json().catch(() => ({})) as FirestoreErrorBody & FirestoreDocument & { documents?: FirestoreDocument[]; nextPageToken?: string };
  if (!response.ok) {
    const status = data.error?.status || "UNKNOWN";
    const message = data.error?.message || "Firestore request failed.";
    console.error("[Firestore REST Error]", { httpStatus: response.status, status, message });
    if (status === "UNAUTHENTICATED") throw new ApiError(401, "Your session has expired. Please sign in again.");
    if (status === "PERMISSION_DENIED") {
      throw new ApiError(
        403,
        `Firestore denied access for project ${projectId()}. From this repository, publish the owner-only rules with: firebase deploy --only firestore:rules --project ${projectId()}. Also confirm this project has the (default) Firestore database and matches the Firebase Web API key used for sign-in. Then sign out and sign in again.`,
      );
    }
    if (status === "NOT_FOUND") {
      throw new ApiError(
        404,
        "Firestore could not find this database or record. Confirm FIREBASE_PROJECT_ID matches the project in Firebase Console. In that project, open Firestore Database and create the (default) database in Native mode if it is missing. If the database already exists, confirm the workout record still exists.",
      );
    }
    if (status === "FAILED_PRECONDITION") {
      throw new ApiError(400, `Firestore setup is incomplete: ${message}`);
    }
    throw new ApiError(response.status >= 500 ? 502 : 400, `Firestore error: ${message}`);
  }
  return data;
}

export async function listUserDocuments(user: AuthenticatedUser, collection: "workouts" | "weights") {
  const path = collectionPath(user.uid, collection);
  const all: ReturnType<typeof documentFromWire>[] = [];
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({ pageSize: "1000" });
    if (pageToken) params.set("pageToken", pageToken);
    const data = await firestoreFetch(user, `${BASE}/${path}?${params.toString()}`) as {
      documents?: FirestoreDocument[];
      nextPageToken?: string;
    };
    for (const document of data.documents || []) all.push(documentFromWire(document));
    pageToken = data.nextPageToken || undefined;
  } while (pageToken);

  all.sort((a, b) => {
    const dateA = String((a as Record<string, unknown>).dateKey || "");
    const dateB = String((b as Record<string, unknown>).dateKey || "");
    if (dateA !== dateB) return dateB.localeCompare(dateA);
    const createdA = String((a as Record<string, unknown>).createdAt || "");
    const createdB = String((b as Record<string, unknown>).createdAt || "");
    return createdB.localeCompare(createdA);
  });
  return all;
}

export async function createUserDocument(
  user: AuthenticatedUser,
  collection: "workouts" | "weights",
  payload: Record<string, unknown>,
) {
  const id = randomUUID().replace(/-/g, "");
  const now = new Date().toISOString();
  const fields = toFirestoreFields({ ...payload, createdAt: now, updatedAt: now });
  const url = `${BASE}/${collectionPath(user.uid, collection)}?documentId=${encodeURIComponent(id)}`;
  const document = await firestoreFetch(user, url, {
    method: "POST",
    body: JSON.stringify({ fields }),
  }) as FirestoreDocument;
  return documentFromWire(document);
}

export async function importUserWorkouts(
  user: AuthenticatedUser,
  workouts: Array<{
    id?: string;
    dateKey: string;
    title: string;
    exercises: string;
    durationMinutes: number;
    notes: string;
  }>,
) {
  const now = new Date().toISOString();
  const writes = workouts.map((workout) => {
    const { id: existingId, ...payload } = workout;
    const id = existingId || randomUUID().replace(/-/g, "");
    const isUpdate = Boolean(existingId);
    const fields = isUpdate
      ? { ...payload, updatedAt: now }
      : { ...payload, createdAt: now, updatedAt: now };
    return {
      update: {
        name: `${collectionPath(user.uid, "workouts")}/${encodeURIComponent(id)}`,
        fields: toFirestoreFields(fields),
      },
      ...(isUpdate ? { updateMask: { fieldPaths: Object.keys(fields) } } : {}),
      currentDocument: isUpdate ? { exists: true } : { exists: false },
    };
  });

  await firestoreFetch(user, `${BASE}/projects/${projectId()}/databases/(default)/documents:commit`, {
    method: "POST",
    body: JSON.stringify({ writes }),
  });

  return workouts.map((workout, index) => ({
    id: workout.id || writes[index].update.name.split("/").at(-1) || "",
    dateKey: workout.dateKey,
    title: workout.title,
    exercises: workout.exercises,
    durationMinutes: workout.durationMinutes,
    notes: workout.notes,
  }));
}

export async function updateUserDocument(
  user: AuthenticatedUser,
  collection: "workouts" | "weights",
  id: string,
  payload: Record<string, unknown>,
) {
  const fieldsToWrite = { ...payload, updatedAt: new Date().toISOString() };
  const params = new URLSearchParams();
  for (const field of Object.keys(fieldsToWrite)) params.append("updateMask.fieldPaths", field);
  const url = `${BASE}/${collectionPath(user.uid, collection)}/${encodeURIComponent(id)}?${params.toString()}`;
  const document = await firestoreFetch(user, url, {
    method: "PATCH",
    body: JSON.stringify({ fields: toFirestoreFields(fieldsToWrite) }),
  }) as FirestoreDocument;
  return documentFromWire(document);
}

export async function deleteUserDocument(
  user: AuthenticatedUser,
  collection: "workouts" | "weights",
  id: string,
) {
  const url = `${BASE}/${collectionPath(user.uid, collection)}/${encodeURIComponent(id)}`;
  await firestoreFetch(user, url, { method: "DELETE" });
}
