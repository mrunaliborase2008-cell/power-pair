import { db } from './db.js';
import { hashPassword } from './security.js';
import { DEPARTMENTS, LOCALITIES } from './utils.js';
function daysAgo(days, hoursOffset = 0) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - days);
    d.setUTCHours(d.getUTCHours() - hoursOffset);
    return d.toISOString();
}
export function seedDatabase(force = false) {
    const countRow = db.prepare('SELECT COUNT(*) as cnt FROM users').get();
    if (countRow.cnt > 0 && !force)
        return;
    if (force) {
        db.exec(`
      DELETE FROM audit_logs;
      DELETE FROM campaign_participants;
      DELETE FROM campaigns;
      DELETE FROM tip_likes;
      DELETE FROM community_tips;
      DELETE FROM notifications;
      DELETE FROM alerts;
      DELETE FROM complaint_supports;
      DELETE FROM complaint_status_history;
      DELETE FROM complaints;
      DELETE FROM water_facilities;
      DELETE FROM users WHERE is_demo = 1;
    `);
    }
    // Demo users (clearly marked is_demo = 1)
    const insertUser = db.prepare(`INSERT OR IGNORE INTO users
     (id, name, email, password_hash, role, locality, phone, language, notify_locality_alerts, notify_status_updates, privacy_anonymous_public, is_demo, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`);
    const citizenPass = hashPassword('Citizen@123');
    const adminPass = hashPassword('Admin@123');
    insertUser.run('USR-DEMO-CITIZEN', 'Aarav Kulkarni', 'citizen@aquapulse.demo', citizenPass, 'citizen', 'Ward 1 - Shivajinagar', '+91-98000-00101', 'en', 1, 1, 0, daysAgo(65));
    insertUser.run('USR-DEMO-CITIZEN2', 'Meera Deshmukh', 'meera@aquapulse.demo', citizenPass, 'citizen', 'Ward 2 - Kothrud', '+91-98000-00102', 'mr', 1, 1, 0, daysAgo(58));
    insertUser.run('USR-DEMO-CITIZEN3', 'Rohan Sharma', 'rohan@aquapulse.demo', citizenPass, 'citizen', 'Ward 3 - Hadapsar', '+91-98000-00103', 'hi', 1, 1, 1, daysAgo(45));
    insertUser.run('USR-DEMO-ADMIN', 'Dr. Ananya Patil', 'admin@aquapulse.demo', adminPass, 'admin', 'Ward 1 - Shivajinagar', '+91-98000-00999', 'en', 1, 1, 0, daysAgo(120));
    // Water facilities (sample demo data)
    const insertFacility = db.prepare(`INSERT OR IGNORE INTO water_facilities
     (id, name, facility_type, locality, latitude, longitude, status, capacity_note, is_verified, is_demo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`);
    const facilities = [
        ['FAC-001', 'Shivajinagar Central ESR Tank', 'overhead_tank', 'Ward 1 - Shivajinagar', 18.5326, 73.8492, 'operational', '2.5 ML Capacity (Sample)'],
        ['FAC-002', 'Parvati Water Treatment Plant', 'treatment_plant', 'Ward 7 - Swargate', 18.4981, 73.8548, 'operational', '180 MLD Plant (Sample)'],
        ['FAC-003', 'Kothrud Quality Testing Lab', 'testing_lab', 'Ward 2 - Kothrud', 18.5095, 73.8123, 'operational', 'NABL-Model Lab (Sample)'],
        ['FAC-004', 'Baner Booster Pumping Station', 'pumping_station', 'Ward 4 - Baner', 18.5612, 73.7905, 'maintenance', 'Scheduled Pump Service (Sample)'],
        ['FAC-005', 'Viman Nagar Rainwater Hub', 'rainwater_hub', 'Ward 8 - Viman Nagar', 18.5655, 73.9168, 'operational', 'Community Recharge Park (Sample)'],
        ['FAC-006', 'Hadapsar East Overhead Reservoir', 'overhead_tank', 'Ward 3 - Hadapsar', 18.5122, 73.9295, 'operational', '3.0 ML Capacity (Sample)'],
    ];
    for (const f of facilities)
        insertFacility.run(...f);
    // Sample complaints spanning categories, wards, statuses & months
    const sampleComplaints = [
        {
            id: 'AQP-2026-101A1F',
            userId: 'USR-DEMO-CITIZEN',
            display: 'Aarav K.',
            title: 'Continuous water leakage near FC Road bus stop',
            desc: 'Clean drinking water has been steadily leaking from a roadside distribution valve since morning, pooling across the footpath and wasting significant volume.',
            category: 'water_leakage',
            priority: 'high',
            status: 'in_progress',
            localityIdx: 0,
            latOff: 0.0021,
            lngOff: -0.0032,
            daysBack: 1,
            supports: 14,
            summary: 'Active roadside valve leakage causing potable water loss near FC Road.',
            adminNote: 'Rapid repair crew dispatched with replacement gasket.',
        },
        {
            id: 'AQP-2026-102B4E',
            userId: 'USR-DEMO-CITIZEN2',
            display: 'Meera D.',
            title: 'Major pipeline crack flooding residential lane',
            desc: 'An underground 150mm supply pipe appears cracked after roadwork. Water is gushing out along Lane 4 in Kothrud affecting vehicle movement.',
            category: 'pipeline_damage',
            priority: 'critical',
            status: 'assigned',
            localityIdx: 1,
            latOff: -0.0018,
            lngOff: 0.0025,
            daysBack: 2,
            supports: 23,
            summary: 'Suspected 150mm main rupture near Lane 4 causing localized street flooding.',
            adminNote: 'Assigned to Water Mains Engineering for valve isolation and repair.',
        },
        {
            id: 'AQP-2026-103C7D',
            userId: 'USR-DEMO-CITIZEN3',
            display: 'Citizen #48A2',
            title: 'Cloudy yellowish tap water reported after morning supply',
            desc: 'Residents in Sector B noticed cloudy and slightly yellowish tap water during the 7 AM supply cycle. Requesting official municipal laboratory testing and advisory.',
            category: 'water_contamination',
            priority: 'critical',
            status: 'under_review',
            localityIdx: 2,
            latOff: 0.0031,
            lngOff: -0.0014,
            daysBack: 1,
            supports: 19,
            summary: 'Visual discoloration reported in morning tap supply; lab sampling requested (unverified).',
            adminNote: 'Water Quality Lab notified to collect sample. No quality claim published until test report.',
        },
        {
            id: 'AQP-2026-104D9A',
            userId: 'USR-DEMO-CITIZEN',
            display: 'Aarav K.',
            title: 'Severe water shortage in Ward 3 east apartments',
            desc: 'Overhead society tanks have received almost no municipal supply for 48 hours. Seniors and children are heavily impacted.',
            category: 'water_shortage',
            priority: 'high',
            status: 'in_progress',
            localityIdx: 2,
            latOff: -0.0026,
            lngOff: 0.0038,
            daysBack: 3,
            supports: 31,
            summary: 'Two-day supply deficit reported by multi-family dwellings in Hadapsar east.',
            adminNote: 'Emergency tanker scheduled and pressure valve check underway.',
        },
        {
            id: 'AQP-2026-105E2C',
            userId: 'USR-DEMO-CITIZEN2',
            display: 'Meera D.',
            title: 'Very low water pressure on upper floors in Baner',
            desc: 'Morning supply pressure is too weak to reach 3rd and 4th floor storage tanks for the past five days.',
            category: 'low_water_pressure',
            priority: 'medium',
            status: 'submitted',
            localityIdx: 3,
            latOff: 0.0015,
            lngOff: -0.0021,
            daysBack: 0,
            supports: 8,
            summary: 'Persistent weak distribution pressure affecting upper residential floors in Baner.',
        },
        {
            id: 'AQP-2026-106F5B',
            userId: 'USR-DEMO-CITIZEN3',
            display: 'Citizen #48A2',
            title: 'Overhead community water tank overflowing daily',
            desc: 'The public overhead tank near Wakad main chowk overflows for nearly 45 minutes every evening, possibly due to a stuck float valve.',
            category: 'overflowing_tank',
            priority: 'medium',
            status: 'assigned',
            localityIdx: 4,
            latOff: -0.0022,
            lngOff: 0.0019,
            daysBack: 4,
            supports: 11,
            summary: 'Recurring evening tank overflow indicating likely float-valve malfunction.',
        },
        {
            id: 'AQP-2026-107G8E',
            userId: 'USR-DEMO-CITIZEN',
            display: 'Aarav K.',
            title: 'Blocked stormwater drain causing stagnant water',
            desc: 'Debris buildup inside the corner storm drain is causing water stagnation near the school gate.',
            category: 'drainage_issue',
            priority: 'high',
            status: 'resolved',
            localityIdx: 5,
            latOff: 0.0024,
            lngOff: 0.0011,
            daysBack: 11,
            resolvedDaysBack: 8,
            supports: 16,
            summary: 'Stormwater blockage near school zone causing stagnation.',
            adminNote: 'Drain desilted and protective grate cleared.',
        },
        {
            id: 'AQP-2026-108H3A',
            userId: 'USR-DEMO-CITIZEN2',
            display: 'Meera D.',
            title: 'Underground meter junction leaking near Swargate',
            desc: 'Constant seepage coming up through paving blocks around the municipal junction chamber.',
            category: 'water_leakage',
            priority: 'medium',
            status: 'resolved',
            localityIdx: 6,
            latOff: -0.0014,
            lngOff: -0.0027,
            daysBack: 19,
            resolvedDaysBack: 15,
            supports: 9,
            summary: 'Seepage around meter junction chamber causing pavement dampness.',
            adminNote: 'Seal replaced and pressure tested.',
        },
        {
            id: 'AQP-2026-109J6F',
            userId: 'USR-DEMO-CITIZEN3',
            display: 'Citizen #48A2',
            title: 'Repeat water shortage in Ward 3 commercial pocket',
            desc: 'Morning water supply lasted only 20 minutes instead of the scheduled 2 hours.',
            category: 'water_shortage',
            priority: 'high',
            status: 'under_review',
            localityIdx: 2,
            latOff: 0.0011,
            lngOff: 0.0022,
            daysBack: 2,
            supports: 12,
            summary: 'Shortened morning supply window reported near Hadapsar commercial belt.',
        },
        {
            id: 'AQP-2026-110K9D',
            userId: 'USR-DEMO-CITIZEN',
            display: 'Aarav K.',
            title: 'Air-locks and low pressure after maintenance work',
            desc: 'Since last Tuesday maintenance, taps sputter with low pressure in Viman Nagar Lane 7.',
            category: 'low_water_pressure',
            priority: 'medium',
            status: 'resolved',
            localityIdx: 7,
            latOff: 0.0028,
            lngOff: -0.0017,
            daysBack: 27,
            resolvedDaysBack: 24,
            supports: 7,
            summary: 'Post-maintenance air-lock reducing local tap pressure.',
            adminNote: 'Line flushed and pressure restored to nominal range.',
        },
        {
            id: 'AQP-2026-111L4C',
            userId: 'USR-DEMO-CITIZEN2',
            display: 'Meera D.',
            title: 'Leaking fire hydrant valve wasting clean water',
            desc: 'Street hydrant near Shivajinagar market drips continuously into the gutter.',
            category: 'water_leakage',
            priority: 'high',
            status: 'resolved',
            localityIdx: 0,
            latOff: -0.0025,
            lngOff: 0.0018,
            daysBack: 38,
            resolvedDaysBack: 35,
            supports: 18,
            summary: 'Continuous potable water leak from market fire hydrant.',
            adminNote: 'Hydrant spindle replaced and verified dry.',
        },
        {
            id: 'AQP-2026-112M2B',
            userId: 'USR-DEMO-CITIZEN',
            display: 'Aarav K.',
            title: 'Small crack in roadside feeder pipe near Baner High Street',
            desc: 'Steady trickle visible near the divider curb where asphalt has settled.',
            category: 'pipeline_damage',
            priority: 'high',
            status: 'resolved',
            localityIdx: 3,
            latOff: -0.0019,
            lngOff: 0.0028,
            daysBack: 52,
            resolvedDaysBack: 48,
            supports: 10,
            summary: 'Minor feeder pipe crack under curb causing localized seepage.',
            adminNote: 'Clamped and patched; road surface restored.',
        },
        {
            id: 'AQP-2026-113N8E',
            userId: 'USR-DEMO-CITIZEN3',
            display: 'Citizen #48A2',
            title: 'Drainage overflow near Wakad underpass after drizzle',
            desc: 'Even light rain causes shallow standing water blocking pedestrians at the junction.',
            category: 'drainage_issue',
            priority: 'medium',
            status: 'resolved',
            localityIdx: 4,
            latOff: 0.0031,
            lngOff: -0.0024,
            daysBack: 74,
            resolvedDaysBack: 70,
            supports: 13,
            summary: 'Underpass drainage bottleneck leading to pooling during light rain.',
            adminNote: 'Culvert cleared and catch-basin upgraded.',
        },
        {
            id: 'AQP-2026-114P1A',
            userId: 'USR-DEMO-CITIZEN2',
            display: 'Meera D.',
            title: 'Evening pressure drop in Koregaon Park North Main',
            desc: 'Low pressure noted across multiple homes between 6 PM and 8 PM.',
            category: 'low_water_pressure',
            priority: 'low',
            status: 'resolved',
            localityIdx: 5,
            latOff: -0.0021,
            lngOff: -0.0016,
            daysBack: 96,
            resolvedDaysBack: 93,
            supports: 6,
            summary: 'Peak-hour pressure dip on North Main distribution line.',
            adminNote: 'Sluice valve schedule rebalanced.',
        },
        {
            id: 'AQP-2026-115Q5D',
            userId: 'USR-DEMO-CITIZEN',
            display: 'Aarav K.',
            title: 'Overhead tank overflow alarm fault in Swargate',
            desc: 'Auto-cutoff sensor did not trigger during midnight fill cycle.',
            category: 'overflowing_tank',
            priority: 'medium',
            status: 'resolved',
            localityIdx: 6,
            latOff: 0.0016,
            lngOff: 0.0029,
            daysBack: 118,
            resolvedDaysBack: 116,
            supports: 15,
            summary: 'Faulty level sensor causing midnight reservoir overflow.',
            adminNote: 'Ultrasonic float sensor calibrated and replaced.',
        },
        {
            id: 'AQP-2026-116R7B',
            userId: 'USR-DEMO-CITIZEN2',
            display: 'Meera D.',
            title: 'Short supply disruption in Viman Nagar Sector 3',
            desc: 'Intermittent supply affecting morning household routines.',
            category: 'water_shortage',
            priority: 'high',
            status: 'resolved',
            localityIdx: 7,
            latOff: -0.0012,
            lngOff: 0.0023,
            daysBack: 142,
            resolvedDaysBack: 140,
            supports: 20,
            summary: 'Localized feeder interruption reducing morning supply duration.',
            adminNote: 'Valve actuation completed and normal flow resumed.',
        },
    ];
    const insertComplaint = db.prepare(`INSERT OR IGNORE INTO complaints (
      id, user_id, reporter_display_name, title, description, category, priority, status,
      locality, address_note, latitude, longitude, assigned_department,
      ai_summary, ai_suggested_category, ai_suggested_priority, ai_recommended_department, ai_mode,
      supports_count, admin_notes, is_demo, created_at, updated_at, resolved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'rule_based_fallback', ?, ?, 1, ?, ?, ?)`);
    const insertHistory = db.prepare(`INSERT OR IGNORE INTO complaint_status_history
     (id, complaint_id, status, note, changed_by_name, changed_by_role, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`);
    const statusOrder = [
        'submitted',
        'under_review',
        'assigned',
        'in_progress',
        'resolved',
    ];
    for (const c of sampleComplaints) {
        const loc = LOCALITIES[c.localityIdx];
        const createdAt = daysAgo(c.daysBack);
        const resolvedAt = c.resolvedDaysBack !== undefined ? daysAgo(c.resolvedDaysBack) : null;
        const updatedAt = resolvedAt || daysAgo(Math.max(0, c.daysBack - 1), 3);
        const dept = DEPARTMENTS[c.category];
        insertComplaint.run(c.id, c.userId, c.display, c.title, c.desc, c.category, c.priority, c.status, loc.name, 'Sample demonstration location (approximate)', loc.lat + c.latOff, loc.lng + c.lngOff, c.status === 'submitted' ? null : dept, c.summary, c.category, c.priority, dept, c.supports, c.adminNote || null, createdAt, updatedAt, resolvedAt);
        const targetIdx = statusOrder.indexOf(c.status);
        for (let i = 0; i <= targetIdx; i++) {
            const st = statusOrder[i];
            const ts = i === targetIdx && resolvedAt ? resolvedAt : daysAgo(Math.max(0, c.daysBack), -i * 6);
            const note = st === 'submitted'
                ? 'Complaint registered and queued for triage (Sample Demo Record).'
                : st === 'under_review'
                    ? 'Initial AI categorization reviewed by ward control desk.'
                    : st === 'assigned'
                        ? `Assigned to ${dept}.`
                        : st === 'in_progress'
                            ? c.adminNote || 'Field team actively working on resolution.'
                            : c.adminNote || 'Issue resolved and verified on site.';
            insertHistory.run(`HIS-${c.id}-${i}`, c.id, st, note, i === 0 ? c.display : 'Dr. Ananya Patil', i === 0 ? 'citizen' : 'admin', ts);
        }
    }
    // Water Alerts (clearly sample demo)
    const insertAlert = db.prepare(`INSERT OR IGNORE INTO alerts (
      id, title, message, alert_type, severity, locality, starts_at, ends_at,
      is_verified, verification_source, is_active, published_by_id, published_by_name, is_demo, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'USR-DEMO-ADMIN', 'Dr. Ananya Patil', 1, ?)`);
    insertAlert.run('ALT-DEMO-001', 'Scheduled Pipeline Maintenance — Ward 4 Baner', 'Booster Pumping Station maintenance will reduce supply pressure for 4 hours. Please store essential drinking water in advance.', 'scheduled_maintenance', 'warning', 'Ward 4 - Baner', daysAgo(-1), daysAgo(-1, -4), 1, 'Municipal Water Operations Control (Sample)', daysAgo(0, 6));
    insertAlert.run('ALT-DEMO-002', 'Local Water Shortage & Tanker Dispatch — Ward 3 Hadapsar', 'Due to elevated demand and feeder repair, morning supply may be delayed by 60–90 minutes. Drinking water tankers are stationed near Hadapsar East Reservoir.', 'shortage_alert', 'critical', 'Ward 3 - Hadapsar', daysAgo(0, 8), daysAgo(-2), 1, 'Tanker Dispatch Cell (Sample)', daysAgo(0, 5));
    insertAlert.run('ALT-DEMO-003', 'Verified Lab Sampling Underway — Ward 3 Sector B', 'Following citizen reports of cloudy tap water, municipal laboratory teams have scheduled sample collection. Boiling drinking water is recommended as a precaution until verified lab results are published.', 'quality_advisory', 'critical', 'Ward 3 - Hadapsar', daysAgo(0, 4), daysAgo(-1), 1, 'Water Quality Lab Division (Sample Advisory)', daysAgo(0, 3));
    insertAlert.run('ALT-DEMO-004', 'Valve Repair Work — Ward 1 Shivajinagar', 'Rapid repair crew is repairing the roadside distribution valve near FC Road. Brief lane restriction and temporary supply interruption possible.', 'pipeline_repair', 'info', 'Ward 1 - Shivajinagar', daysAgo(0, 2), daysAgo(-1, -6), 1, 'Leak Detection & Rapid Repair Unit (Sample)', daysAgo(0, 2));
    // Notifications
    const insertNotif = db.prepare(`INSERT OR IGNORE INTO notifications
     (id, user_id, title, message, type, locality, related_complaint_id, related_alert_id, is_read, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`);
    insertNotif.run('NOT-DEMO-001', 'USR-DEMO-CITIZEN', 'Complaint In Progress: AQP-2026-101A1F', 'Rapid repair crew has been dispatched for the FC Road valve leakage report.', 'status_update', 'Ward 1 - Shivajinagar', 'AQP-2026-101A1F', null, 0, daysAgo(0, 3));
    insertNotif.run('NOT-DEMO-002', 'USR-DEMO-CITIZEN', 'Locality Alert: Ward 1 Valve Repair', 'Temporary repair work near FC Road bus stop may cause brief pressure fluctuation.', 'locality_alert', 'Ward 1 - Shivajinagar', null, 'ALT-DEMO-004', 0, daysAgo(0, 2));
    insertNotif.run('NOT-DEMO-003', null, 'AquaPulse Demo Mode Active', 'You are viewing clearly labeled sample demonstration records. Real submissions are saved persistently in the database.', 'announcement', 'All Wards', null, null, 0, daysAgo(1));
    // Community Tips
    const insertTip = db.prepare(`INSERT OR IGNORE INTO community_tips
     (id, user_id, author_name, title, content, category, estimated_savings, is_verified, likes_count, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`);
    insertTip.run('TIP-DEMO-001', 'USR-DEMO-CITIZEN2', 'Meera D.', 'Install low-flow tap aerators in kitchen & bathrooms', 'Simple clip-on aerators mix air into the stream, cutting faucet usage by 30–40% while keeping strong rinsing pressure.', 'household', '~45 L / home / day', 1, 42, daysAgo(12));
    insertTip.run('TIP-DEMO-002', 'USR-DEMO-CITIZEN', 'Aarav K.', 'Add a first-flush diverter to rooftop rainwater pipes', 'Diverting the first 10 minutes of rainfall keeps dust and leaves out of storage tanks and improves recharge pit efficiency.', 'rainwater', '~12,000 L / monsoon', 1, 37, daysAgo(9));
    insertTip.run('TIP-DEMO-003', 'USR-DEMO-CITIZEN3', 'Citizen #48A2', 'Run an overnight silent leak meter check', 'Close all taps at midnight, photograph your meter reading, and recheck before sunrise. Any movement indicates a hidden leak.', 'leak_prevention', '~500+ L / month', 1, 29, daysAgo(6));
    insertTip.run('TIP-DEMO-004', 'USR-DEMO-ADMIN', 'Dr. Ananya Patil', 'Reuse vegetable rinse and RO reject water safely', 'Collect RO reject water in a dedicated bucket for mopping floors, flushing, or watering non-edible balcony plants.', 'household', '~30 L / home / day', 1, 54, daysAgo(4));
    // Conservation Campaigns
    const insertCampaign = db.prepare(`INSERT OR IGNORE INTO campaigns
     (id, title, description, locality, target_participants, participants_count, start_date, end_date, status, impact_goal, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`);
    insertCampaign.run('CMP-DEMO-001', 'Fix-a-Leak Neighbourhood Drive', 'Weekend volunteer walk to spot dripping public taps, overflowing tanks, and roadside valve leaks across Ward 1 & Ward 2.', 'Ward 1 - Shivajinagar', 150, 98, daysAgo(5), daysAgo(-15), 'active', 'Save 250,000 L/month across 2 wards', daysAgo(14));
    insertCampaign.run('CMP-DEMO-002', 'Monsoon Ready: Rooftop Harvesting Pledge', 'Workshops and checklists helping housing societies install first-flush filters and recharge borewells before monsoon.', 'Ward 8 - Viman Nagar', 200, 134, daysAgo(10), daysAgo(-35), 'active', '40 housing societies equipped', daysAgo(20));
    insertCampaign.run('CMP-DEMO-003', 'Save 20L a Day Household Challenge', 'Commit to 3 simple daily habits—shorter showers, full-load washing, and aerator retrofits—for 30 consecutive days.', 'All Wards', 500, 312, daysAgo(2), daysAgo(-28), 'active', '300,000 L conserved community-wide', daysAgo(10));
}
