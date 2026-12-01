import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/server/firebase-admin";
import { authenticatedUid, jsonError } from "@/lib/server/http";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  try {
    const uid = await authenticatedUid(request);
    await adminAuth().revokeRefreshTokens(uid);
    return NextResponse.json({ ok: true });
  } catch (error) { return jsonError(error); }
}
