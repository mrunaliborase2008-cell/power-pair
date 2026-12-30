import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Droplets,
  FilePlus2,
  Globe,
  Home,
  LayoutDashboard,
  Leaf,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Moon,
  SearchCheck,
  ShieldCheck,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../i18n';
import type { Language } from '../types';

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    user,
    darkMode,
    toggleDarkMode,
    language,
    setLanguage,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    logout,
  } = useApp();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const navItems = [
    { to: '/', label: t(language, 'navHome'), icon: Home },
    { to: '/dashboard', label: t(language, 'navDashboard'), icon: LayoutDashboard },
    { to: '/submit', label: t(language, 'navSubmit'), icon: FilePlus2 },
    { to: '/track', label: t(language, 'navTrack'), icon: SearchCheck },
    { to: '/map', label: t(language, 'navMap'), icon: MapPin },
    { to: '/alerts', label: t(language, 'navAlerts'), icon: Bell },
    { to: '/aquabot', label: t(language, 'navBot'), icon: Bot },
    { to: '/community', label: t(language, 'navCommunity'), icon: Users },
    { to: '/conservation', label: t(language, 'navConservation'), icon: Leaf },
    { to: '/analytics', label: t(language, 'navAnalytics'), icon: BarChart3 },
    ...(user?.role === 'admin' ? [{ to: '/admin', label: t(language, 'navAdmin'), icon: ShieldCheck }] : []),
    { to: '/profile', label: t(language, 'navProfile'), icon: UserIcon },
  ];

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  return (
    <div className="min-h-screen flex bg-[#f4f9fc] dark:bg-[#04101f] text-[#07192d] dark:text-[#f0f9ff]">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        aria-label="Primary Navigation"
        className={`fixed inset-y-0 left-0 z-50 w-68 flex flex-col bg-[#06182c] text-slate-100 border-r border-cyan-500/15 transform transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-cyan-500/15">
          <Link to="/" className="flex items-center gap-3" onClick={() => setSidebarOpen(false)}>
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-teal-500 flex items-center justify-center shadow-lg shadow-cyan-500/25">
              <Droplets className="w-6 h-6 text-[#04101f]" />
            </div>
            <div>
              <div className="font-display font-extrabold text-lg tracking-tight text-white leading-none">
                AquaPulse
              </div>
              <div className="text-[11px] text-cyan-300/80 mt-0.5">Smart Water Network</div>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-cyan-500/25 to-teal-500/20 text-cyan-200 border border-cyan-400/30 shadow-sm'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-300' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-cyan-500/15 space-y-2">
          {user ? (
            <div className="p-3 rounded-xl bg-white/5 border border-white/10">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">{user.name}</div>
                  <div className="text-[11px] text-cyan-300/80 truncate">{user.locality}</div>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-teal-500/20 text-teal-300">
                  {user.role}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/auth');
                }}
                className="mt-2.5 w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-red-500/20 text-slate-200 hover:text-red-200 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t(language, 'signOut')}
              </button>
            </div>
          ) : (
            <Link
              to="/auth"
              onClick={() => setSidebarOpen(false)}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-teal-500 text-[#04101f] hover:opacity-95 transition-opacity"
            >
              <LogIn className="w-4 h-4" />
              {t(language, 'signIn')}
            </Link>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 flex items-center justify-between gap-3 bg-white/80 dark:bg-[#07192d]/85 backdrop-blur-md border-b border-cyan-500/15">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl hover:bg-slate-200/60 dark:hover:bg-white/10"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-cyan-200/75">
              <Activity className="w-4 h-4 text-teal-500 animate-pulse" />
              <span className="truncate font-medium">{t(language, 'tagline')}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Language switcher */}
            <div className="flex items-center gap-1 px-2 py-1 rounded-xl border border-cyan-500/20 bg-slate-100/80 dark:bg-white/5 text-xs">
              <Globe className="w-3.5 h-3.5 text-teal-500" />
              <select
                aria-label="Select Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as Language)}
                className="bg-transparent outline-none font-medium cursor-pointer"
              >
                <option value="en" className="text-slate-900">EN</option>
                <option value="hi" className="text-slate-900">हिं</option>
                <option value="mr" className="text-slate-900">मरा</option>
              </select>
            </div>

            {/* Dark/Light toggle */}
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle color theme"
              className="p-2 rounded-xl border border-cyan-500/20 bg-slate-100/80 dark:bg-white/5 hover:bg-cyan-500/15 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>

            {/* Notification Centre */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative p-2 rounded-xl border border-cyan-500/20 bg-slate-100/80 dark:bg-white/5 hover:bg-cyan-500/15 transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl glass-card bg-white dark:bg-[#081d34] shadow-2xl border border-cyan-500/25 overflow-hidden z-50">
                  <div className="px-4 py-3 flex items-center justify-between border-b border-cyan-500/15">
                    <span className="font-semibold text-sm">{t(language, 'notifications')}</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-xs text-teal-600 dark:text-cyan-300 hover:underline"
                      >
                        {t(language, 'markAllRead')}
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-cyan-500/10">
                    {!user ? (
                      <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
                        Sign in to receive personalized complaint updates and ward alerts.
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
                        {t(language, 'noNotifications')}
                      </div>
                    ) : (
                      notifications.slice(0, 12).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.isRead) markNotificationRead(n.id);
                            if (n.relatedComplaintId) {
                              setNotifOpen(false);
                              navigate(`/track?id=${encodeURIComponent(n.relatedComplaintId)}`);
                            }
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-cyan-500/10 transition-colors ${
                            !n.isRead ? 'bg-cyan-500/5' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold">{n.title}</span>
                            {!n.isRead && <span className="w-2 h-2 rounded-full bg-cyan-400 mt-1 shrink-0" />}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5 line-clamp-2">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Demo Mode Transparency Strip */}
        <div className="px-4 sm:px-6 py-1.5 bg-amber-500/10 border-b border-amber-500/20 text-[11px] text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
          <span>{t(language, 'demoBanner')}</span>
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
