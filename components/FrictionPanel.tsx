import { SignalStat } from "@/lib/funnel";

const nice = (s: string) => s.replace(/_/g, " ");

export default function FrictionPanel({ signals }: { signals: SignalStat[] }) {
  if (!signals.length) return null;
  const top = signals.slice(0, 6);
  return (
    <section className="rounded-2xl border border-line bg-white p-6">
      <h2 className="font-bold">What got in their way</h2>
      <p className="mt-0.5 text-xs text-muted">
        Problems customers hit during the trial, and how much less likely they were to finish it. Only users who reached the step before the problem are compared.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-muted">
              <th className="py-2 pr-3 font-medium">Problem</th>
              <th className="py-2 pr-3 font-medium">Hit it</th>
              <th className="py-2 pr-3 font-medium">Finished trial if hit</th>
              <th className="py-2 font-medium">If not</th>
            </tr>
          </thead>
          <tbody>
            {top.map((s) => (
              <tr key={s.event + s.errorType} className="border-b border-line last:border-0">
                <td className="py-2.5 pr-3">
                  <div className="font-semibold">{s.label}</div>
                  {s.errorType && <div className="text-xs text-muted">{nice(s.errorType)}</div>}
                </td>
                <td className="py-2.5 pr-3">{s.users} <span className="text-muted">({s.pctOfUsers}%)</span></td>
                <td className="py-2.5 pr-3 font-bold text-leak">{s.activeRateAffected}%</td>
                <td className="py-2.5">{s.activeRateOthers}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
