// Off-app check, same rules as the database's public.offapp_reason() (supabase/migrations/20261222060000_offapp_check.sql).
// The app checks first so people get the warning before sending; the database still enforces it.
export function offappReason(raw) {
  const t = String(raw ?? "").toLowerCase();
  const l = t.replace(/[@$0135!|]/g, (ch) => ({ "@": "a", $: "s", "0": "o", "1": "i", "3": "e", "5": "s", "!": "i", "|": "i" })[ch]);
  const c = l.replace(/(\b[a-z])[ ._*-]+(?=[a-z]\b)/g, "$1");   // z e l l e → zelle
  if (/\b(cash[ ._-]?app|zelle|venmo|western ?union|money ?gram|gift ?cards?|bitcoin|btc|apple ?cash|chime|friends (and|&) family)\b/.test(c)
    || /(\$[a-z][a-z0-9_]{2,}|\bpaypal\s*(f\s*&\s*f|f\/f|ff|fnf)\b|\bcrypto\b|\busdt\b|\beth\b|\bwire (transfer|me)\b)/.test(t)) return "payment";
  if (/\b(telegram|whats ?app|signal app|text me|call me|snap ?chat|kik)\b/.test(c) || /(\bdm me on\b|\bhmu on\b|\big\s*[:@]|\binsta(gram)?\s*[:@]|\bfb\s*messenger\b)/.test(t)) return "contact";
  if (/\(?\b[0-9]{3}\)?[-. ][0-9]{3}[-. ][0-9]{4}\b/.test(t) || /([0-9][ .-]){9,}[0-9]/.test(t) || /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/.test(t)) return "phone";
  return null;
}
export const OFFAPP_MSG = {
  payment: "For your safety, keep payment in the app (no Cash App, Zelle, Venmo, PayPal F&F, gift cards or crypto).",
  contact: "For your safety, keep the conversation in the app (no phone numbers, emails or other apps).",
  phone: "For your safety, keep the conversation in the app (no phone numbers, emails or other apps).",
};
// Throws the friendly message if the text would be blocked.
export function assertInApp(text) { const why = offappReason(text); if (why) throw new Error(OFFAPP_MSG[why]); }
