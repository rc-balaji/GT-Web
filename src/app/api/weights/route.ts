import { NextRequest, NextResponse } from "next/server";
import { createUserDocument, listUserDocuments } from "@/lib/server/firestore-rest";
import { authenticatedUser, jsonError, readJsonObject, requireDateKey, requireText, requireWeight } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = authenticatedUser(request);
    const items = await listUserDocuments(user, "weights");
    return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = authenticatedUser(request);
    const body = await readJsonObject(request);
    const payload = {
      dateKey: requireDateKey(body.dateKey),
      weightKg: requireWeight(body.weightKg),
      note: requireText(body.note ?? "", "Note", 500),
    };
    const item = await createUserDocument(user, "weights", payload);
    return NextResponse.json({ item }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
