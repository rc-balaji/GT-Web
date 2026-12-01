import { NextRequest, NextResponse } from "next/server";
import { refreshFirebaseToken } from "@/lib/server/firebase-auth-rest";
import { jsonError, readJsonObject, requireText } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await readJsonObject(request);
    const refreshToken = requireText(body.refreshToken, "Refresh token", 4096, false);
    const result = await refreshFirebaseToken(refreshToken);

    return NextResponse.json({
      user: {
        uid: result.localId,
        email: result.email,
        displayName: "",
      },
      idToken: result.idToken,
      refreshToken: result.refreshToken,
      expiresIn: Number(result.expiresIn) || 3600,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[TOKEN REFRESH ROUTE ERROR]", error instanceof Error ? error.message : error);
    return jsonError(error);
  }
}
