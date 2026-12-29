import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [pendingSheet, setPendingSheet] = useState(false);
  const [loading, setLoading] = useState(true);

  // Check current session on page load
  const refreshUser = useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      if (res.success && res.data?.user) {
        setUser({
          ...res.data.user,
          forcePasswordChange: res.data.forcePasswordChange,
        });
      } else {
        setUser(null);
      }
    } catch (err) {
      // 401 is expected if not logged in
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    const recheck = (e) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener('pageshow', recheck);
    return () => window.removeEventListener('pageshow', recheck);
  }, [refreshUser]);

  const login = useCallback(async (username, password) => {
    const res = await api.post('/auth/login', { username, password });
    if (res.success && res.data?.user) {
      setUser({
        ...res.data.user,
        forcePasswordChange: res.data.forcePasswordChange,
      });
      return res.data;
    }
    throw new Error(res.message || 'Login failed');
  }, []);

  const signup = useCallback(async (username, password, confirmPassword) => {
    const res = await api.post('/auth/signup', { username, password, confirmPassword });
    if (res.success && res.data?.user) {
      setPendingSheet(true);
      setUser(res.data.user);
      return res.data; // Includes plaintext recoveryCodes to display ONCE!
    }
    throw new Error(res.message || 'Signup failed');
  }, []);

  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    setPendingSheet(false);
    setUser(null);
  }, []);

  const updateStorage = useCallback((used, limit) => {
    setUser((prev) => {
      if (!prev) return null;
      const nextUsed = used !== undefined ? used : prev.storageUsed;
      const nextLimit = limit !== undefined ? limit : prev.storageLimit;
      if (prev.storageUsed === nextUsed && prev.storageLimit === nextLimit) {
        return prev;
      }
      return {
        ...prev,
        storageUsed: nextUsed,
        storageLimit: nextLimit,
      };
    });
  }, []);

  const value = useMemo(
    () => ({
      user,
      pendingSheet,
      setPendingSheet,
      loading,
      login,
      signup,
      logout,
      refreshUser,
      updateStorage,
      isAuthenticated: !!user,
      isAdmin: user?.role === 'admin',
    }),
    [user, pendingSheet, loading, login, signup, logout, refreshUser, updateStorage]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
