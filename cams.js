// Camera choice shared by Quick scan and Slab check: the back camera by default, or a plugged-in
// USB microscope / webcam the user switched to (remembered per screen). iPad (USB-C), Android
// phones with USB camera support, and computers list plugged-in cameras; iPhone doesn't.

// getUserMedia can hang for a long time in Chrome when OBS holds the camera, so give it a few seconds, then move on.
function gum(video, ms = 3500) {
  let timer;
  const p = navigator.mediaDevices.getUserMedia({ video, audio: false });
  return Promise.race([p, new Promise((_, bad) => { timer = setTimeout(() => {
    p.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => {});   // if it opens late, close it
    bad(Object.assign(new Error("Camera didn't open"), { name: "NotReadableError" }));
  }, ms); })]).finally(() => clearTimeout(timer));
}

export async function openCam(key, [w, h]) {
  const base = { width: { ideal: w }, height: { ideal: h } };
  const id = localStorage.getItem(key);
  if (id?.startsWith("obs:")) { try { return await obsStream(id.slice(4), w); } catch { localStorage.removeItem(key); } }
  else if (id) {
    try { return await gum({ ...base, deviceId: { exact: id } }); }
    catch { localStorage.removeItem(key); }   // that camera is unplugged or busy: fall back
  }
  // On the streaming PC, OBS usually owns the camera: use its picture straight away instead of waiting on a busy camera.
  const obs = await obsSources();
  for (const src of obs) { try { const s = await obsStream(src, w); localStorage.setItem(key, "obs:" + src); return s; } catch { /* next */ } }
  try { return await gum({ ...base, facingMode: { ideal: "environment" } }); }
  catch (e) {
    // That camera is taken (OBS has it): try the others, such as OBS's own virtual camera, before giving up.
    if (e.name === "NotReadableError") for (const d of (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === "videoinput" && d.deviceId).sort((a, b) => /obs/i.test(b.label) - /obs/i.test(a.label))) {
      try { const s = await gum({ ...base, deviceId: { exact: d.deviceId } }); localStorage.setItem(key, d.deviceId); return s; } catch { /* next */ }
    }
    throw Object.assign(new Error(e.name === "NotReadableError" ? "Another app has the camera. If it's OBS, click Start Virtual Camera there." : e.name === "NotAllowedError" ? "Camera permission is off for this site." : "No camera found."), { name: e.name });
  }
}

// Camera sources in the live OBS scene (only on the PC app, where the server can reach OBS).
let obsCache = null;
export async function obsSources() {
  if (obsCache) return obsCache;
  try {
    const r = await fetch("/api/rpc", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ m: "obsCamInputs", a: [] }) });
    const j = await r.json(); obsCache = Array.isArray(j?.data) ? j.data : [];
  } catch { obsCache = []; }
  setTimeout(() => (obsCache = null), 30000);
  return obsCache;
}

// A live video stream built from OBS stills (~10 a second), so the barcode reader works while OBS owns the camera.
export async function obsStream(src, w = 1280) {
  const url = () => `/api/obs/frame?src=${encodeURIComponent(src)}&w=${Math.min(1920, w)}&t=${Date.now()}`;
  const first = await fetch(url()); if (!first.ok) throw new Error(await first.text());
  const bmp = await createImageBitmap(await first.blob());
  const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const g = c.getContext("2d"); g.drawImage(bmp, 0, 0);
  const stream = c.captureStream(12); const track = stream.getVideoTracks()[0];
  track.obsLabel = "OBS · " + src;
  (async () => {
    while (track.readyState === "live") {
      try { const r = await fetch(url()); if (r.ok) { const b = await createImageBitmap(await r.blob()); if (b.width !== c.width) { c.width = b.width; c.height = b.height; } g.drawImage(b, 0, 0); } }
      catch { /* keep the last picture */ }
      await new Promise((ok) => setTimeout(ok, 80));
    }
  })();
  return stream;
}

export async function camList() {
  let real = [];
  try { real = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput"); } catch { /* */ }
  const obs = (await obsSources()).map((s) => ({ deviceId: "obs:" + s, label: "OBS · " + s, kind: "videoinput" }));
  return [...real, ...obs];
}

// Stop the current stream and open the next camera in the list.
export async function nextCam(key, stream, size) {
  const list = await camList();
  const t0 = stream?.getVideoTracks()[0];
  const cur = t0?.obsLabel ? "obs:" + t0.obsLabel.slice(6) : t0?.getSettings().deviceId;
  const nx = list[(list.findIndex((d) => d.deviceId === cur) + 1) % list.length];
  stream?.getTracks().forEach((t) => t.stop());
  if (nx) localStorage.setItem(key, nx.deviceId);
  const s = await openCam(key, size);
  return { stream: s, label: nx?.label || "Camera" };
}

// Show the "Switch camera" button only when there's more than one camera.
export async function wireSwitch(btn, key, size, getStream, setStream, say) {
  if ((await camList()).length < 2) return;
  btn.classList.remove("hide");
  btn.onclick = async () => {
    btn.disabled = true;
    try { const { stream, label } = await nextCam(key, getStream(), size); await setStream(stream); say?.(label); }
    catch (e) { say?.("Couldn't switch: " + (e.message || e.name)); }
    btn.disabled = false;
  };
}
