import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Sparkles } from 'lucide-react';
import { apiFetch } from '../api';
import { useApp } from '../context/AppContext';

const COLORS = ['#06b6d4', '#14b8a6', '#f97316', '#ef4444', '#8b5cf6', '#eab308', '#64748b'];

export function AnalyticsPage() {
  const { realtimeTick } = useApp();
  const [data, setData] = useState<any>(null);
  const [aiSummary, setAiSummary] = useState<any>(null);

  useEffect(() => {
    apiFetch('/analytics/summary').then(setData);
    apiFetch('/ai/monthly-summary').then(setAiSummary);
  }, [realtimeTick]);

  if (!data) {
    return <div className="p-8 text-sm text-slate-500">Loading analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">Advanced Water Analytics</h1>
        <p className="text-sm text-slate-500 dark:text-slate-300 mt-1">
          Live breakdown by category, ward, monthly trends, resolution performance, and AI executive summary.
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-5">
          <div className="text-xs text-slate-500">Resolution Rate</div>
          <div className="font-display text-3xl font-extrabold text-emerald-500 mt-1">
            {data.overview.resolutionRate}%
          </div>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <div className="text-xs text-slate-500">Avg Resolution Time</div>
          <div className="font-display text-3xl font-extrabold text-cyan-500 mt-1">
            {data.overview.avgResolutionHours}h
          </div>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <div className="text-xs text-slate-500">Critical Open</div>
          <div className="font-display text-3xl font-extrabold text-red-500 mt-1">
            {data.overview.criticalOpen}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-5">
          <div className="text-xs text-slate-500">Community Confirmations</div>
          <div className="font-display text-3xl font-extrabold text-teal-500 mt-1">
            {data.overview.communityConfirmations}
          </div>
        </div>
      </div>

      {/* AI Monthly Summary */}
      {aiSummary && (
        <div className="glass-card rounded-2xl p-6 space-y-3 border border-cyan-500/30">
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-teal-600 dark:text-cyan-300">
            <Sparkles className="w-4 h-4" /> AI Monthly Executive Summary ({aiSummary.aiMode})
          </div>
          <p className="text-sm leading-relaxed">{aiSummary.summary}</p>
          <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
            {aiSummary.recommendations?.map((r: string, i: number) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-5">
          <h3 className="font-display font-bold text-base mb-4">Complaints by Category</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.byCategory} dataKey="count" nameKey="category" cx="50%" cy="50%" outerRadius={90} label>
                  {data.byCategory.map((_: any, idx: number) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <h3 className="font-display font-bold text-base mb-4">Monthly Complaint Trends</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.monthlyTrends}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="total" stroke="#06b6d4" strokeWidth={2} name="Total" />
                <Line type="monotone" dataKey="resolved" stroke="#10b981" strokeWidth={2} name="Resolved" />
                <Line type="monotone" dataKey="pending" stroke="#f59e0b" strokeWidth={2} name="Pending" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-2 glass-card rounded-2xl p-5">
          <h3 className="font-display font-bold text-base mb-4">Complaints by Locality / Ward</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byLocality}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="locality" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="resolved" stackId="a" fill="#10b981" name="Resolved" />
                <Bar dataKey="pending" stackId="a" fill="#f59e0b" name="Pending" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
