import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Shield } from 'lucide-react';
import { apiFetch } from '../api';
import { useApp } from '../context/AppContext';
import { LOCALITIES, type Language, type User } from '../types';

export function ProfilePage() {
  const { user, refreshUser, setLanguage } = useApp();
  const [name, setName] = useState(user?.name || '');
  const [locality, setLocality] = useState(user?.locality || LOCALITIES[0].name);
  const [phone, setPhone] = useState(user?.phone || '');
  const [lang, setLang] = useState<Language>(user?.language || 'en');
  const [notifyAlerts, setNotifyAlerts] = useState(user?.notifyLocalityAlerts ?? true);
  const [privacyAnon, setPrivacyAnon] = useState(user?.privacyAnonymousPublic ?? false);
  const [saved, setSaved] = useState(false);

  if (!user) {
    return (
      <div className="max-w-md mx-auto glass-card rounded-2xl p-8 text-center space-y-4">
        <h1 className="font-display text-xl font-bold">Profile &amp; Settings</h1>
        <p className="text-sm text-slate-500">Please sign in to manage your profile and privacy preferences.</p>
        <Link
          to="/auth"
          className="inline-block px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 text-[#04101f] font-bold text-sm"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch<{ user: User }>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({
        name,
        locality,
        phone,
        language: lang,
        notifyLocalityAlerts: notifyAlerts,
        privacyAnonymousPublic: privacyAnon,
      }),
    });
    setLanguage(lang);
    await refreshUser();
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">Profile &amp; Privacy Settings</h1>
        <p className="text-sm text-slate-500 dark:text-slate-300 mt-1">
          Manage your ward preferences, language, notifications, and public anonymity controls.
        </p>
      </div>

      <form onSubmit={handleSave} className="glass-card rounded-2xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/70 dark:bg-white/5 border border-cyan-500/20 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Email (Read-only)</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-200/50 dark:bg-white/5 border border-cyan-500/10 text-sm opacity-75"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Primary Ward / Locality</label>
            <select
              value={locality}
              onChange={(e) => setLocality(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-sm"
            >
              {LOCALITIES.map((l) => (
                <option key={l.name} value={l.name}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Preferred Language</label>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as Language)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-sm"
            >
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="mr">Marathi (मराठी)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Phone (Private, never shown publicly)</label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/70 dark:bg-white/5 border border-cyan-500/20 text-sm"
          />
        </div>

        <div className="pt-2 space-y-2.5 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={notifyAlerts}
              onChange={(e) => setNotifyAlerts(e.target.checked)}
            />
            Receive locality-based water alerts &amp; advisories
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={privacyAnon}
              onChange={(e) => setPrivacyAnon(e.target.checked)}
            />
            <span className="inline-flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-teal-500" /> Mask my name on public community feeds by default
            </span>
          </label>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 text-[#04101f] font-bold text-sm"
          >
            Save Preferences
          </button>
          {saved && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-500">
              <CheckCircle2 className="w-4 h-4" /> Saved!
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
