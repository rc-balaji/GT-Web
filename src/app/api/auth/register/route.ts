import { NextRequest, NextResponse } from "next/server";
import { registerWithFirebase } from "@/lib/server/firebase-auth-rest";
import { ApiError, jsonError, requireText } from "@/lib/server/http";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const email = requireText(body.email, "Email", 254, false).toLowerCase();
    const password = requireText(body.password, "Password", 128, false);
    const displayName = requireText(body.displayName, "Name", 80, false);
    if (password.length < 6) throw new ApiError(400, "Password must contain at least 6 characters.");
    const result = await registerWithFirebase(email, password, displayName);
    return NextResponse.json({ user: { uid: result.localId, email: result.email, displayName: result.displayName || displayName }, idToken: result.idToken, refreshToken: result.refreshToken, expiresIn: Number(result.expiresIn) || 3600 });
  } catch (error) { return jsonError(error); }
}
