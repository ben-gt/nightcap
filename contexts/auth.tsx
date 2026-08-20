import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { Platform } from 'react-native';
import { useStore } from '@/store';
import { authClient } from '@/lib/auth-client';

interface AuthContextValue {
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  /** WebAuthn is available on this platform (web with passkey-capable browser). */
  passkeysSupported: boolean;
  signIn: (email: string, password: string) => Promise<boolean>;
  signUp: (name: string, email: string, password: string) => Promise<boolean>;
  signInWithPasskey: () => Promise<boolean>;
  addPasskey: () => Promise<boolean>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  isAuthenticated: false,
  isLoading: true,
  authError: null,
  passkeysSupported: false,
  signIn: async () => false,
  signUp: async () => false,
  signInWithPasskey: async () => false,
  addPasskey: async () => false,
  logout: async () => {},
  clearAuthError: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

const passkeysSupported =
  Platform.OS === 'web' &&
  typeof window !== 'undefined' &&
  typeof window.PublicKeyCredential !== 'undefined';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const setUser = useStore((s) => s.setUser);
  const clearUser = useStore((s) => s.clearUser);

  const { data: session, isPending } = authClient.useSession();

  // Mirror the Better Auth session into the app store
  useEffect(() => {
    if (session?.user) {
      const u = session.user;
      const existing = useStore.getState().user;
      setUser({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone ?? '',
        avatarUrl: u.image ?? undefined,
        identityStatus: u.emailVerified ? 'verified' : 'unverified',
        paymentStatus: existing?.id === u.id ? existing.paymentStatus : 'none',
        paymentLast4: existing?.id === u.id ? existing.paymentLast4 : undefined,
        isVendor: u.role === 'vendor',
        createdAt:
          u.createdAt instanceof Date ? u.createdAt.toISOString() : String(u.createdAt),
      });
    } else if (!isPending) {
      clearUser();
    }
  }, [session, isPending, setUser, clearUser]);

  const signIn = useCallback(async (email: string, password: string) => {
    setBusy(true);
    setAuthError(null);
    try {
      const { error } = await authClient.signIn.email({ email, password });
      if (error) {
        setAuthError(error.message ?? 'Sign in failed. Please try again.');
        return false;
      }
      return true;
    } finally {
      setBusy(false);
    }
  }, []);

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    setBusy(true);
    setAuthError(null);
    try {
      const { error } = await authClient.signUp.email({ name, email, password });
      if (error) {
        setAuthError(error.message ?? 'Sign up failed. Please try again.');
        return false;
      }
      return true;
    } finally {
      setBusy(false);
    }
  }, []);

  const signInWithPasskey = useCallback(async () => {
    if (!passkeysSupported) {
      setAuthError('Passkeys are not supported on this device yet.');
      return false;
    }
    setBusy(true);
    setAuthError(null);
    try {
      const result = await authClient.signIn.passkey();
      if (result?.error) {
        setAuthError(result.error.message ?? 'Passkey sign in failed.');
        return false;
      }
      return true;
    } finally {
      setBusy(false);
    }
  }, []);

  const addPasskey = useCallback(async () => {
    if (!passkeysSupported) {
      setAuthError('Passkeys are not supported on this device yet.');
      return false;
    }
    setBusy(true);
    setAuthError(null);
    try {
      const result = await authClient.passkey.addPasskey();
      if (result?.error) {
        setAuthError(result.error.message ?? 'Could not add passkey.');
        return false;
      }
      return true;
    } finally {
      setBusy(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await authClient.signOut();
    clearUser();
  }, [clearUser]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: !!session?.user,
        isLoading: isPending || busy,
        authError,
        passkeysSupported,
        signIn,
        signUp,
        signInWithPasskey,
        addPasskey,
        logout,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
