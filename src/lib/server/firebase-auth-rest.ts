import "server-only";
import { ApiError } from "@/lib/server/http";

const API_KEY = process.env.FIREBASE_API_KEY || "AIzaSyAzDcJhCHgErMSeEHzgZeTkrt4KLa_ld3";
const IDENTITY_BASE = "https://identitytoolkit.googleapis.com/v1";

export type AuthResult = {
  idToken: string;
  refreshToken: string;
  expiresIn: string;
  localId: string;
  email: string;
  displayName?: string;
};

async function firebasePost(path: string, body: Record<string, unknown>): Promise<AuthResult> {
  if (!API_KEY) throw new ApiError(503, "Firebase Authentication is not configured on the server.");
  const response = await fetch(`${IDENTITY_BASE}/${path}?key=${API_KEY}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, returnSecureToken: true }),
    cache: "no-store",
  });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok) {
    const raw = String((data.error as { message?: string } | undefined)?.message || "AUTHENTICATION_FAILED");
    const messages: Record<string, string> = {
      EMAIL_EXISTS: "An account already exists with this email.",
      EMAIL_NOT_FOUND: "No account was found with this email.",
      INVALID_PASSWORD: "The email or password is incorrect.",
      INVALID_LOGIN_CREDENTIALS: "The email or password is incorrect.",
      USER_DISABLED: "This account has been disabled.",
      WEAK_PASSWORD: "Use a stronger password with at least 6 characters.",
      INVALID_EMAIL: "Enter a valid email address.",
      TOO_MANY_ATTEMPTS_TRY_LATER: "Too many attempts. Please try again later.",
    };
    throw new ApiError(400, messages[raw] || "Firebase could not complete sign-in. Check your details and try again.");
  }
  return data as unknown as AuthResult;
}

export async function registerWithFirebase(email: string, password: string, displayName: string) {
  const result = await firebasePost("accounts:signUp", { email, password });
  if (displayName) {
    const updated = await firebasePost("accounts:update", { idToken: result.idToken, displayName });
    return { ...updated, displayName };
  }
  return result;
}

export function loginWithFirebase(email: string, password: string) {
  return firebasePost("accounts:signInWithPassword", { email, password });
}

export async function refreshFirebaseToken(refreshToken: string) {
  const response = await fetch(`https://securetoken.googleapis.com/v1/token?key=${API_KEY}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
    cache: "no-store",
  });
  const data = await response.json() as Record<string, string>;
  if (!response.ok) throw new ApiError(401, "Your session has expired. Please sign in again.");
  return {
    idToken: data.id_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    localId: data.user_id,
    email: data.email || "",
  };
}
