import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import QRCode from 'qrcode';
import { AlertCircle, CheckCircle2, Crosshair, Sparkles, Upload } from 'lucide-react';
import { apiFetch } from '../api';
import { useApp } from '../context/AppContext';
import { CATEGORY_META, LOCALITIES, type ComplaintCategory, type ComplaintPriority } from '../types';

export function SubmitComplaintPage() {
  const { user } = useApp();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('water_leakage');
  const [priority, setPriority] = useState<ComplaintPriority>('medium');
  const [locality, setLocality] = useState<string>(user?.locality || LOCALITIES[0].name);
  const [addressNote, setAddressNote] = useState('');
  const [lat, setLat] = useState<number>(LOCALITIES[0].lat);
  const [lng, setLng] = useState<number>(LOCALITIES[0].lng);
  const [anonymous, setAnonymous] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [aiResult, setAiResult] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current).setView([lat, lng], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const marker = L.circleMarker([lat, lng], {
      radius: 10,
      color: '#06b6d4',
      fillColor: '#14b8a6',
      fillOpacity: 0.85,
      weight: 3,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      setLat(Number(e.latlng.lat.toFixed(5)));
      setLng(Number(e.latlng.lng.toFixed(5)));
      marker.setLatLng(e.latlng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const handleLocalityChange = (newLoc: string) => {
    setLocality(newLoc);
    const found = LOCALITIES.find((l) => l.name === newLoc);
    if (found && mapRef.current && markerRef.current) {
      setLat(found.lat);
      setLng(found.lng);
      mapRef.current.setView([found.lat, found.lng], 14);
      markerRef.current.setLatLng([found.lat, found.lng]);
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(5));
        const nextLng = Number(pos.coords.longitude.toFixed(5));
        setLat(nextLat);
        setLng(nextLng);
        mapRef.current?.setView([nextLat, nextLng], 15);
        markerRef.current?.setLatLng([nextLat, nextLng]);
      },
      () => setError('Location permission denied. You can click directly on the map instead.')
    );
  };

  const handleAnalyzeAI = async () => {
    if (title.trim().length < 3 || description.trim().length < 8) {
      setError('Enter a title and brief description first for AI analysis.');
      return;
    }
    setError('');
    setAiLoading(true);
    try {
      const data = await apiFetch<{ analysis: any }>('/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({ title, description, locality, latitude: lat, longitude: lng }),
      });
      setAiResult(data.analysis);
      setCategory(data.analysis.category);
      setPriority(data.analysis.priority);
    } catch (err: any) {
      setError(err.message || 'AI analysis failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError('Please sign in first to submit a complaint.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('description', description);
      fd.append('category', category);
      fd.append('priority', priority);
      fd.append('locality', locality);
      fd.append('addressNote', addressNote);
      fd.append('latitude', String(lat));
      fd.append('longitude', String(lng));
      fd.append('anonymous', String(anonymous));
      if (imageFile) fd.append('image', imageFile);

      const data = await apiFetch<{ complaint: { id: string } }>('/complaints', {
        method: 'POST',
        body: fd,
        isFormData: true,
      });

      const id = data.complaint.id;
      setCreatedId(id);
      const trackUrl = `${window.location.origin}/track?id=${encodeURIComponent(id)}`;
      const qr = await QRCode.toDataURL(trackUrl, { width: 180, margin: 1 });
      setQrDataUrl(qr);
    } catch (err: any) {
      setError(err.message || 'Failed to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdId) {
    return (
      <div className="max-w-lg mx-auto glass-card rounded-3xl p-8 text-center space-y-5">
        <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto" />
        <h1 className="font-display text-2xl font-bold">Complaint Registered!</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Your report has been saved to the database and routed for municipal review.
        </p>
        <div className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/30">
          <div className="text-xs text-slate-500 dark:text-slate-300">Unique Tracking ID</div>
          <div className="font-mono text-2xl font-extrabold text-teal-600 dark:text-cyan-300 mt-1">{createdId}</div>
        </div>
        {qrDataUrl && (
          <div className="flex flex-col items-center gap-2">
            <img src={qrDataUrl} alt="Complaint Tracking QR Code" className="rounded-xl border border-cyan-500/20" />
            <span className="text-[11px] text-slate-500">Scan QR to track live status anytime</span>
          </div>
        )}
        <div className="flex justify-center gap-3 pt-2">
          <Link
            to={`/track?id=${encodeURIComponent(createdId)}`}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 text-[#04101f] font-bold text-sm"
          >
            Track Complaint
          </Link>
          <button
            type="button"
            onClick={() => {
              setCreatedId(null);
              setTitle('');
              setDescription('');
              setImageFile(null);
              setAiResult(null);
            }}
            className="px-5 py-2.5 rounded-xl border border-cyan-500/30 text-sm font-semibold"
          >
            Submit Another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">Submit Water Complaint</h1>
        <p className="text-sm text-slate-500 dark:text-slate-300 mt-1">
          Pinpoint the location, attach optional photo evidence, and use AI Triage for smart categorization.
        </p>
      </div>

      {!user && (
        <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-between gap-3 text-sm">
          <span>Sign in or use Citizen Demo to submit a complaint.</span>
          <Link to="/auth" className="px-4 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs">
            Sign In
          </Link>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-600 dark:text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card rounded-2xl p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Complaint Title *</label>
            <input
              type="text"
              required
              minLength={5}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Roadside valve leaking clean water near Market"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/70 dark:bg-white/5 border border-cyan-500/20 text-sm outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Detailed Description *</label>
            <textarea
              required
              minLength={15}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue, severity, and how long it has been occurring..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/70 dark:bg-white/5 border border-cyan-500/20 text-sm outline-none focus:border-cyan-400"
            />
          </div>

          <button
            type="button"
            onClick={handleAnalyzeAI}
            disabled={aiLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-teal-700 dark:text-cyan-200 font-semibold text-xs flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            {aiLoading ? 'Analyzing with AquaPulse AI...' : 'Analyze with AI (Auto-Categorize & Check Duplicates)'}
          </button>

          {aiResult && (
            <div className="p-3.5 rounded-xl bg-teal-500/10 border border-teal-500/30 text-xs space-y-1.5">
              <div className="font-bold text-teal-700 dark:text-cyan-300">
                AI Triage ({aiResult.aiMode === 'gemini' ? 'Gemini AI' : 'Smart Rule Engine'})
              </div>
              <p>{aiResult.summary}</p>
              <p className="text-slate-500 dark:text-slate-300">
                Dept: <strong>{aiResult.recommendedDepartment}</strong>
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-300">{aiResult.safetyNotice}</p>
              {aiResult.potentialDuplicates?.length > 0 && (
                <div className="pt-1 text-amber-700 dark:text-amber-300">
                  Similar open report(s) found:{' '}
                  {aiResult.potentialDuplicates.map((d: any) => d.id).join(', ')}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="w-full px-3 py-2.5 rounded-xl bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-sm"
              >
                {Object.entries(CATEGORY_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                className="w-full px-3 py-2.5 rounded-xl bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Ward / Locality</label>
            <select
              value={locality}
              onChange={(e) => handleLocalityChange(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-sm"
            >
              {LOCALITIES.map((l) => (
                <option key={l.name} value={l.name}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Evidence Photo (PNG/JPEG/WebP, max 5 MB)</label>
            <label className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-dashed border-cyan-500/40 cursor-pointer hover:bg-cyan-500/5 text-xs">
              <Upload className="w-4 h-4 text-teal-500" />
              <span className="truncate">{imageFile ? imageFile.name : 'Choose image file...'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => setImageFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={anonymous}
              onChange={(e) => setAnonymous(e.target.checked)}
              className="rounded"
            />
            Mask my name publicly on community feeds
          </label>
        </div>

        <div className="glass-card rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Pin Location on Map</span>
              <button
                type="button"
                onClick={handleUseGps}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-500/15 text-teal-700 dark:text-cyan-300 text-xs font-semibold"
              >
                <Crosshair className="w-3.5 h-3.5" /> Use My GPS
              </button>
            </div>
            <div ref={mapContainerRef} className="w-full h-72 rounded-2xl overflow-hidden border border-cyan-500/20" />
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Selected Coordinates: <span className="font-mono">{lat}, {lng}</span> (Click anywhere on map to adjust)
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Landmark / Private Address Note</label>
              <input
                type="text"
                value={addressNote}
                onChange={(e) => setAddressNote(e.target.value)}
                placeholder="Near bus stop / Gate 2 (hidden from public)"
                className="w-full px-3.5 py-2 rounded-xl bg-white/70 dark:bg-white/5 border border-cyan-500/20 text-sm outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !user}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-teal-500 text-[#04101f] font-bold text-sm hover:opacity-95 disabled:opacity-50"
          >
            {submitting ? 'Submitting Complaint...' : 'Submit Water Complaint'}
          </button>
        </div>
      </form>
    </div>
  );
}
