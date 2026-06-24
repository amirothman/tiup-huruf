// tiup huruf — orchestrator.
// Builds a cloth curtain whose every thread is an ASCII glyph sampled from an
// image, renders it with one instanced WebGL2 draw call, and blows it around
// with wind derived from touch/pointer motion.

import { Cloth } from "./cloth.js";
import { Wind } from "./wind.js";
import { Renderer } from "./renderer.js";
import { buildGlyphAtlas } from "./glyphAtlas.js";
import { sampleImage, paletteColor, RAMPS } from "./ascii.js";
import { makeDefaultImage } from "./defaultImage.js";

const MAX_POINTS = 46000; // keep the cloth solve + upload mobile-friendly
const FIXED_DT = 1 / 60;

const canvas = document.getElementById("stage");
const gl = canvas.getContext("webgl2", {
  alpha: true,
  antialias: true,
  premultipliedAlpha: false,
  powerPreference: "high-performance",
});

if (!gl) {
  fatal(
    "This needs <code>WebGL2</code>, which your browser didn't provide. " +
      "Try an up-to-date Chrome, Firefox, Safari or Edge."
  );
  throw new Error("no webgl2");
}

const renderer = new Renderer(gl);
const wind = new Wind();

// ---- mutable state ----
const state = {
  fontCss: 16,
  palette: "color",
  rampKey: "blocky",
  gravityK: 1,
  source: makeDefaultImage(1024),
  dpr: Math.min(window.devicePixelRatio || 1, 2),
};

let cloth = null;
let pointIndex = null; // instance -> cloth point
let offsets = null; // Float32Array(count*2), streamed each frame
let spacing = 0; // device px per glyph
let viewW = 0;
let viewH = 0;
let atlasRamp = null; // ramp string the current atlas was built from
let time = 0;

// ---- build / rebuild the whole curtain ----
function build() {
  state.dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = Math.max(2, Math.round(window.innerWidth * state.dpr));
  viewH = Math.max(2, Math.round(window.innerHeight * state.dpr));
  canvas.width = viewW;
  canvas.height = viewH;

  let cell = state.fontCss * state.dpr;
  // Cap total points so huge screens / tiny fonts stay smooth.
  const minCell = Math.sqrt((viewW * viewH) / MAX_POINTS);
  if (cell < minCell) cell = minCell;
  spacing = cell;

  const cols = Math.max(2, Math.ceil(viewW / cell) + 1);
  const rows = Math.max(2, Math.ceil(viewH / cell) + 2);

  const ramp = RAMPS[state.rampKey];
  if (atlasRamp !== ramp) {
    renderer.setAtlas(buildGlyphAtlas(gl, ramp));
    atlasRamp = ramp;
  }

  const { glyph, rgb, lum } = sampleImage(state.source, cols, rows, ramp);

  cloth = new Cloth(cols, rows, cell, viewW, viewH);

  // Compact to non-empty cells (space glyphs draw nothing).
  let count = 0;
  for (let i = 0; i < glyph.length; i++) if (glyph[i] > 0) count++;

  const glyphF = new Float32Array(count);
  const colorF = new Float32Array(count * 3);
  pointIndex = new Uint32Array(count);
  offsets = new Float32Array(count * 2);

  let k = 0;
  for (let i = 0; i < glyph.length; i++) {
    if (glyph[i] === 0) continue;
    glyphF[k] = glyph[i];
    paletteColor(colorF, k * 3, state.palette, rgb, i, lum);
    pointIndex[k] = i;
    offsets[k * 2] = cloth.px[i];
    offsets[k * 2 + 1] = cloth.py[i];
    k++;
  }

  renderer.setInstances(glyphF, colorF, count, offsets);
  statGrid.textContent = `${cols}x${rows} · ${count.toLocaleString()} glyphs`;
}

// ---- main loop ----
let acc = 0;
let last = performance.now();
let fpsT = 0;
let fpsN = 0;

function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1; // tab was backgrounded — don't explode the sim
  acc += dt;

  while (acc >= FIXED_DT) {
    cloth.step(FIXED_DT, wind, time, state.gravityK);
    time += FIXED_DT;
    acc -= FIXED_DT;
  }
  wind.decay();

  // gather positions for the visible glyphs
  const px = cloth.px;
  const py = cloth.py;
  for (let k = 0; k < pointIndex.length; k++) {
    const i = pointIndex[k];
    offsets[k * 2] = px[i];
    offsets[k * 2 + 1] = py[i];
  }
  renderer.updateOffsets(offsets);
  renderer.render(viewW, viewH, spacing);

  updateHud();

  // fps readout
  fpsN++;
  fpsT += dt;
  if (fpsT >= 0.5) {
    statFps.textContent = `${Math.round(fpsN / fpsT)} fps`;
    fpsT = 0;
    fpsN = 0;
  }

  requestAnimationFrame(frame);
}

// ===========================================================================
//  HUD
// ===========================================================================
const hud = document.getElementById("hud");
const windArrow = document.getElementById("wind-arrow");
const windFill = document.getElementById("wind-bar-fill");

