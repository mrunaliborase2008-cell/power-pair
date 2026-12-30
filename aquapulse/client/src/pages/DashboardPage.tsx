import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, FilePlus2, MapPin, ThumbsUp, TrendingUp } from 'lucide-react';
import { apiFetch } from '../api';
import { CategoryBadge, DemoBadge, PriorityBadge, StatusBadge } from '../components/Badges';
import { useApp } from '../context/AppContext';
import type { Complaint, WaterAlert } from '../types';

export function DashboardPage() {
  const { user, realtimeTick } = useApp();
  const [summary, setSummary] = useState<any>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [alerts, setAlerts] = useState<WaterAlert[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [sumData, compData, alertData] = await Promise.all([
          apiFetch('/analytics/summary'),
          apiFetch<{ complaints: Complaint[] }>('/complaints?limit=8'),
          apiFetch<{ alerts: WaterAlert[] }>('/alerts'),
        ]);
        if (!active) return;
        setSummary(sumData.overview);
        setComplaints(compData.complaints);
        setAlerts(alertData.alerts.slice(0, 4));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [realtimeTick]);

  const nearby = user
    ? complaints.filter((c) => c.locality === user.locality).slice(0, 4)
    : complaints.slice(0, 4);

  const stats = [
    {
      label: 'Total Complaints',
      value: summary?.totalComplaints ?? '—',
      icon: TrendingUp,
      color: 'text-cyan-500',
    },
    {
      label: 'Pending',
      value: summary?.pendingComplaints ?? '—',
      icon: Clock,
      color: 'text-amber-500',
    },
    {
      label: 'Resolved',
      value: summary?.resolvedComplaints ?? '—',
      icon: CheckCircle2,
      color: 'text-emerald-500',
    },
    {
      label: 'Active Water Alerts',
      value: summary?.activeAlerts ?? '—',
      icon: AlertTriangle,
      color: 'text-red-500',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">
            {user ? `Welcome, ${user.name}` : 'Citizen Water Dashboard'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-300 mt-0.5">
            {user ? `Monitoring ${user.locality} & citywide water updates` : 'Live water reports, alerts & community stats'}
          </p>
        </div>
        <Link
          to="/submit"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 text-[#04101f] font-bold text-sm hover:opacity-95 shadow-md"
        >
          <FilePlus2 className="w-4 h-4" /> Submit Complaint
        </Link>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="glass-card rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-300">{s.label}</span>
                <Icon className={`w-5 h-5 ${s.color}`} />
              </div>
              <div className="font-display text-3xl font-extrabold mt-2">{loading ? '...' : s.value}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Nearby / Latest Community Reports */}
        <div className="lg:col-span-2 glass-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg">
              {user ? `Nearby Issues (${user.locality})` : 'Latest Community Reports'}
            </h2>
            <Link to="/map" className="text-xs font-semibold text-teal-600 dark:text-cyan-300 hover:underline">
              View on Map →
            </Link>
          </div>
          <div className="space-y-3">
            {nearby.map((c) => (
              <Link
                key={c.id}
                to={`/track?id=${encodeURIComponent(c.id)}`}
                className="block p-4 rounded-xl bg-white/60 dark:bg-white/5 border border-cyan-500/15 hover:border-cyan-400/50 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold text-teal-600 dark:text-cyan-300">{c.id}</span>
                    <CategoryBadge category={c.category} />
                    <PriorityBadge priority={c.priority} />
                    {c.isDemo && <DemoBadge />}
                  </div>
                  <StatusBadge status={c.status} />
                </div>
                <div className="font-semibold text-sm mt-2">{c.title}</div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mt-2">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" /> {c.locality}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <ThumbsUp className="w-3.5 h-3.5" /> {c.supportsCount} confirmations
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Active Water Alerts */}
        <div className="glass-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg">Active Water Alerts</h2>
            <Link to="/alerts" className="text-xs font-semibold text-teal-600 dark:text-cyan-300 hover:underline">
              All Alerts →
            </Link>
          </div>
          <div className="space-y-3">
            {alerts.map((a) => (
              <div
                key={a.id}
                className={`p-3.5 rounded-xl border ${
                  a.severity === 'critical'
                    ? 'bg-red-500/10 border-red-500/30'
                    : a.severity === 'warning'
                    ? 'bg-amber-500/10 border-amber-500/30'
                    : 'bg-cyan-500/10 border-cyan-500/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase">{a.locality}</span>
                  {a.isDemo && <DemoBadge />}
                </div>
                <div className="font-semibold text-sm mt-1">{a.title}</div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">{a.message}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
