// AI allowance shown to users as a share of their monthly plan. Never a dollar amount.
// Keep in step with plan_scans() in supabase/migrations/20261219000000_lockdown.sql.
export const PLAN_SCANS = { trial: 25, free: 0, collector: 150, collector_plus: 300, collector_max: 650, seller: 500, streamer: 800, shop: 2500, starter: 300, pro: 1500,
  owner: 2500 };   // our own PC store: measured against the Shop plan, never blocked

// used: AI scans used this month (null = unknown). left: scans_left from the server, which includes top-ups.
export function allowance(store = {}, { used = null, left = null } = {}) {
  const limit = store.plan_scans_override ?? PLAN_SCANS[store.plan || "trial"] ?? 0;
  const extra = Math.max(Number(store.scan_credits) || 0, 0);
  if (left != null) used = limit - Math.max(left - extra, 0);
  if (!limit) return { pct: null, text: extra ? "Top-up scans ready" : "Not in this plan" };
  if (used == null) return { pct: null, text: "—" };
  // Any use shows at least 1%; 100% only when it is really all used.
  const raw = (Math.max(used, 0) / limit) * 100;
  const pct = raw <= 0 ? 0 : raw >= 100 ? 100 : Math.min(99, Math.max(1, Math.round(raw)));
  return { pct, text: `${pct}% used${extra ? " · top-up ready" : ""}` };
}
