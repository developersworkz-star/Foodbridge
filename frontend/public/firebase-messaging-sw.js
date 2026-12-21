// Background push handler. The Firebase web config arrives as query-string parameters
// (service workers can't read Vite env vars); see src/services/fcm.ts. These values are public identifiers.
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

const p = new URL(self.location.href).searchParams;
firebase.initializeApp({
  apiKey: p.get("apiKey"), authDomain: p.get("authDomain"), projectId: p.get("projectId"),
  messagingSenderId: p.get("messagingSenderId"), appId: p.get("appId"),
});
firebase.messaging(); // messages with a `notification` payload are shown by the browser automatically

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const d = event.notification.data || {};
  const path = (d.FCM_MSG && d.FCM_MSG.data && d.FCM_MSG.data.path) || d.path || "/app";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) { if ("focus" in c) { c.navigate(path); return c.focus(); } }
      return self.clients.openWindow(path);
    }),
  );
});
