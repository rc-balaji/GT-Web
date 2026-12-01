import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const configuredKey = process.env.FIREBASE_API_KEY?.trim() || "";
  const apiKey = Boolean(configuredKey && configuredKey !== "PASTE_CURRENT_FIREBASE_WEB_API_KEY_HERE");
  const projectId = Boolean(process.env.FIREBASE_PROJECT_ID?.trim());
  return NextResponse.json({
    ok: true,
    service: "form-gym-tracker-nextjs-api",
    architecture: "Flutter/Web -> Next.js -> Firebase Auth REST + Firestore REST",
    configuration: {
      firebaseApiKeyConfigured: apiKey,
      firebaseProjectIdConfigured: projectId,
      serviceAccountRequired: false,
      note: "This endpoint checks environment variable presence only; Firebase validates the API key on Auth requests.",
    },
  }, { headers: { "Cache-Control": "no-store" } });
}
