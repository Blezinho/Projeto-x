import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { isAdminEmail } from '../config';
import { auth, db, googleProvider } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreError';
import {
  getCachedUserProfile,
  getSessionHint,
  setCachedUserProfile,
  setSessionHint,
} from '../lib/localCache';
import { seedStarterEbooksIfEmpty } from '../data/seedCatalog';
import { normalizePhoneMZ, UserProfile } from '../types';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  loading: boolean;
  hasSessionHint: boolean;
  isEmailVerified: boolean;
  isAdmin: boolean;
  isAdminEmailUnverified: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (params: {
    name: string;
    email: string;
    phone?: string;
    password: string;
  }) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  updatePhone: (phone: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  reloadUser: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function sendPortugueseVerification(user: User): Promise<void> {
  auth.languageCode = 'pt';
  try {
    await sendEmailVerification(user, {
      url: `${window.location.origin}/verificar-email`,
      handleCodeInApp: false,
    });
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
      await sendEmailVerification(user);
    } else {
      throw err;
    }
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [hasSessionHint, setHasSessionHint] = useState(() => getSessionHint());

  const isEmailAdmin = (user: User | null, verified: boolean) =>
    Boolean(user && isAdminEmail(user.email) && verified);

  const isAdminEmailUnverified = Boolean(
    firebaseUser && isAdminEmail(firebaseUser.email) && !isEmailVerified
  );

  function buildFallbackProfile(
    user: User,
    fallbackName?: string,
    fallbackPhone?: string
  ): UserProfile {
    const verified = Boolean(user.emailVerified);
    return {
      uid: user.uid,
      name:
        fallbackName?.trim() ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Leitor Pagefy',
      email: user.email || '',
      ...(fallbackPhone ? { phone: normalizePhoneMZ(fallbackPhone) } : {}),
      role: isEmailAdmin(user, verified) ? 'admin' : 'user',
      createdAt: new Date().toISOString(),
    };
  }

  async function syncUserProfile(user: User, fallbackName?: string, fallbackPhone?: string) {
    const cached = getCachedUserProfile(user.uid);
    if (cached) {
      setProfile(cached);
    }

    const userRef = doc(db, 'users', user.uid);
    let snap;
    try {
      snap = await getDoc(userRef);
    } catch {
      const localProfile = cached || buildFallbackProfile(user, fallbackName, fallbackPhone);
      setProfile(localProfile);
      setCachedUserProfile(user.uid, localProfile);
      return localProfile;
    }

    const verified = Boolean(user.emailVerified);
    const expectedRole = isEmailAdmin(user, verified) ? 'admin' : 'user';

    if (!snap.exists()) {
      const newProfile: Omit<UserProfile, 'uid'> = {
        name: fallbackName?.trim() || user.displayName || user.email?.split('@')[0] || 'Leitor Pagefy',
        email: user.email || '',
        ...(fallbackPhone ? { phone: normalizePhoneMZ(fallbackPhone) } : {}),
        role: expectedRole,
        createdAt: new Date().toISOString(),
      };
      try {
        await setDoc(userRef, newProfile);
      } catch {
        // Mantém perfil local caso o Firestore esteja temporariamente offline
      }
      const created: UserProfile = { uid: user.uid, ...newProfile };
      setProfile(created);
      setCachedUserProfile(user.uid, created);
      if (created.role === 'admin' && verified) {
        void seedStarterEbooksIfEmpty(false, user.uid).catch(() => undefined);
      }
      return created;
    }

    const data = snap.data() as Omit<UserProfile, 'uid'>;
    let loaded: UserProfile = { uid: user.uid, ...data };

    if (expectedRole === 'admin' && data.role !== 'admin') {
      try {
        await setDoc(userRef, { ...data, role: 'admin' }, { merge: true });
        loaded = { ...loaded, role: 'admin' };
      } catch {
        // Mantém sessão admin via email verificado
      }
    }

    setProfile(loaded);
    setCachedUserProfile(user.uid, loaded);

    if ((loaded.role === 'admin' || isEmailAdmin(user, verified)) && verified) {
      void seedStarterEbooksIfEmpty(false, user.uid).catch(() => undefined);
    }
    return loaded;
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setIsEmailVerified(Boolean(user?.emailVerified));
      setSessionHint(Boolean(user));
      setHasSessionHint(Boolean(user));
      if (!user) {
        setProfile(null);
        setLoading(false);
        return;
      }
      const cached = getCachedUserProfile(user.uid);
      if (cached) {
        setProfile(cached);
        setLoading(false);
      }
      try {
        await syncUserProfile(user);
      } catch (error) {
        console.error('Erro ao sincronizar perfil:', error);
      } finally {
        setLoading(false);
      }
    });
    return () => unsub();
  }, []);

  async function signInWithEmail(email: string, password: string) {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    setFirebaseUser(cred.user);
    setIsEmailVerified(Boolean(cred.user.emailVerified));
    await syncUserProfile(cred.user);
  }

  async function signUpWithEmail(params: {
    name: string;
    email: string;
    phone?: string;
    password: string;
  }) {
    const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    if (params.name.trim()) {
      await updateProfile(cred.user, { displayName: params.name.trim() });
    }
    setFirebaseUser(cred.user);
    setIsEmailVerified(Boolean(cred.user.emailVerified));
    await syncUserProfile(cred.user, params.name, params.phone);
    await sendPortugueseVerification(cred.user);
  }

  async function signInWithGoogle() {
    const cred = await signInWithPopup(auth, googleProvider);
    setFirebaseUser(cred.user);
    setIsEmailVerified(Boolean(cred.user.emailVerified));
    await syncUserProfile(cred.user);
  }

  async function signOut() {
    await firebaseSignOut(auth);
    setSessionHint(false);
    setHasSessionHint(false);
    setProfile(null);
    setIsEmailVerified(false);
  }

  async function updatePhone(phone: string) {
    if (!firebaseUser || !profile) return;
    const normalized = normalizePhoneMZ(phone);
    const updated = { ...profile, phone: normalized };
    setProfile(updated);
    setCachedUserProfile(firebaseUser.uid, updated);
    const userRef = doc(db, 'users', firebaseUser.uid);
    try {
      await setDoc(userRef, updated, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    }
  }

  async function resendVerificationEmail() {
    const current = auth.currentUser;
    if (current && !current.emailVerified) {
      await sendPortugueseVerification(current);
    }
  }

  async function reloadUser(): Promise<boolean> {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    await current.getIdToken(true);
    const verified = Boolean(current.emailVerified);
    setFirebaseUser(current);
    setIsEmailVerified(verified);
    if (verified) {
      await syncUserProfile(current);
    }
    return verified;
  }

  const isAdmin = Boolean(isEmailAdmin(firebaseUser, isEmailVerified));

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        loading,
        hasSessionHint,
        isEmailVerified,
        isAdmin,
        isAdminEmailUnverified,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        signOut,
        updatePhone,
        resendVerificationEmail,
        reloadUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider');
  }
  return ctx;
}
