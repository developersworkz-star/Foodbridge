import { initializeApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";

const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
};
// The emulator switch only works in `npm run dev`. A stray VITE_USE_EMULATORS=true in a production build is ignored
// (it would point sign-in at 127.0.0.1 and break every visitor).
const useEmulators = Boolean(env.DEV) && env.VITE_USE_EMULATORS === "true";

/** False until frontend/.env is filled in. The landing page still renders; auth pages explain what's missing. */
export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId) || useEmulators;

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (firebaseConfigured) {
  app = initializeApp(
    useEmulators && !config.apiKey
      ? { apiKey: "demo-key", projectId: config.projectId || "foodbridge-dev", appId: "demo-app" }
      : config,
  );
  auth = getAuth(app);
  db = getFirestore(app);
  if (useEmulators) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
}

/** Non-secret facts about which Firebase project this build talks to (shown by /login?debug=1 and the Account page). */
export const firebaseDiagnostics = {
  mode: useEmulators ? "emulator" : "live",
  projectId: config.projectId ?? null,
  authDomain: config.authDomain ?? null,
  hasApiKey: Boolean(config.apiKey),
  authDomainLooksStandard: Boolean(config.authDomain && /\.(firebaseapp\.com|web\.app)$/.test(config.authDomain)),
  emulatorFlagIgnored: Boolean(env.PROD) && env.VITE_USE_EMULATORS === "true",
};

export { app, auth, db };