function updateHud() {
  const s = wind.strength;
  if (s > 0.015) {
    hud.classList.add("active");
    const ang = (Math.atan2(wind.y, wind.x) * 180) / Math.PI;
    windArrow.style.transform = `rotate(${ang}deg)`;
    windFill.style.width = `${Math.min(100, s * 100)}%`;
  } else {
    hud.classList.remove("active");
  }
}

// ===========================================================================
//  Pointer / touch -> wind
// ===========================================================================
let pressed = false;

function devXY(e) {
  return [e.clientX * state.dpr, e.clientY * state.dpr];
}

canvas.addEventListener("pointerdown", (e) => {
  pressed = true;
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  const [x, y] = devXY(e);
  wind.start(x, y, e.timeStamp);
  hideHint();
});

canvas.addEventListener("pointermove", (e) => {
  // While pressed (always true for touch), full force. Hovering with a mouse
  // gives a gentler breeze.
  const scale = pressed ? 1 : e.pointerType === "mouse" ? 0.4 : 1;
  if (!pressed && e.pointerType !== "mouse") return;
  const [x, y] = devXY(e);
  wind.move(x, y, e.timeStamp, scale);
});

function release(e) {
  pressed = false;
  wind.end();
}
canvas.addEventListener("pointerup", release);
canvas.addEventListener("pointercancel", release);
canvas.addEventListener("pointerleave", () => {
  if (!pressed) wind.end();
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// ===========================================================================
//  Controls
// ===========================================================================
const statGrid = document.getElementById("stat-grid");
const statFps = document.getElementById("stat-fps");

// throttle rebuilds (slider drags) to one per animation frame
let rebuildQueued = false;
function queueBuild() {
  if (rebuildQueued) return;
  rebuildQueued = true;
  requestAnimationFrame(() => {
    rebuildQueued = false;
    build();
  });
}

const fontSlider = document.getElementById("font");
const fontVal = document.getElementById("font-val");
fontSlider.addEventListener("input", () => {
  state.fontCss = +fontSlider.value;
  fontVal.textContent = fontSlider.value;
  queueBuild();
});

const sensSlider = document.getElementById("sens");
const sensVal = document.getElementById("sens-val");
sensSlider.addEventListener("input", () => {
  wind.sensitivity = +sensSlider.value;
  sensVal.textContent = (+sensSlider.value).toFixed(1);
});

const gravSlider = document.getElementById("gravity");
const gravVal = document.getElementById("gravity-val");
gravSlider.addEventListener("input", () => {
  state.gravityK = +gravSlider.value;
  gravVal.textContent = (+gravSlider.value).toFixed(1);
});

function wireSeg(id, key, apply) {
  const group = document.getElementById(id);
  group.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    for (const b of group.children) {
      const on = b === btn;
      b.classList.toggle("on", on);
      b.setAttribute("aria-checked", String(on));
    }
    apply(btn.dataset[key]);
  });
}
wireSeg("palette", "pal", (v) => {
  state.palette = v;
  build();
});
wireSeg("ramp", "ramp", (v) => {
  state.rampKey = v;
  build();
});

// settle = calm everything back to rest
document.getElementById("settle").addEventListener("click", () => {
  wind.x = wind.y = 0;
  build();
});

// deterministic gust — alternate direction so repeated taps look varied
let gustSign = 1;
document.getElementById("gust").addEventListener("click", () => {
  gustSign *= -1;
  wind.gust(gustSign, -0.4, 72000);
  hideHint();
});

// ---- panel open/close ----
const panel = document.getElementById("panel");
const panelToggle = document.getElementById("panel-toggle");
function setPanel(open) {
  panel.dataset.open = String(open);
  panelToggle.setAttribute("aria-expanded", String(open));
  panelToggle.classList.toggle("hidden", open);
}
panelToggle.addEventListener("click", () => setPanel(true));
document.getElementById("panel-close").addEventListener("click", () => setPanel(false));

// ---- hint ----
const hint = document.getElementById("hint");
let hintGone = false;
function hideHint() {
  if (hintGone) return;
  hintGone = true;
  hint.classList.add("gone");
}

// ===========================================================================
//  Image upload + drag & drop
// ===========================================================================
const fileInput = document.getElementById("file");
document.getElementById("upload-btn").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  if (fileInput.files && fileInput.files[0]) loadImageFile(fileInput.files[0]);
});

async function loadImageFile(file) {
  if (!file.type.startsWith("image/")) return;
  try {
    state.source = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    state.source = await new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = URL.createObjectURL(file);
    });
  }
  build();
  setPanel(false);
  hideHint();
}

// whole-window drag & drop
window.addEventListener("dragover", (e) => {
  e.preventDefault();
  document.body.classList.add("dropping");
});
window.addEventListener("dragleave", (e) => {
  if (e.relatedTarget === null) document.body.classList.remove("dropping");
});
window.addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("dropping");
  const file = e.dataTransfer?.files?.[0];
  if (file) loadImageFile(file);
});

// ===========================================================================
//  Resize
// ===========================================================================
let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(build, 150);
});

// ===========================================================================
//  Go
// ===========================================================================
function fatal(html) {
  const el = document.createElement("div");
  el.id = "fatal";
  el.innerHTML = `<div>${html}</div>`;
  document.body.appendChild(el);
}

build();
requestAnimationFrame((t) => {
  last = t;
  frame(t);
});
