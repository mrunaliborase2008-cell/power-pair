import React, { useEffect, useState } from 'react';
import { CloudRain, Droplets, Heart, Leaf } from 'lucide-react';
import { apiFetch } from '../api';
import { DemoBadge } from '../components/Badges';
import { useApp } from '../context/AppContext';
import type { CommunityTip } from '../types';

export function ConservationPage() {
  const { user } = useApp();
  const [tips, setTips] = useState<CommunityTip[]>([]);
  const [roofArea, setRoofArea] = useState(100);
  const [rainfallMm, setRainfallMm] = useState(750);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<CommunityTip['category']>('household');

  const loadTips = () => {
    apiFetch<{ tips: CommunityTip[] }>('/community/tips').then((d) => setTips(d.tips));
  };

  useEffect(() => {
    loadTips();
  }, []);

  const estimatedLiters = Math.round(roofArea * rainfallMm * 0.8);

  const handleLike = async (id: string) => {
    if (!user) return;
    await apiFetch(`/community/tips/${encodeURIComponent(id)}/like`, { method: 'POST' });
    loadTips();
  };

  const handlePostTip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    await apiFetch('/community/tips', {
      method: 'POST',
      body: JSON.stringify({ title, content, category }),
    });
    setTitle('');
    setContent('');
    loadTips();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2">
          <Leaf className="w-7 h-7 text-emerald-500" /> Water Conservation Hub
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-300 mt-1">
          Daily water-saving practices, rainwater harvesting estimator, and verified citizen tips.
        </p>
      </div>

      {/* Rainwater Harvesting Calculator */}
      <section className="glass-card rounded-2xl p-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase text-cyan-600 dark:text-cyan-300">
            <CloudRain className="w-4 h-4" /> Rainwater Harvesting Estimator
          </div>
          <h2 className="font-display text-xl font-bold">Calculate Your Rooftop Potential</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Roof Area (sq. meters)</label>
              <input
                type="number"
                min={10}
                max={10000}
                value={roofArea}
                onChange={(e) => setRoofArea(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded-xl bg-white/70 dark:bg-white/5 border border-cyan-500/20 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Annual Rainfall (mm)</label>
              <input
                type="number"
                min={50}
                max={5000}
                value={rainfallMm}
                onChange={(e) => setRainfallMm(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded-xl bg-white/70 dark:bg-white/5 border border-cyan-500/20 text-sm"
              />
            </div>
          </div>
        </div>
        <div className="p-6 rounded-2xl bg-gradient-to-br from-cyan-500/15 to-teal-500/15 border border-cyan-500/30 text-center">
          <Droplets className="w-8 h-8 text-teal-500 mx-auto mb-2" />
          <div className="text-xs text-slate-500 dark:text-slate-300">Estimated Harvestable Water / Year</div>
          <div className="font-display text-3xl font-extrabold text-teal-600 dark:text-cyan-300 mt-1">
            {estimatedLiters.toLocaleString()} Liters
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Assumes 0.80 runoff collection coefficient</div>
        </div>
      </section>

      {/* Tips Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {tips.map((tip) => (
          <div key={tip.id} className="glass-card rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase text-teal-600 dark:text-cyan-300">
                {tip.category.replace(/_/g, ' ')}
              </span>
              <div className="flex items-center gap-2">
                {tip.estimatedSavings && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-semibold">
                    {tip.estimatedSavings}
                  </span>
                )}
                {tip.isDemo && <DemoBadge />}
              </div>
            </div>
            <h3 className="font-display font-bold text-base">{tip.title}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{tip.content}</p>
            <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
              <span>By {tip.authorName}</span>
              <button
                type="button"
                disabled={!user}
                onClick={() => handleLike(tip.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-cyan-500/10 disabled:opacity-50"
              >
                <Heart className={`w-3.5 h-3.5 ${tip.hasLiked ? 'fill-red-500 text-red-500' : ''}`} /> {tip.likesCount}
              </button>
            </div>
          </div>
        ))}
      </section>

      {/* Share a tip */}
      {user && (
        <form onSubmit={handlePostTip} className="glass-card rounded-2xl p-6 space-y-4">
          <h3 className="font-display font-bold text-lg">Share a Water-Saving Tip</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              minLength={5}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tip title..."
              className="px-3.5 py-2.5 rounded-xl bg-white/70 dark:bg-white/5 border border-cyan-500/20 text-sm"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CommunityTip['category'])}
              className="px-3.5 py-2.5 rounded-xl bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-sm"
            >
              <option value="household">Household</option>
              <option value="rainwater">Rainwater Harvesting</option>
              <option value="leak_prevention">Leak Prevention</option>
              <option value="garden">Garden</option>
              <option value="awareness">Awareness</option>
            </select>
          </div>
          <textarea
            required
            minLength={15}
            rows={2}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Describe your practical water-saving method..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/70 dark:bg-white/5 border border-cyan-500/20 text-sm"
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 text-[#04101f] font-bold text-sm"
          >
            Publish Tip
          </button>
        </form>
      )}
    </div>
  );
}
