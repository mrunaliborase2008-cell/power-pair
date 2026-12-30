import React, { useEffect, useState } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Download, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiFetch, getToken } from '../api';
import { CategoryBadge, DemoBadge, PriorityBadge, StatusBadge } from '../components/Badges';
import { useApp } from '../context/AppContext';
import { LOCALITIES, type Complaint, type ComplaintStatus } from '../types';

export function AdminPage() {
  const { user, realtimeTick } = useApp();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [alertTitle, setAlertTitle] = useState('');
  const [alertMsg, setAlertMsg] = useState('');
  const [alertLocality, setAlertLocality] = useState<string>(LOCALITIES[0].name);
  const [alertSeverity, setAlertSeverity] = useState<'info' | 'warning' | 'critical'>('warning');
  const [alertType, setAlertType] = useState<
    'supply_interruption' | 'scheduled_maintenance' | 'shortage_alert' | 'pipeline_repair' | 'quality_advisory'
  >('scheduled_maintenance');
  const [notice, setNotice] = useState('');

  const load = async () => {
    const cData = await apiFetch<{ complaints: Complaint[] }>('/complaints?limit=100');
    setComplaints(cData.complaints);
  };

  useEffect(() => {
    if (user?.role === 'admin') load();
  }, [user?.role, realtimeTick]);

  if (user?.role !== 'admin') {
    return (
      <div className="max-w-lg mx-auto glass-card rounded-2xl p-8 text-center space-y-3">
        <ShieldCheck className="w-12 h-12 text-amber-500 mx-auto" />
        <h1 className="font-display text-xl font-bold">Administrator Access Required</h1>
        <p className="text-sm text-slate-500 dark:text-slate-300">
          Only authorized municipal administrators can access the Admin Control Panel.
        </p>
      </div>
    );
  }

  const handleStatusChange = async (id: string, status: ComplaintStatus) => {
    await apiFetch(`/complaints/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    setNotice(`Updated ${id} to ${status.replace(/_/g, ' ')}`);
    load();
  };

  const handlePublishAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/alerts', {
      method: 'POST',
      body: JSON.stringify({
        title: alertTitle,
        message: alertMsg,
        locality: alertLocality,
        severity: alertSeverity,
        alertType,
        isVerified: true,
        verificationSource: 'Municipal Control Desk',
      }),
    });
    setAlertTitle('');
    setAlertMsg('');
    setNotice('Water alert published and ward notifications sent!');
  };

  const handleDownloadCsv = async (type: string) => {
    const token = getToken();
    const res = await fetch(`/api/analytics/export/csv?type=${type}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aquapulse-${type}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('AquaPulse — Municipal Water Complaints Report', 14, 18);
    autoTable(doc, {
      startY: 25,
      head: [['ID', 'Title', 'Category', 'Priority', 'Status', 'Locality']],
      body: complaints.slice(0, 40).map((c) => [c.id, c.title.slice(0, 35), c.category, c.priority, c.status, c.locality]),
    });
    doc.save('aquapulse-complaints-report.pdf');
  };

  const handleResetDemo = async () => {
    await apiFetch('/admin/reset-demo', { method: 'POST' });
    setNotice('Sample demonstration dataset restored.');
    load();
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">Admin Control Panel</h1>
          <p className="text-sm text-slate-500 dark:text-slate-300 mt-1">
            Manage complaints, update statuses, publish verified water alerts, and export reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleDownloadCsv('complaints')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-card text-xs font-semibold hover:bg-cyan-500/10"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl glass-card text-xs font-semibold hover:bg-cyan-500/10"
          >
            <Download className="w-3.5 h-3.5" /> Export PDF
          </button>
          <button
            type="button"
            onClick={handleResetDemo}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reset Demo Data
          </button>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Publish Alert */}
      <form onSubmit={handlePublishAlert} className="glass-card rounded-2xl p-6 space-y-4">
        <h2 className="font-display font-bold text-lg">Publish Locality Water Alert</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            minLength={5}
            value={alertTitle}
            onChange={(e) => setAlertTitle(e.target.value)}
            placeholder="Alert title..."
            className="px-3.5 py-2 rounded-xl bg-white/70 dark:bg-white/5 border border-cyan-500/20 text-sm"
          />
          <select
            value={alertLocality}
            onChange={(e) => setAlertLocality(e.target.value)}
            className="px-3.5 py-2 rounded-xl bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-sm"
          >
            <option value="All Wards">All Wards</option>
            {LOCALITIES.map((l) => (
              <option key={l.name} value={l.name}>
                {l.name}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={alertType}
              onChange={(e) => setAlertType(e.target.value as any)}
              className="px-2.5 py-2 rounded-xl bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-xs"
            >
              <option value="scheduled_maintenance">Maintenance</option>
              <option value="supply_interruption">Supply Cut</option>
              <option value="shortage_alert">Shortage</option>
              <option value="pipeline_repair">Pipeline Repair</option>
              <option value="quality_advisory">Quality Advisory</option>
            </select>
            <select
              value={alertSeverity}
              onChange={(e) => setAlertSeverity(e.target.value as any)}
              className="px-2.5 py-2 rounded-xl bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-xs"
            >
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </select>
          </div>
        </div>
        <textarea
          required
          minLength={10}
          rows={2}
          value={alertMsg}
          onChange={(e) => setAlertMsg(e.target.value)}
          placeholder="Detailed advisory message for residents..."
          className="w-full px-3.5 py-2 rounded-xl bg-white/70 dark:bg-white/5 border border-cyan-500/20 text-sm"
        />
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 text-[#04101f] font-bold text-sm"
        >
          Publish Alert
        </button>
      </form>

      {/* Complaints Management Table */}
      <div className="glass-card rounded-2xl p-5 overflow-x-auto">
        <h2 className="font-display font-bold text-lg mb-4">All Complaints ({complaints.length})</h2>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-cyan-500/15 text-slate-500">
              <th className="py-2 pr-3">ID</th>
              <th className="py-2 pr-3">Issue</th>
              <th className="py-2 pr-3">Locality</th>
              <th className="py-2 pr-3">Priority</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2">Update Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-cyan-500/10">
            {complaints.map((c) => (
              <tr key={c.id}>
                <td className="py-3 pr-3 font-mono font-bold text-teal-600 dark:text-cyan-300 whitespace-nowrap">
                  {c.id}
                </td>
                <td className="py-3 pr-3">
                  <div className="font-semibold">{c.title}</div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <CategoryBadge category={c.category} />
                    {c.isDemo && <DemoBadge />}
                  </div>
                </td>
                <td className="py-3 pr-3 whitespace-nowrap">{c.locality}</td>
                <td className="py-3 pr-3">
                  <PriorityBadge priority={c.priority} />
                </td>
                <td className="py-3 pr-3">
                  <StatusBadge status={c.status} />
                </td>
                <td className="py-3">
                  <select
                    value={c.status}
                    onChange={(e) => handleStatusChange(c.id, e.target.value as ComplaintStatus)}
                    className="px-2.5 py-1.5 rounded-lg bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-xs"
                  >
                    <option value="submitted">Submitted</option>
                    <option value="under_review">Under Review</option>
                    <option value="assigned">Assigned</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
