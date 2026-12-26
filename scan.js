// Quick scan: a live viewfinder for rapid-fire intake. Tap the shutter once per item; each frame
// becomes its own snap. The regular photo buttons (native iPhone camera) stay the default.
// Needs a secure page (https or localhost): plain-http LAN links can't open the live camera.
// Barcode reading uses BarcodeDetector where the browser has it (Android Chrome); iPhone Safari
// doesn't, so there Claude reads the barcode or cert from the photo instead.

import { ic } from "./icons.js";
import { openCam, wireSwitch } from "./cams.js";

export function canLiveScan() {
  return window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
}

export async function openScanner({ onShot, onClose }) {
  const root = document.getElementById("scanRoot");
  root.innerHTML = `<div class="scan">
    <video playsinline autoplay muted></video>
    <div class="frame"></div><div class="flash"></div>
    <div class="bar"><button data-a="close">${"Close"}</button><button data-a="cam" class="hide">Switch camera</button><button data-a="torch" class="hide">Light</button></div>
    <div class="hintx">One item in the frame · tap to capture</div>
    <div class="code hide"></div>
    <div class="bottom"><div class="strip"></div>
      <div class="ctrls"><div class="l"><span class="cnt">0</span> captured</div>
        <button class="shutter" aria-label="Capture"><i></i></button>
        <div class="r"><button data-a="done">Done</button></div></div></div>
  </div>`;
  const el = root.firstElementChild, video = el.querySelector("video");
  let stream, track, count = 0, lastCode = null, timer = null, closed = false;
  const SIZE = [3840, 2160];
  const use = async (s) => {
    stream = s; video.srcObject = stream;
    track = stream.getVideoTracks()[0];
    try { await track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }); } catch { /* optional */ }
    const b = el.querySelector('[data-a="torch"]');
    if (track.getCapabilities?.()?.torch) {
      b.classList.remove("hide"); let on = false; b.textContent = "Light";
      b.onclick = () => { on = !on; track.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); b.textContent = on ? "Light on" : "Light"; };
    } else b.classList.add("hide");
  };
  try {
    await use(await openCam("vi_scancam", SIZE));
  } catch (e) {
    root.innerHTML = ""; onClose?.(0);
    throw new Error("Couldn't open the live camera: " + (e.message || e.name));
  }
  const hint = el.querySelector(".hintx");
  wireSwitch(el.querySelector('[data-a="cam"]'), "vi_scancam", SIZE, () => stream, use, (t) => (hint.textContent = t));

  // barcode watch (only where supported)
  if ("BarcodeDetector" in window) {
    try {
      const det = new window.BarcodeDetector({ formats: ["ean_13", "upc_a", "upc_e", "code_128", "qr_code", "ean_8", "code_39"] });
      timer = setInterval(async () => {
        if (video.readyState < 2) return;
        try {
          const codes = await det.detect(video);
          if (codes[0]) { lastCode = codes[0].rawValue; const c = el.querySelector(".code"); c.textContent = "Barcode " + lastCode; c.classList.remove("hide"); }
        } catch { /* ignore frame */ }
      }, 450);
    } catch { /* unsupported formats */ }
  }

  const grab = () => new Promise((res) => {
    const w = video.videoWidth, h = video.videoHeight, k = Math.min(1, 1600 / Math.max(w, h));
    const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
    c.toBlob((b) => res(b), "image/jpeg", 0.88);
  });

  const close = () => {
    if (closed) return; closed = true;
    clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); root.innerHTML = ""; onClose?.(count);
  };
  el.querySelector(".shutter").onclick = async () => {
    if (!video.videoWidth) return;
    const f = el.querySelector(".flash"); f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
    navigator.vibrate?.(15);
    const blob = await grab(); if (!blob) return;
    count++; el.querySelector(".cnt").textContent = count;
    const im = new Image(); im.src = URL.createObjectURL(blob); el.querySelector(".strip").prepend(im);
    const code = lastCode; lastCode = null; el.querySelector(".code").classList.add("hide");
    onShot(blob, code);
  };
  el.querySelector('[data-a="close"]').onclick = close;
  el.querySelector('[data-a="done"]').onclick = close;
  return close;
}

export { ic };
