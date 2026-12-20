import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { loadAuth, saveAuth, clearAuth } from '../lib/storage.js';
import { clearClinicCache } from '../hooks/useClinic.js';
import { disconnectSocket, setUnauthorizedHandler } from '../services/core/socket.client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(() => loadAuth());

  const value = useMemo(
    () => ({
      user: auth?.user ?? null,
      token: auth?.token ?? null,
      isAuthenticated: Boolean(auth?.token),
      login(authData) {
        saveAuth(authData);
        setAuth({ token: authData.token, user: authData.user });
      },
      logout() {
        disconnectSocket();
        clearClinicCache();
        clearAuth();
        setAuth(null);
      },
    }),
    [auth],
  );

  // An expired token makes the socket handshake fail with "unauthorized": sign the user out.
  useEffect(() => {
    setUnauthorizedHandler(value.logout);
    return () => setUnauthorizedHandler(null);
  }, [value]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
