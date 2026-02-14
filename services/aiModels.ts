
import { GoogleGenAI, Type } from "@google/genai";
import { Child, Resource, Donation } from '../types';

// Standard local mathematical models (Explainable & Auditable)
export type HealthStatus = 'Normal' | 'At Risk' | 'Critical';

export interface HealthAssessmentResult {
  bmi: number;
  status: HealthStatus;
  severityScore: number; // 0..100 (higher = more urgent)
  reasons: string[];
}

const uniquePush = (arr: string[], value: string) => {
  const v = String(value || '').trim();
  if (!v) return;
  if (!arr.includes(v)) arr.push(v);
};

export const analyzeHealthDetailed = (
  heightCm: number,
  weightKg: number,
  tempC: number,
  ageYears?: number,
  options?: { symptoms?: string[]; medicalCondition?: string },
): HealthAssessmentResult => {
  const heightM = Number.isFinite(heightCm) ? heightCm / 100 : 0;
  const bmiRaw = heightM > 0 ? (weightKg / (heightM * heightM)) : Number.NaN;
  const bmi = Number.isFinite(bmiRaw) ? parseFloat(bmiRaw.toFixed(2)) : 0;

  const toSeverity = (s: HealthStatus) => (s === 'Critical' ? 2 : (s === 'At Risk' ? 1 : 0));
  const fromSeverity = (n: number): HealthStatus => (n >= 2 ? 'Critical' : (n >= 1 ? 'At Risk' : 'Normal'));

  const reasons: string[] = [];
  let severity = 0;

  // Temperature thresholds (universal)
  if (Number.isFinite(tempC)) {
    const t = Number(tempC);
    if (t > 38.5) {
      severity = Math.max(severity, toSeverity('Critical'));
      uniquePush(reasons, `High fever (${t.toFixed(1)}°C)`);
    } else if (t > 37.5) {
      severity = Math.max(severity, toSeverity('At Risk'));
      uniquePush(reasons, `Fever (${t.toFixed(1)}°C)`);
    }

    // Hypothermia signals
    if (t < 35.0) {
      severity = Math.max(severity, toSeverity('Critical'));
      uniquePush(reasons, `Low temperature (${t.toFixed(1)}°C)`);
    } else if (t < 36.0) {
      severity = Math.max(severity, toSeverity('At Risk'));
      uniquePush(reasons, `Low temperature (${t.toFixed(1)}°C)`);
    }
  }

  // Symptoms-based triage (non-diagnostic)
  const symptoms = (options?.symptoms ?? [])
    .map(s => String(s || '').trim())
    .filter(Boolean);

  if (symptoms.length > 0) {
    const criticalKeywords = [
      'breathing',
      'shortness of breath',
      'breathless',
      'wheez',
      'seiz',
      'convulsion',
      'unconscious',
      'faint',
      'severe bleeding',
      'bleeding',
      'chest pain',
    ];
    const riskKeywords = [
      'cough',
      'diarr',
      'vomit',
      'rash',
      'pain',
      'headache',
      'injury',
      'wound',
      'sore throat',
      'appetite',
      'fatigue',
      'weak',
      'dizziness',
    ];

    const criticalHits: string[] = [];
    const riskHits: string[] = [];

    for (const s of symptoms) {
      const lowered = s.toLowerCase();
      if (criticalKeywords.some(k => lowered.includes(k))) {
        criticalHits.push(s);
        continue;
      }
      if (riskKeywords.some(k => lowered.includes(k))) {
        riskHits.push(s);
      }
    }

    if (criticalHits.length > 0) {
      severity = Math.max(severity, toSeverity('Critical'));
      uniquePush(reasons, `Severe symptom(s): ${criticalHits.slice(0, 3).join(', ')}`);
    } else if (riskHits.length > 0) {
      severity = Math.max(severity, toSeverity('At Risk'));
      uniquePush(reasons, `Symptom(s): ${riskHits.slice(0, 3).join(', ')}`);
    } else {
      // Unknown symptoms still indicate something was noted.
      severity = Math.max(severity, toSeverity('At Risk'));
      uniquePush(reasons, `Symptom(s) noted: ${symptoms.slice(0, 3).join(', ')}`);
    }
  }

  // Underlying medical condition note (non-diagnostic)
  const medicalConditionRaw = String(options?.medicalCondition ?? '').trim();
  if (medicalConditionRaw) {
    const cond = medicalConditionRaw.replace(/\s+/g, ' ');
    const lowered = cond.toLowerCase();

    const criticalCondKeywords = ['icu', 'critical', 'emergency', 'admitted', 'hospital', 'oxygen', 'surgery'];
    const highRiskKeywords = [
      'cancer',
      'leukemia',
      'heart',
      'cardiac',
      'kidney',
      'renal',
      'hiv',
      'tuberculosis',
      ' tb',
      'diabetes',
      'epilep',
      'seiz',
      'asthma',
      'sickle',
      'thalassemia',
    ];

    if (criticalCondKeywords.some(k => lowered.includes(k))) {
      severity = Math.max(severity, toSeverity('Critical'));
    } else {
      severity = Math.max(severity, toSeverity('At Risk'));
    }

    const isHighRisk = highRiskKeywords.some(k => lowered.includes(k));
    const preview = cond.length > 60 ? `${cond.slice(0, 60)}…` : cond;
    uniquePush(reasons, `Medical condition noted${isHighRisk ? ' (higher-risk)' : ''}: ${preview}`);
  }

  // BMI thresholds: use a child-appropriate curve to avoid marking most children as "Critical"
  // due to adult BMI cutoffs. We linearly interpolate between pediatric-friendly thresholds
  // (age ~5) and adult thresholds (age 18+).
  if (Number.isFinite(bmiRaw) && bmiRaw > 0) {
    const age = Number.isFinite(ageYears as number) ? Math.max(0, Number(ageYears)) : undefined;
    const isChild = typeof age === 'number' && age < 18;

    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

    // Adult cutoffs (kept for staff/unknown ages)
    let criticalUnder = 16;
    let riskUnder = 18.5;
    let riskOver = 25;
    let criticalOver = 30;

    if (isChild) {
      const t = clamp01(((age - 5) / (18 - 5)));
      // Pediatric-friendly lower BMI thresholds to reduce false "Critical" for normal child BMI.
      criticalUnder = lerp(13.0, 16.0, t);
      riskUnder = lerp(14.5, 18.5, t);
      riskOver = lerp(22.0, 25.0, t);
      criticalOver = lerp(28.0, 30.0, t);
    }

    if (bmiRaw < criticalUnder) {
      severity = Math.max(severity, toSeverity('Critical'));
      uniquePush(reasons, `Severe underweight (BMI ${Number.isFinite(bmi) ? bmi.toFixed(1) : 'n/a'})`);
    } else if (bmiRaw < riskUnder) {
      severity = Math.max(severity, toSeverity('At Risk'));
      uniquePush(reasons, `Underweight (BMI ${Number.isFinite(bmi) ? bmi.toFixed(1) : 'n/a'})`);
    } else if (bmiRaw > criticalOver) {
      severity = Math.max(severity, toSeverity('Critical'));
      uniquePush(reasons, `Severe overweight (BMI ${Number.isFinite(bmi) ? bmi.toFixed(1) : 'n/a'})`);
    } else if (bmiRaw > riskOver) {
      severity = Math.max(severity, toSeverity('At Risk'));
      uniquePush(reasons, `Overweight (BMI ${Number.isFinite(bmi) ? bmi.toFixed(1) : 'n/a'})`);
    }
  }

  if (reasons.length === 0) {
    uniquePush(reasons, "No concerning signals detected from vitals/symptoms.");
  }

  const status = fromSeverity(severity);
  const baseScore = status === 'Critical' ? 85 : (status === 'At Risk' ? 55 : 10);
  const severityScore = Math.min(100, baseScore + Math.min(15, Math.max(0, reasons.length - 1) * 4));

  return { bmi, status, severityScore, reasons };
};

