import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/server/firebase-admin";
import { authenticatedUid, jsonError, requireDateKey, requireDuration, requireText } from "@/lib/server/http";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: NextRequest, context: Context) {
  try {
    const uid = await authenticatedUid(request); const { id } = await context.params;
    if (!/^[A-Za-z0-9_-]{1,150}$/.test(id)) return NextResponse.json({ error: "Invalid workout id." }, { status: 400 });
    const body = await request.json() as Record<string, unknown>;
    const ref = adminDb().collection("users").doc(uid).collection("workouts").doc(id);
    const existing = await ref.get(); if (!existing.exists) return NextResponse.json({ error: "Workout not found." }, { status: 404 });
    const payload = {
      dateKey: requireDateKey(body.dateKey),
      title: requireText(body.title, "Workout name", 100, false),
      exercises: requireText(body.exercises ?? "", "Exercises", 12000),
      durationMinutes: requireDuration(body.durationMinutes ?? 0),
      notes: requireText(body.notes ?? "", "Notes", 3000),
      updatedAt: FieldValue.serverTimestamp(),
    };
    await ref.update(payload);
    return NextResponse.json({ item: { id, ...payload, updatedAt: undefined } });
  } catch (error) { return jsonError(error); }
}
export async function DELETE(request: NextRequest, context: Context) {
  try {
    const uid = await authenticatedUid(request); const { id } = await context.params;
    if (!/^[A-Za-z0-9_-]{1,150}$/.test(id)) return NextResponse.json({ error: "Invalid workout id." }, { status: 400 });
    const ref = adminDb().collection("users").doc(uid).collection("workouts").doc(id);
    const existing = await ref.get(); if (!existing.exists) return NextResponse.json({ error: "Workout not found." }, { status: 404 });
    await ref.delete(); return NextResponse.json({ ok: true });
  } catch (error) { return jsonError(error); }
}
