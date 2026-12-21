import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  type User,
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "@/services/api";
import { auth, db } from "@/services/firebase";
import type { Profile, RegisterPayload } from "@/types";

interface AuthState {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signUp: (email: string, password: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  registerProfile: (payload: RegisterPayload) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

const NOT_CONFIGURED = "Firebase isn't configured yet. Fill in frontend/.env (see docs/setup_guide.md).";
function requireAuth() {
  if (!auth) throw new Error(NOT_CONFIGURED);
  return auth;
}

/** Turns Firebase error codes into plain instructions. */
export function authErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  const map: Record<string, string> = {
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/user-not-found": "Email or password is incorrect.",
    "auth/email-already-in-use": "An account with this email already exists. Sign in instead.",
    "auth/weak-password": "Use a password with at least 8 characters.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
    "auth/popup-closed-by-user": "Google sign-in was closed before finishing.",
    "auth/popup-blocked": "Your browser blocked the Google sign-in window. Allow pop-ups and try again.",
    "auth/operation-not-allowed": "This sign-in method isn't enabled in the Firebase console yet.",
    "auth/network-request-failed": "Network problem. Check your connection and try again.",
  };
  if (map[code]) return map[code];
  return err instanceof Error && !code ? err.message : "Something went wrong. Try again.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authReady, setAuthReady] = useState(!auth);
  const [profileReady, setProfileReady] = useState(true);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setProfileReady(!u);
      if (!u) setProfile(null);
      setAuthReady(true);
    });
  }, []);

  // Live profile: verification approvals show up without a reload.
  useEffect(() => {
    if (!user || !db) return;
    return onSnapshot(
      doc(db, "users", user.uid),
      (snap) => {
        setProfile(snap.exists() ? (snap.data() as Profile) : null);
        setProfileReady(true);
      },
      () => {
        setProfile(null);
        setProfileReady(true);
      },
    );
  }, [user]);

  // Custom claims (role/verified) ride on the ID token; refresh when the profile changes.
  const claimKey = profile ? `${profile.role}:${profile.verified}` : "";
  useEffect(() => {
    if (user && claimKey) void user.getIdToken(true);
  }, [user, claimKey]);

  const signUp = useCallback(async (email: string, password: string) => {
    await createUserWithEmailAndPassword(requireAuth(), email, password);
  }, []);
  const signIn = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(requireAuth(), email, password);
  }, []);
  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(requireAuth(), new GoogleAuthProvider());
  }, []);
  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(requireAuth(), email);
  }, []);
  const registerProfile = useCallback(async (payload: RegisterPayload) => {
    await api.registerProfile(payload);
    await requireAuth().currentUser?.getIdToken(true); // pick up the new role claim
  }, []);
  const signOut = useCallback(async () => {
    if (auth) await fbSignOut(auth);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user, profile, loading: !authReady || !profileReady,
      signUp, signIn, signInWithGoogle, resetPassword, registerProfile, signOut,
    }),
    [user, profile, authReady, profileReady, signUp, signIn, signInWithGoogle, resetPassword, registerProfile, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
