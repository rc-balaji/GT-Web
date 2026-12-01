import { NextRequest, NextResponse } from "next/server";
import { loginWithFirebase } from "@/lib/server/firebase-auth-rest";
import { jsonError, requireText } from "@/lib/server/http";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as Record<string, unknown>;
    const result = await loginWithFirebase(requireText(body.email, "Email", 254, false).toLowerCase(), requireText(body.password, "Password", 128, false));
    return NextResponse.json({ user: { uid: result.localId, email: result.email, displayName: result.displayName || "" }, idToken: result.idToken, refreshToken: result.refreshToken, expiresIn: Number(result.expiresIn) || 3600 });
  } catch (error) { return jsonError(error); }
}
