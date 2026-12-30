import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BellRing,
  Bot,
  CheckCircle2,
  Droplets,
  MapPin,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export function LandingPage() {
  const { user, loginDemo } = useApp();
  const navigate = useNavigate();

  const handleDemo = async (role: 'citizen' | 'admin') => {
    await loginDemo(role);
    navigate(role === 'admin' ? '/admin' : '/dashboard');
  };

  return (
    <div className="space-y-12">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#061d36] via-[#0a2c4e] to-[#0b4f5c] text-white p-8 sm:p-12 shadow-2xl border border-cyan-400/20">
        <div className="max-w-3xl space-y-6 relative z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-cyan-400/15 border border-cyan-300/30 text-cyan-200 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            AI-Powered Smart Water Management &amp; Neighbourhood Alert Platform
          </div>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
            AQUAPULSE
            <span className="block text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-teal-300 mt-1">
              Every Drop Matters. Every Voice Counts.
            </span>
          </h1>
          <p className="text-slate-200 text-base sm:text-lg leading-relaxed max-w-2xl">
            Report water leakages, pipeline damage, shortages, or suspected quality issues in seconds. Track live
            municipal resolution, explore ward-level water maps, and chat with AquaBot AI.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/submit"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-teal-400 text-[#04101f] font-bold text-sm hover:opacity-95 transition-opacity shadow-lg shadow-cyan-500/25"
            >
              Report Water Issue <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/track"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-sm transition-colors"
            >
              Track Complaint ID
            </Link>
            {!user && (
              <>
                <button
                  type="button"
                  onClick={() => handleDemo('citizen')}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-teal-500/20 hover:bg-teal-500/30 border border-teal-300/30 text-teal-200 font-semibold text-sm transition-colors"
                >
                  Try Citizen Demo
                </button>
                <button
                  type="button"
                  onClick={() => handleDemo('admin')}
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/30 text-amber-200 font-semibold text-sm transition-colors"
                >
                  Try Admin Demo
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {[
          {
            icon: Droplets,
            title: 'Smart Complaint Triage',
            desc: 'Submit geotagged water reports with photo evidence, automatic duplicate detection, and AI department routing.',
            to: '/submit',
          },
          {
            icon: MapPin,
            title: 'Interactive Live Water Map',
            desc: 'Explore color-coded Leaflet + OpenStreetMap markers for leaks, shortages, contamination reports, and facilities.',
            to: '/map',
          },
          {
            icon: Activity,
            title: '5-Stage Live Tracking & QR',
            desc: 'Follow every complaint from Submitted to Resolved with timestamped history logs and scannable QR codes.',
            to: '/track',
          },
          {
            icon: BellRing,
            title: 'Locality Water Alerts',
            desc: 'Receive ward-specific notices for scheduled maintenance, tanker dispatch, and verified water quality advisories.',
            to: '/alerts',
          },
          {
            icon: Bot,
            title: 'AquaBot AI Assistant',
            desc: '24/7 multilingual assistant for reporting help, shortage preparedness, conservation tips, and advisory guidance.',
            to: '/aquabot',
          },
          {
            icon: TrendingUp,
            title: 'Analytics & CSV/PDF Reports',
            desc: 'Interactive Recharts dashboards, hotspot detection, AI monthly summaries, and one-click CSV/PDF exports.',
            to: '/analytics',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.title}
              to={card.to}
              className="glass-card rounded-2xl p-6 hover:-translate-y-1 transition-all group"
            >
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-500/20 to-teal-500/20 border border-cyan-500/30 flex items-center justify-center mb-4">
                <Icon className="w-5 h-5 text-teal-600 dark:text-cyan-300" />
              </div>
              <h3 className="font-display font-bold text-lg mb-2 group-hover:text-teal-600 dark:group-hover:text-cyan-300 transition-colors">
                {card.title}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{card.desc}</p>
            </Link>
          );
        })}
      </section>

      {/* Trust & Security Strip */}
      <section className="glass-card rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-teal-500 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-semibold text-sm">Privacy-First &amp; Lab-Verified Safety Standard</h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Personal addresses and phone numbers are never exposed publicly. AquaPulse AI never declares water safe or
              contaminated without certified municipal laboratory testing.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-300 shrink-0">
          <CheckCircle2 className="w-4 h-4" /> RBAC &amp; Rate-Limited API
        </div>
      </section>
    </div>
  );
}
