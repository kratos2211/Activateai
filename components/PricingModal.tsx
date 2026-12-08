"use client";
import { useEffect } from "react";
import { Check, X } from "lucide-react";

export default function PricingModal({ open, reason, onClose, onUpgrade, busy }:
  { open: boolean; reason?: string; onClose: () => void; onUpgrade: () => void; busy: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);

  if (!open) return null;
  const free = ["3 AI diagnoses", "Up to 1,000 CSV rows", "Funnel analytics"];
  const pro = ["Unlimited AI diagnoses", "Unlimited CSV rows", "Webhook triggers", "A/B Test Simulator"];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4" role="dialog" aria-modal="true" aria-label="Pricing">
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-line px-6 py-5">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">Upgrade to Pro</h2>
            {reason ? <p className="mt-1 text-sm font-medium text-gold">{reason}</p> : <p className="mt-1 text-sm text-muted">Unlimited diagnoses and the A/B Experiment Lab.</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded p-1 text-muted hover:bg-paper"><X size={18} /></button>
        </div>
        <div className="grid sm:grid-cols-2">
          {[{ n: "Free", p: "$0", f: free, hi: false }, { n: "Pro", p: "$49", f: pro, hi: true }].map((t) => (
            <div key={t.n} className={`p-6 ${t.hi ? "bg-brand-soft" : ""}`}>
              <div className="text-sm font-semibold text-muted">{t.n}</div>
              <div className="mt-1 text-4xl font-extrabold tracking-tight">{t.p}<span className="text-sm font-medium text-muted">/mo</span></div>
              <ul className="mt-5 space-y-2.5 text-sm">
                {t.f.map((x) => <li key={x} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-brand" />{x}</li>)}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-line px-6 py-5">
          <button onClick={onUpgrade} disabled={busy} className="w-full rounded-lg bg-brand py-3 font-semibold text-white hover:bg-brand-dark disabled:opacity-60">
            {busy ? "Upgrading…" : "Simulate Pro Upgrade"}
          </button>
          <p className="mt-2 text-center text-xs text-muted">Demo only: no payment is taken. This sets your plan to PRO in SQLite.</p>
        </div>
      </div>
    </div>
  );
}
