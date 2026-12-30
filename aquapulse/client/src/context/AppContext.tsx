import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getToken, setToken } from '../api';
import type { AppNotification, Language, User } from '../types';

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  notifications: AppNotification[];
  unreadCount: number;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  loginWithToken: (token: string, user: User) => void;
  loginDemo: (role: 'citizen' | 'admin') => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  realtimeTick: number;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('aquapulse_theme');
    return saved ? saved === 'dark' : true;
  });
  const [language, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem('aquapulse_lang') as Language | null;
    return saved && ['en', 'hi', 'mr'].includes(saved) ? saved : 'en';
  });
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [realtimeTick, setRealtimeTick] = useState(0);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('aquapulse_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const setLanguage = useCallback((lang: Language) => {
    setLangState(lang);
    localStorage.setItem('aquapulse_lang', lang);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!getToken()) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const data = await apiFetch<{ unreadCount: number; notifications: AppNotification[] }>('/notifications');
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setAuthLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: User }>('/auth/me');
      setUser(data.user);
      if (data.user.language) setLanguage(data.user.language);
      await refreshNotifications();
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, [refreshNotifications, setLanguage]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Real-time Server-Sent Events subscription
  useEffect(() => {
    const token = getToken();
    const url = token ? `/api/events/stream?token=${encodeURIComponent(token)}` : '/api/events/stream';
    const es = new EventSource(url);

    const bump = () => setRealtimeTick((n) => n + 1);
    const onNotif = () => {
      bump();
      refreshNotifications();
    };

    es.addEventListener('complaint:created', bump);
    es.addEventListener('complaint:updated', bump);
    es.addEventListener('complaint:supported', bump);
    es.addEventListener('complaint:deleted', bump);
    es.addEventListener('alert:created', bump);
    es.addEventListener('alert:updated', bump);
    es.addEventListener('alert:deleted', bump);
    es.addEventListener('notification:new', onNotif);

    return () => {
      es.close();
    };
  }, [user?.id, refreshNotifications]);

  const loginWithToken = useCallback(
    (token: string, nextUser: User) => {
      setToken(token);
      setUser(nextUser);
      if (nextUser.language) setLanguage(nextUser.language);
      refreshNotifications();
    },
    [refreshNotifications, setLanguage]
  );

  const loginDemo = useCallback(
    async (role: 'citizen' | 'admin') => {
      const data = await apiFetch<{ token: string; user: User }>('/auth/demo', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      loginWithToken(data.token, data.user);
    },
    [loginWithToken]
  );

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
  }, []);

  const markNotificationRead = useCallback(
    async (id: string) => {
      await apiFetch(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
      await refreshNotifications();
    },
    [refreshNotifications]
  );

  const markAllNotificationsRead = useCallback(async () => {
    await apiFetch('/notifications/read-all', { method: 'PATCH' });
    await refreshNotifications();
  }, [refreshNotifications]);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        darkMode,
        toggleDarkMode: () => setDarkMode((d) => !d),
        language,
        setLanguage,
        notifications,
        unreadCount,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        loginWithToken,
        loginDemo,
        logout,
        refreshUser,
        realtimeTick,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
