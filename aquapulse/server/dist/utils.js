import crypto from 'node:crypto';
export const COMPLAINT_CATEGORIES = [
    'water_leakage',
    'pipeline_damage',
    'water_contamination',
    'water_shortage',
    'low_water_pressure',
    'overflowing_tank',
    'drainage_issue',
];
export const COMPLAINT_PRIORITIES = ['low', 'medium', 'high', 'critical'];
export const COMPLAINT_STATUSES = [
    'submitted',
    'under_review',
    'assigned',
    'in_progress',
    'resolved',
];
export const DEPARTMENTS = {
    water_leakage: 'Leak Detection & Rapid Repair Unit',
    pipeline_damage: 'Water Mains & Pipeline Engineering',
    water_contamination: 'Water Quality Testing & Lab Division',
    water_shortage: 'Water Supply & Tanker Dispatch Cell',
    low_water_pressure: 'Distribution Network & Pressure Control',
    overflowing_tank: 'Overhead Reservoir Operations Team',
    drainage_issue: 'Stormwater & Drainage Maintenance Wing',
};
export const LOCALITIES = [
    { name: 'Ward 1 - Shivajinagar', lat: 18.5308, lng: 73.8475 },
    { name: 'Ward 2 - Kothrud', lat: 18.5074, lng: 73.8077 },
    { name: 'Ward 3 - Hadapsar', lat: 18.5089, lng: 73.9259 },
    { name: 'Ward 4 - Baner', lat: 18.559, lng: 73.7868 },
    { name: 'Ward 5 - Wakad', lat: 18.5987, lng: 73.7621 },
    { name: 'Ward 6 - Koregaon Park', lat: 18.5362, lng: 73.894 },
    { name: 'Ward 7 - Swargate', lat: 18.5018, lng: 73.8636 },
    { name: 'Ward 8 - Viman Nagar', lat: 18.5679, lng: 73.9143 },
];
export function generateId(prefix) {
    const random = crypto.randomBytes(3).toString('hex').toUpperCase();
    const year = new Date().getFullYear();
    return `${prefix}-${year}-${random}`;
}
export function generateShortId(prefix) {
    return `${prefix}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}
export function maskDisplayName(name, anonymous) {
    if (anonymous) {
        const hash = crypto.createHash('sha256').update(name).digest('hex').slice(0, 4).toUpperCase();
        return `Citizen #${hash}`;
    }
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1)
        return parts[0];
    return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}
export function haversineKm(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
export function textSimilarity(a, b) {
    const stop = new Set([
        'the', 'is', 'in', 'at', 'of', 'on', 'and', 'to', 'a', 'an', 'for', 'near',
        'with', 'from', 'since', 'very', 'water', 'there', 'here', 'this', 'that',
    ]);
    const tokenize = (s) => new Set(s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2 && !stop.has(w)));
    const setA = tokenize(a);
    const setB = tokenize(b);
    if (setA.size === 0 || setB.size === 0)
        return 0;
    let intersection = 0;
    for (const w of setA) {
        if (setB.has(w))
            intersection++;
    }
    return intersection / Math.min(setA.size, setB.size);
}
export function sanitizeText(value) {
    return value.replace(/[<>]/g, '').trim();
}
export function escapeCsvCell(value) {
    const str = String(value ?? '');
    // Mitigate CSV formula injection in spreadsheet software
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
}
// Slightly jitter coordinates for public map projection so private residences aren't pinpointed exactly
export function approximateCoord(coord, seed) {
    const hash = crypto.createHash('sha256').update(seed).digest();
    const offset = ((hash[0] / 255) - 0.5) * 0.0008;
    return Number((coord + offset).toFixed(5));
}
