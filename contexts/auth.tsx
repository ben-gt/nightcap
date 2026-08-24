import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import Session from 'supertokens-web-js/recipe/session';
import { useStore } from '@/store';
import { initSuperTokens } from '@/lib/supertokens';

initSuperTokens();

interface AuthContextValue {
  isAuthenticated: boolean;
  isLoading: boolean;
  authError: string | null;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  /** Re-fetch /api/me and hydrate the store. Called after OTP consume / passkey sign-in. */
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  isAuthenticated: false,
  isLoading: true,
  authError: null,
  login: async () => {},
  logout: async () => {},
  refreshUser: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

interface Me {
  userId: string;
  phoneNumber: string | null;
  email: string | null;
  loginMethods?: { recipeId: string; phoneNumber: string | null; email: string | null }[];
  roles: string[];
  timeJoined: number | null;
}

async function fetchMe(): Promise<Me> {
  // Same-origin request: the SuperTokens session cookies go along
  // automatically, and the SDK's fetch interceptor refreshes expired
  // sessions transparently.
  const res = await fetch('/api/me');
  if (!res.ok) throw new Error(`Failed to fetch profile: ${res.status}`);
  return res.json();
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const setUser = useStore((s) => s.setUser);
  const clearUser = useStore((s) => s.clearUser);

  const hydrateUser = useCallback(async () => {
    const me = await fetchMe();
    setUser({
      id: me.userId,
      // No name is known at sign-in (phone + passkey accounts carry none).
      // Leave it empty rather than showing the phone/email as a "name": the
      // Profile screen prompts for it and the reserve form requires it.
      name: '',
      email: me.email ?? '',
      phone: me.phoneNumber ?? '',
      // Phone is OTP-verified; a passkey-only account has an unverified email.
      identityStatus: me.phoneNumber ? 'verified' : 'unverified',
      paymentStatus: 'none',
      isVendor: me.roles.includes('vendor') || me.roles.includes('admin'),
      createdAt: new Date(me.timeJoined ?? Date.now()).toISOString(),
    });
    setIsAuthenticated(true);
  }, [setUser]);

  // Hydrate session on app launch
  useEffect(() => {
    if (Platform.OS !== 'web') {
      setIsLoading(false);
      return;
    }
    (async () => {
      try {
        if (await Session.doesSessionExist()) {
          await hydrateUser();
        }
      } catch (e) {
        console.warn('Session hydration failed:', e);
        clearUser();
        setIsAuthenticated(false);
      } finally {
        setIsLoading(false);
      }
    })();
  }, [hydrateUser, clearUser]);

  // Entry point for every "Sign In" button: navigate to the phone+OTP / passkey screen.
  const login = useCallback(async () => {
    setAuthError(null);
    router.push('/login');
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      setAuthError(null);
      await hydrateUser();
    } catch (e) {
      console.error('Failed to load profile after login:', e);
      setAuthError('Signed in, but loading your profile failed. Please retry.');
      throw e;
    }
  }, [hydrateUser]);

  const logout = useCallback(async () => {
    try {
      await Session.signOut();
    } catch (e) {
      console.warn('Sign out failed:', e);
    }
    clearUser();
    setIsAuthenticated(false);
  }, [clearUser]);

  return (
    <AuthContext.Provider
      value={{ isAuthenticated, isLoading, authError, login, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}
