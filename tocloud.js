// PC app → your online Vault Decks account: copies the store, orders, items and photos up. The PC copy is never changed.
// Runs with your own sign-in (row-level security applies), safe to run again: only new or changed things go up,
// and an item you edited online is left alone.

const COLS = ["type", "title", "set_name", "card_number", "language", "grader", "grade", "cert", "qty", "cost", "status", "location", "consignor", "consign_ask", "consign_fee_pct", "received_at",
  "notes", "category", "brand", "year", "variant", "condition", "size", "upc", "source", "list_price", "listed_on", "sold_price", "sold_on", "fees", "ship_cost", "msrp"];
const PRICE = ["market", "market_src", "comps", "pop"];   // refreshed online too, so a difference here isn't "you edited it"
const MONEY = new Set(["cost", "market", "consign_ask", "list_price", "sold_price", "fees", "ship_cost", "msrp"]);
const PLATFORMS = new Set(["ebay", "whatnot", "tiktok", "mercari", "poshmark", "depop", "facebook", "tcgplayer", "comc", "goldin", "fanatics", "heritage", "offerup", "etsy", "shopify", "instagram", "card_show", "local_shop", "thrift", "garage_sale", "estate_sale", "retail", "trade", "other"]);
const platformOf = (...ks) => ks.find((k) => PLATFORMS.has(k)) || (ks.includes("card_shop") ? "local_shop" : "other");