export const analyzeHealth = (
  heightCm: number,
  weightKg: number,
  tempC: number,
  ageYears?: number
): { bmi: number; status: HealthStatus } => {
  const detailed = analyzeHealthDetailed(heightCm, weightKg, tempC, ageYears);
  return { bmi: detailed.bmi, status: detailed.status };
};

export const predictResource = (resource: Resource) => {
  const stock = Number.isFinite(resource.stock) ? Math.max(0, resource.stock) : 0;
  const usageRate = Number.isFinite(resource.usageRate) ? Math.max(0, resource.usageRate) : 0;

  const normalizedHistory = (resource.usageHistory ?? [])
    .filter((p): p is NonNullable<typeof p> => !!p && typeof p.date === 'string' && Number.isFinite(p.used))
    .map(p => ({ date: p.date, used: Math.max(0, Number(p.used)) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const recentWindow = 14;
  const recent = normalizedHistory.slice(Math.max(0, normalizedHistory.length - recentWindow));
  const recentMeanUsage = recent.length > 0
    ? (recent.reduce((acc, p) => acc + p.used, 0) / recent.length)
    : 0;
  const baselineUsage = usageRate > 0 ? usageRate : recentMeanUsage;

  // Fallback (no/insufficient history): usage-rate based forecast.
  if (normalizedHistory.length < 14 || baselineUsage <= 0) {
    const days = baselineUsage > 0 ? stock / baselineUsage : 0;
    const nextReq = baselineUsage * 30;
    return {
      daysRemaining: Math.floor(days),
      nextRequirement: Math.round(nextReq),
      costEstimate: Math.round(nextReq * 1.5),
      method: 'usage_rate' as const,
      historyDays: normalizedHistory.length,
      dailyUsageForecast: baselineUsage || undefined,
      trendPerDay: 0,
      r2: undefined,
    };
  }

  // --- Simple per-resource linear regression on daily usage ---
  // x: day index (0..n-1), y: units consumed on that day
  const ys = normalizedHistory.map(p => p.used);
  const n = ys.length;

  const meanY = ys.reduce((acc, v) => acc + v, 0) / n;
  const meanX = (n - 1) / 2;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = i - meanX;
    num += dx * (ys[i] - meanY);
    den += dx * dx;
  }

  const slope = den > 0 ? (num / den) : 0;
  const intercept = meanY - slope * meanX;

  // Compute R² as a rough goodness-of-fit signal.
  let ssRes = 0;
  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const yHat = intercept + slope * i;
    ssRes += Math.pow(ys[i] - yHat, 2);
    ssTot += Math.pow(ys[i] - meanY, 2);
  }
  const r2 = ssTot > 0 ? Math.max(0, Math.min(1, 1 - (ssRes / ssTot))) : undefined;

  // Forecast demand for next 30 days, clamped to non-negative usage.
  const horizonDays = 30;
  const startX = n;
  let forecast30 = 0;
  for (let d = 0; d < horizonDays; d++) {
    const yHat = intercept + slope * (startX + d);
    forecast30 += Math.max(0, yHat);
  }

  const dailyUsageForecast = forecast30 / horizonDays;

  // Simulate depletion to estimate days remaining under the forecasted trend.
  const maxSimDays = 365;
  let remaining = stock;
  let daysRemaining = 0;
  for (let d = 0; d < maxSimDays; d++) {
    const yHat = intercept + slope * (startX + d);
    const dailyUse = Math.max(0, yHat);

    // If the model predicts ~0 usage, fall back to usageRate rather than "infinite stock".
    const use = dailyUse > 0.01 ? dailyUse : baselineUsage;
    if (use <= 0) break;

    remaining -= use;
    daysRemaining = d + 1;
    if (remaining <= 0) break;
  }

  const nextReq = forecast30;
  return {
    daysRemaining: Math.max(0, Math.floor(daysRemaining)),
    nextRequirement: Math.round(nextReq),
    costEstimate: Math.round(nextReq * 1.5),
    method: 'linear_regression' as const,
    historyDays: normalizedHistory.length,
    dailyUsageForecast: Number.isFinite(dailyUsageForecast) ? dailyUsageForecast : undefined,
    trendPerDay: Number.isFinite(slope) ? slope : 0,
    r2,
  };
};

// Local rule-based education path inference.
export const getEducationPath = (child: Child): string => {
  const { marks, attendance, interests, recommendation } = child.education;
  if (marks > 85 && attendance > 90) return `Advanced Placement: ${interests[0] || 'Academic'} Focus`;
  if (marks < 50) return `Personalized Support: Remedial Track`;
  return recommendation || "Standard Curriculum";
};

export const detectFraud = (donation: Donation, history: Donation[]): boolean => {
  if (donation.amount > 100000) return true;
  if (history.length < 5) return false;
  const mean = history.reduce((acc, d) => acc + d.amount, 0) / history.length;
  const variance = history.reduce((acc, d) => acc + Math.pow(d.amount - mean, 2), 0) / history.length;
  const stdDev = Math.sqrt(variance);
  return donation.amount > mean + (3 * stdDev);
};

// --- ADVANCED AI ENGINE (Using Gemini as a proxy for Local LLM) ---

const getApiKey = (): string | null => {
  const rawKey = (process.env.API_KEY as string | undefined) ?? '';
  const key = rawKey.trim();

  if (!key) return null;

  const lowered = key.toLowerCase();
  if (
    lowered.includes('placeholder') ||
    lowered.includes('your_') ||
    lowered.includes('replace') ||
    lowered === 'place_holder_api_key' ||
    lowered === 'placeholder_api_key'
  ) {
    return null;
  }

  return key;
};

const getAIInstance = () => {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("AI_NOT_CONFIGURED");
  }
  return new GoogleGenAI({ apiKey });
};

