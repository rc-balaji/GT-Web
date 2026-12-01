# FORM — GYM TRACKER (Next.js Website + API)

This ZIP is the **Next.js website and the only backend/API server**. The Flutter app calls this server over HTTPS. Flutter does not connect to Firebase directly.

## Final architecture

```text
Flutter Android app ----HTTPS JSON API----┐
                                          ├--> Next.js on Vercel
Next.js website --------same-origin API---┘          |
                                                     | Firebase Auth REST
                                                     | Firestore REST + user ID token
                                                     v
                                                  Firebase
```

**This version does not use Firebase Admin SDK or Service Account JSON.** It uses only the normal Firebase Web App configuration (`apiKey`, `projectId`, etc.). User data requests are sent to Firestore REST with the signed-in user's Firebase ID token. Cloud Firestore validates that token and applies the included Firestore Security Rules. The rules restrict each user to `users/{their-uid}/...`.

Official Firebase documentation confirms that Firestore REST accepts Firebase Authentication ID tokens and evaluates Firestore Security Rules for these requests: https://firebase.google.com/docs/firestore/use-rest-api

## 1. Firebase setup (one time)

Open Firebase Console and select project `gym-track-8c42d`.

1. **Authentication → Sign-in method:** enable **Email/Password**.
2. **Firestore Database:** create the `(default)` database in **Native mode** if one does not already exist.
3. **Project settings → General → Your apps:** select the Web App and copy its current Firebase configuration.
4. In Google Cloud Console for the same project, confirm **Identity Toolkit API** and **Cloud Firestore API** are enabled. If your API key has API restrictions, allow Identity Toolkit API for the Auth REST calls. Do not restrict the key to browser HTTP referrers when the calls originate from the Next.js server.
5. Publish the included Firestore rules (step 3 below).

### Important API key note

The API key previously supplied in the chat returned this Firebase error:

```text
API key not valid. Please pass a valid API key.
```

So do **not** assume that old value is correct. Copy the current `apiKey` directly from **Firebase Console → Project settings → General → Your apps → SDK setup and configuration → Config**. Replace `PASTE_CURRENT_FIREBASE_WEB_API_KEY_HERE` with that exact value. This project cannot make Firebase Authentication requests until the project Web API key is valid.

## 2. Local setup

Use Node.js 20.9+ (Node 22 recommended).

```bash
npm install
```

Copy the environment template:

```powershell
Copy-Item .env.example .env.local
```

Open `.env.local` and replace `FIREBASE_API_KEY` with the current Web App `apiKey`. The supplied project identifiers are already filled in:

```dotenv
FIREBASE_API_KEY=PASTE_CURRENT_FIREBASE_WEB_API_KEY_HERE
FIREBASE_AUTH_DOMAIN=gym-track-8c42d.firebaseapp.com
FIREBASE_PROJECT_ID=gym-track-8c42d
FIREBASE_STORAGE_BUCKET=gym-track-8c42d.firebasestorage.app
FIREBASE_MESSAGING_SENDER_ID=1026439919790
FIREBASE_APP_ID=1:1026439919790:web:263afb00b876552e7cd53f
```

Then run:

```bash
npm run dev
```

Open http://localhost:3000. API health: http://localhost:3000/api/health

The health response reports whether the API key and project ID environment variables are present. It does not expose either value and does not prove that Firebase accepts the API key.

## 3. Publish Firestore Security Rules

Install Firebase CLI if needed:

```bash
npm install --global firebase-tools
```

Copy the Firebase project alias file:

```powershell
Copy-Item .firebaserc.example .firebaserc
```

Login and deploy the rules:

```bash
firebase login
firebase deploy --only firestore:rules --project gym-track-8c42d
```

The rules allow a signed-in user to read/write only:

- `users/{uid}/workouts/{workoutId}` where `uid` equals their Firebase Auth UID.
- `users/{uid}/weights/{weightId}` where `uid` equals their Firebase Auth UID.

All other Firestore paths are denied.

### If Firestore says `PERMISSION_DENIED`

Confirm `FIREBASE_PROJECT_ID` points to the same Firebase project where the signed-in account and Firestore database live, then publish the rules above to that project. The Next.js server returns a deployment command with the actual error. Do not loosen the owner-only rules or add a service account; this app uses the signed-in user's Firebase ID token.

## 4. Vercel deployment

