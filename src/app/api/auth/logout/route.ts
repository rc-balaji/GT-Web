import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Firebase client logout is local token removal. Without a Service Account/Admin
 * SDK, this endpoint cannot revoke refresh tokens project-wide. The web and
 * mobile clients must discard their stored ID and refresh tokens after this call.
 */
export async function POST() {
  return NextResponse.json({ ok: true, message: "Remove the stored session tokens on the client." }, {
    headers: { "Cache-Control": "no-store" },
  });
}