// Same text whatever the key order (the database reorders JSON).
export const stable = (v) => Array.isArray(v) ? `[${v.map(stable).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",")}}` : JSON.stringify(v ?? null);
export const hash = (v) => { let a = 0x811c9dc5, b = 5381; for (const c of stable(v)) { const n = c.charCodeAt(0); a = Math.imul(a ^ n, 0x01000193); b = (Math.imul(b, 33) + n) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
const clean = (k, v) => v === undefined || v === "" || v === null ? null : MONEY.has(k) ? (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null) : k === "received_at" ? String(v).slice(0, 10) : k === "qty" ? Math.max(0, Math.round(Number(v) || 0)) : typeof v === "number" ? String(v) : v;
const own = (attrs) => { const { _pc, ...rest } = attrs || {}; return rest; };
// What a person can edit on an item: compared to tell "edited online" from "unchanged".
export const editHash = (row) => hash([COLS.map((k) => clean(k, row[k]) ?? (k === "qty" ? 1 : null)), own(row.attributes)]);

export const photosOf = (i) => [...new Set([i.photo_path, ...(Array.isArray(i.photos) ? i.photos : [])].filter((p) => typeof p === "string" && p))];
export const cloudPath = (storeId, p) => `${storeId}/pc/${p.replace(/^\/+/, "").replace(/[^\w.\-/]/g, "_")}`;

export function mapItem(i, storeId, orderId) {
  const r = { id: i.id, store_id: storeId, sku: i.sku || null, order_id: orderId || null };
  for (const k of [...COLS, ...PRICE]) r[k] = clean(k, i[k]);
  r.type ||= "other"; r.category ||= "other"; r.status ||= "in_hand"; r.qty ??= 1;
  if (r.received_at && !/^\d{4}-\d\d-\d\d$/.test(r.received_at)) r.received_at = null;
  r.tagged_at = i.tagged_at || null; r.sold_at = i.sold_at || null; r.created_at = i.created_at || new Date().toISOString();
  r.price_check = i.price_check || null; r.price_locked = !!i.price_locked;
  const a = { ...own(i.attributes) };
  for (const k of ["order_no", "seller", "tracking"]) if (i[k] && a[k] == null) a[k] = i[k];   // shown on the item online too
  r.attributes = a;
  const pics = photosOf(i);
  r.photo_path = pics[0] ? cloudPath(storeId, pics[0]) : null;
  r.attributes = { ...a, _pc: { e: editHash(r), f: hash([PRICE.map((k) => r[k]), r.photo_path, orderId || null, r.sku]) } };
  return r;
}

// One order row per platform + order number (from the orders list and from the items themselves).
export function mapOrders(items, orders) {
  const m = new Map(), key = (p, n) => p + "|" + n;
  for (const o of orders) if (o.order_no) { const p = platformOf(o.platform); m.set(key(p, o.order_no), { platform: p, order_no: String(o.order_no), seller: o.seller || null, total: clean("cost", o.total), ordered_at: o.date || null, status: "received", raw: { notes: o.notes || null, expected: o.expected ?? null } }); }
  for (const i of items) if (i.order_no) {
    let k = [...m.keys()].find((x) => x.endsWith("|" + i.order_no)); const p = platformOf(i.order_platform, i.source);
    if (!k) { k = key(p, i.order_no); m.set(k, { platform: p, order_no: String(i.order_no), seller: i.seller || null, total: null, ordered_at: null, status: "received", raw: null }); }
    const o = m.get(k); o.tracking ||= i.tracking || null; if (i.status === "in_transit") o.status = "in_transit";
    (o.items ||= []).push(i.id);
  }
  return [...m.values()];
}

const chunk = (xs, n) => Array.from({ length: Math.ceil(xs.length / n) }, (_, k) => xs.slice(k * n, k * n + n));

// db = signed-in Supabase client. pc = { store, items, orders }. getPhoto(path) → Blob ready to upload (or null).
export async function copyToAccount(db, pc, { getPhoto, onStep = () => {} }) {
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  const all = async (table, cols, storeId) => { const out = []; for (let n = 0; ; n += 1000) { const r = must(await db.from(table).select(cols).eq("store_id", storeId).order("id").range(n, n + 999)); out.push(...r); if (r.length < 1000) return out; } };
  const mine = pc.items.filter((i) => !i.owner);   // things held for someone else stay on the PC
  const res = { items: 0, same: 0, edited: 0, photos: 0, photosMissing: 0, held: pc.items.length - mine.length, orders: 0 };

  onStep("Setting up your store…");
  const memb = must(await db.from("members").select("role, stores(*)"));
  let store = memb.filter((m) => m.role === "owner").map((m) => m.stores).sort((a, b) => (b.name === pc.store.name) - (a.name === pc.store.name))[0];
  if (!store) { store = must(await db.rpc("create_store", { p_name: pc.store.name, p_mode: pc.store.mode || "reseller" })); if (Array.isArray(store)) store = store[0]; }
  must(await db.from("stores").update({ sku_prefix: pc.store.sku_prefix || store.sku_prefix, next_sku: Math.max(store.next_sku || 1, pc.store.sku_next || 1),
    ship_names: store.ship_names?.length ? store.ship_names : pc.store.ship_names || [], settings: { ...(pc.store.settings || {}), ...(store.settings || {}) } }).eq("id", store.id).select().single());

  onStep("Copying orders…");
  const orders = mapOrders(mine, pc.orders), orderOf = new Map();
  for (const part of chunk(orders, 200)) {
    const rows = must(await db.from("orders").upsert(part.map(({ items, ...o }) => ({ tracking: null, ...o, store_id: store.id })), { onConflict: "store_id,platform,order_no" }).select("id, platform, order_no"));
    for (const r of rows) for (const id of part.find((o) => o.platform === r.platform && o.order_no === r.order_no)?.items || []) orderOf.set(id, r.id);
    res.orders += rows.length;
  }

  onStep("Checking what's already there…");
  const there = await all("items", ["id", "sku", "attributes", ...COLS].join(", "), store.id), byId = new Map(there.map((r) => [r.id, r])), skuUse = new Map(there.map((r) => [r.sku, r.id]));
  const have = new Set((await all("photos", "id, storage_path", store.id)).map((p) => p.storage_path));
  const send = [];
  for (const i of mine) {
    if (i.sku && skuUse.has(i.sku) && skuUse.get(i.sku) !== i.id) i.sku = `${i.sku}-PC`;   // that number is already on another item online
    const r = mapItem(i, store.id, orderOf.get(i.id)), old = byId.get(r.id);
    if (old) {
      const was = old.attributes?._pc;
      if (was && was.e !== editHash(old)) { res.edited++; continue; }
      if (was && was.e === r.attributes._pc.e && was.f === r.attributes._pc.f) { res.same++; continue; }
    }
    send.push(r);
  }
  for (const part of chunk(send, 50)) { must(await db.from("items").upsert(part, { onConflict: "id" }).select("id")); res.items += part.length; onStep(`Items ${res.items} of ${send.length}`); }

  // Photos: each file once, even when a box photo is shared by many items.
  const firstItem = new Map(); for (const i of mine) for (const p of photosOf(i)) if (!firstItem.has(p)) firstItem.set(p, i.id);
  const todo = [...firstItem].filter(([p]) => !have.has(cloudPath(store.id, p))); let done = 0;
  const work = async () => { for (let t; (t = todo.shift()); ) {
    const [p, itemId] = t, path = cloudPath(store.id, p), blob = await getPhoto(p).catch(() => null);
    if (!blob) res.photosMissing++;
    else {
      const up = await db.storage.from("photos").upload(path, blob, { contentType: "image/jpeg" });
      if (up.error && !/exists|duplicate/i.test(up.error.message)) throw new Error("Photo didn't upload: " + up.error.message);
      must(await db.from("photos").insert({ store_id: store.id, item_id: itemId, kind: "contents", storage_path: path })); res.photos++;
    }
    onStep(`Photos ${++done} of ${total}`);
  } };
  const total = todo.length; await Promise.all([work(), work(), work()]);
  return { ...res, storeId: store.id, storeName: store.name };
}
