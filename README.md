# FORM — GYM TRACKER (Next.js Web + API Server)

This repository is the **only Firebase-connected application/backend** in this project. Upload the contents of this ZIP directly to the root of a new GitHub repository named `gym-tracker-web`.

## Required architecture (mobile does not connect to Firebase)

```text
Flutter Android app  --HTTPS JSON API-->  Next.js on Vercel  --Firebase Admin SDK-->  Firebase
Next.js website      --same-origin API--> Next.js on Vercel  --Firebase Admin SDK-->  Firebase
```

- Flutter has **no Firebase packages, Firebase config, Firestore SDK, or Firebase Auth SDK**.
- Flutter only calls the Next.js `/api/*` endpoints using HTTPS and a bearer ID token.
- Next.js performs Firebase Authentication through Firebase Auth's server-called Identity Toolkit REST endpoints.
- Next.js verifies the user's Firebase ID token using Firebase Admin SDK and accesses Firestore using Firebase Admin SDK.
- Both clients use the same `/api/workouts` and `/api/weights` API and the same Firestore records.
- Data is stored per account at `users/{uid}/workouts/{id}` and `users/{uid}/weights/{id}`. The server derives `uid` from the verified token; clients cannot submit another UID.
- Browser and mobile apps poll the API periodically and refresh on focus/resume, so changes appear cross-platform without direct client-to-Firebase connections.

## Firebase project configuration

The project config supplied for this build is already placed in `.env.example`:

- Project ID: `gym-track-8c42d`
- Auth domain: `gym-track-8c42d.firebaseapp.com`
- Firebase Auth API key, sender ID, app ID and storage bucket are also set there.

### One-time Firebase setup

1. Open Firebase Console and select project `gym-track-8c42d`.
2. In **Authentication → Sign-in method**, enable **Email/Password**.
3. Create a Cloud Firestore database (production mode is fine).
4. Under **Project settings → Service accounts**, generate a private key for the Firebase Admin service account. Keep it private.
5. Deploy the restrictive Firestore rules in `firestore/firestore.rules` (optional but recommended). Admin SDK requests from Next.js bypass client rules; all direct browser/mobile Firestore access is denied.

## Local Next.js setup

```bash
cp .env.example .env.local
```

Paste the complete Firebase service-account JSON into `FIREBASE_SERVICE_ACCOUNT_JSON` in `.env.local` as a single-line JSON value. Do not commit `.env.local`.

Then:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Server health check: `http://localhost:3000/api/health`.

## API routes used by Flutter and the website

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create account (email/password/name) |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/refresh` | Refresh expired ID token |
| POST | `/api/auth/logout` | Revoke the account refresh tokens and sign out |
| GET / POST | `/api/workouts` | List/create workouts |
| PATCH / DELETE | `/api/workouts/{id}` | Update/delete workout |
| GET / POST | `/api/weights` | List/create weigh-ins |
| PATCH / DELETE | `/api/weights/{id}` | Update/delete weigh-in |

All workout and weight routes require `Authorization: Bearer <Firebase ID token>`. The server verifies the token and scopes every read/write to the UID inside that verified token. The client cannot pass a target UID.

## Vercel deployment

1. Push this repository to GitHub.
2. Import `gym-tracker-web` into Vercel (Root Directory: `.`; Framework: Next.js).
3. Add the following **server-side** Environment Variables in Vercel for Production, Preview and Development as needed:
   - `FIREBASE_API_KEY` = `AIzaSyAzDcJhCHgErMSeEHzgZeTkrt4KLa_ld3`
   - `FIREBASE_PROJECT_ID` = `gym-track-8c42d`
   - `FIREBASE_SERVICE_ACCOUNT_JSON` = full service-account JSON from Firebase Console
4. Add the deployment domain to Firebase Authentication → Settings → Authorized domains if needed for your project.
5. Deploy. Check `https://YOUR-VERCEL-DOMAIN/api/health`.
6. Set the same deployed URL as the mobile `API_BASE_URL` (see mobile README).

Never prefix the service-account JSON or private key with `NEXT_PUBLIC_`. Never place the service account in the mobile ZIP, Flutter build arguments or GitHub source.

The included GitHub Actions workflow builds on pushes/PRs to `main`/`develop` and can deploy on pushes to `main` when these GitHub Actions secrets are configured:

- `VERCEL_TOKEN`
- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`
- `FIREBASE_API_KEY`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_SERVICE_ACCOUNT_JSON`

You can alternatively connect the GitHub repository directly to Vercel and let Vercel deploy on pushes. In that case, Firebase server environment variables still must be configured in Vercel Project Settings.

## Git workflow

```bash
git init -b main
git add .
git commit -m "feat: Next.js API backend and gym tracker web"
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/gym-tracker-web.git
git push -u origin main
git checkout -b develop
git push -u origin develop
git checkout main
```

Create feature branches from `develop`, merge tested changes into `develop`, and release to `main` via PR.

## Security notes

- Firebase Admin service-account credentials exist only on the Next.js server.
- Admin SDK bypasses Firestore Security Rules; do not remove the UID-scoped server query checks.
- The web app stores the short-lived ID token and refresh token in browser local storage for API calls. For a public production rollout, consider moving the web session to Secure, HttpOnly, SameSite cookies and adding rate-limiting/App Check protections.
- Never commit `.env.local`, a service-account JSON, private key or `.vercel` credentials.
