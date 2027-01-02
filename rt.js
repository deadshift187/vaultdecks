// The stream overlays' own small realtime client (Supabase Broadcast), so a page in OBS needs no outside library.
// Built for shows that run for hours: it checks the line every 20 s and comes back by itself after a dropout, sleep or a server restart.
// Same shape as the full library where stage.js uses it: channel(name).on("broadcast", { event }, fn).subscribe(cb).send({ type, event, payload })
export function rtClient(base, key, WS = globalThis.WebSocket, T = {}) {
  const beat = T.beat ?? 20000, dead = T.dead ?? 10000, first = T.first ?? 800, most = T.most ?? 15000, quick = T.quick ?? 3000;
  const url = base.replace(/^http/, "ws") + "/realtime/v1/websocket?vsn=1.0.0&apikey=" + encodeURIComponent(key);
  const rooms = new Map(); let ws = null, ref = 0, tries = 0, heard = 0, hb = null, late = null, again = null, stopped = false;
  const say = (topic, event, payload, join) => { if (ws?.readyState !== 1) return false; const r = String(++ref); ws.send(JSON.stringify({ topic, event, payload, ref: r, ...(join || event === "phx_join" ? { join_ref: join || r } : {}) })); return r; };
  const state = (r, s) => { if (r.state !== s) { r.state = s; r.cb?.(s); } };
  const join = (r) => { r.join = say(r.topic, "phx_join", { config: { broadcast: { ack: false, self: false }, presence: { key: "" }, postgres_changes: [], private: false }, access_token: key }); };
  const drop = () => { clearInterval(hb); clearTimeout(late); late = null; const w = ws; ws = null; if (w) { w.onopen = w.onmessage = w.onclose = w.onerror = null; try { w.close(); } catch { /* already closed */ } }
    rooms.forEach((r) => state(r, "CLOSED")); if (stopped || again) return;
    again = setTimeout(() => { again = null; open(); }, Math.min(most, first * 2 ** Math.min(tries++, 8)) * (0.8 + Math.random() * 0.4)); };
  const open = () => {
    if (ws || stopped) return; try { ws = new WS(url); } catch { return drop(); }
    late = setTimeout(drop, dead);
    ws.onopen = () => { clearTimeout(late); late = null; rooms.forEach(join);
      hb = setInterval(() => { rooms.forEach((r) => { if (r.state !== "SUBSCRIBED") join(r); }); if (late) return; if (!say("phoenix", "heartbeat", {})) return drop(); late = setTimeout(drop, dead); }, beat); };
    ws.onclose = ws.onerror = drop;
    ws.onmessage = (e) => { heard = Date.now(); let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.topic === "phoenix") { clearTimeout(late); late = null; return; }
      const r = rooms.get(m.topic); if (!r) return;
      if (m.event === "phx_reply" && m.ref === r.join) { if (m.payload?.status === "ok") { tries = 0; state(r, "SUBSCRIBED"); } else drop(); }
      else if (m.event === "phx_error" || m.event === "phx_close") drop();
      else if (m.event === "broadcast") for (const [ev, fn] of r.on) if (ev === m.payload?.event) { try { fn({ payload: m.payload.payload }); } catch (x) { console.error(x); } } };
  };
  // The phone woke up, came back to the app or changed networks: an old line can look open and be dead, so ask it now instead of at the next beat.
  const wake = () => { if (stopped || !rooms.size) return; if (!ws) { clearTimeout(again); again = null; tries = 0; return open(); }
    if (ws.readyState !== 1 || Date.now() - heard < quick) return; clearTimeout(late); tries = 0; if (!say("phoenix", "heartbeat", {})) return drop(); late = setTimeout(drop, quick); };
  globalThis.addEventListener?.("online", wake); globalThis.addEventListener?.("pageshow", wake);
  globalThis.document?.addEventListener?.("visibilitychange", () => { if (!document.hidden) wake(); });
  return { stop() { stopped = true; clearTimeout(again); again = null; drop(); },
    removeChannel(c) { rooms.forEach((r, k) => { if (r.ch === c) { say(k, "phx_leave", {}, r.join); rooms.delete(k); } }); },
    channel(name) { const r = { topic: "realtime:" + name, on: [], state: "" }; rooms.set(r.topic, r);
      const ch = { on(_, f, fn) { r.on.push([f.event, fn]); return ch; },
        subscribe(cb) { r.cb = cb; if (ws?.readyState === 1) join(r); else open(); return ch; },
        async send(m) { for (let i = 0; i < 40 && r.state !== "SUBSCRIBED" && !stopped; i++) await new Promise((ok) => setTimeout(ok, 100));   // mid-reconnect: give it a moment
          return r.state === "SUBSCRIBED" && say(r.topic, "broadcast", { type: "broadcast", event: m.event, payload: m.payload }, r.join) ? "ok" : "error"; } };
      r.ch = ch; return ch; } };
}