const CHAT_MODEL_CANDIDATES = [
  'gemini-3-flash-preview',
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-1.5-flash',
  'gemini-1.5-flash-latest',
  'gemini-pro',
] as const;

const PRO_MODEL_CANDIDATES = [
  'gemini-3-pro-preview',
  'gemini-2.0-pro',
  'gemini-1.5-pro',
  'gemini-1.5-pro-latest',
  'gemini-pro',
] as const;

const localChatFallback = (query: string, data: { children: Child[]; resources: Resource[] }, includeConfigHint: boolean): string => {
  const q = query.trim().toLowerCase();

  const totalChildren = data.children.length;
  const totalResources = data.resources.length;
  const criticalChildren = data.children.filter(c => c.health?.status === 'Critical');
  const atRiskChildren = data.children.filter(c => c.health?.status === 'At Risk');
  const stressedChildren = data.children.filter(c => c.behavior?.sentiment === 'Stress');
  const lowStock = data.resources.filter(r => (r.prediction?.daysRemaining ?? Number.POSITIVE_INFINITY) < 3);

  const hint = includeConfigHint
    ? " AI is currently unavailable — set `GEMINI_API_KEY` in `.env.local`, then restart `npm run dev`."
    : "";

  if (!q || q === 'hi' || q === 'hello' || q === 'hey') {
    return `Hello. Current records: ${totalChildren} children, ${totalResources} inventory items.${hint}`;
  }

  if (q.includes('how many') && q.includes('child')) {
    return `There ${totalChildren === 1 ? 'is' : 'are'} ${totalChildren} child record${totalChildren === 1 ? '' : 's'} in the system.${hint}`;
  }

  if (q.includes('critical') || q.includes('urgent')) {
    if (criticalChildren.length === 0) return `No critical health cases recorded.${hint}`;
    return `Critical health cases: ${criticalChildren.map(c => c.name).join(', ')}.${hint}`;
  }

  if (q.includes('risk') || q.includes('at risk')) {
    if (atRiskChildren.length === 0) return `No "At Risk" health cases recorded.${hint}`;
    return `"At Risk" cases: ${atRiskChildren.map(c => c.name).join(', ')}.${hint}`;
  }

  if (q.includes('stress') || q.includes('behavior') || q.includes('mood')) {
    if (stressedChildren.length === 0) return `No stress-related behavior flags recorded.${hint}`;
    return `Behavior stress flags: ${stressedChildren.map(c => c.name).join(', ')}.${hint}`;
  }

  if (q.includes('resource') || q.includes('inventory') || q.includes('stock') || q.includes('restock')) {
    if (lowStock.length === 0) return `No inventory items are below 3 days remaining.${hint}`;
    return `Restock soon: ${lowStock.map(r => `${r.name} (${r.prediction.daysRemaining}d)`).join(', ')}.${hint}`;
  }

  if (q.includes('help') || q.includes('what can you do')) {
    return `I can answer questions from your saved records (children + inventory). Try: "How many children are enrolled?", "Any critical health cases?", "Which items need restock?".${hint}`;
  }

  if (totalChildren === 0 && totalResources === 0) {
    return `No records found yet. Add entries in Children / Inventory, then ask again.${hint}`;
  }

  return `I can help with child health/behavior flags and inventory status from your saved records. Try: "Any critical cases?" or "What needs restock?".${hint}`;
};

