import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { prisma, getUser, FREE_RUNS, FREE_ROWS } from "@/lib/prisma";

const SYSTEM = `You are a PLG onboarding analyst. Reply with ONLY one JSON object (no markdown, no prose) of this exact shape:
{"biggestBottleneck":{"step":string,"why":string},
 "personaInsights":[{"persona":string,"diagnosis":string}],
 "recommendedChecklist":[{"title":string,"description":string}],
 "predictedLiftPct":number}
Rules: recommendedChecklist has exactly 3 items. personaInsights has one item per persona in the input. When you cite a percentage in biggestBottleneck or personaInsights it must appear in the input data. The input has "metrics" (funnel per customer type, first item is All) and "friction" (problems customers hit, with the share who finished the trial if they hit it vs not). Name the biggest bottleneck, tie it to the most damaging friction when one applies, and make the checklist fix those causes. predictedLiftPct is your estimated relative % lift in the final funnel step named finalLabel (a plain number).`;

type Result = {
  biggestBottleneck: { step: string; why: string };
  personaInsights: { persona: string; diagnosis: string }[];
  recommendedChecklist: { title: string; description: string }[];
  predictedLiftPct: number;
};

const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;
function validate(o: any): Result | null {
  if (!o || !isStr(o.biggestBottleneck?.step) || !isStr(o.biggestBottleneck?.why)) return null;
  if (!Array.isArray(o.personaInsights) || !o.personaInsights.length) return null;
  if (!o.personaInsights.every((p: any) => isStr(p?.persona) && isStr(p?.diagnosis))) return null;
  if (!Array.isArray(o.recommendedChecklist) || o.recommendedChecklist.length !== 3) return null;
  if (!o.recommendedChecklist.every((c: any) => isStr(c?.title) && isStr(c?.description))) return null;
  if (typeof o.predictedLiftPct !== "number" || !isFinite(o.predictedLiftPct)) return null;
  return o as Result;
}
const nums = (o: unknown, out: number[] = []): number[] => {
  if (typeof o === "number") out.push(o);
  else if (o && typeof o === "object") Object.values(o).forEach((v) => nums(v, out));
  return out;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const label = (s: string) => s.replace(/_/g, " ");

/** POST with automatic retry when the provider is busy (429/5xx). */
async function postWithRetry(url: string, init: RequestInit, tries = 4) {
  let last: any = null;
  for (let i = 0; i < tries; i++) {
    const res = await fetch(url, init);
    const body = await res.json().catch(() => ({}));
    if (res.ok) return body;
    last = body;
    if (![429, 500, 502, 503, 504].includes(res.status) || i === tries - 1)
      throw new Error(body?.error?.message ?? `Provider error ${res.status}`);
    await sleep(1500 * (i + 1));
  }
  throw new Error(last?.error?.message ?? "Provider is busy. Try again shortly.");
}

const chat = (url: string, key: string, model: string, metrics: unknown, json: boolean) =>
  postWithRetry(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: SYSTEM }, { role: "user", content: JSON.stringify(metrics) }],
      temperature: 0.2,
      ...(json ? { response_format: { type: "json_object" } } : {}),
    }),
  }).then((j) => (j?.choices?.[0]?.message?.content as string) ?? "");

async function callGemini(metrics: unknown): Promise<string> {
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const j = await postWithRetry(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: "user", parts: [{ text: JSON.stringify(metrics) }] }],
      generationConfig: { responseMimeType: "application/json" },
    }),
  });
  return j?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

async function callClaude(metrics: unknown): Promise<string> {
  const msg = await new Anthropic().messages.create({
    model: process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514",
    max_tokens: 1500, system: SYSTEM,
    messages: [{ role: "user", content: JSON.stringify(metrics) }],
  });
  return msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
}

