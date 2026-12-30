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
import { authErrorCode } from "@/lib/authErrors";
import { claimsMatch, readClaims, type TokenClaims } from "@/lib/authClaims";
import { api } from "@/services/api";
import { auth, db, firebaseDiagnostics } from "@/services/firebase";
import type { Profile, RegisterPayload } from "@/types";

export type ProfileError = "permission" | "unavailable" | null;

interface AuthState {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  /** Set when the profile document couldn't be READ (for example the database rules aren't published for this project). */
  profileError: ProfileError;
  /** Role and verification as the API sees them (from the sign-in token). Null until read. */
  claims: TokenClaims | null;
  tokenExpires: string | null;
  refreshSignIn: () => Promise<void>;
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

export { authErrorMessage } from "@/lib/authErrors";

/** Log the real Firebase code to the console (never hide it) before the UI shows a friendly message. */
async function logged<T>(what: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    console.error(`[auth] ${what} failed:`, authErrorCode(e) || e);
    throw e;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authReady, setAuthReady] = useState(!auth);
  const [profileReady, setProfileReady] = useState(true);
  const [profileError, setProfileError] = useState<ProfileError>(null);
  const [claims, setClaims] = useState<TokenClaims | null>(null);
  const [tokenExpires, setTokenExpires] = useState<string | null>(null);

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
        setProfileError(null);
        setProfileReady(true);
      },
      (err) => {
        console.error("[profile] couldn't read your profile:", err.code);
        setProfile(null);
        setProfileError(err.code === "permission-denied" ? "permission" : "unavailable");
        setProfileReady(true);
      },
    );
  }, [user]);

  // The API trusts the role in the sign-in TOKEN, the website shows the role in the PROFILE. When they differ (for example right
  // after promotion to admin) fetch a fresh token once instead of forcing a refresh on every load.
  useEffect(() => {
    if (!user || !profile) { setClaims(null); return; }
    let alive = true;
    (async () => {
      let r = await user.getIdTokenResult();
      if (!claimsMatch(profile, readClaims(r.claims))) r = await user.getIdTokenResult(true);
      if (alive) { setClaims(readClaims(r.claims)); setTokenExpires(r.expirationTime); }
    })().catch((e) => console.error("[auth] couldn't read your sign-in details:", authErrorCode(e) || e));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile?.role, profile?.verified]);

  const refreshSignIn = useCallback(async () => {
    if (!user) return;
    const r = await user.getIdTokenResult(true);
    setClaims(readClaims(r.claims));
    setTokenExpires(r.expirationTime);
  }, [user]);

  const signUp = useCallback(async (email: string, password: string) => {
    await logged("sign-up", () => createUserWithEmailAndPassword(requireAuth(), email, password));
  }, []);
  const signIn = useCallback(async (email: string, password: string) => {
    await logged("sign-in", () => signInWithEmailAndPassword(requireAuth(), email, password));
  }, []);
  const signInWithGoogle = useCallback(async () => {
    await logged("Google sign-in", async () => {
      if (!firebaseDiagnostics.authDomain) {      // the Firebase SDK would fail later with a confusing error; say what's wrong now
        throw Object.assign(new Error("Missing VITE_FIREBASE_AUTH_DOMAIN"), { code: "auth/auth-domain-config-required" });
      }
      return signInWithPopup(requireAuth(), new GoogleAuthProvider());
    });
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
      user, profile, loading: !authReady || !profileReady, profileError, claims, tokenExpires, refreshSignIn,
      signUp, signIn, signInWithGoogle, resetPassword, registerProfile, signOut,
    }),
    [user, profile, authReady, profileReady, profileError, claims, tokenExpires, refreshSignIn, signUp, signIn, signInWithGoogle, resetPassword, registerProfile, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
