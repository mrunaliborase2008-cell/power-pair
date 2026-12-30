import { config } from './config.js';
import { db } from './db.js';
import {
  COMPLAINT_CATEGORIES,
  DEPARTMENTS,
  haversineKm,
  textSimilarity,
  type ComplaintCategory,
  type ComplaintPriority,
} from './utils.js';

export interface DuplicateMatch {
  id: string;
  title: string;
  category: string;
  locality: string;
  status: string;
  similarityScore: number;
  distanceKm: number | null;
  createdAt: string;
}

export interface ComplaintAnalysisResult {
  category: ComplaintCategory;
  priority: ComplaintPriority;
  summary: string;
  recommendedDepartment: string;
  reasoning: string;
  safetyNotice: string;
  repeatIssueCountInLocality: number;
  potentialDuplicates: DuplicateMatch[];
  aiMode: 'gemini' | 'rule_based_fallback';
}

const SAFETY_DISCLAIMER =
  'Important: AquaPulse AI cannot confirm whether water is safe or contaminated. Certified municipal laboratory testing is always required for water quality determination.';

function classifyByRules(title: string, description: string): {
  category: ComplaintCategory;
  priority: ComplaintPriority;
  reasoning: string;
} {
  const text = `${title} ${description}`.toLowerCase();

  let category: ComplaintCategory = 'water_leakage';
  let reasoning = 'Matched general water distribution keywords.';

  if (/contaminat|dirty|muddy|smell|odor|colour|color|yellow|brown|sewage mix|chemical|foam|bad taste|boil/.test(text)) {
    category = 'water_contamination';
    reasoning = 'Detected water quality concern indicators (discoloration, odor, or possible contamination) requiring lab inspection.';
  } else if (/burst|broken pipe|pipeline|crack|ruptur|main line|damaged pipe|excavat/.test(text)) {
    category = 'pipeline_damage';
    reasoning = 'Detected physical pipeline or main-line damage terminology.';
  } else if (/overflow|tank|reservoir|spilling over|float valve|overhead/.test(text)) {
    category = 'overflowing_tank';
    reasoning = 'Detected reservoir or overhead tank overflow terminology.';
  } else if (/drain|gutter|manhole|waterlog|stagnant|blocked drain|stormwater|flood/.test(text)) {
    category = 'drainage_issue';
    reasoning = 'Detected drainage blockage or waterlogging indicators.';
  } else if (/no water|shortage|dry tap|empty|supply cut|tanker|days without/.test(text)) {
    category = 'water_shortage';
    reasoning = 'Detected interruption or shortage in water supply.';
  } else if (/low pressure|weak flow|trickl|slow flow|pressure|upper floor/.test(text)) {
    category = 'low_water_pressure';
    reasoning = 'Detected reduced distribution pressure or weak flow indicators.';
  } else if (/leak|drip|seep|gushing|wasting|valve leak|meter leak/.test(text)) {
    category = 'water_leakage';
    reasoning = 'Detected leakage or seepage indicators.';
  }

  let priority: ComplaintPriority = 'medium';
  if (
    category === 'water_contamination' ||
    /hospital|school|emergency|flooding road|major burst|gushing|severe|3 days|4 days|no water since/.test(text)
  ) {
    priority = 'critical';
  } else if (
    category === 'pipeline_damage' ||
    category === 'water_shortage' ||
    /urgent|heavy|large|street flooded|entire building|whole street/.test(text)
  ) {
    priority = 'high';
  } else if (/minor|small|drip|intermittent|occasional/.test(text)) {
    priority = 'low';
  }

  return { category, priority, reasoning };
}

