import { NextRequest, NextResponse } from "next/server";
import { createUserDocument, listUserDocuments } from "@/lib/server/firestore-rest";
import { authenticatedUser, jsonError, readJsonObject, requireDateKey, requireDuration, requireText } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = authenticatedUser(request);
    const items = await listUserDocuments(user, "workouts");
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
      title: requireText(body.title, "Workout name", 100, false),
      exercises: requireText(body.exercises ?? "", "Exercises", 12000),
      durationMinutes: requireDuration(body.durationMinutes ?? 0),
      notes: requireText(body.notes ?? "", "Notes", 3000),
    };
    const item = await createUserDocument(user, "workouts", payload);
    return NextResponse.json({ item }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
