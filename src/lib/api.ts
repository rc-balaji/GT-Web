export type SessionUser = { uid: string; email: string; displayName: string };
type AuthResponse = { user: SessionUser; idToken: string; refreshToken: string; expiresIn: number };
type StoredSession = AuthResponse & { expiresAt: number };

const SESSION_KEY = "form-gym-session-v1";

export function getSession(): StoredSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) as StoredSession : null;
  } catch { return null; }
}

function writeSession(response: AuthResponse) {
  const previous = getSession();
  const session: StoredSession = {
    ...response,
    user: { ...response.user, displayName: response.user.displayName || previous?.user.displayName || "" },
    expiresAt: Date.now() + Math.max(60, response.expiresIn - 60) * 1000,
  };
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  window.dispatchEvent(new Event("gym-session"));
}

export function clearSession() {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(SESSION_KEY);
    window.dispatchEvent(new Event("gym-session"));
  }
}

export async function signOutFromServer() {
  try { await apiRequest<{ ok: boolean }>("/api/auth/logout", { method: "POST" }); } catch { /* Always clear the local session. */ }
  clearSession();
}

export async function authenticate(mode: "login" | "register", values: { email: string; password: string; displayName?: string }) {
  const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
  const response = await fetch(endpoint, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: values.email, password: values.password, displayName: values.displayName || "" }),
    cache: "no-store",
  });
  const data = await response.json() as AuthResponse & { error?: string };
  if (!response.ok) throw new Error(data.error || "Unable to sign in.");
  writeSession(data);
}

let refreshInFlight: Promise<StoredSession> | null = null;

function refreshSession(): Promise<StoredSession> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
  const current = getSession();
  if (!current?.refreshToken) throw new Error("Please sign in again.");
  const response = await fetch("/api/auth/refresh", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ refreshToken: current.refreshToken }), cache: "no-store",
  });
  const data = await response.json() as AuthResponse & { error?: string };
  if (!response.ok) { clearSession(); throw new Error(data.error || "Your session has expired. Please sign in again."); }
  writeSession({ ...data, user: { ...data.user, displayName: current.user.displayName } });
  const next = getSession();
  if (!next) throw new Error("Unable to restore your session.");
  return next;
  })();
  return refreshInFlight.finally(() => { refreshInFlight = null; });
}

export async function apiRequest<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let session = getSession();
  if (!session) throw new Error("Please sign in to continue.");
  if (session.expiresAt <= Date.now()) session = await refreshSession();

  const run = (token: string) => fetch(path, {
    method: options.method || (options.body === undefined ? "GET" : "POST"),
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: "no-store",
  });

  let response = await run(session.idToken);
  if (response.status === 401) {
    session = await refreshSession();
    response = await run(session.idToken);
  }
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "The request could not be completed.");
  return data;
}
