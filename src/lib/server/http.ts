import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/server/firebase-admin";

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
  console.error("Gym Tracker API error:", error);
  return NextResponse.json({ error: "The server could not complete this request." }, { status: 500 });
}

export async function authenticatedUid(request: NextRequest): Promise<string> {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw new ApiError(401, "Please sign in to continue.");
  // Initialize Admin outside the verification catch so missing server credentials
  // surface as a configuration error (500), not a misleading expired-session (401).
  const auth = adminAuth();
  try {
    const decoded = await auth.verifyIdToken(match[1], true);
    return decoded.uid;
  } catch {
    throw new ApiError(401, "Your session has expired. Please sign in again.");
  }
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
