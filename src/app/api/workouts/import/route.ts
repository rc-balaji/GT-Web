import { NextRequest, NextResponse } from "next/server";
import { importUserWorkouts } from "@/lib/server/firestore-rest";
import {
  ApiError,
  authenticatedUser,
  jsonError,
  readJsonObject,
  requireDateKey,
  requireDocumentId,
  requireDuration,
  requireText,
} from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const user = authenticatedUser(request);
    const body = await readJsonObject(request);
    if (!Array.isArray(body.workouts) || body.workouts.length < 1 || body.workouts.length > 100) {
      throw new ApiError(400, "Import must contain between 1 and 100 workouts.");
    }

    const ids = new Set<string>();
    const workouts = body.workouts.map((value) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new ApiError(400, "Each workout must be a JSON object.");
      }
      const item = value as Record<string, unknown>;
      let id: string | undefined;
      if (item.id !== undefined && item.id !== "") {
        if (typeof item.id !== "string") throw new ApiError(400, "Workout IDs must be text.");
        id = requireDocumentId(item.id);
      }
      if (id && ids.has(id)) throw new ApiError(400, "The same workout ID cannot appear more than once.");
      if (id) ids.add(id);
      return {
        ...(id ? { id } : {}),
        dateKey: requireDateKey(item.dateKey),
        title: requireText(item.title, "Workout name", 100, false),
        exercises: requireText(item.exercises ?? "", "Exercises", 12000),
        durationMinutes: requireDuration(item.durationMinutes ?? 0),
        notes: requireText(item.notes ?? "", "Notes", 3000),
      };
    });

    const items = await importUserWorkouts(user, workouts);
    return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
