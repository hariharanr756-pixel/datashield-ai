import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import {
  apiRequest,
  setFirebaseTokenResolver,
  setInMemoryAuthToken,
} from '../lib/api';
import type { UserProfile } from '../types/datashield';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  error: string | null;
  clearError: () => void;
  loginWithGoogle: () => Promise<void>;
  loginLocal: (email: string, password: string) => Promise<void>;
  registerLocal: (params: {
    email: string;
    displayName: string;
    password: string;
    organization: string;
  }) => Promise<void>;
  updateProfile: (params: { displayName?: string; organization?: string }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        setInMemoryAuthToken(null);
        setFirebaseTokenResolver(() => fbUser.getIdToken());
        try {
          const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
          setUser(res.user);
        } catch (err) {
          console.error('Firebase session sync failed:', err);
          setUser(null);
        }
      } else {
        setFirebaseTokenResolver(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const loginWithGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      setInMemoryAuthToken(null);
      setFirebaseTokenResolver(() => cred.user.getIdToken());
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
      setUser(res.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const loginLocal = async (email: string, password: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        requireAuth: false,
      });
      setFirebaseTokenResolver(null);
      setInMemoryAuthToken(res.token);
      setUser(res.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const registerLocal = async (params: {
    email: string;
    displayName: string;
    password: string;
    organization: string;
  }) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: params,
        requireAuth: false,
      });
      setFirebaseTokenResolver(null);
      setInMemoryAuthToken(res.token);
      setUser(res.user);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const updateProfile = async (params: { displayName?: string; organization?: string }) => {
    const res = await apiRequest<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: params,
    });
    setUser(res.user);
  };

  const logout = async () => {
    setInMemoryAuthToken(null);
    setFirebaseTokenResolver(null);
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // ignore firebase signout error if local session
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        error,
        clearError: () => setError(null),
        loginWithGoogle,
        loginLocal,
        registerLocal,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
