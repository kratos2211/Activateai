import type { Row } from "./funnel";

/** Simulated CRM free-trial event log. All numbers are made up; this is not any real company's data. */
type Cfg = {
  prefix: string; share: number;
  importTry: number; importFail: number; importRetry: number; manual: number;
  emailTry: number; emailFail: number; emailRetry: number; emailDelay: number;
  deal: number; dealDelay: number; invite: number; accept: number; day14: number;
  locked: number; helpResolve: number; business: boolean;
  importErrs: [string, number][]; emailErrs: [string, number][]; channels: [string, number][];
};

const CFG: Record<string, Cfg> = {
  "Freelancer": {
    prefix: "F", share: 0.36, importTry: 0.30, importFail: 0.45, importRetry: 0.25, manual: 0.50,
    emailTry: 0.65, emailFail: 0.08, emailRetry: 0.5, emailDelay: 3, deal: 0.70, dealDelay: 8,
    invite: 0.03, accept: 0.5, day14: 0.72, locked: 0.20, helpResolve: 0.30, business: false,
    importErrs: [["date_format", 0.45], ["duplicate_rows", 0.35], ["column_mismatch", 0.20]],
    emailErrs: [["two_factor_timeout", 0.7], ["blocked_by_admin", 0.3]],
    channels: [["Organic Search", 0.4], ["Google Ads", 0.3], ["Referral", 0.2], ["Partner", 0.1]],
  },
  "Small Business Owner": {
    prefix: "B", share: 0.40, importTry: 0.65, importFail: 0.50, importRetry: 0.30, manual: 0.55,
    emailTry: 0.60, emailFail: 0.15, emailRetry: 0.5, emailDelay: 4, deal: 0.55, dealDelay: 20,
    invite: 0.50, accept: 0.45, day14: 0.70, locked: 0.15, helpResolve: 0.30, business: false,
    importErrs: [["column_mismatch", 0.40], ["date_format", 0.35], ["duplicate_rows", 0.25]],
    emailErrs: [["two_factor_timeout", 0.6], ["blocked_by_admin", 0.4]],
    channels: [["Organic Search", 0.3], ["Google Ads", 0.3], ["Referral", 0.3], ["Partner", 0.1]],
  },
  "Sales Team": {
    prefix: "T", share: 0.24, importTry: 0.50, importFail: 0.55, importRetry: 0.50, manual: 0.60,
    emailTry: 0.85, emailFail: 0.55, emailRetry: 0.45, emailDelay: 6, deal: 0.50, dealDelay: 30,
    invite: 0.80, accept: 0.60, day14: 0.65, locked: 0.08, helpResolve: 0.40, business: true,
    importErrs: [["column_mismatch", 0.5], ["duplicate_rows", 0.3], ["date_format", 0.2]],
    emailErrs: [["blocked_by_admin", 0.8], ["two_factor_timeout", 0.2]],
    channels: [["Partner", 0.3], ["Referral", 0.3], ["Organic Search", 0.2], ["Google Ads", 0.2]],
  },
};

export const CRM_PERSONAS = Object.keys(CFG);
const HOUR = 36e5, MIN = 6e4, DAY = 864e5;
const BUSINESS_HOURS = [0, 0, 0, 0, 0, 1, 2, 4, 7, 9, 9, 8, 6, 7, 8, 8, 7, 5, 3, 2, 1, 1, 0, 0];
const BROAD_HOURS = [1, 1, 1, 1, 1, 1, 2, 3, 4, 4, 4, 3, 3, 3, 3, 3, 3, 4, 5, 6, 6, 5, 3, 2];
const WEEKDAYS = [1.0, 1.1, 1.1, 1.05, 0.9, 0.25, 0.2];

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(r: () => number, xs: [T, number][]): T {
  let x = r() * xs.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of xs) { x -= w; if (x <= 0) return v; }
  return xs[xs.length - 1][0];
}

