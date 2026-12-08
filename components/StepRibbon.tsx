import { Metrics, worstStepIndex } from "@/lib/funnel";

export default function StepRibbon({ m }: { m: Metrics }) {
  const worst = worstStepIndex(m);
  return (
    <ol className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(120px, 1fr))` }}>
      {m.steps.map((s, i) => (
        <li key={s.step} className={`p-4 ${i === worst ? "bg-leak-soft" : "bg-white"}`}>
          <div className="text-xs font-medium text-muted">{s.step.replace(/_/g, " ")}</div>
          <div className="mt-1 text-2xl font-extrabold tracking-tight">{s.conversionPct}%</div>
          <div className="mt-1 text-xs text-muted">{s.users.toLocaleString()} users</div>
          {i > 0 && (
            <div className={`mt-2 inline-block rounded px-1.5 py-0.5 text-xs font-semibold ${i === worst ? "bg-leak text-white" : "bg-paper text-muted"}`}>
              {s.dropOffPct}% lost{i === worst ? ", biggest drop" : ""}
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
