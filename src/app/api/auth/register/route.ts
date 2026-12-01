import { NextRequest, NextResponse } from "next/server";
import { registerWithFirebase } from "@/lib/server/firebase-auth-rest";
import { ApiError, jsonError, readJsonObject, requirePassword, requireText } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonObject(request);
    const email = requireText(body.email, "Email", 254, false).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ApiError(400, "Enter a valid email address.");
    }
    const password = requirePassword(body.password);
    const displayName = requireText(body.displayName ?? body.name ?? "", "Name", 80, false);
    const result = await registerWithFirebase(email, password, displayName);

    return NextResponse.json({
      user: {
        uid: result.localId,
        email: result.email || email,
        displayName: result.displayName || displayName,
      },
      idToken: result.idToken,
      refreshToken: result.refreshToken,
      expiresIn: Number(result.expiresIn) || 3600,
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[REGISTER ROUTE ERROR]", error instanceof Error ? error.message : error);
    return jsonError(error);
  }
}
