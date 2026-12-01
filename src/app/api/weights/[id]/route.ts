import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/server/firebase-admin";
import { authenticatedUid, jsonError, requireDateKey, requireText, requireWeight } from "@/lib/server/http";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: NextRequest, context: Context) {
  try {
    const uid = await authenticatedUid(request); const { id } = await context.params;
    if (!/^[A-Za-z0-9_-]{1,150}$/.test(id)) return NextResponse.json({ error: "Invalid weight id." }, { status: 400 });
    const body = await request.json() as Record<string, unknown>;
    const ref = adminDb().collection("users").doc(uid).collection("weights").doc(id);
    const existing = await ref.get(); if (!existing.exists) return NextResponse.json({ error: "Weight entry not found." }, { status: 404 });
    const payload = { dateKey: requireDateKey(body.dateKey), weightKg: requireWeight(body.weightKg), note: requireText(body.note ?? "", "Note", 500), updatedAt: FieldValue.serverTimestamp() };
    await ref.update(payload); return NextResponse.json({ item: { id, ...payload, updatedAt: undefined } });
  } catch (error) { return jsonError(error); }
}
export async function DELETE(request: NextRequest, context: Context) {
  try {
    const uid = await authenticatedUid(request); const { id } = await context.params;
    if (!/^[A-Za-z0-9_-]{1,150}$/.test(id)) return NextResponse.json({ error: "Invalid weight id." }, { status: 400 });
    const ref = adminDb().collection("users").doc(uid).collection("weights").doc(id);
    const existing = await ref.get(); if (!existing.exists) return NextResponse.json({ error: "Weight entry not found." }, { status: 404 });
    await ref.delete(); return NextResponse.json({ ok: true });
  } catch (error) { return jsonError(error); }
}
