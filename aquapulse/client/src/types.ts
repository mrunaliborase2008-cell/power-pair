export type Language = 'en' | 'hi' | 'mr';
export type UserRole = 'citizen' | 'admin';

export type ComplaintCategory =
  | 'water_leakage'
  | 'pipeline_damage'
  | 'water_contamination'
  | 'water_shortage'
  | 'low_water_pressure'
  | 'overflowing_tank'
  | 'drainage_issue';

export type ComplaintPriority = 'low' | 'medium' | 'high' | 'critical';
export type ComplaintStatus = 'submitted' | 'under_review' | 'assigned' | 'in_progress' | 'resolved';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  locality: string;
  phone: string;
  language: Language;
  notifyLocalityAlerts: boolean;
  notifyStatusUpdates: boolean;
  privacyAnonymousPublic: boolean;
  isDemo: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface Complaint {
  id: string;
  reporterDisplayName: string;
  isOwner: boolean;
  title: string;
  description: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  locality: string;
  addressNote: string;
  latitude: number;
  longitude: number;
  coordinatesApproximate: boolean;
  assignedDepartment: string | null;
  imageUrl: string | null;
  aiSummary: string | null;
  aiSuggestedCategory: string | null;
  aiSuggestedPriority: string | null;
  aiRecommendedDepartment: string | null;
  aiMode: string;
  duplicateOfId: string | null;
  supportsCount: number;
  hasSupported: boolean;
  adminNotes: string;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface StatusHistoryItem {
  id: string;
  status: ComplaintStatus;
  note: string;
  changedByName: string;
  changedByRole: string;
  createdAt: string;
}

export interface WaterAlert {
  id: string;
  title: string;
  message: string;
  alertType: 'supply_interruption' | 'scheduled_maintenance' | 'shortage_alert' | 'pipeline_repair' | 'quality_advisory';
  severity: 'info' | 'warning' | 'critical';
  locality: string;
  startsAt: string | null;
  endsAt: string | null;
  isVerified: boolean;
  verificationSource: string;
  isActive: boolean;
  publishedByName: string;
  isDemo: boolean;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'status_update' | 'locality_alert' | 'announcement' | 'system';
  locality: string;
  relatedComplaintId: string | null;
  relatedAlertId: string | null;
  isRead: boolean;
  isBroadcast: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface CommunityTip {
  id: string;
  authorName: string;
  title: string;
  content: string;
  category: 'household' | 'rainwater' | 'garden' | 'leak_prevention' | 'awareness';
  estimatedSavings: string;
  isVerified: boolean;
  likesCount: number;
  hasLiked: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface Campaign {
  id: string;
  title: string;
  description: string;
  locality: string;
  targetParticipants: number;
  participantsCount: number;
  startDate: string;
  endDate: string;
  status: 'upcoming' | 'active' | 'completed';
  impactGoal: string;
  hasJoined: boolean;
  isDemo: boolean;
}

export interface WaterFacility {
  id: string;
  name: string;
  facilityType: 'overhead_tank' | 'treatment_plant' | 'pumping_station' | 'testing_lab' | 'rainwater_hub';
  locality: string;
  latitude: number;
  longitude: number;
  status: string;
  capacityNote: string;
  isVerified: boolean;
  isDemo: boolean;
}

export const LOCALITIES = [
  { name: 'Ward 1 - Shivajinagar', lat: 18.5308, lng: 73.8475 },
  { name: 'Ward 2 - Kothrud', lat: 18.5074, lng: 73.8077 },
  { name: 'Ward 3 - Hadapsar', lat: 18.5089, lng: 73.9259 },
  { name: 'Ward 4 - Baner', lat: 18.559, lng: 73.7868 },
  { name: 'Ward 5 - Wakad', lat: 18.5987, lng: 73.7621 },
  { name: 'Ward 6 - Koregaon Park', lat: 18.5362, lng: 73.894 },
  { name: 'Ward 7 - Swargate', lat: 18.5018, lng: 73.8636 },
  { name: 'Ward 8 - Viman Nagar', lat: 18.5679, lng: 73.9143 },
] as const;

export const CATEGORY_META: Record<
  ComplaintCategory,
  { label: string; color: string; bg: string }
> = {
  water_leakage: { label: 'Water Leakage', color: '#0ea5e9', bg: 'bg-sky-500/15 text-sky-600 dark:text-sky-300' },
  pipeline_damage: { label: 'Pipeline Damage', color: '#f97316', bg: 'bg-orange-500/15 text-orange-600 dark:text-orange-300' },
  water_contamination: { label: 'Water Contamination', color: '#ef4444', bg: 'bg-red-500/15 text-red-600 dark:text-red-300' },
  water_shortage: { label: 'Water Shortage', color: '#eab308', bg: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  low_water_pressure: { label: 'Low Water Pressure', color: '#8b5cf6', bg: 'bg-violet-500/15 text-violet-600 dark:text-violet-300' },
  overflowing_tank: { label: 'Overflowing Tank', color: '#14b8a6', bg: 'bg-teal-500/15 text-teal-600 dark:text-teal-300' },
  drainage_issue: { label: 'Drainage Issue', color: '#64748b', bg: 'bg-slate-500/15 text-slate-600 dark:text-slate-300' },
};

export const STATUS_STEPS: Array<{ key: ComplaintStatus; label: string }> = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'resolved', label: 'Resolved' },
];
