// One place for the business details shown on the privacy, terms and support pages.
// company = the exact legal name on the LLC papers. email = a support inbox that really receives mail. Blank ones say so on the page.
const L = { company: "Wise Guys Collective LLC", email: "squad@outpostboyz.com", updated: "December 23, 2026" };
document.querySelectorAll("[data-l=company]").forEach((e) => (e.textContent = L.company ? `${L.company} ("Vault Decks", "we")` : `Vault Decks ("we")`));
document.querySelectorAll("[data-l=updated]").forEach((e) => (e.textContent = L.updated));
document.querySelectorAll("[data-l=email]").forEach((e) => { if (!L.email) { e.textContent = "our support email (opens with the App Store launch)"; return; } const a = document.createElement("a"); a.href = "mailto:" + L.email; a.textContent = L.email; e.replaceChildren(a); });
