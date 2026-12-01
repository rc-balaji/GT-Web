import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/server/firebase-admin";
import { authenticatedUid, jsonError, requireDateKey, requireText, requireWeight } from "@/lib/server/http";

export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    const uid = await authenticatedUid(request);
    const snapshot = await adminDb().collection("users").doc(uid).collection("weights").orderBy("dateKey", "desc").get();
    return NextResponse.json({ items: snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data(), createdAt: undefined, updatedAt: undefined })) });
  } catch (error) { return jsonError(error); }
}
export async function POST(request: NextRequest) {
  try {
    const uid = await authenticatedUid(request); const body = await request.json() as Record<string, unknown>;
    const payload = { dateKey: requireDateKey(body.dateKey), weightKg: requireWeight(body.weightKg), note: requireText(body.note ?? "", "Note", 500), createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() };
    const ref = await adminDb().collection("users").doc(uid).collection("weights").add(payload);
    return NextResponse.json({ item: { id: ref.id, ...payload, createdAt: undefined, updatedAt: undefined } }, { status: 201 });
  } catch (error) { return jsonError(error); }
}