const tryGenerateText = async (args: {
  modelCandidates: readonly string[];
  request: Omit<Parameters<GoogleGenAI["models"]["generateContent"]>[0], "model">;
}): Promise<string> => {
  const ai = getAIInstance();
  let lastErr: unknown;

  for (const model of args.modelCandidates) {
    try {
      const response = await ai.models.generateContent({ ...args.request, model });
      return response.text ?? '';
    } catch (err) {
      lastErr = err;
      // Keep a breadcrumb without breaking the UX.
      console.warn(`[O360 AI] generateContent failed for model "${model}"`, err);
    }
  }

  console.error("[O360 AI] All model candidates failed.", lastErr);
  throw lastErr instanceof Error ? lastErr : new Error("AI_REQUEST_FAILED");
};

export const analyzeBehaviorAI = async (notes: string) => {
  try {
    const text = await tryGenerateText({
      modelCandidates: CHAT_MODEL_CANDIDATES,
      request: {
        contents: `Analyze these caretaker notes for an orphan child and return a JSON object with: 
        1. sentiment (Normal, Stress, or Aggression)
        2. score (1-5 severity)
        3. summary (one-line clinical summary)
        
        Notes: "${notes}"`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sentiment: { type: Type.STRING },
              score: { type: Type.NUMBER },
              summary: { type: Type.STRING }
            }
          }
        }
      }
    });

    const jsonStr = text.trim() || '{}';
    return JSON.parse(jsonStr);
  } catch {
    return { sentiment: 'Normal', score: 1, summary: 'AI unavailable. Manual review recommended.' };
  }
};

