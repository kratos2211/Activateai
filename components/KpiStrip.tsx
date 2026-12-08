import { Metrics, Preset, worstStepIndex } from "@/lib/funnel";

export default function KpiStrip({ m, preset }: { m: Metrics; preset: Preset }) {
  const last = m.steps[m.steps.length - 1];
  const w = m.steps[worstStepIndex(m)];
  const items = [
    { label: "Users in funnel", value: m.totalUsers.toLocaleString(), note: m.persona === "All" ? "All customer types" : m.persona },
    { label: preset.finalLabel, value: `${last.conversionPct}%`, note: `${last.users.toLocaleString()} users` },
    { label: preset.ttvLabel, value: m.medianTtvHours === null ? "n/a" : `${m.medianTtvHours} h`, note: "From signup" },
    { label: "Biggest drop", value: `${w.dropOffPct}%`, note: `Lost before ${w.step.replace(/_/g, " ")}`, bad: true },
  ];
  return (
    <dl className="grid grid-cols-2 gap-y-5 lg:grid-cols-4">
      {items.map((k) => (
        <div key={k.label} className="lg:border-l lg:border-line lg:pl-6 lg:first:border-l-0 lg:first:pl-0">
          <dt className="text-sm text-muted">{k.label}</dt>
          <dd className={`mt-1 text-3xl font-extrabold tracking-tight ${k.bad ? "text-leak" : ""}`}>{k.value}</dd>
          <dd className="mt-0.5 text-xs text-muted">{k.note}</dd>
        </div>
      ))}
    </dl>
  );
}
