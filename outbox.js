// Every snap is saved on the phone before it's sent, and stays until the server has all of it. Weak signal, a closed app or a dead
// battery can't lose a photo, and a second try never makes a second copy (same id, photos already up there are skipped).
// store = { all(), put(id, v), del(id) }   send(job) = createSnap with the job's own id
const PAPER = ["label", "slip", "receipt"];
// The reader looks at up to 8 photos at a time, so a bigger package goes as several reads. A front and its back stay together,
// the paperwork goes with the first, and the price is shared out by how many item photos each part has.
export function batches(photos, cost, max = 8) {
  if (photos.length <= max) return [{ photos, cost, part: 1, of: 1 }];
  const paper = photos.filter((p) => PAPER.includes(p.kind)), groups = [], by = new Map(), some = photos.some((p) => !PAPER.includes(p.kind) && p.kind !== "closeup"), extra = (p) => some && p.kind === "closeup";
  for (const p of photos) { if (PAPER.includes(p.kind) || extra(p)) continue; const k = p.kind.replace(/_back$/, ""), g = p.kind.endsWith("_back") && by.get(k); if (g) g.push(p); else { const n = [p]; groups.push(n); by.set(k, n); } }
  const packs = [[paper]], size = (b) => b.reduce((n, g) => n + g.length, 0);
  for (const g of groups) { if (size(packs.at(-1)) + g.length > max) packs.push([]); packs.at(-1).push(g); }
  // Close-ups ride with an item photo: on their own they'd be read as more items and take part of the price. No room left: an item moves over with them.
  for (const p of photos.filter(extra)) {
    let b = packs.find((x) => size(x) < max);
    if (!b) { const from = packs.findLast((x) => x.filter((g) => g !== paper && !extra(g[0])).length > 1), g = from?.findLast((g) => g !== paper && !extra(g[0])); b = []; if (g) { from.splice(from.indexOf(g), 1); b.push(g); } packs.push(b); }
    b.push([p]);
  }
  const out = packs.map((b) => b.flat());
  const units = (b) => b.filter((p) => !PAPER.includes(p.kind) && !extra(p) && !p.kind.endsWith("_back")).length, all = out.reduce((a, b) => a + units(b), 0) || 1, cents = cost == null ? null : Math.round(cost * 100);
  let used = 0; return out.map((b, i) => { let c = null; if (cents != null) { const s = i === out.length - 1 ? cents - used : Math.round(cents * units(b) / all); used += s; c = s / 100; } return { photos: b, cost: c, part: i + 1, of: out.length }; });
}
// No signal, or a server hiccup: worth trying again. Anything else (not signed in to that store, photo refused) needs the person.
export const willPass = (e) => !/row-level|permission|not allowed|violates|payload too large|mime|maximum allowed size|can.t be read|couldn.t be read/i.test(String(e?.message || e));
export function outbox({ store, send, sent, changed, mine = () => true, now = Date.now }) {
  let busy = null; const going = new Set();
  const list = async () => (await store.all().catch(() => [])).sort((a, b) => a.at - b.at);
  const one = async (job) => {
    if (going.has(job.id)) return false; going.add(job.id);
    try { await send(job); await store.del(job.id); sent?.(job); return true; }
    catch (e) { job.tries = (job.tries || 0) + 1; job.error = String(e?.message || e).slice(0, 200); job.stuck = !willPass(e); await store.put(job.id, job).catch(() => {}); throw e; }
    finally { going.delete(job.id); changed?.(); }
  };
  return { list, one,
    async add(job) { const j = { ...job, at: now(), tries: 0 }; await store.put(j.id, j); return j; },
    // Sends what's waiting, oldest first. Stops at the first dropout instead of hammering a dead line.
    flush(force) { return (busy ??= (async () => { let n = 0; for (const j of await list()) { if (!mine(j) || (j.stuck && !force)) continue; try { if (await one(j)) n++; } catch (e) { if (willPass(e)) break; } } return n; })().finally(() => { busy = null; })); },
    drop: async (id) => { await store.del(id); changed?.(); } };
}
