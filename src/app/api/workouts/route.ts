import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/server/firebase-admin";
import { authenticatedUid, jsonError, requireDateKey, requireDuration, requireText } from "@/lib/server/http";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    const uid = await authenticatedUid(request);
    const snapshot = await adminDb().collection("users").doc(uid).collection("workouts").orderBy("dateKey", "desc").get();
    const workouts = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data(), createdAt: undefined, updatedAt: undefined }));
    return NextResponse.json({ items: workouts });
  } catch (error) { return jsonError(error); }
}

export async function POST(request: NextRequest) {
  try {
    const uid = await authenticatedUid(request);
    const body = await request.json() as Record<string, unknown>;
    const payload = {
      dateKey: requireDateKey(body.dateKey),
      title: requireText(body.title, "Workout name", 100, false),
      exercises: requireText(body.exercises ?? "", "Exercises", 12000),
      durationMinutes: requireDuration(body.durationMinutes ?? 0),
      notes: requireText(body.notes ?? "", "Notes", 3000),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };
    const ref = await adminDb().collection("users").doc(uid).collection("workouts").add(payload);
    return NextResponse.json({ item: { id: ref.id, ...payload, createdAt: undefined, updatedAt: undefined } }, { status: 201 });
  } catch (error) { return jsonError(error); }
}