1. Push this folder's contents to the root of a GitHub repository, e.g. `gym-tracker-web`.
2. Import the repository into Vercel. Framework: **Next.js**, Root Directory: `.`.
3. In Vercel → Project → Settings → Environment Variables, add:

| Variable | Value |
|---|---|
| `FIREBASE_API_KEY` | Current Web App `apiKey` from Firebase Console (not the previously rejected key) |
| `FIREBASE_PROJECT_ID` | `gym-track-8c42d` |
| `FIREBASE_AUTH_DOMAIN` | `gym-track-8c42d.firebaseapp.com` |
| `FIREBASE_STORAGE_BUCKET` | `gym-track-8c42d.firebasestorage.app` |
| `FIREBASE_MESSAGING_SENDER_ID` | `1026439919790` |
| `FIREBASE_APP_ID` | `1:1026439919790:web:263afb00b876552e7cd53f` |

4. Select Production, Preview and Development environments as required.
5. Deploy or redeploy after adding the variables.
6. Verify `https://YOUR-VERCEL-DOMAIN/api/health`.

**Do not add `FIREBASE_SERVICE_ACCOUNT_JSON`. It is not used.** Do not commit a service-account key or `.env.local`. Do not use `NEXT_PUBLIC_` prefixes for the server environment variables in this API-only design.

## 5. API endpoints

All endpoints are served by this Next.js deployment, so Flutter and the website share the same base URL.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Register with email/password/name |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/refresh` | Refresh the Firebase ID token |
| POST | `/api/auth/logout` | Return logout acknowledgment; clients clear local tokens |
| GET / POST | `/api/workouts` | List/create workouts |
| POST | `/api/workouts/import` | Atomically create or update up to 100 workouts from JSON |
| PATCH / DELETE | `/api/workouts/{id}` | Update/delete workout |
| GET / POST | `/api/weights` | List/create weigh-ins |
| PATCH / DELETE | `/api/weights/{id}` | Update/delete weigh-in |

For workout/weight endpoints send:

```http
Authorization: Bearer <Firebase ID token>
Content-Type: application/json
```

The server reads the UID claim only to build the user's document path. **The token is not trusted based on that decode**: the exact Firebase ID token is forwarded to Firestore REST, where Firebase validates it and evaluates the rules. A forged UID cannot access another user's records because the rules require `request.auth.uid == userId`.

### Data model

```text
users/{firebaseAuthUid}/workouts/{workoutId}
  dateKey, title, exercises, durationMinutes, notes, createdAt, updatedAt

users/{firebaseAuthUid}/weights/{weightId}
  dateKey, weightKg, note, createdAt, updatedAt
```

The workout log can import a JSON object with a `workouts` array (or a bare array). Each item uses `dateKey`, `title`, `exercises`, `durationMinutes`, and `notes`. Include an existing workout's `id` to update it; omit `id` to create a new workout. The import preview also lets you select an existing workout to update before saving.

### Logout behavior

Without Firebase Admin SDK/service-account credentials, the API cannot revoke all refresh tokens for a user. The `/api/auth/logout` endpoint acknowledges logout; the website/mobile app must delete its locally stored ID token and refresh token. A token already copied elsewhere remains usable until Firebase expires/revokes it. Do not describe this endpoint as remote token revocation.

## 6. Mobile app connection

Set the Flutter app's `API_BASE_URL` to the deployed Next.js URL, for example:

```text
https://your-gym-tracker.vercel.app
```

Flutter sends the email/password to `/api/auth/login` or `/api/auth/register`, stores the returned tokens securely, then calls the workouts and weights endpoints with `Authorization: Bearer <idToken>`. Flutter must not add Firebase packages or use the Firebase project config directly.

## 7. Git workflow

```bash
git init -b main
git add .
git commit -m "feat: Next.js gym tracker using Firebase REST"
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/gym-tracker-web.git
git push -u origin main
git checkout -b develop
git push -u origin develop
```

Create feature branches from `develop`, merge tested changes into `develop`, then release to `main` via PR.

## Security checklist

- Never put Service Account JSON or private keys in this repository, Vercel variables, or Flutter app. This architecture does not require them.
- Keep `.env.local` out of Git.
- Use the valid Firebase Web App API key from the selected project.
- Publish the included owner-only Firestore Security Rules.
- Keep tokens out of logs. The code logs error codes only.
- Add rate limiting and monitoring before a large public launch.