export function findSimilarComplaints(params: {
  title: string;
  description: string;
  locality?: string;
  latitude?: number;
  longitude?: number;
  category?: string;
  excludeId?: string;
}): DuplicateMatch[] {
  const rows = db
    .prepare(
      `SELECT id, title, description, category, locality, status, latitude, longitude, created_at
       FROM complaints
       WHERE status != 'resolved'
       ORDER BY created_at DESC
       LIMIT 100`
    )
    .all() as Array<{
    id: string;
    title: string;
    description: string;
    category: string;
    locality: string;
    status: string;
    latitude: number;
    longitude: number;
    created_at: string;
  }>;

  const queryText = `${params.title} ${params.description}`;
  const matches: DuplicateMatch[] = [];

  for (const row of rows) {
    if (params.excludeId && row.id === params.excludeId) continue;
    const sim = textSimilarity(queryText, `${row.title} ${row.description}`);
    let distKm: number | null = null;
    if (typeof params.latitude === 'number' && typeof params.longitude === 'number') {
      distKm = Number(haversineKm(params.latitude, params.longitude, row.latitude, row.longitude).toFixed(2));
    }
    const sameLocality = params.locality && row.locality === params.locality;
    const sameCategory = params.category && row.category === params.category;

    const score =
      sim * 0.65 +
      (sameLocality ? 0.2 : 0) +
      (sameCategory ? 0.1 : 0) +
      (distKm !== null && distKm < 0.8 ? 0.15 : 0);

    if (score >= 0.35 || (distKm !== null && distKm < 0.4 && sameCategory)) {
      matches.push({
        id: row.id,
        title: row.title,
        category: row.category,
        locality: row.locality,
        status: row.status,
        similarityScore: Math.min(0.99, Number(score.toFixed(2))),
        distanceKm: distKm,
        createdAt: row.created_at,
      });
    }
  }

  return matches.sort((a, b) => b.similarityScore - a.similarityScore).slice(0, 4);
}

async function callGemini(prompt: string, systemInstruction: string, jsonMode = false): Promise<string | null> {
  if (!config.geminiApiKey) return null;
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.geminiModel
    )}:generateContent?key=${encodeURIComponent(config.geminiApiKey)}`;

    const body: Record<string, unknown> = {
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: jsonMode ? 0.2 : 0.5,
        maxOutputTokens: 700,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    return text ? text.trim() : null;
  } catch {
    return null;
  }
}

export async function analyzeComplaint(params: {
  title: string;
  description: string;
  locality: string;
  latitude?: number;
  longitude?: number;
}): Promise<ComplaintAnalysisResult> {
  const rule = classifyByRules(params.title, params.description);
  const potentialDuplicates = findSimilarComplaints({
    title: params.title,
    description: params.description,
    locality: params.locality,
    latitude: params.latitude,
    longitude: params.longitude,
    category: rule.category,
  });

  const repeatRow = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM complaints
       WHERE locality = ? AND category = ? AND created_at >= datetime('now', '-30 days')`
    )
    .get(params.locality, rule.category) as { cnt: number };

  const systemInstruction = `You are AquaPulse AI, a municipal water management triage assistant.
Return STRICT JSON with keys: category, priority, summary, reasoning.
Allowed category values: ${COMPLAINT_CATEGORIES.join(', ')}.
Allowed priority values: low, medium, high, critical.
CRITICAL SAFETY RULE: Never declare water safe or definitively contaminated. Always recommend certified municipal lab testing when quality issues are described.
Keep summary under 28 words and reasoning under 35 words.`;

  const geminiText = await callGemini(
    `Title: ${params.title}\nDescription: ${params.description}\nLocality: ${params.locality}`,
    systemInstruction,
    true
  );

  if (geminiText) {
    try {
      const parsed = JSON.parse(geminiText) as {
        category?: string;
        priority?: string;
        summary?: string;
        reasoning?: string;
      };
      const category = (COMPLAINT_CATEGORIES as readonly string[]).includes(parsed.category || '')
        ? (parsed.category as ComplaintCategory)
        : rule.category;
      const priority = (['low', 'medium', 'high', 'critical'] as const).includes(
        (parsed.priority || '') as ComplaintPriority
      )
        ? (parsed.priority as ComplaintPriority)
        : rule.priority;

      return {
        category,
        priority,
        summary:
          parsed.summary ||
          `${params.title.trim()} reported in ${params.locality}; routed for field verification.`,
        recommendedDepartment: DEPARTMENTS[category],
        reasoning: parsed.reasoning || rule.reasoning,
        safetyNotice: SAFETY_DISCLAIMER,
        repeatIssueCountInLocality: repeatRow?.cnt ?? 0,
        potentialDuplicates,
        aiMode: 'gemini',
      };
    } catch {
      // Fallback below
    }
  }

  const shortDesc = params.description.trim().replace(/\s+/g, ' ');
  const summary =
    shortDesc.length > 110
      ? `${shortDesc.slice(0, 107)}... (${params.locality})`
      : `${params.title.trim()} — ${params.locality}`;

  return {
    category: rule.category,
    priority: rule.priority,
    summary,
    recommendedDepartment: DEPARTMENTS[rule.category],
    reasoning: rule.reasoning,
    safetyNotice: SAFETY_DISCLAIMER,
    repeatIssueCountInLocality: repeatRow?.cnt ?? 0,
    potentialDuplicates,
    aiMode: 'rule_based_fallback',
  };
}

