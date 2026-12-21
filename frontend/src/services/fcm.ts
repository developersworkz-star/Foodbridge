import { arrayUnion, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import { app, db } from "./firebase";

const env = import.meta.env;
const VAPID = env.VITE_FIREBASE_VAPID_KEY as string | undefined;

export type PushState = "needs-key" | "unsupported" | "default" | "granted" | "denied";

export async function pushState(): Promise<PushState> {
  if (!VAPID) return "needs-key";
  if (!app || !("Notification" in window) || !("serviceWorker" in navigator) || !(await isSupported())) return "unsupported";
  return Notification.permission as PushState;
}

/** Registers this browser for push and stores its token on the user's profile (free on the Spark plan). */
export async function registerPush(uid: string, onForeground: (title: string, body: string) => void): Promise<void> {
  if (!app || !db || !VAPID) return;
  const cfg = new URLSearchParams({
    apiKey: env.VITE_FIREBASE_API_KEY ?? "", authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? "", projectId: env.VITE_FIREBASE_PROJECT_ID ?? "",
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "", appId: env.VITE_FIREBASE_APP_ID ?? "",
  });
  const reg = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${cfg}`);
  const messaging = getMessaging(app);
  const token = await getToken(messaging, { vapidKey: VAPID, serviceWorkerRegistration: reg });
  if (token) await updateDoc(doc(db, "users", uid), { fcm_tokens: arrayUnion(token), updated_at: serverTimestamp() });
  onMessage(messaging, (p) => { if (p.notification?.title) onForeground(p.notification.title, p.notification.body ?? ""); });
}

export async function enablePush(uid: string, onForeground: (t: string, b: string) => void): Promise<PushState> {
  const perm = await Notification.requestPermission();
  if (perm === "granted") await registerPush(uid, onForeground);
  return perm as PushState;
}
