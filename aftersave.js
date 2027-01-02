// The database saves a whole snap with one photo and only part of what you typed. This works out the rest, item by item:
// its own photo, the order number and seller, the condition, and your corrections on something matched to an order you already had.
// picks: what was on the review screen, with typed = { title, grade, cost, qty } holding only what the person changed
// ids: the saved items, in the order of the picks that weren't skipped   photoFor(index) -> the photo shown beside that item
const blank = (v) => v == null || v === "";
export function afterSave({ reads, picks, send, ids, before, photoFor, meta = {}, label = {} }) {
  const had = new Map((before || []).map((i) => [i.id, i])), out = [];
  const nos = new Set(reads.map((r) => r?.order_no).filter(Boolean));
  let k = 0;
  picks.forEach((p, n) => {
    if (p.skip) return;
    const id = ids?.[k++]; if (!id) return;
    const r = reads[p.index] || {}, old = send[n].match_item_id ? had.get(send[n].match_item_id) : null, shared = !!p.match_item_id && picks.filter((x) => !x.skip && x.match_item_id === p.match_item_id).length > 1;
    const patch = {}, photo = photoFor(p.index);
    if (photo && (!old || !old.photo_path)) patch.photo_path = photo;
    if (old) {
      if (!shared) for (const f of ["title", "grade", "cost", "qty"]) if (!blank(p.typed?.[f])) patch[f] = p.typed[f];
    } else if (!p.match_item_id) {
      // One order number typed for the box covers every item, unless the slips name different orders.
      const no = r.order_no || (nos.size > 1 ? "" : meta.order_no || label.order_no || ""), seller = r.seller || label.sender || "";
      const a = Object.fromEntries((r.attributes || []).map((x) => [x.name, x.value])), extra = { ...(no && !a.order_no ? { order_no: String(no) } : {}), ...(seller && !a.seller ? { seller: String(seller) } : {}) };
      if (Object.keys(extra).length) patch.attributes = extra;   // merged onto what the item already has
      if (meta.condition && !r.condition && !r.grader) patch.condition = meta.condition;
    }
    if (Object.keys(patch).length) out.push({ id, patch });
  });
  return out;
}
