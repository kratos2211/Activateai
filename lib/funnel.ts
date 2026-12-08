export type Row = {
  user_id: string; persona: string; event_name: string; timestamp: string;
  channel?: string; device?: string; error_type?: string;
};

/** A preset says which events form the funnel and which events are "things that got in the way". */
export type Preset = {
  id: string;
  steps: string[];
  valueStep: string;      // the step used for time-to-value
  finalLabel: string;     // plain name of the last step
  ttvLabel: string;
  signals: Record<string, { label: string; from: string }>; // event -> label + the step users must have reached to be at risk
};

export const PRESETS: Preset[] = [
  {
    id: "saas_basic",
    steps: ["signup_completed", "workspace_created", "integration_connected", "day_7_active"],
    valueStep: "integration_connected",
    finalLabel: "Active on day 7",
    ttvLabel: "Median time to first integration",
    signals: {},
  },
  {
    id: "crm_trial",
    steps: ["signup_completed", "contacts_added", "email_connected", "first_deal_created", "day_14_active"],
    valueStep: "first_deal_created",
    finalLabel: "Active on day 14",
    ttvLabel: "Median time to first deal",
    signals: {
      import_failed: { label: "Contact import failed", from: "signup_completed" },
      email_connect_failed: { label: "Email connection failed", from: "contacts_added" },
      feature_locked: { label: "Hit a locked feature", from: "contacts_added" },
      invite_unaccepted: { label: "Teammate invite not accepted", from: "first_deal_created" },
      help_opened: { label: "Opened help", from: "signup_completed" },
    },
  },
];

export type Filter = { persona?: string; channel?: string; device?: string };
export type StepMetric = { step: string; users: number; conversionPct: number; dropOffPct: number };
export type Metrics = { persona: string; totalUsers: number; steps: StepMetric[]; medianTtvHours: number | null };
export type SignalStat = {
  event: string; errorType: string; label: string; users: number; pctOfUsers: number;
  activeRateAffected: number; activeRateOthers: number; gapPts: number;
};

const r1 = (n: number) => Math.round(n * 10) / 10;
const on = (v?: string) => !!v && v !== "All";

type U = { persona: string; channel: string; device: string; t: Map<string, number>; sig: Set<string> };

function buildUsers(rows: Row[], preset: Preset, f: Filter): U[] {
  const per = new Map<string, U>();
  for (const r of rows) {
    const t = Date.parse(r.timestamp);
    if (isNaN(t) || !r.user_id) continue;
    let u = per.get(r.user_id);
    if (!u) { u = { persona: r.persona, channel: r.channel || "", device: r.device || "", t: new Map(), sig: new Set() }; per.set(r.user_id, u); }
    if (!u.channel && r.channel) u.channel = r.channel;
    if (!u.device && r.device) u.device = r.device;
    const prev = u.t.get(r.event_name);
    if (prev === undefined || t < prev) u.t.set(r.event_name, t);
    if (preset.signals[r.event_name]) u.sig.add(`${r.event_name}|${r.error_type || ""}`);
  }
  return [...per.values()].filter((u) =>
    (!on(f.persona) || u.persona === f.persona) &&
    (!on(f.channel) || u.channel === f.channel) &&
    (!on(f.device) || u.device === f.device));
}

/** TTV = median hours from the first step to the preset's value step. */
export function computeFunnel(rows: Row[], preset: Preset, f: Filter = {}): Metrics {
  const users = buildUsers(rows, preset, f);
  const S = preset.steps;
  const counts = S.map((s) => users.filter((u) => u.t.has(s)).length);
  const steps = S.map((step, i) => ({
    step, users: counts[i],
    conversionPct: r1((counts[i] / (counts[0] || 1)) * 100),
    dropOffPct: i === 0 || !counts[i - 1] ? 0 : r1((1 - counts[i] / counts[i - 1]) * 100),
  }));
  const h = users.filter((u) => u.t.has(S[0]) && u.t.has(preset.valueStep))
    .map((u) => (u.t.get(preset.valueStep)! - u.t.get(S[0])!) / 36e5).filter((x) => x >= 0).sort((a, b) => a - b);
  const mid = Math.floor(h.length / 2);
  const median = h.length ? (h.length % 2 ? h[mid] : (h[mid - 1] + h[mid]) / 2) : null;
  return { persona: on(f.persona) ? f.persona! : "All", totalUsers: counts[0], steps, medianTtvHours: median === null ? null : r1(median) };
}