export const getSmartChatResponse = async (query: string, data: { children: Child[], resources: Resource[] }) => {
  const statusRank = (status: string | undefined) => {
    const s = (status || '').trim().toLowerCase();
    if (s === 'critical') return 2;
    if (s === 'at risk' || s === 'atrisk') return 1;
    return 0;
  };

  const sentimentRank = (sentiment: string | undefined) => {
    const s = (sentiment || '').trim().toLowerCase();
    if (s === 'aggression' || s === 'aggressive') return 2;
    if (s === 'stress' || s === 'stressed') return 1;
    return 0;
  };

  const formatNames = (names: string[], max = 10) => {
    const clean = names.map(n => String(n || '').trim()).filter(Boolean);
    if (clean.length === 0) return 'None';
    const shown = clean.slice(0, max).join(', ');
    const remaining = clean.length - max;
    return remaining > 0 ? `${shown} (+${remaining} more)` : shown;
  };

  const totalChildren = data.children.length;
  const totalResources = data.resources.length;

  const criticalChildren = data.children.filter(c => c.health?.status === 'Critical').map(c => c.name);
  const atRiskChildren = data.children.filter(c => c.health?.status === 'At Risk').map(c => c.name);
  const stressedChildren = data.children.filter(c => c.behavior?.sentiment === 'Stress').map(c => c.name);
  const aggressiveChildren = data.children.filter(c => c.behavior?.sentiment === 'Aggression').map(c => c.name);
  const lowAttendanceChildren = data.children.filter(c => Number(c.education?.attendance) < 75).map(c => c.name);
  const lowMarksChildren = data.children.filter(c => Number(c.education?.marks) < 50).map(c => c.name);

  const lowStockResources = data.resources
    .filter(r => {
      const days = Number(r.prediction?.daysRemaining);
      const stock = Number(r.stock);
      const threshold = Number(r.threshold);
      return (Number.isFinite(days) && days < 3) || (Number.isFinite(stock) && Number.isFinite(threshold) && stock <= threshold);
    })
    .sort((a, b) => Number(a.prediction?.daysRemaining ?? Number.POSITIVE_INFINITY) - Number(b.prediction?.daysRemaining ?? Number.POSITIVE_INFINITY));

  const childrenDigest = [...data.children]
    .sort((a, b) => {
      const aScore =
        (statusRank(a.health?.status) * 100) +
        (sentimentRank(a.behavior?.sentiment) * 30) +
        ((Number(a.education?.attendance) < 75) ? 10 : 0) +
        ((Number(a.education?.marks) < 50) ? 10 : 0);
      const bScore =
        (statusRank(b.health?.status) * 100) +
        (sentimentRank(b.behavior?.sentiment) * 30) +
        ((Number(b.education?.attendance) < 75) ? 10 : 0) +
        ((Number(b.education?.marks) < 50) ? 10 : 0);
      return bScore - aScore;
    })
    .slice(0, 25)
    .map(c => ({
      name: c.name,
      age: c.age,
      gender: c.gender,
      healthStatus: c.health?.status,
      bmi: c.health?.bmi,
      tempC: c.health?.temp,
      marks: c.education?.marks,
      attendance: c.education?.attendance,
      behaviorSentiment: c.behavior?.sentiment,
      behaviorScore: c.behavior?.score,
    }));

  const resourcesDigest = [...data.resources]
    .sort((a, b) => Number(a.prediction?.daysRemaining ?? Number.POSITIVE_INFINITY) - Number(b.prediction?.daysRemaining ?? Number.POSITIVE_INFINITY))
    .slice(0, 30)
    .map(r => ({
      name: r.name,
      category: r.category,
      stock: r.stock,
      unit: r.unit,
      threshold: r.threshold,
      daysRemaining: r.prediction?.daysRemaining,
      nextRequirement: r.prediction?.nextRequirement,
      method: r.prediction?.method,
      r2: r.prediction?.r2,
    }));

  const lowStockSummary = lowStockResources.slice(0, 12).map(r => {
    const days = r.prediction?.daysRemaining;
    return `${r.name} (${typeof days === 'number' ? `${days}d` : '?d'}, stock ${r.stock}${r.unit ? ` ${r.unit}` : ''})`;
  });

  const context = [
    'Context: OrphanageCare 360 database snapshot. Use ONLY this data.',
    `Children: total=${totalChildren}, critical=${criticalChildren.length}, atRisk=${atRiskChildren.length}, stress=${stressedChildren.length}, aggression=${aggressiveChildren.length}.`,
    `Critical children: ${formatNames(criticalChildren)}.`,
    `At-risk children: ${formatNames(atRiskChildren)}.`,
    `Behavior flags (stress): ${formatNames(stressedChildren)}.`,
    `Behavior flags (aggression): ${formatNames(aggressiveChildren)}.`,
    `Low attendance (<75%): ${formatNames(lowAttendanceChildren)}.`,
    `Low marks (<50): ${formatNames(lowMarksChildren)}.`,
    `Inventory: total=${totalResources}, lowStockOrSoonDeplete=${lowStockResources.length}.`,
    `Low stock / soon deplete (top): ${lowStockSummary.length ? lowStockSummary.join(', ') : 'None'}.`,
    `Children digest (top 25): ${JSON.stringify(childrenDigest)}.`,
    `Resources digest (top 30): ${JSON.stringify(resourcesDigest)}.`,
  ].join('\n');

  const hasKey = !!getApiKey();
  if (!hasKey) return localChatFallback(query, data, true);

  try {
    const text = await tryGenerateText({
      modelCandidates: CHAT_MODEL_CANDIDATES,
      request: {
        contents: `${context}\nUser Query: ${query}`,
        config: {
          systemInstruction: [
            "You are O360 Intelligence, an operations analyst for an orphanage manager.",
            "Rules: Use ONLY the provided context. Do not invent names, numbers, or events. If info is missing, say what you need.",
            "Style: Be concise but not bland. Start with a direct 1-sentence answer, then 3–6 bullet points with concrete numbers/names and recommended next steps.",
            "If the user question is ambiguous, ask exactly one clarifying question at the end.",
            "Output: plain text, no markdown tables/code blocks, keep it under ~1200 characters.",
          ].join('\n'),
          temperature: 0.4,
          topP: 0.9,
          maxOutputTokens: 260,
          presencePenalty: 0.2,
        }
      }
    });
    return text || localChatFallback(query, data, false);
  } catch {
    return localChatFallback(query, data, true);
  }
};

