import "server-only";
import { ApiError } from "@/lib/server/http";

const IDENTITY_BASE = "https://identitytoolkit.googleapis.com/v1";
const TOKEN_BASE = "https://securetoken.googleapis.com/v1";

export type AuthResult = {
  idToken: string;
  refreshToken: string;
  expiresIn: string;
  localId: string;
  email: string;
  displayName?: string;
};

type FirebaseErrorBody = { error?: { message?: string; status?: string } };

function apiKey(): string {
  const key = process.env.FIREBASE_API_KEY?.trim();
  if (!key || key === "PASTE_CURRENT_FIREBASE_WEB_API_KEY_HERE") {
    throw new ApiError(
      503,
      "Firebase Web API key is missing. Add FIREBASE_API_KEY from Firebase Console > Project settings > General > Your Web App.",
    );
  }
  return key;
}

function friendlyAuthError(raw: string): string {
  const code = raw.split(":")[0].trim();
  const messages: Record<string, string> = {
    EMAIL_EXISTS: "An account already exists with this email.",
    EMAIL_NOT_FOUND: "No account was found with this email.",
    INVALID_PASSWORD: "The email or password is incorrect.",
    INVALID_LOGIN_CREDENTIALS: "The email or password is incorrect.",
    USER_DISABLED: "This account has been disabled.",
    WEAK_PASSWORD: "Use a stronger password with at least 6 characters.",
    INVALID_EMAIL: "Enter a valid email address.",
    OPERATION_NOT_ALLOWED: "Enable Email/Password under Firebase Authentication > Sign-in method.",
    API_KEY_INVALID: "Firebase rejected FIREBASE_API_KEY. Copy the current apiKey from Firebase Project settings > General > Your Web App.",
    INVALID_API_KEY: "Firebase rejected FIREBASE_API_KEY. Copy the current apiKey from Firebase Project settings > General > Your Web App.",
    CONFIGURATION_NOT_FOUND: "Firebase Authentication is not configured for this project. Check the Firebase project and enable Email/Password sign-in.",
    TOO_MANY_ATTEMPTS_TRY_LATER: "Too many attempts. Please try again later.",
    PROJECT_NOT_FOUND: "Firebase project was not found. Check FIREBASE_PROJECT_ID and the Web App configuration.",
  };
  if (raw.toLowerCase().includes("api key not valid")) {
    return "Firebase rejected FIREBASE_API_KEY. Copy the current apiKey from Firebase Project settings > General > Your Web App.";
  }
  return messages[code] || `Firebase Authentication error: ${raw}`;
}

async function postAuth(path: string, body: Record<string, unknown>): Promise<AuthResult> {
  const key = apiKey();
  let response: Response;
  try {
    response = await fetch(`${IDENTITY_BASE}/${path}?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...body, returnSecureToken: true }),
      cache: "no-store",
    });
  } catch (error) {
    console.error("[Firebase Auth network error]", error);
    throw new ApiError(502, "Could not reach Firebase Authentication. Check server network access.");
  }

  const data = await response.json().catch(() => ({})) as AuthResult & FirebaseErrorBody;
  if (!response.ok) {
    const raw = data.error?.message || "AUTHENTICATION_FAILED";
    console.error("[Firebase Auth Error]", { endpoint: path, status: response.status, code: raw });
    const code = raw.split(":")[0].trim();
    const status = code === "API_KEY_INVALID" || raw.toLowerCase().includes("api key not valid") ? 503 : 400;
    throw new ApiError(status, friendlyAuthError(raw));
  }
  return data;
}

export async function registerWithFirebase(email: string, password: string, displayName: string): Promise<AuthResult> {
  const created = await postAuth("accounts:signUp", { email, password });
  if (!displayName) return created;

  // Set the display name using the freshly-issued ID token.
  const response = await fetch(`${IDENTITY_BASE}/accounts:update?key=${encodeURIComponent(apiKey())}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken: created.idToken, displayName, returnSecureToken: true }),
    cache: "no-store",
  });
  const updated = await response.json().catch(() => ({})) as AuthResult & FirebaseErrorBody;
  if (!response.ok) {
    // Account creation already succeeded. Keep the valid sign-in response rather
    // than leaving the user unable to enter the app because profile update failed.
    console.error("[Firebase displayName update failed]", {
      status: response.status,
      code: updated.error?.message || "PROFILE_UPDATE_FAILED",
    });
    return { ...created, displayName };
  }
  return { ...updated, displayName };
}

export function loginWithFirebase(email: string, password: string): Promise<AuthResult> {
  return postAuth("accounts:signInWithPassword", { email, password });
}

export async function refreshFirebaseToken(refreshToken: string) {
  const key = apiKey();
  let response: Response;
  try {
    response = await fetch(`${TOKEN_BASE}/token?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }),
      cache: "no-store",
    });
  } catch (error) {
    console.error("[Firebase token refresh network error]", error);
    throw new ApiError(502, "Could not reach Firebase to refresh your session.");
  }

  const data = await response.json().catch(() => ({})) as Record<string, string> & FirebaseErrorBody;
  if (!response.ok) {
    const raw = data.error?.message || "TOKEN_REFRESH_FAILED";
    console.error("[Firebase token refresh error]", { status: response.status, code: raw });
    if (raw.toLowerCase().includes("api key not valid")) {
      throw new ApiError(503, friendlyAuthError(raw));
    }
    throw new ApiError(401, "Your session has expired. Please sign in again.");
  }

  return {
    idToken: data.id_token,
    refreshToken: data.refresh_token,
    expiresIn: data.expires_in,
    localId: data.user_id,
    email: data.email || "",
  };
}
