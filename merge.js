// Merge copies of the same item into one row with a quantity. Nothing is deleted:
// the kept item gets the total qty and cost; the extras get status "merged" with merged_into, so they can be found again.
// Everything a merge changes is remembered, so planUnmerge can put it back exactly.
export function planMerge(group) {
  if (!group || group.length < 2) return null;
  const score = (i) => (i.photo_path || i.photos?.length || i.attributes?.img_official ? 4 : 0) + (i.cert ? 2 : 0) + (Number(i.cost_total) > 0 ? 1 : 0);
  const keep = [...group].sort((a, b) => score(b) - score(a))[0];
  const extras = group.filter((i) => i.id !== keep.id);
  const qty = group.reduce((s, i) => s + (Number(i.qty) || 1), 0);
  const costs = group.map((i) => Number(i.cost_total) || 0), cost = costs.reduce((s, c) => s + c, 0);
  const patch = { qty, attributes: { ...(keep.attributes || {}),
    merged_from: [...(keep.attributes?.merged_from || []), ...extras.map((i) => i.id)],
    merge_prev: { ...(keep.attributes?.merge_prev || { qty: keep.qty ?? 1, cost: keep.cost ?? null }), total: qty } } };
  // Only the unit cost is stored; total cost is always unit cost x qty (cost_total is computed, not a column).
  if (cost > 0) patch.cost = Math.round((cost / qty) * 100) / 100;
  return { keep, patch, missingCost: costs.some((c) => !c) && cost > 0,
    extras: extras.map((i) => ({ id: i.id, patch: { status: "merged", attributes: { ...(i.attributes || {}), merged_into: keep.id, merged_prev_status: i.status } } })) };
}

// Undo a merge: the kept row gets its own qty and cost back; each merged copy returns with its old status.
export function planUnmerge(keep, merged) {
  const prev = keep?.attributes?.merge_prev; if (!prev) return null;
  const { merged_from, merge_prev, ...rest } = keep.attributes;
  const back = (merged || []).filter((i) => i.status === "merged" && i.attributes?.merged_into === keep.id);
  // Some already gone (sold, or out in a wheel)? Splitting would bring them back to life.
  const total = prev.total ?? (Number(prev.qty) || 1) + back.reduce((s, i) => s + (Number(i.qty) || 1), 0);
  if (keep.status === "sold" || (Number(keep.qty) || 1) !== total) return null;
  return { keep: { id: keep.id, patch: { qty: prev.qty, cost: prev.cost, attributes: rest } },
    extras: back.map((i) => { const { merged_into, merged_prev_status, ...a } = i.attributes; return { id: i.id, patch: { status: merged_prev_status || "in_hand", attributes: a } }; }) };
}
