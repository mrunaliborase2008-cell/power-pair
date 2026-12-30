import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, MapPin, ThumbsUp, Users } from 'lucide-react';
import { apiFetch } from '../api';
import { CategoryBadge, DemoBadge, StatusBadge } from '../components/Badges';
import { useApp } from '../context/AppContext';
import type { Campaign, Complaint } from '../types';

export function CommunityPage() {
  const { user, realtimeTick } = useApp();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);

  const load = async () => {
    const [cData, cmpData] = await Promise.all([
      apiFetch<{ complaints: Complaint[] }>('/complaints?limit=24'),
      apiFetch<{ campaigns: Campaign[] }>('/community/campaigns'),
    ]);
    setComplaints(cData.complaints);
    setCampaigns(cmpData.campaigns);
  };

  useEffect(() => {
    load();
  }, [realtimeTick]);

  const handleSupport = async (id: string) => {
    if (!user) return;
    await apiFetch(`/complaints/${encodeURIComponent(id)}/support`, { method: 'POST' });
    load();
  };

  const handleJoin = async (id: string) => {
    if (!user) return;
    await apiFetch(`/community/campaigns/${encodeURIComponent(id)}/join`, { method: 'POST' });
    load();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">Community Participation</h1>
        <p className="text-sm text-slate-500 dark:text-slate-300 mt-1">
          Confirm nearby water reports to prevent duplicate submissions and join local conservation drives.
        </p>
      </div>

      {/* Campaigns */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold flex items-center gap-2">
          <Users className="w-5 h-5 text-teal-500" /> Active Conservation Campaigns
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {campaigns.map((cmp) => (
            <div key={cmp.id} className="glass-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-teal-600 dark:text-cyan-300">{cmp.locality}</span>
                  {cmp.isDemo && <DemoBadge />}
                </div>
                <h3 className="font-display font-bold text-base">{cmp.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">{cmp.description}</p>
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                  Goal: {cmp.impactGoal}
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <span>{cmp.participantsCount} joined</span>
                  <span>Target: {cmp.targetParticipants}</span>
                </div>
                <button
                  type="button"
                  disabled={!user}
                  onClick={() => handleJoin(cmp.id)}
                  className={`w-full py-2 rounded-xl text-xs font-bold transition-colors ${
                    cmp.hasJoined
                      ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-gradient-to-r from-cyan-500 to-teal-500 text-[#04101f]'
                  } disabled:opacity-50`}
                >
                  {user ? (cmp.hasJoined ? 'Joined ✓ (Leave)' : 'Join Campaign') : 'Sign in to Join'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Public Reports */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold">Public Water Reports</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {complaints.map((c) => (
            <div key={c.id} className="glass-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <Link
                    to={`/track?id=${encodeURIComponent(c.id)}`}
                    className="font-mono text-xs font-bold text-teal-600 dark:text-cyan-300 hover:underline"
                  >
                    {c.id}
                  </Link>
                  <CategoryBadge category={c.category} />
                  {c.isDemo && <DemoBadge />}
                </div>
                <StatusBadge status={c.status} />
              </div>
              <div className="font-semibold text-sm">{c.title}</div>
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{c.description}</p>
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> {c.locality}
                </span>
                <button
                  type="button"
                  disabled={!user}
                  onClick={() => handleSupport(c.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    c.hasSupported
                      ? 'bg-teal-500/20 border-teal-500/40 text-teal-700 dark:text-cyan-300'
                      : 'border-cyan-500/20 hover:bg-cyan-500/10'
                  } disabled:opacity-50`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" /> Confirm ({c.supportsCount})
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