/** For each problem event: how many users hit it, and how much less likely they were to reach the last step. */
export function computeSignals(rows: Row[], preset: Preset, f: Filter = {}): SignalStat[] {
  const users = buildUsers(rows, preset, f).filter((u) => u.t.has(preset.steps[0]));
  const last = preset.steps[preset.steps.length - 1];
  const keys = new Set<string>();
  users.forEach((u) => u.sig.forEach((k) => keys.add(k)));
  const out: SignalStat[] = [];
  keys.forEach((k) => {
    const [event, errorType = ""] = k.split("|");
    const pool = users.filter((u) => u.t.has(preset.signals[event].from));
    const hit = pool.filter((u) => u.sig.has(k)), rest = pool.filter((u) => !u.sig.has(k));
    if (hit.length < 3 || !rest.length) return;
    const ra = (hit.filter((u) => u.t.has(last)).length / hit.length) * 100;
    const ro = (rest.filter((u) => u.t.has(last)).length / rest.length) * 100;
    out.push({
      event, errorType, label: preset.signals[event].label, users: hit.length,
      pctOfUsers: r1((hit.length / pool.length) * 100),
      activeRateAffected: r1(ra), activeRateOthers: r1(ro), gapPts: r1(ro - ra),
    });
  });
  return out.sort((a, b) => b.users * b.gapPts - a.users * a.gapPts);
}

/** Index of the step (1..n-1) that loses the highest share of users from the step before it. */
export function worstStepIndex(m: Metrics): number {
  let w = 1;
  m.steps.forEach((s, i) => { if (i > 0 && s.dropOffPct > m.steps[w].dropOffPct) w = i; });
  return w;
}

export function detectPreset(rows: Row[]): Preset | null {
  const names = new Set(rows.map((r) => r.event_name));
  let best: Preset | null = null, score = 1;
  for (const p of PRESETS) {
    const s = p.steps.filter((x) => names.has(x)).length;
    if (s > score) { best = p; score = s; }
  }
  return best;
}

export function personasOf(rows: Row[]): string[] {
  const seen = new Map<string, Set<string>>();
  for (const r of rows) {
    if (!r.persona) continue;
    const s = seen.get(r.persona) ?? new Set<string>();
    s.add(r.user_id); seen.set(r.persona, s);
  }
  return [...seen.entries()].sort((a, b) => b[1].size - a[1].size).slice(0, 6).map(([p]) => p);
}

export function distinct(rows: Row[], key: "channel" | "device"): string[] {
  const s = new Set<string>();
  rows.forEach((r) => { const v = r[key]; if (v) s.add(v); });
  return [...s].sort();
}

/** 4-step sample kept for older files: exactly 100% / 68% / 24% / 18%. */
export function basicSample(): Row[] {
  const S = PRESETS[0].steps, P = ["Solo Founder", "Enterprise Team"];
  let seed = 42;
  const r = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const now = Date.now(), H = 36e5, rows: Row[] = [];
  const users = Array.from({ length: 500 }, (_, i) => {
    const persona = i % 2 === 0 ? P[0] : P[1];
    return { id: `u_${1000 + i}`, persona, key: r() + (persona === P[0] ? -0.1 : 0.1) };
  }).sort((a, b) => a.key - b.key);
  users.forEach((u, idx) => {
    const depth = idx < 90 ? 4 : idx < 120 ? 3 : idx < 340 ? 2 : 1;
    const t0 = now - (8 + r() * 30) * 24 * H;
    const t = [t0, t0 + (0.1 + r() * 6) * H, 0, t0 + (7 * 24 + r() * 12) * H];
    t[2] = t[1] + (1 + r() * 60) * H;
    for (let s = 0; s < depth; s++) rows.push({ user_id: u.id, persona: u.persona, event_name: S[s], timestamp: new Date(t[s]).toISOString() });
  });
  return rows;
}

function erf(x: number) {
  const s = Math.sign(x); x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
export const normCdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));

/** Two-sided, pooled two-proportion z-test. */
export function twoPropZ(x1: number, n1: number, x2: number, n2: number) {
  const p1 = x1 / n1, p2 = x2 / n2, p = (x1 + x2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  const z = se ? (p2 - p1) / se : 0;
  return { p1, p2, z, pValue: 2 * (1 - normCdf(Math.abs(z))) };
}
