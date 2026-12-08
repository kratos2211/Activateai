"use client";
import { CheckCircle2, Timer, XCircle } from "lucide-react";

export type Diagnosis = {
  provider?: string;
  result: null | {
    biggestBottleneck: { step: string; why: string };
    personaInsights: { persona: string; diagnosis: string }[];
    recommendedChecklist: { title: string; description: string }[];
    predictedLiftPct: number;
  };
  eval: { latencyMs: number; schemaValid: boolean; grounded: { passed: boolean; checked: number; ungrounded: number[] } };
};

function Check({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <div className="flex items-start gap-1.5">
      {ok ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-brand" /> : <XCircle size={15} className="mt-0.5 shrink-0 text-leak" />}
      <div><div className="text-xs font-semibold">{label}</div><div className="text-xs text-muted">{detail}</div></div>
    </div>
  );
}

export default function DiagnosisPanel({ d, loading }: { d: Diagnosis | null; loading: boolean }) {
  if (loading)
    return (
      <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Loading diagnosis">
        <div className="h-8 rounded bg-line" /><div className="h-20 rounded bg-line" />
        <div className="h-14 rounded bg-line" /><div className="h-14 rounded bg-line" /><div className="h-24 rounded bg-line" />
      </div>
    );
  if (!d) return <p className="text-sm text-muted">Run a diagnosis to see the biggest bottleneck, what each persona struggles with, and a 3-step checklist to fix it.</p>;

  const e = d.eval, r = d.result;
  const g = e.grounded;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3 border-b border-line pb-4">
        <div className="flex items-start gap-1.5">
          <Timer size={15} className="mt-0.5 shrink-0 text-muted" />
          <div><div className="text-xs font-semibold">Latency</div><div className="text-xs text-muted">{e.latencyMs.toLocaleString()} ms</div></div>
        </div>
        <Check ok={e.schemaValid} label="Schema" detail={e.schemaValid ? "Pass" : "Fail"} />
        <Check ok={e.schemaValid && g.passed} label="Grounded"
          detail={!e.schemaValid ? "n/a" : g.passed ? `Pass, ${g.checked} figures` : `Fail: ${g.ungrounded.join("%, ")}%`} />
      </div>
      {d.provider === "offline" && <p className="text-xs text-muted">Offline analysis: rules applied to your funnel numbers, no AI key set.</p>}

      {!r ? (
        <p className="text-sm text-leak">The response failed schema validation, so this run was not counted. Try again.</p>
      ) : (
        <>
          <section className="border-l-4 border-leak bg-leak-soft p-4">
            <h3 className="text-sm font-bold">Biggest bottleneck: {r.biggestBottleneck.step.replace(/_/g, " ")}</h3>
            <p className="mt-1 text-sm leading-relaxed">{r.biggestBottleneck.why}</p>
          </section>

          <section>
            <h3 className="text-sm font-bold">By persona</h3>
            <div className="mt-2 divide-y divide-line">
              {r.personaInsights.map((p) => (
                <div key={p.persona} className="py-3 first:pt-0">
                  <div className="text-sm font-semibold">{p.persona}</div>
                  <p className="mt-0.5 text-sm leading-relaxed text-muted">{p.diagnosis}</p>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-sm font-bold">Onboarding checklist</h3>
            <ol className="mt-3 space-y-4">
              {r.recommendedChecklist.map((c, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">{i + 1}</span>
                  <div><div className="text-sm font-semibold">{c.title}</div><div className="text-sm leading-relaxed text-muted">{c.description}</div></div>
                </li>
              ))}
            </ol>
          </section>

          <div className="flex items-baseline gap-3 rounded-lg bg-brand-soft p-4">
            <span className="text-3xl font-extrabold text-brand-dark">+{r.predictedLiftPct}%</span>
            <span className="text-sm text-brand-dark">predicted lift in the final step</span>
          </div>
        </>
      )}
    </div>
  );
}
