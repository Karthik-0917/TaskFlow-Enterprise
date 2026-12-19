import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import { useTheme } from './ThemeContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const { setTheme } = useTheme();

  const refreshSession = useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      const data = res.data.data;
      setSession(data);
      if (data?.user?.themePreference && !localStorage.getItem('taskflow_theme')) {
        setTheme(data.user.themePreference);
      }
      return data;
    } catch {
      setSession(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, [setTheme]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = async (payload) => {
    const res = await api.post('/auth/login', payload);
    const data = res.data.data;
    setSession(data);
    if (data?.user?.themePreference) {
      setTheme(data.user.themePreference);
    }
    return data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setSession(null);
    }
  };

  const switchCompany = async (workspaceSlug) => {
    await api.post('/auth/switch-company', { workspaceSlug });
    return refreshSession();
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        isAuthenticated: Boolean(session?.user),
        login,
        logout,
        switchCompany,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
