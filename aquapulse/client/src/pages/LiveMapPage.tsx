import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { apiFetch } from '../api';
import { useApp } from '../context/AppContext';
import { CATEGORY_META, LOCALITIES, type Complaint, type WaterFacility } from '../types';

export function LiveMapPage() {
  const { realtimeTick } = useApp();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [facilities, setFacilities] = useState<WaterFacility[]>([]);
  const [locality, setLocality] = useState('all');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [showFacilities, setShowFacilities] = useState(true);

  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ complaints: Complaint[] }>('/complaints?limit=200'),
      apiFetch<{ facilities: WaterFacility[] }>('/complaints/facilities/list'),
    ]).then(([cData, fData]) => {
      setComplaints(cData.complaints);
      setFacilities(fData.facilities);
    });
  }, [realtimeTick]);

  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current).setView([18.5308, 73.8475], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const filtered = complaints.filter((c) => {
    if (locality !== 'all' && c.locality !== locality) return false;
    if (category !== 'all' && c.category !== category) return false;
    if (status !== 'all' && c.status !== status) return false;
    return true;
  });

  useEffect(() => {
    const group = layerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const c of filtered) {
      const meta = CATEGORY_META[c.category];
      const marker = L.circleMarker([c.latitude, c.longitude], {
        radius: c.status === 'resolved' ? 7 : 10,
        color: c.status === 'resolved' ? '#10b981' : '#ffffff',
        weight: 2,
        fillColor: meta?.color || '#0ea5e9',
        fillOpacity: c.status === 'resolved' ? 0.55 : 0.9,
      });
      marker.bindPopup(
        `<div style="font-family:Inter,sans-serif;min-width:190px">
          <div style="font-weight:700;font-size:12px">${c.id} ${c.isDemo ? '(Sample)' : ''}</div>
          <div style="font-weight:600;margin-top:4px">${c.title}</div>
          <div style="font-size:11px;color:#475569;margin-top:4px">${meta?.label} • ${c.status.replace(/_/g, ' ')}</div>
          <div style="font-size:11px;color:#64748b">${c.locality}</div>
        </div>`
      );
      marker.addTo(group);
    }

    if (showFacilities) {
      for (const f of facilities) {
        if (locality !== 'all' && f.locality !== locality) continue;
        const marker = L.circleMarker([f.latitude, f.longitude], {
          radius: 8,
          color: '#0f172a',
          weight: 2,
          fillColor: '#06b6d4',
          fillOpacity: 0.95,
        });
        marker.bindPopup(
          `<div style="font-family:Inter,sans-serif">
            <div style="font-weight:700;font-size:12px">${f.name}</div>
            <div style="font-size:11px;color:#0f766e">${f.facilityType.replace(/_/g, ' ')} • ${f.status}</div>
            <div style="font-size:11px;color:#64748b">${f.capacityNote}</div>
          </div>`
        );
        marker.addTo(group);
      }
    }
  }, [filtered, facilities, showFacilities, locality]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">Interactive Live Water Map</h1>
        <p className="text-sm text-slate-500 dark:text-slate-300 mt-1">
          OpenStreetMap view of water leaks, shortages, contamination reports, and verified municipal facilities.
        </p>
      </div>

      {/* Filters */}
      <div className="glass-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
        <select
          value={locality}
          onChange={(e) => setLocality(e.target.value)}
          className="px-3 py-2 rounded-xl bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-xs font-medium"
        >
          <option value="all">All Wards / Localities</option>
          {LOCALITIES.map((l) => (
            <option key={l.name} value={l.name}>
              {l.name}
            </option>
          ))}
        </select>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 rounded-xl bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-xs font-medium"
        >
          <option value="all">All Categories</option>
          {Object.entries(CATEGORY_META).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 rounded-xl bg-white/70 dark:bg-[#081d34] border border-cyan-500/20 text-xs font-medium"
        >
          <option value="all">All Statuses</option>
          <option value="submitted">Submitted</option>
          <option value="under_review">Under Review</option>
          <option value="assigned">Assigned</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
        </select>
        <label className="flex items-center gap-2 text-xs font-medium cursor-pointer px-2">
          <input
            type="checkbox"
            checked={showFacilities}
            onChange={(e) => setShowFacilities(e.target.checked)}
          />
          Show Water Facilities ({facilities.length})
        </label>
      </div>

      <div className="glass-card rounded-2xl p-2 overflow-hidden">
        <div ref={mapElRef} className="w-full h-[500px] rounded-xl overflow-hidden" />
      </div>

      {/* Legend */}
      <div className="glass-card rounded-2xl p-4 flex flex-wrap gap-4 text-xs">
        {Object.entries(CATEGORY_META).map(([k, v]) => (
          <div key={k} className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: v.color }} />
            <span>{v.label}</span>
          </div>
        ))}
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full inline-block bg-cyan-500 border border-slate-900" />
          <span>Water Facility</span>
        </div>
      </div>
    </div>
  );
}
