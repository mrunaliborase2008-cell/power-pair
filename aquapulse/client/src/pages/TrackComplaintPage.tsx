import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { CheckCircle2, Clock, MapPin, Search, Shield } from 'lucide-react';
import { apiFetch } from '../api';
import { CategoryBadge, DemoBadge, PriorityBadge, StatusBadge } from '../components/Badges';
import { useApp } from '../context/AppContext';
import { STATUS_STEPS, type Complaint, type StatusHistoryItem } from '../types';

export function TrackComplaintPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { realtimeTick } = useApp();
  const [queryId, setQueryId] = useState(searchParams.get('id') || 'AQP-2026-101A1F');
  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [history, setHistory] = useState<StatusHistoryItem[]>([]);
  const [qrUrl, setQrUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchComplaint = async (idToFetch: string) => {
    const clean = idToFetch.trim();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{ complaint: Complaint; history: StatusHistoryItem[] }>(
        `/complaints/${encodeURIComponent(clean)}`
      );
      setComplaint(data.complaint);
      setHistory(data.history);
      const qr = await QRCode.toDataURL(`${window.location.origin}/track?id=${encodeURIComponent(data.complaint.id)}`, {
        width: 120,
        margin: 1,
      });
      setQrUrl(qr);
    } catch (err: any) {
      setComplaint(null);
      setHistory([]);
      setError(err.message || 'Complaint not found.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const paramId = searchParams.get('id');
    if (paramId) {
      setQueryId(paramId);
      fetchComplaint(paramId);
    } else {
      fetchComplaint(queryId);
    }
  }, [searchParams, realtimeTick]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchParams({ id: queryId.trim() });
  };

  const currentIdx = complaint ? STATUS_STEPS.findIndex((s) => s.key === complaint.status) : -1;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">Live Complaint Tracking</h1>
        <p className="text-sm text-slate-500 dark:text-slate-300 mt-1">
          Enter your unique AquaPulse Complaint ID to view real-time status and municipal action history.
        </p>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
          <input
            type="text"
            value={queryId}
            onChange={(e) => setQueryId(e.target.value)}
            placeholder="Enter Complaint ID (e.g., AQP-2026-101A1F)"
            className="w-full pl-10 pr-4 py-3 rounded-xl glass-card text-sm font-mono outline-none focus:border-cyan-400"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 text-[#04101f] font-bold text-sm"
        >
          {loading ? 'Searching...' : 'Track'}
        </button>
      </form>

      {error && (
        <div className="p-4 rounded-2xl bg-red-500/15 border border-red-500/30 text-sm text-red-600 dark:text-red-300">
          {error}
        </div>
      )}

      {complaint && (
        <div className="space-y-6">
          <div className="glass-card rounded-2xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-teal-600 dark:text-cyan-300">{complaint.id}</span>
                  <CategoryBadge category={complaint.category} />
                  <PriorityBadge priority={complaint.priority} />
                  <StatusBadge status={complaint.status} />
                  {complaint.isDemo && <DemoBadge />}
                </div>
                <h2 className="font-display text-xl font-bold">{complaint.title}</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">{complaint.description}</p>
              </div>
              {qrUrl && (
                <img src={qrUrl} alt="QR Code" className="rounded-xl border border-cyan-500/20 shrink-0 w-24 h-24" />
              )}
            </div>

            {/* 5-Stage Progress Stepper */}
            <div className="pt-2">
              <div className="grid grid-cols-5 gap-2">
                {STATUS_STEPS.map((step, idx) => {
                  const done = idx <= currentIdx;
                  return (
                    <div key={step.key} className="text-center space-y-1.5">
                      <div
                        className={`h-2 rounded-full transition-colors ${
                          done ? 'bg-gradient-to-r from-cyan-400 to-teal-500' : 'bg-slate-200 dark:bg-white/10'
                        }`}
                      />
                      <div
                        className={`text-[11px] font-semibold ${
                          done ? 'text-teal-600 dark:text-cyan-300' : 'text-slate-400'
                        }`}
                      >
                        {step.label}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="p-3 rounded-xl bg-white/50 dark:bg-white/5">
                <div className="text-slate-500">Location</div>
                <div className="font-semibold mt-0.5 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-teal-500" /> {complaint.locality}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white/50 dark:bg-white/5">
                <div className="text-slate-500">Assigned Department</div>
                <div className="font-semibold mt-0.5 flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5 text-cyan-500" /> {complaint.assignedDepartment || 'Pending Assignment'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white/50 dark:bg-white/5">
                <div className="text-slate-500">Submitted On</div>
                <div className="font-semibold mt-0.5 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" /> {new Date(complaint.createdAt).toLocaleString()}
                </div>
              </div>
            </div>

            {complaint.imageUrl && (
              <div>
                <div className="text-xs font-semibold mb-1.5">Uploaded Evidence</div>
                <img
                  src={complaint.imageUrl}
                  alt="Complaint evidence"
                  className="max-h-64 rounded-xl border border-cyan-500/20 object-cover"
                />
              </div>
            )}
          </div>

          {/* Status History */}
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <h3 className="font-display font-bold text-lg">Status History</h3>
            <div className="space-y-3">
              {history.map((h) => (
                <div key={h.id} className="flex items-start gap-3 p-3 rounded-xl bg-white/50 dark:bg-white/5">
                  <CheckCircle2 className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase text-teal-600 dark:text-cyan-300">
                        {h.status.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[11px] text-slate-400">{new Date(h.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-xs mt-1">{h.note}</p>
                    <div className="text-[11px] text-slate-500 mt-0.5">Updated by {h.changedByName}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