/** Offline mode: rule-based diagnosis computed from the funnel numbers. No API key, no network. */
function offline(metrics: any[], friction: any[], finalLabel: string): string {
  const worst = (m: any) => {
    const s = m.steps.slice(1).map((x: any, i: number) => ({ from: m.steps[i], to: x }));
    return s.reduce((a: any, b: any) => (b.to.dropOffPct > a.to.dropOffPct ? b : a));
  };
  const all = metrics[0], w = worst(all);
  const lastStep = all.steps[all.steps.length - 1];
  const insights = metrics.slice(1).map((m: any) => {
    const pw = worst(m);
    return {
      persona: m.persona,
      diagnosis: `${m.persona} users lose the most at ${label(pw.to.step)}: ${pw.to.dropOffPct}% drop off after ${label(pw.from.step)}, leaving ${pw.to.conversionPct}% of signups. Only ${m.steps[m.steps.length - 1].conversionPct}% reach ${label(m.steps[m.steps.length - 1].step)}.`,
    };
  });
  const f = friction[0];
  const fx = f ? ` ${f.label}${f.errorType ? ` (${label(f.errorType)})` : ""} hit ${f.pctOfUsers}% of at-risk users; only ${f.activeRateAffected}% of them finished versus ${f.activeRateOthers}% of the rest.` : "";
  const result: Result = {
    biggestBottleneck: {
      step: w.to.step,
      why: `${w.to.dropOffPct}% of users who reach ${label(w.from.step)} never reach ${label(w.to.step)}. Conversion falls from ${w.from.conversionPct}% to ${w.to.conversionPct}%, the steepest drop in the funnel, and only ${lastStep.conversionPct}% reach ${finalLabel.toLowerCase()}.${fx}`,
    },
    personaInsights: insights.length ? insights : [{ persona: all.persona, diagnosis: `Overall, ${w.to.dropOffPct}% drop off at ${label(w.to.step)}.` }],
    recommendedChecklist: [
      { title: `Guide users straight to ${label(w.to.step)}`, description: `Show a single prominent call to action right after ${label(w.from.step)} that leads to ${label(w.to.step)}.` },
      f
        ? { title: `Fix: ${f.label.toLowerCase()}${f.errorType ? ` (${label(f.errorType)})` : ""}`, description: `Show a plain-language fix at the moment it happens and offer a one-click way around it. Today ${f.activeRateAffected}% of affected users finish versus ${f.activeRateOthers}%.` }
        : { title: "Remove setup friction", description: "Offer templates or one-click defaults so users reach their first success in minutes, not hours." },
      { title: "Nudge users who stall", description: "Email or in-app reminder to anyone who has not completed the next step, linking directly to it." },
    ],
    predictedLiftPct: Math.max(5, Math.min(60, Math.round(w.to.dropOffPct * 0.4))),
  };
  return JSON.stringify(result);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { rowCount } = body;
    const metrics: any[] = body.metrics;
    const friction: any[] = Array.isArray(body.friction) ? body.friction : [];
    const finalLabel: string = typeof body.finalLabel === "string" ? body.finalLabel : "final step";
    const input = { finalLabel, metrics, friction };
    if (!Array.isArray(metrics) || !metrics.length) return NextResponse.json({ error: "No funnel metrics provided." }, { status: 400 });
    const user = await getUser();
    if (user.plan !== "PRO" && (user.aiRuns >= FREE_RUNS || Number(rowCount) > FREE_ROWS))
      return NextResponse.json({ error: "Free plan limit reached.", code: "LIMIT", user }, { status: 402 });

    const e = process.env;
    const realClaude = !!e.ANTHROPIC_API_KEY && !e.ANTHROPIC_API_KEY.includes("your_key_here");
    const provider = e.OPENROUTER_API_KEY ? "openrouter" : e.GROQ_API_KEY ? "groq" : e.GEMINI_API_KEY ? "gemini" : realClaude ? "claude" : "offline";

    const t0 = Date.now();
    const text =
      provider === "openrouter" ? await chat("https://openrouter.ai/api/v1/chat/completions", e.OPENROUTER_API_KEY!, e.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free", input, false)
      : provider === "groq" ? await chat("https://api.groq.com/openai/v1/chat/completions", e.GROQ_API_KEY!, e.GROQ_MODEL || "llama-3.3-70b-versatile", input, true)
      : provider === "gemini" ? await callGemini(input)
      : provider === "claude" ? await callClaude(input)
      : offline(metrics, friction, finalLabel);
    const latencyMs = Date.now() - t0;

    let parsed: unknown = null;
    try { parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)); } catch {}
    const result = validate(parsed);
    if (!result)
      return NextResponse.json({ result: null, eval: { latencyMs, schemaValid: false, grounded: { passed: false, checked: 0, ungrounded: [] } }, user });

    // Groundedness: every "NN%" cited in bottleneck + persona diagnoses must match a number in the input (±0.6).
    const allowed = nums(input);
    const prose = [result.biggestBottleneck.why, ...result.personaInsights.map((p) => p.diagnosis)].join(" ");
    const cited = [...prose.matchAll(/\d+(?:\.\d+)?(?=\s*%)/g)].map((m) => Number(m[0]));
    const ungrounded = cited.filter((c) => !allowed.some((a) => Math.abs(a - c) <= 0.6));
    const updated = user.plan === "PRO" ? user : await prisma.user.update({ where: { id: "demo" }, data: { aiRuns: { increment: 1 } } });

    return NextResponse.json({
      result, user: updated, provider,
      eval: { latencyMs, schemaValid: true, grounded: { passed: ungrounded.length === 0, checked: cited.length, ungrounded } },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message ?? "Analysis failed." }, { status: 500 });
  }
}