export const generateStrategicReport = async (data: { children: Child[], resources: Resource[] }) => {
  try {
    const text = await tryGenerateText({
      modelCandidates: PRO_MODEL_CANDIDATES,
      request: {
        contents: `Based on current data, provide a 3-point strategic priority list for the orphanage manager.
        Children Health: ${JSON.stringify(data.children.map(c => c.health.status))}
        Resource Status: ${JSON.stringify(data.resources.map(r => ({ n: r.name, d: r.prediction.daysRemaining })))}`,
        config: {
          thinkingConfig: { thinkingBudget: 2000 }
        }
      }
    });
    return text;
  } catch {
    return "AI unavailable. Please try again after configuring `GEMINI_API_KEY` in `.env.local`.";
  }
};

const OFFLINE_DONOR_QUOTES: string[] = [
  "Your kindness today becomes a child's safe tomorrow.",
  "One donation can turn fear into learning, and hunger into hope.",
  "Small gifts. Big futures. Help a child thrive.",
  "Be the reason a child believes the world can be gentle.",
  "Your support funds meals, medicine, and moments of childhood.",
  "Give what you can - watch a life change.",
  "Compassion is a currency that never loses value.",
  "A steady hand today builds a stronger generation tomorrow.",
  "Every contribution is a step from survival to dreams.",
  "Hope grows where generosity is planted.",
  "Your donation writes a brighter chapter in a child's story.",
  "Turn empathy into impact - support care that lasts.",
  "A child's future is shaped by the kindness we choose now.",
  "Help us replace hardship with opportunity.",
  "Together, we can make care consistent and childhood possible.",
  "Your giving keeps school, health, and home within reach.",
  "One act of giving can echo through a lifetime.",
  "Give today - because every child deserves to be protected.",
  "Your support is not charity; it's a lifeline.",
  "Be the bridge from struggle to stability.",
  "A warm meal is hope you can hold. Thank you for giving.",
  "Your donation helps a child wake up to safety, not uncertainty.",
  "When you give, you give time to heal and space to grow.",
  "A classroom begins with someone who cares. That someone can be you.",
  "Your support keeps lights on, books open, and hearts steady.",
  "Give once, impact daily.",
  "Every rupee becomes care, every care becomes confidence.",
  "Help a child trade worry for wonder.",
  "Your kindness builds routines that heal.",
  "Support today so a child can dream tomorrow.",
  "A small monthly gift can mean meals all month.",
  "Protect childhood. Fund care.",
  "Your donation turns empty shelves into stocked pantries.",
  "A safe bed is a powerful start. Thank you.",
  "Give with heart, and let hope do the rest.",
  "Your generosity keeps vaccines, checkups, and recovery within reach.",
  "Together we can turn crises into comebacks.",
  "A child should never choose between school and survival.",
  "You can be the quiet hero behind a child's loud future.",
  "Your giving is love made practical.",
  "Hope is built on consistent care - thank you for helping.",
  "A stronger community starts with protected children.",
  "Give now to keep learning uninterrupted.",
  "A book today can become a career tomorrow.",
  "Your support keeps caregivers equipped and children cared for.",
  "Kindness multiplies. Your donation proves it.",
  "A little help, a lot of healing.",
  "Your gift replaces uncertainty with stability.",
  "From food to medicine, your support becomes daily dignity.",
  "Be part of a child's support system.",
  "Give to fuel growth, health, and happiness.",
  "Your donation makes care reliable, not rare.",
  "Help us keep every child safe, fed, and learning.",
  "One contribution can change a child's trajectory.",
  "Support turns hard days into hopeful plans.",
  "Your generosity keeps doors open and futures wide.",
  "Give the gift of normal days.",
  "A child deserves calm mornings and hopeful nights.",
  "Your donation is a promise: you are not alone.",
  "Together, we can keep childhood intact.",
  "Give to strengthen health, education, and protection.",
  "Your kindness keeps the clinic stocked and the kitchen running.",
  "Be the reason a child feels seen.",
  "Give today to prevent tomorrow's emergencies.",
  "Your support helps every child belong.",
  "A consistent meal is a consistent chance.",
  "Your donation supports caregivers who never give up.",
  "Help turn attendance into achievement.",
  "Your generosity funds the basics that make everything else possible.",
  "Give so a child can focus on being a child.",
  "Your donation is a step toward safety for every child.",
  "Compassion builds resilience. Thank you for giving.",
  "Together, we can replace fear with faith.",
  "Your gift keeps school supplies in hands, not just hopes.",
  "Give with intention; impact with compassion.",
  "A stable home environment begins with you.",
  "Your support helps us respond quickly when a child needs help.",
  "Give to keep learning, laughter, and life moving forward.",
  "Your donation turns care into confidence.",
  "A healthier child, a brighter tomorrow - thank you.",
  "Support the small things that make life feel safe.",
  "Your generosity helps children heal from trauma with care and routine.",
  "Give a child the chance to grow without fear.",
  "Your donation keeps mentors present and children protected.",
  "Help keep meals regular and medicines ready.",
  "A little help can prevent a lot of harm.",
  "Your giving keeps doors open to education.",
  "Give today, and let tomorrow be kinder.",
  "Your donation supports safe spaces and supportive faces.",
  "Hope is practical: food, care, and education. Thank you.",
  "Be the steady support a child can count on.",
  "Your gift turns concern into care.",
  "Support transforms vulnerability into strength.",
  "Give so every child can feel secure, healthy, and hopeful.",
  "Your kindness keeps emergencies from becoming tragedies.",
  "Help us keep children in school and out of crisis.",
  "Your donation is a shelter made of compassion.",
  "Give to build resilience, one child at a time.",
  "Your support helps us provide care that is consistent and accountable.",
  "Thank you for turning empathy into action.",
];

