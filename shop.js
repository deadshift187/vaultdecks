// Vault Decks Shop: our own physical products (slab holders, TCG gear) plus "order your own custom".
// Physical goods are paid through a normal secure checkout (Stripe Payment Link: card / Apple Pay) opened in the
// browser. Apple allows that for physical goods and takes no fee (App Review 3.1.3(e) / 3.1.5(a)); in-app purchase
// is only for digital content. Catalog: web/shop.json. Custom requests go to the store owner (be.customOrder).

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const money = (n) => (n == null ? "" : "$" + Number(n).toFixed(Number(n) % 1 ? 2 : 0));
let CAT = null;
async function catalog() { return (CAT ||= await (await fetch("shop.json", { cache: "no-store" })).json()); }

function openOut(url) {   // checkout opens in Safari / the system browser, never inside a hidden frame
  const cap = window.Capacitor;
  if (cap?.Plugins?.Browser) return cap.Plugins.Browser.open({ url });
  window.open(url, "_blank", "noopener");
}

export async function drawShop(box, { openSheet, closeSheet, toast, be, shrink }) {
  const c = await catalog();
  const forSale = c.products.filter((p) => p.checkout);   // only what people can order today
  const card = (p) => `<button class="shop-card" data-p="${esc(p.id)}">
      <div class="shop-ph">${p.photo ? `<img src="${esc(p.photo)}" alt="${esc(p.name)}" loading="lazy">` : `<span>${esc(p.name.split(" ").map((w) => w[0]).join("").slice(0, 3))}</span>`}</div>
      <b>${esc(p.name)}</b><small>${p.price != null ? `<i>${money(p.price)}</i> · ` : ""}${esc(p.tag || "")}</small></button>`;
  box.innerHTML = `
    ${c.categories.filter((k) => k.id !== "custom").map((k) => {
      const ps = forSale.filter((p) => p.cat === k.id);
      return ps.length ? `<div class="sec-t">${esc(k.name)}</div><div class="shop-grid">${ps.map(card).join("")}</div>` : "";
    }).join("")}
    <button class="shop-custom" id="shopCustom"><b>${esc(c.custom.title)}</b><small>${esc(c.custom.blurb)}</small><span>Start ›</span></button>`;
  box.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => product(c.products.find((p) => p.id === b.dataset.p))));
  box.querySelector("#shopCustom").onclick = () => custom(c.custom);

  function product(p) {
    openSheet(`<div class="shop-sheet">
      <div class="shop-ph big">${p.photo ? `<img src="${esc(p.photo)}" alt="${esc(p.name)}">` : `<span>${esc(p.name)}</span>`}</div>
      <h3>${esc(p.name)}</h3>${p.price != null ? `<div class="shop-price">${money(p.price)} <small>+ shipping</small></div>` : ""}
      <p class="lead">${esc(p.blurb)}</p>
      ${(p.options || []).map((o, k) => `<div class="sec-t">${esc(o.name)}</div><div class="chips" data-o="${k}">${o.values.map((v, j) => `<button class="chip ${j ? "" : "on"}">${esc(v)}</button>`).join("")}</div>`).join("")}
      <button class="btn gold" id="buy" >${p.price != null ? "Order on our site" : "Get a price on our site"}</button>
      <button class="btn ghost" id="cust">Ask for a custom one</button>
    </div>`, (el) => {
      el.querySelectorAll("[data-o] .chip").forEach((b) => (b.onclick = () => { b.parentElement.querySelectorAll(".chip").forEach((x) => x.classList.remove("on")); b.classList.add("on"); }));
      const picks = () => (p.options || []).map((o, k) => `${o.name}: ${el.querySelector(`[data-o="${k}"] .chip.on`)?.textContent}`).join(", ");
      el.querySelector("#buy").onclick = () => {
        if (!p.checkout) return;
        const u = new URL(p.checkout); if (/stripe\.com$/.test(u.hostname)) u.searchParams.set("client_reference_id", p.id); openOut(u.toString());
      };
      el.querySelector("#cust").onclick = () => { closeSheet(); custom(CAT.custom, [p.name, picks()].filter(Boolean).join(": ")); };
    });
  }

  function custom(cfg, about = "") {
    openSheet(`<div class="shop-sheet"><h3>${esc(cfg.title)}</h3><p class="lead">${esc(cfg.blurb)}</p>
      <div class="sec-t">What do you want?</div><div class="chips" id="ct">${cfg.types.map((t, j) => `<button class="chip ${j ? "" : "on"}">${esc(t)}</button>`).join("")}</div>
      <div class="sec-t">Theme</div><div class="chips" id="th"><button class="chip on">Vault Decks</button><button class="chip">Neutral</button><button class="chip">My own brand</button></div>
      <label class="lbl">Describe it<textarea class="in" id="cd" rows="4" placeholder="Colors, text, logo, size, how many...">${esc(about ? about + "\n" : "")}</textarea></label>
      <label class="lbl">Quantity<input class="in" id="cq" inputmode="numeric" value="1"></label>
      <label class="lbl">Logo or reference photo (optional)<input type="file" accept="image/*" id="cf"></label>
      <label class="lbl">Your name<input class="in" id="cn" autocomplete="name"></label>
      <label class="lbl">Email for the quote<input class="in" id="ce" type="email" autocomplete="email"></label>
      <button class="btn gold" id="cs">Send request</button>
      <p class="note">No payment now. We'll email you a quote and a secure checkout link.</p></div>`, (el) => {
      el.querySelectorAll(".chips .chip").forEach((b) => (b.onclick = () => { b.parentElement.querySelectorAll(".chip").forEach((x) => x.classList.remove("on")); b.classList.add("on"); }));
      el.querySelector("#cs").onclick = async () => {
        const email = el.querySelector("#ce").value.trim(), desc = el.querySelector("#cd").value.trim();
        if (!/^\S+@\S+\.\S+$/.test(email)) return toast("Add an email for the quote");
        if (desc.length < 5) return toast("Describe what you want");
        const btn = el.querySelector("#cs"); btn.disabled = true; btn.textContent = "Sending…";
        try {
          let photo = null; const f = el.querySelector("#cf").files[0];
          if (f) { const blob = await shrink(f, 1600, 0.85); photo = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); }); }
          await be.customOrder({ type: el.querySelector("#ct .chip.on").textContent, theme: el.querySelector("#th .chip.on").textContent, description: desc,
            qty: Number(el.querySelector("#cq").value) || 1, name: el.querySelector("#cn").value.trim(), email, photo });
          closeSheet(); toast("Request sent. We'll email you a quote.");
        } catch (e) { btn.disabled = false; btn.textContent = "Send request"; toast(e.message); }
      };
    });
  }
}
