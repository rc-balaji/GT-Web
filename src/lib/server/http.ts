import { NextRequest, NextResponse } from "next/server";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

export function jsonError(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("[Gym Tracker API error]", error);
  return NextResponse.json(
    { error: "The server could not complete this request. Check the server logs." },
    { status: 500 },
  );
}

export type AuthenticatedUser = { uid: string; idToken: string };

/**
 * Decode only the UID claim to construct the user's Firestore document path.
 * This is NOT used to authenticate the caller. Firestore validates the original
 * Firebase ID token signature and evaluates Security Rules on every REST call.
 * A forged UID therefore cannot read/write another user's data.
 */
export function authenticatedUser(request: NextRequest): AuthenticatedUser {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new ApiError(401, "Please sign in to continue.");

  const idToken = match[1].trim();
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new ApiError(401, "Your session token is invalid. Please sign in again.");

  try {
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
      sub?: unknown;
      user_id?: unknown;
      exp?: unknown;
      aud?: unknown;
      iss?: unknown;
    };
    const uid = typeof claims.sub === "string" ? claims.sub : claims.user_id;
    if (typeof uid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(uid)) {
      throw new Error("Missing UID claim");
    }
    if (typeof claims.exp === "number" && claims.exp <= Math.floor(Date.now() / 1000)) {
      throw new ApiError(401, "Your session has expired. Please sign in again.");
    }
    return { uid, idToken };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(401, "Your session token is invalid. Please sign in again.");
  }
}

export async function readJsonObject(request: NextRequest): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Request body must be a valid JSON object.");
  }
  return body as Record<string, unknown>;
}

export function requireDateKey(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ApiError(400, "Choose a valid entry date.");
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new ApiError(400, "Choose a valid calendar date.");
  }
  return value;
}

export function requireText(value: unknown, field: string, max: number, allowEmpty = true): string {
  if (typeof value !== "string") throw new ApiError(400, `${field} must be text.`);
  const normalized = value.trim();
  if (!allowEmpty && !normalized) throw new ApiError(400, `${field} is required.`);
  if (normalized.length > max) throw new ApiError(400, `${field} is too long.`);
  return normalized;
}

export function requirePassword(value: unknown): string {
  if (typeof value !== "string") throw new ApiError(400, "Password is required.");
  if (value.length < 6) throw new ApiError(400, "Password must contain at least 6 characters.");
  if (value.length > 128) throw new ApiError(400, "Password is too long.");
  return value;
}

export function requireDuration(value: unknown): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 0 || number > 1440) {
    throw new ApiError(400, "Duration must be between 0 and 1440 minutes.");
  }
  return number;
}

export function requireWeight(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0 || number > 500) {
    throw new ApiError(400, "Weight must be greater than 0 and no more than 500 kg.");
  }
  return Math.round(number * 10) / 10;
}

export function requireDocumentId(value: string): string {
  if (!/^[A-Za-z0-9_-]{1,150}$/.test(value)) throw new ApiError(400, "Invalid record ID.");
  return value;
}