const fnv1a32 = (input: string): number => {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

const getOfflineDailyDonorQuote = (date = new Date()): string => {
  const key = date.toDateString();
  const idx = fnv1a32(key) % OFFLINE_DONOR_QUOTES.length;
  return OFFLINE_DONOR_QUOTES[idx] || OFFLINE_DONOR_QUOTES[0];
};

export const getDailyInspirationalQuote = async () => {
  const todayKey = `inspirational_quote_${new Date().toDateString()}`;
  const offlineQuote = getOfflineDailyDonorQuote();

  try {
    const cached = typeof localStorage !== 'undefined' ? localStorage.getItem(todayKey) : null;
    if (cached) return cached;
  } catch {
    // Ignore storage errors (private mode, disabled storage, etc.)
  }

  try {
    const text = await tryGenerateText({
      modelCandidates: CHAT_MODEL_CANDIDATES,
      request: {
        contents: "Generate a short, powerful, and deeply moving inspirational quote (max 15 words) that encourages potential donors to help orphans. Focus on the theme that small acts of kindness change a child's entire world.",
        config: {
          systemInstruction: "You are a compassionate writer for a humanitarian NGO. Your goal is to evoke empathy and inspire action through brief, poetic language.",
        }
      }
    });

    const cleaned = (text || '').trim().replace(/^"+|"+$/g, '');
    const finalQuote = cleaned && cleaned.split(/\s+/).length <= 15 ? cleaned : offlineQuote;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(todayKey, finalQuote);
    } catch {
      // Ignore
    }
    return finalQuote;
  } catch (e) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(todayKey, offlineQuote);
    } catch {
      // Ignore
    }
    return offlineQuote;
  }
};
