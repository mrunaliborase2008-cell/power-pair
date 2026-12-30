import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '../api';
import { DemoBadge } from '../components/Badges';
import { useApp } from '../context/AppContext';
import { LOCALITIES, type WaterAlert } from '../types';

export function AlertsPage() {
  const { realtimeTick } = useApp();
  const [alerts, setAlerts] = useState<WaterAlert[]>([]);
  const [locality, setLocality] = useState('all');
  const [severity, setSeverity] = useState('all');

  useEffect(() => {
    const params = new URLSearchParams();
    if (locality !== 'all') params.set('locality', locality);
    if (severity !== 'all') params.set('severity', severity);
    apiFetch<{ alerts: WaterAlert[] }>(`/alerts?${params.toString()}`).then((d) => setAlerts(d.alerts));
  }, [locality, severity, realtimeTick]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">Smart Water Alert System</h1>
          <p className="text-sm text-slate-500 dark:text-slate-300 mt-1">
            Official supply interruptions, scheduled maintenance, tanker dispatches, and verified quality advisories.
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={locality}
            onChange={(e) => setLocality(e.target.value)}
            className="px-3 py-2 rounded-xl glass-card text-xs font-medium"
          >
            <option value="all">All Wards</option>
            {LOCALITIES.map((l) => (
              <option key={l.name} value={l.name}>
                {l.name}
              </option>
            ))}
          </select>
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="px-3 py-2 rounded-xl glass-card text-xs font-medium"
          >
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Info</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {alerts.map((a) => (
          <div
            key={a.id}
            className={`glass-card rounded-2xl p-5 space-y-3 border-l-4 ${
              a.severity === 'critical'
                ? 'border-l-red-500'
                : a.severity === 'warning'
                ? 'border-l-amber-500'
                : 'border-l-cyan-500'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-teal-500" />
                <span className="text-xs font-bold uppercase">{a.locality}</span>
              </div>
              <div className="flex items-center gap-2">
                {a.isVerified && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                    <CheckCircle2 className="w-3 h-3" /> Verified
                  </span>
                )}
                {a.isDemo && <DemoBadge />}
              </div>
            </div>
            <h3 className="font-display font-bold text-lg">{a.title}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{a.message}</p>
            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
              <span>{a.verificationSource || `Published by ${a.publishedByName}`}</span>
              <span>{new Date(a.createdAt).toLocaleString()}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