export async function chatWithAquaBot(params: {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  language?: 'en' | 'hi' | 'mr';
}): Promise<{ reply: string; suggestions: string[]; aiMode: 'gemini' | 'rule_based_fallback' }> {
  const langLabel =
    params.language === 'hi'
      ? 'Respond clearly in Hindi (Devanagari script) unless the user asks in English.'
      : params.language === 'mr'
      ? 'Respond clearly in Marathi (Devanagari script) unless the user asks in English.'
      : 'Respond clearly and concisely in English.';

  const systemInstruction = `You are AquaBot, the friendly AI Water Assistant for AquaPulse ("Every Drop Matters. Every Voice Counts.").
You help citizens with: reporting water issues, tracking complaint IDs, water conservation tips, rainwater harvesting, water shortage preparedness, and understanding official water quality advisories.
${langLabel}
SAFETY RULES:
- Never claim tap water is definitely safe or definitely contaminated without certified laboratory test results.
- For suspected contamination, advise checking official municipal advisories, using boiled or verified safe drinking water as a precaution, and submitting a report for lab testing.
- Keep responses practical, structured with short bullets when helpful, and under 180 words.`;

  const historyText = (params.history || [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Citizen' : 'AquaBot'}: ${m.content}`)
    .join('\n');

  const geminiReply = await callGemini(
    `${historyText ? `Recent conversation:\n${historyText}\n\n` : ''}Citizen: ${params.message}`,
    systemInstruction,
    false
  );

  const defaultSuggestions = [
    'How do I report a water leakage?',
    'What should I do during a water shortage?',
    'How to track my complaint ID?',
    'Share daily water-saving tips',
  ];

  if (geminiReply) {
    return { reply: geminiReply, suggestions: defaultSuggestions, aiMode: 'gemini' };
  }

  // Transparent rule-based fallback when GEMINI_API_KEY is not configured
  const q = params.message.toLowerCase();
  let reply = '';
  let suggestions = defaultSuggestions;

  if (/leak|pipe|burst|report|complaint|submit/.test(q)) {
    reply =
      'To report a water leakage or pipeline issue:\n\n' +
      '1. Open **Submit Complaint** from the sidebar.\n' +
      '2. Choose **Water Leakage** or **Pipeline Damage**, add a clear title and description.\n' +
      '3. Pin the exact spot on the interactive map (or tap **Use My GPS**) and optionally upload a photo.\n' +
      '4. Click **Analyze with AI** to check duplicates and get department routing.\n' +
      '5. Submit to receive a unique tracking ID (e.g., `AQP-2026-XXXXXX`) and QR code.';
    suggestions = ['How to track my complaint ID?', 'How does duplicate detection work?', 'Share daily water-saving tips'];
  } else if (/track|status|id|qr|follow/.test(q)) {
    reply =
      'Tracking your AquaPulse complaint is quick:\n\n' +
      '• Go to **Track Complaint** and enter your unique ID (e.g., `AQP-2026-104A2B`).\n' +
      '• Or scan the QR code shown on your submission confirmation card.\n' +
      '• You will see live progress across five stages: **Submitted → Under Review → Assigned → In Progress → Resolved**, along with the assigned department and full history log.\n\n' +
      'Updates published by authorities reflect immediately in real time.';
    suggestions = ['How do I report a water leakage?', 'What do water quality advisories mean?'];
  } else if (/shortage|no water|tanker|dry|scarcity|cut/.test(q)) {
    reply =
      'During a local water shortage:\n\n' +
      '• Check **Water Alerts** for scheduled maintenance, repair timelines, or tanker dispatch notices in your ward.\n' +
      '• Store potable water in clean, covered containers for drinking and cooking first.\n' +
      '• Pause non-essential uses (car washing, lawn irrigation, pressure washing).\n' +
      '• Reuse RO reject water or vegetable rinse water for cleaning and plants.\n' +
      '• Confirm existing shortage reports on **Community** instead of filing duplicates so authorities see true urgency.';
    suggestions = ['Check water quality advisories', 'How to save water at home?', 'How do I report a water leakage?'];
  } else if (/quality|contaminat|safe|drink|boil|smell|dirty|brown|advisory/.test(q)) {
    reply =
      '**Safety Notice:** Neither AquaBot nor visual appearance alone can confirm whether water is safe or contaminated — **certified municipal lab testing is required**.\n\n' +
      'If you notice unusual odor, cloudiness, or discoloration:\n' +
      '• Check **Water Alerts** for verified municipal water quality advisories in your ward.\n' +
      '• As a precaution while waiting for official lab guidance, boil drinking water or use a verified safe source.\n' +
      '• Submit a **Water Contamination** report with location so the Water Quality Testing & Lab Division can collect a sample.';
    suggestions = ['How do I report a water leakage?', 'What should I do during a water shortage?'];
  } else if (/rain|harvest|roof|recharge/.test(q)) {
    reply =
      'Rainwater harvesting can save thousands of liters each monsoon:\n\n' +
      '• **Rooftop capture:** Channel terrace downpipes through a **first-flush diverter** (discards initial dust/debris).\n' +
      '• **Filtration:** Pass water through a sand-gravel-charcoal mesh chamber before storage.\n' +
      '• **Storage vs. Recharge:** Store for non-potable household uses, or direct overflow into a recharge pit to replenish groundwater.\n' +
      '• Visit the **Conservation** page to estimate your rooftop collection potential!';
    suggestions = ['Share daily water-saving tips', 'How to track my complaint ID?'];
  } else if (/save|conserv|tip|reduce|bill|household|meter/.test(q)) {
    reply =
      'High-impact daily water-saving habits:\n\n' +
      '• **Fix drips promptly:** A single dripping tap wastes up to 15–20 liters per day.\n' +
      '• **Install low-flow aerators:** Cuts faucet flow by ~30–40% without losing pressure feel.\n' +
      '• **Short showers & buckets:** Save 40–60 liters per bath.\n' +
      '• **Full loads only:** Run washing machines and dishwashers only when full.\n' +
      '• **Check hidden leaks:** Read your water meter overnight with all taps closed to spot silent underground leaks.';
    suggestions = ['Tell me about rainwater harvesting', 'What should I do during a water shortage?'];
  } else {
    reply =
      'I am **AquaBot**, your smart water assistant! I can help you with:\n\n' +
      '• Reporting leaks, pipeline damage, shortages, or suspected quality issues\n' +
      '• Tracking complaints with your unique ID or QR code\n' +
      '• Daily water conservation and rainwater harvesting tips\n' +
      '• Understanding official, verified water quality advisories\n\n' +
      '*(Note: Live Gemini AI is currently in local fallback mode because `GEMINI_API_KEY` is not set on the server.)*';
  }

  return { reply, suggestions, aiMode: 'rule_based_fallback' };
}

export async function generateMonthlySummary(stats: {
  total: number;
  resolved: number;
  pending: number;
  resolutionRate: number;
  avgResolutionHours: number;
  topCategory: string;
  topLocality: string;
  hotspots: Array<{ locality: string; count: number }>;
}): Promise<{ summary: string; recommendations: string[]; aiMode: 'gemini' | 'rule_based_fallback' }> {
  const prompt = `Generate a concise executive municipal water management summary and 3 actionable recommendations from these stats:
Total complaints: ${stats.total}
Resolved: ${stats.resolved} (${stats.resolutionRate}%)
Pending: ${stats.pending}
Avg resolution time: ${stats.avgResolutionHours} hours
Top category: ${stats.topCategory}
Most affected locality: ${stats.topLocality}
Hotspots: ${stats.hotspots.map((h) => `${h.locality} (${h.count})`).join(', ')}
Return strict JSON: { "summary": string, "recommendations": [string, string, string] }. Do not claim water safety without lab testing.`;

  const geminiText = await callGemini(
    prompt,
    'You are an urban water analytics advisor. Return concise, grounded executive summaries in strict JSON.',
    true
  );

  if (geminiText) {
    try {
      const parsed = JSON.parse(geminiText) as { summary?: string; recommendations?: string[] };
      if (parsed.summary && Array.isArray(parsed.recommendations)) {
        return {
          summary: parsed.summary,
          recommendations: parsed.recommendations.slice(0, 4),
          aiMode: 'gemini',
        };
      }
    } catch {
      // Fallback below
    }
  }

  return {
    summary: `Across ${stats.total} recorded reports, municipal teams resolved ${stats.resolved} (${stats.resolutionRate}%) with an average turnaround of ${stats.avgResolutionHours} hours. ${stats.topCategory.replace(/_/g, ' ')} represents the largest demand driver, with highest report concentration in ${stats.topLocality}. ${stats.pending} active cases remain queued for verification or field dispatch.`,
    recommendations: [
      `Prioritize preventive pipeline and pressure inspection in ${stats.topLocality} where repeated reports are clustering.`,
      `Pre-position rapid-repair teams for ${stats.topCategory.replace(/_/g, ' ')} complaints to cut average resolution time below ${Math.max(12, Math.round(stats.avgResolutionHours * 0.8))} hours.`,
      `Publish proactive ward-level maintenance advisories before scheduled shutoffs and route all quality-related reports through certified laboratory testing.`,
    ],
    aiMode: 'rule_based_fallback',
  };
}

export function generateAlertRecommendations(): Array<{
  locality: string;
  alertType: string;
  severity: 'info' | 'warning' | 'critical';
  suggestedTitle: string;
  suggestedMessage: string;
  openCount: number;
  reason: string;
}> {
  const clusters = db
    .prepare(
      `SELECT locality, category, COUNT(*) as cnt
       FROM complaints
       WHERE status != 'resolved'
       GROUP BY locality, category
       HAVING cnt >= 2
       ORDER BY cnt DESC
       LIMIT 5`
    )
    .all() as Array<{ locality: string; category: string; cnt: number }>;

  return clusters.map((c) => {
    const isQuality = c.category === 'water_contamination';
    const isShortage = c.category === 'water_shortage' || c.category === 'low_water_pressure';
    return {
      locality: c.locality,
      alertType: isQuality
        ? 'quality_advisory'
        : isShortage
        ? 'shortage_alert'
        : 'pipeline_repair',
      severity: isQuality ? 'critical' : c.cnt >= 3 ? 'warning' : 'info',
      suggestedTitle: isQuality
        ? `Precautionary Water Testing Notice — ${c.locality}`
        : isShortage
        ? `Elevated Low-Supply Reports — ${c.locality}`
        : `Active Repair Cluster — ${c.locality}`,
      suggestedMessage: isQuality
        ? `Multiple citizen reports (${c.cnt}) regarding water appearance or odor have been received in ${c.locality}. Municipal lab teams are verifying samples. Please await official certified test results.`
        : `There are ${c.cnt} active ${c.category.replace(/_/g, ' ')} reports in ${c.locality}. Field teams are investigating; residents may experience temporary supply disruption.`,
      openCount: c.cnt,
      reason: `${c.cnt} unresolved ${c.category.replace(/_/g, ' ')} reports clustered in this ward.`,
    };
  });
}
