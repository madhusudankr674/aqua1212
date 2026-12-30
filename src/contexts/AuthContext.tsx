import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { sanitizeMobile, type UserProfile } from '../types/aqua';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  isAuthorizedOfficial: boolean;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfileDetails: (updates: { name: string; mobile: string; locality: string }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadUserProfile = useCallback(async (user: User) => {
    const profileRef = doc(db, 'users', user.uid);
    try {
      const [profileSnap, adminSnap] = await Promise.all([
        getDoc(profileRef),
        getDoc(doc(db, 'admins', user.uid)).catch(() => null),
      ]);
      const isOfficial = Boolean(adminSnap?.exists());
      setIsAdminDoc(isOfficial);

      if (profileSnap.exists()) {
        setProfile(profileSnap.data() as UserProfile);
      } else {
        const freshProfile: UserProfile = {
          uid: user.uid,
          name: (user.displayName || user.email?.split('@')[0] || 'Citizen').slice(0, 100),
          email: (user.email || '').slice(0, 160),
          mobile: '',
          locality: '',
          role: 'citizen',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(profileRef, freshProfile);
        setProfile(freshProfile);
      }
    } catch (err) {
      console.warn('Could not load Firestore profile:', err);
      setProfile({
        uid: user.uid,
        name: user.displayName || user.email?.split('@')[0] || 'Citizen',
        email: user.email || '',
        mobile: '',
        locality: '',
        role: 'citizen',
      });
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await loadUserProfile(user);
      } else {
        setProfile(null);
        setIsAdminDoc(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserProfile]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await loadUserProfile(cred.user);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const rawMessage = err instanceof Error ? err.message : '';
      let message = rawMessage.replace(/^Firebase:\s*/i, '') || 'Unable to sign in with Google. Please try again.';
      if (code === 'auth/unauthorized-domain' || rawMessage.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        message = `Sign-in is not yet authorized for "${host}". Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains, then retry.`;
      } else if (code === 'auth/popup-blocked') {
        message = 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
      } else if (code === 'auth/popup-closed-by-user') {
        message = 'Sign-in window was closed before completing. Please try again.';
      }
      setAuthError(message);
    } finally {
      setSigningIn(false);
    }
  }, [loadUserProfile]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setProfile(null);
    setIsAdminDoc(false);
  }, []);

  const updateProfileDetails = useCallback(
    async (updates: { name: string; mobile: string; locality: string }) => {
      if (!firebaseUser) return;
      const clean = {
        name: updates.name.trim().slice(0, 100) || profile?.name || 'Citizen',
        mobile: sanitizeMobile(updates.mobile),
        locality: updates.locality.trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      };
      const path = `users/${firebaseUser.uid}`;
      try {
        await setDoc(doc(db, 'users', firebaseUser.uid), clean, { merge: true });
        setProfile((prev) => (prev ? { ...prev, ...clean } : prev));
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [firebaseUser, profile]
  );

  const isAuthorizedOfficial = useMemo(() => {
    if (isAdminDoc) return true;
    const role = profile?.role;
    return role === 'admin' || role === 'engineer' || role === 'pdo';
  }, [isAdminDoc, profile?.role]);

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      profile,
      isAuthorizedOfficial,
      authReady,
      signingIn,
      authError,
      signInWithGoogle,
      signOut,
      updateProfileDetails,
    }),
    [
      firebaseUser,
      profile,
      isAuthorizedOfficial,
      authReady,
      signingIn,
      authError,
      signInWithGoogle,
      signOut,
      updateProfileDetails,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
