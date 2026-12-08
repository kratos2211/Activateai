"use client";
import { useState } from "react";
import { Lock } from "lucide-react";
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { twoPropZ } from "@/lib/funnel";

const binom = (n: number, p: number) => {
  const u = () => Math.random() || 1e-9;
  const z = Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
  return Math.max(0, Math.min(n, Math.round(n * p + z * Math.sqrt(n * p * (1 - p)))));
};

type Out = ReturnType<typeof twoPropZ> & { x1: number; x2: number };

export default function ABLab({ baselinePct, suggestedLift, checklist, isPro, onUpgrade, finalLabel = "day-7 activation" }:
  { finalLabel?: string; baselinePct: number; suggestedLift?: number; checklist?: string[]; isPro: boolean; onUpgrade: () => void }) {
  const [n, setN] = useState(2000);
  const [lift, setLift] = useState(Math.min(100, Math.max(1, Math.round(suggestedLift ?? 25))));
  const [out, setOut] = useState<Out | null>(null);

  if (!isPro)
    return (
      <div className="rounded-2xl border border-dashed border-line bg-white p-12 text-center">
        <Lock className="mx-auto text-muted" />
        <h3 className="mt-3 text-lg font-bold">A/B Experiment Lab is a Pro feature</h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted">Test Claude's onboarding checklist against your baseline and see if the lift is statistically significant.</p>
        <button onClick={onUpgrade} className="mt-5 rounded-lg bg-brand px-5 py-2.5 font-semibold text-white hover:bg-brand-dark">Upgrade to Pro</button>
      </div>
    );

  const pBase = baselinePct / 100, pVar = Math.min(0.99, pBase * (1 + lift / 100));
  const run = () => { const x1 = binom(n, pBase), x2 = binom(n, pVar); setOut({ ...twoPropZ(x1, n, x2, n), x1, x2 }); };
  const ship = !!out && out.pValue < 0.05 && out.p2 > out.p1;
  const conf = out ? Math.max(0, (1 - out.pValue) * 100) : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <section className="rounded-2xl border border-line bg-white p-6">
        <h2 className="font-bold">Experiment setup</h2>
        <p className="mt-1 text-sm text-muted">
          {checklist?.length ? <>Variant: {checklist.join(", then ")}.</> : "Run a diagnosis first to test Claude's checklist. You can still simulate without it."}
        </p>
        <div className="mt-5 text-sm">Baseline {finalLabel.toLowerCase()} <strong className="ml-1 text-lg">{baselinePct}%</strong></div>
        <label className="mt-5 block text-sm font-medium">Sample size per group: <strong>{n.toLocaleString()}</strong>
          <input type="range" min={200} max={20000} step={100} value={n} onChange={(e) => setN(+e.target.value)} className="mt-2 w-full accent-brand" /></label>
        <label className="mt-4 block text-sm font-medium">Expected relative lift: <strong>{lift}%</strong>
          <input type="range" min={1} max={100} value={lift} onChange={(e) => setLift(+e.target.value)} className="mt-2 w-full accent-brand" /></label>
        <button onClick={run} className="mt-6 w-full rounded-lg bg-ink py-3 font-semibold text-white hover:bg-black">Run simulation</button>
        <p className="mt-2 text-xs text-muted">Each run draws random outcomes for both groups, then applies a pooled two-proportion z-test. Run it several times to see how sample size changes the result.</p>
      </section>

      <section className="rounded-2xl border border-line bg-white p-6">
        {!out ? (
          <p className="text-sm text-muted">Set a sample size and expected lift, then run the simulation.</p>
        ) : (
          <div className="space-y-5">
            <div className={`rounded-lg p-4 ${ship ? "bg-brand-soft text-brand-dark" : "bg-gold-soft text-gold"}`}>
              <div className="text-2xl font-extrabold">{ship ? "Ship Variant" : "Keep Testing"}</div>
              <p className="mt-1 text-sm">{ship ? "Significant at 95% with a positive lift." : "Not significant at 95% yet. Increase the sample size or collect more traffic."}</p>
            </div>

            <div className="h-40" role="img" aria-label="Control versus variant activation rate">
              <ResponsiveContainer>
                <BarChart data={[{ name: "Control", rate: out.p1 * 100 }, { name: "Variant", rate: out.p2 * 100 }]} layout="vertical" margin={{ left: 8, right: 48 }}>
                  <XAxis type="number" hide domain={[0, "dataMax"]} />
                  <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={64} tick={{ fontSize: 13, fill: "#10262B" }} />
                  <Bar dataKey="rate" radius={[0, 4, 4, 0]} barSize={28}>
                    <Cell fill="#5C6E73" /><Cell fill="#0B7A75" />
                    <LabelList dataKey="rate" position="right" formatter={(v: any) => `${Number(v).toFixed(2)}%`} style={{ fontSize: 13, fontWeight: 700, fill: "#10262B" }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div>
              <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">Confidence</span><strong>{conf.toFixed(1)}%</strong></div>
              <div className="relative h-2.5 rounded-full bg-line">
                <div className={`h-full rounded-full ${ship ? "bg-brand" : "bg-gold"}`} style={{ width: `${Math.min(100, conf)}%` }} />
                <div className="absolute -top-1 h-[18px] w-0.5 bg-ink" style={{ left: "95%" }} />
              </div>
              <div className="mt-1 text-xs text-muted">The marker is the 95% level needed to ship.</div>
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 border-t border-line pt-4 text-sm sm:grid-cols-4">
              <div><dt className="text-muted">Control</dt><dd className="font-semibold">{out.x1}/{n}</dd></div>
              <div><dt className="text-muted">Variant</dt><dd className="font-semibold">{out.x2}/{n}</dd></div>
              <div><dt className="text-muted">z-score</dt><dd className="font-semibold">{out.z.toFixed(3)}</dd></div>
              <div><dt className="text-muted">p-value</dt><dd className="font-semibold">{out.pValue < 0.0001 ? "<0.0001" : out.pValue.toFixed(4)}</dd></div>
            </dl>
          </div>
        )}
      </section>
    </div>
  );
}
