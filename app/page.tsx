"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import { Database, Filter, FlaskConical, Lock, Sparkles, Upload } from "lucide-react";
import FunnelChart from "@/components/FunnelChart";
import StepRibbon from "@/components/StepRibbon";
import KpiStrip from "@/components/KpiStrip";
import PricingModal from "@/components/PricingModal";
import DiagnosisPanel, { Diagnosis } from "@/components/DiagnosisPanel";
import ABLab from "@/components/ABLab";
import FrictionPanel from "@/components/FrictionPanel";
import { PRESETS, Preset, Row, basicSample, computeFunnel, computeSignals, detectPreset, distinct, personasOf } from "@/lib/funnel";
import { crmDataset } from "@/lib/crmSample";

type User = { plan: string; aiRuns: number };
const FREE_RUNS = 3, FREE_ROWS = 1000;

const Logo = () => (
  <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
    <rect width="28" height="28" rx="8" fill="#0B7A75" />
    <path d="M7 9h14l-5.2 6.2V20l-3.6 1.8v-6.6z" fill="#fff" />
  </svg>
);

const PREVIEW = [
  { label: "signup completed", pct: 100 },
  { label: "contacts added", pct: 58 },
  { label: "email connected", pct: 28, hot: true },
  { label: "first deal created", pct: 15 },
  { label: "day 14 active", pct: 12 },
];

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [source, setSource] = useState("");
  const [persona, setPersona] = useState("All");
  const [channel, setChannel] = useState("All");
  const [device, setDevice] = useState("All");
  const [diag, setDiag] = useState<Diagnosis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<{ open: boolean; reason?: string }>({ open: false });
  const [upgrading, setUpgrading] = useState(false);
  const [tab, setTab] = useState<"funnel" | "ab">("funnel");
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/user").then((r) => r.json()).then((u) => (u.error ? setError(u.error) : setUser(u))).catch(() => setError("Could not load your account."));
  }, []);
  const isPro = user?.plan === "PRO";
  const preset: Preset = useMemo(() => detectPreset(rows) ?? PRESETS[0], [rows]);
  const personas = useMemo(() => personasOf(rows), [rows]);
  const channels = useMemo(() => distinct(rows, "channel"), [rows]);
  const devices = useMemo(() => distinct(rows, "device"), [rows]);
  const metrics = useMemo(() => (rows.length ? computeFunnel(rows, preset, { persona, channel, device }) : null), [rows, preset, persona, channel, device]);
  const overall = useMemo(() => (rows.length ? computeFunnel(rows, preset) : null), [rows, preset]);
  const signals = useMemo(() => (rows.length ? computeSignals(rows, preset, { persona, channel, device }) : []), [rows, preset, persona, channel, device]);

  const load = (r: Row[], name: string) => { setRows(r); setSource(name); setDiag(null); setError(""); setPersona("All"); setChannel("All"); setDevice("All"); };

  const onFile = (f?: File) => {
    if (!f) return;
    Papa.parse<Row>(f, {
      header: true, skipEmptyLines: true,
      complete: (res) => {
        const cols = res.meta.fields ?? [];
        const missing = ["user_id", "persona", "event_name", "timestamp"].filter((c) => !cols.includes(c));
        if (missing.length) return setError(`CSV is missing columns: ${missing.join(", ")}.`);
        if (!isPro && res.data.length > FREE_ROWS)
          return setModal({ open: true, reason: `Free plan supports up to ${FREE_ROWS.toLocaleString()} rows. Your file has ${res.data.length.toLocaleString()}.` });
        load(res.data, f.name);
      },
      error: () => setError("Could not read that CSV file."),
    });
  };

  const diagnose = async () => {
    if (!rows.length) return;
    setLoading(true); setError("");
    try {
      const res = await fetch("/api/analyze", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rowCount: rows.length, metrics: [computeFunnel(rows, preset), ...personas.map((p) => computeFunnel(rows, preset, { persona: p }))], friction: computeSignals(rows, preset).slice(0, 8), finalLabel: preset.finalLabel }),
      });
      const data = await res.json();
      if (data.user) setUser(data.user);
      if (res.status === 402) setModal({ open: true, reason: "You've used all 3 free AI diagnoses." });
      else if (!res.ok) setError(data.error ?? "Diagnosis failed.");
      else setDiag(data);
    } catch { setError("Network error while running the diagnosis."); }
    finally { setLoading(false); }
  };

  const upgrade = async () => {
    setUpgrading(true);
    try {
      const res = await fetch("/api/user", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "upgrade" }) });
      if (res.ok) { setUser(await res.json()); setModal({ open: false }); } else setError("Upgrade failed.");
    } catch { setError("Upgrade failed."); }
    setUpgrading(false);
  };

  const openPricing = (reason?: string) => setModal({ open: true, reason });
  const baseline = overall ? overall.steps[overall.steps.length - 1].conversionPct : 0;
  const runsLeft = user ? Math.max(0, FREE_RUNS - user.aiRuns) : 0;

  return (
    <div className="min-h-screen">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-2.5"><Logo /><span className="text-lg font-extrabold tracking-tight">ActivateAI</span></div>
          <div className="flex items-center gap-3">
            <span className={`rounded-full px-3 py-1 text-sm font-medium ${isPro ? "bg-brand-soft text-brand-dark" : runsLeft === 0 && user ? "bg-leak-soft text-leak" : "bg-paper text-ink"}`}>
              {!user ? "Loading…" : isPro ? "Pro Plan - Unlimited AI Runs" : `Free Plan - ${runsLeft} AI Runs Left`}
            </span>
            {!isPro && <button onClick={() => openPricing()} className="rounded-lg bg-brand px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-brand-dark">Upgrade to Pro</button>}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-5 py-8">
        {error && <div role="alert" className="border-l-4 border-leak bg-leak-soft p-3 text-sm">{error}</div>}

        {!metrics ? (
          <section className="grid items-center gap-10 py-8 md:grid-cols-2">
            <div>
              <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">See where new users stall, then fix it.</h1>
              <p className="mt-4 max-w-md text-lg text-muted">Load a sample SaaS funnel and get a diagnosis in under 15 seconds, or upload your own event log.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <button onClick={() => load(crmDataset(250), "Sample CRM trial dataset")} className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-3 font-semibold text-white hover:bg-brand-dark"><Database size={18} />Load Sample SaaS Dataset</button>
                <button onClick={() => file.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-line bg-white px-5 py-3 font-semibold hover:bg-paper"><Upload size={18} />Upload CSV</button>
              </div>
              <p className="mt-3 text-sm text-muted">CSV columns: user_id, persona, event_name, timestamp (ISO 8601). Free plan: up to 1,000 rows.</p>
            </div>
            <div className="rounded-2xl border border-line bg-white p-6" aria-hidden="true">
              <div className="mb-4 text-sm font-semibold text-muted">Sample CRM free trial, 250 users</div>
              <div className="space-y-3">
                {PREVIEW.map((p) => (
                  <div key={p.label}>
                    <div className="mb-1 flex justify-between text-sm"><span>{p.label}</span><strong>{p.pct}%</strong></div>
                    <div className="h-3 rounded bg-paper"><div className={`h-3 rounded ${p.hot ? "bg-leak" : "bg-brand"}`} style={{ width: `${p.pct}%` }} /></div>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-sm text-muted">Most trial users never connect their email. That is the leak to fix.</p>
            </div>
          </section>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line">
              <div role="tablist" className="flex gap-6">
                {([["funnel", "Funnel", Filter], ["ab", "A/B Experiment Lab", FlaskConical]] as const).map(([k, l, Icon]) => (
                  <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                    className={`-mb-px flex items-center gap-2 border-b-2 pb-3 text-sm font-semibold ${tab === k ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink"}`}>
                    <Icon size={16} />{l}{k === "ab" && !isPro && <Lock size={13} />}
                  </button>
                ))}
              </div>
              <div className="flex gap-2 pb-2 text-sm">
                <button onClick={() => file.current?.click()} className="rounded-lg border border-line bg-white px-3 py-1.5 font-medium hover:bg-paper">Upload CSV</button>
                <button onClick={() => load(crmDataset(250), "Sample CRM trial dataset")} className="rounded-lg border border-line bg-white px-3 py-1.5 font-medium hover:bg-paper">Reload sample</button>
              </div>
            </div>

            {tab === "funnel" ? (
              <>
                <KpiStrip m={metrics} preset={preset} />
                <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px]">
                  <section className="rounded-2xl border border-line bg-white p-6">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-bold">Activation funnel</h2>
                        <p className="text-xs text-muted">{source}, {rows.length.toLocaleString()} events. The red bar is the step with the biggest drop.</p>
                      </div>
                      <div role="group" aria-label="Persona" className="flex rounded-lg border border-line bg-paper p-0.5 text-sm">
                        {["All", ...personas].map((p) => (
                          <button key={p} onClick={() => setPersona(p)} aria-pressed={persona === p}
                            className={`rounded-md px-3 py-1 font-medium ${persona === p ? "bg-ink text-white" : "text-muted hover:text-ink"}`}>{p}</button>
                        ))}
                      </div>
                    </div>
                    {(channels.length > 0 || devices.length > 0) && (
                      <div className="mb-3 flex flex-wrap gap-3 text-sm">
                        {channels.length > 0 && (
                          <label className="flex items-center gap-2 text-muted">Channel
                            <select value={channel} onChange={(e) => setChannel(e.target.value)} className="rounded-md border border-line bg-white px-2 py-1 text-ink">
                              {["All", ...channels].map((c) => <option key={c}>{c}</option>)}
                            </select>
                          </label>
                        )}
                        {devices.length > 0 && (
                          <label className="flex items-center gap-2 text-muted">Device
                            <select value={device} onChange={(e) => setDevice(e.target.value)} className="rounded-md border border-line bg-white px-2 py-1 text-ink">
                              {["All", ...devices].map((c) => <option key={c}>{c}</option>)}
                            </select>
                          </label>
                        )}
                      </div>
                    )}
                    <FunnelChart m={metrics} />
                    <div className="mt-5"><StepRibbon m={metrics} /></div>
                    {signals.length > 0 && <div className="mt-6"><FrictionPanel signals={signals} /></div>}
                  </section>

                  <aside className="self-start overflow-hidden rounded-2xl border border-line bg-white lg:sticky lg:top-6">
                    <div className="bg-ink px-5 py-4 text-white">
                      <h2 className="font-bold">Diagnosis</h2>
                      <p className="mt-0.5 text-sm text-white/70">Find the biggest leak and get a 3-step fix.</p>
                      <button onClick={diagnose} disabled={loading}
                        className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60">
                        <Sparkles size={16} />{loading ? "Diagnosing…" : "Diagnose Drop-Off with Claude"}
                      </button>
                    </div>
                    <div className="p-5"><DiagnosisPanel d={diag} loading={loading} /></div>
                  </aside>
                </div>
              </>
            ) : (
              <ABLab finalLabel={preset.finalLabel} baselinePct={baseline} suggestedLift={diag?.result?.predictedLiftPct}
                checklist={diag?.result?.recommendedChecklist.map((c) => c.title)} isPro={isPro}
                onUpgrade={() => openPricing("A/B Test Simulator is a Pro feature.")} />
            )}
          </>
        )}
        <input ref={file} type="file" accept=".csv" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      </main>
      <PricingModal open={modal.open} reason={modal.reason} onClose={() => setModal({ open: false })} onUpgrade={upgrade} busy={upgrading} />
    </div>
  );
}
