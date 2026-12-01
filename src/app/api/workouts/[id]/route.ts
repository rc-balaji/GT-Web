import { NextRequest, NextResponse } from "next/server";
import { deleteUserDocument, updateUserDocument } from "@/lib/server/firestore-rest";
import { authenticatedUser, jsonError, readJsonObject, requireDateKey, requireDocumentId, requireDuration, requireText } from "@/lib/server/http";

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
      title: requireText(body.title, "Workout name", 100, false),
      exercises: requireText(body.exercises ?? "", "Exercises", 12000),
      durationMinutes: requireDuration(body.durationMinutes ?? 0),
      notes: requireText(body.notes ?? "", "Notes", 3000),
    };
    const item = await updateUserDocument(user, "workouts", id, payload);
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
    await deleteUserDocument(user, "workouts", id);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
