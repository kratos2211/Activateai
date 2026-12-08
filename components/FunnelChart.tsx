"use client";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Metrics, worstStepIndex } from "@/lib/funnel";

export default function FunnelChart({ m }: { m: Metrics }) {
  const worst = worstStepIndex(m);
  const data = m.steps.map((s) => ({ ...s, label: s.step.replace(/_/g, " ") }));
  return (
    <div className="h-72 w-full" role="img" aria-label="Funnel conversion by step">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 24, right: 8, left: -12, bottom: 0 }} barCategoryGap="22%">
          <CartesianGrid stroke="#DAE2E5" strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "#DAE2E5" }} tick={{ fontSize: 12, fill: "#5C6E73" }} />
          <YAxis unit="%" domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#5C6E73" }} />
          <Tooltip
            cursor={{ fill: "rgba(11,122,117,0.06)" }}
            formatter={(v: number, _n: string, p: any) => [`${v}% (${p.payload.users} users, ${p.payload.dropOffPct}% lost vs previous step)`, "Conversion"]}
          />
          <Bar dataKey="conversionPct" radius={[4, 4, 0, 0]}>
            {data.map((_, i) => (
              <Cell key={i} fill={i === worst ? "#D9482B" : "#0B7A75"} fillOpacity={i === worst ? 1 : 1 - i * 0.15} />
            ))}
            <LabelList dataKey="conversionPct" position="top" formatter={(v: any) => `${v}%`} style={{ fontSize: 13, fontWeight: 700, fill: "#10262B" }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
