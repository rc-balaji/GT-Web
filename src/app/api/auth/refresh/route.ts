import { NextRequest, NextResponse } from "next/server";
import { refreshFirebaseToken } from "@/lib/server/firebase-auth-rest";
import { ApiError, jsonError, requireText } from "@/lib/server/http";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const refreshToken = requireText(body.refreshToken, "Refresh token", 4096, false);
    if (!refreshToken) throw new ApiError(400, "Refresh token is missing.");
    const result = await refreshFirebaseToken(refreshToken);
    return NextResponse.json({ user: { uid: result.localId, email: result.email, displayName: "" }, idToken: result.idToken, refreshToken: result.refreshToken, expiresIn: Number(result.expiresIn) || 3600 });
  } catch (error) { return jsonError(error); }
}
