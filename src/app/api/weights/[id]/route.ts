import { NextRequest, NextResponse } from "next/server";
import { deleteUserDocument, updateUserDocument } from "@/lib/server/firestore-rest";
import { authenticatedUser, jsonError, readJsonObject, requireDateKey, requireDocumentId, requireText, requireWeight } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const user = authenticatedUser(request);
    const { id: rawId } = await context.params;
    const id = requireDocumentId(rawId);
    const body = await readJsonObject(request);
    const payload = {
      dateKey: requireDateKey(body.dateKey),
      weightKg: requireWeight(body.weightKg),
      note: requireText(body.note ?? "", "Note", 500),
    };
    const item = await updateUserDocument(user, "weights", id, payload);
    return NextResponse.json({ item }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: NextRequest, context: Context) {
  try {
    const user = authenticatedUser(request);
    const { id: rawId } = await context.params;
    const id = requireDocumentId(rawId);
    await deleteUserDocument(user, "weights", id);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