/** `total` users across three customer types. 250 users is about 800 rows (under the free 1,000-row limit). */
export function crmDataset(total = 250, seed = 11): Row[] {
  const r = mulberry(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
  const ln = (median: number) => median * Math.exp(0.8 * gauss());
  const start = Date.parse("2026-10-12T00:00:00Z"); // a Monday
  const rows: Row[] = [];
  let n = 0;

  for (const persona of Object.keys(CFG)) {
    const c = CFG[persona];
    const count = Math.round(total * c.share);
    for (let i = 0; i < count; i++) {
      const uid = `${c.prefix}${1000 + n++}`;
      const channel = pick(r, c.channels);
      const device = r() < 0.22 ? "mobile" : "web";
      const week = pick(r, [[0, 0.16], [1, 0.18], [2, 0.2], [3, 0.22], [4, 0.24]] as [number, number][]);
      const dow = pick(r, WEEKDAYS.map((w, d) => [d, w] as [number, number]));
      const hr = pick(r, (c.business ? BUSINESS_HOURS : BROAD_HOURS).map((w, h) => [h, w] as [number, number]));
      const t0 = start + week * 7 * DAY + dow * DAY + hr * HOUR + Math.floor(r() * 60) * MIN;

      const ev = (name: string, t: number, err = "") =>
        rows.push({ user_id: uid, persona, event_name: name, timestamp: new Date(t).toISOString().replace(/\.\d+Z$/, "Z"), channel, device, error_type: err });
      let alive = true;
      const help = (tFail: number) => {
        if (r() < 0.55) { ev("help_opened", tFail + (3 + r() * 37) * MIN); if (r() > c.helpResolve) alive = false; }
      };

      ev("signup_completed", t0);

      // 1. Contacts: bring in a spreadsheet, or type them in
      let contactsT: number | null = null;
      if (r() < c.importTry) {
        const ti = t0 + ln(0.6) * HOUR;
        if (r() < c.importFail) {
          ev("import_failed", ti, pick(r, c.importErrs));
          help(ti);
          if (alive && r() < c.importRetry) contactsT = ti + ln(3) * HOUR; else alive = false;
        } else contactsT = ti;
      } else if (r() < c.manual) contactsT = t0 + ln(1.5) * HOUR;
      else alive = false;
      if (contactsT !== null && channel === "Google Ads" && r() > 0.85) { contactsT = null; alive = false; }
      if (alive && contactsT !== null) ev("contacts_added", contactsT);
      else alive = false;

      // 2. A locked feature can stop people before email
      if (alive && contactsT !== null && r() < c.locked) {
        const tl = contactsT + ln(20) * HOUR;
        ev("feature_locked", tl, pick(r, [["workflow_limit", 0.5], ["report_limit", 0.3], ["custom_fields_limit", 0.2]] as [string, number][]));
        if (r() < 0.6) ev("pricing_viewed", tl + 2 * MIN);
        if (r() < 0.5) alive = false;
      }

      // 3. Connect work email
      let emailT: number | null = null;
      if (alive && contactsT !== null) {
        if (r() < c.emailTry) {
          const te = contactsT + ln(c.emailDelay) * HOUR;
          if (r() < c.emailFail) {
            ev("email_connect_failed", te, pick(r, c.emailErrs));
            help(te);
            if (alive && r() < c.emailRetry) emailT = te + (c.business ? 48 + r() * 72 : ln(1.5)) * HOUR; else alive = false;
          } else emailT = te;
        } else alive = false;
      }
      if (alive && emailT !== null) ev("email_connected", emailT); else alive = false;

      // 4. First deal
      let dealT: number | null = null;
      if (alive && emailT !== null) {
        let p = c.deal * (device === "mobile" ? 0.75 : 1);
        if (emailT - t0 > 7 * DAY) p *= 0.6;
        if (r() < p) { dealT = emailT + ln(c.dealDelay) * HOUR; ev("first_deal_created", dealT); } else alive = false;
      }

      // 5. Invite the team, then stay active to the end of the trial
      if (alive && dealT !== null) {
        let mult = 1;
        if (r() < c.invite) {
          const ti = dealT + ln(8) * HOUR;
          ev("teammate_invited", ti);
          if (r() < c.accept) { ev("teammate_joined", ti + ln(20) * HOUR); mult = 1.3; }
          else { ev("invite_unaccepted", ti + 72 * HOUR); mult = 0.55; }
        }
        if (r() < Math.min(0.95, c.day14 * mult)) {
          ev("day_14_active", Math.max(t0 + 14 * DAY + (r() * 16 - 6) * HOUR, dealT + 24 * HOUR));
        }
      }
    }
  }
  return rows.sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1));
}
