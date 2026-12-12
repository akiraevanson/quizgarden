(() => {
"use strict";
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Settings (saved in this browser) ----------
// Timer settings keep the old key so lengths and presets saved on the timer page carry over.
const TIMER_KEY = "qg_timer_v2", KEY = "qg_focus_v1", PLANTS = "qg_plants";
const LIM = {
  focus: { min: 1, max: 90, label: "Focus" },
  short: { min: 1, max: 30, label: "Break" },
  long:  { min: 1, max: 60, label: "Long break" }
};
const KINDS = ["focus", "short", "long"];
const MAXTASKS = 20;
const BUILTIN = [
  { name: "Just start",  focus: 5,  short: 1,  long: 10 },
  { name: "Short burst", focus: 15, short: 3,  long: 15 },
  { name: "Classic",     focus: 25, short: 5,  long: 15 },
  { name: "Deep work",   focus: 50, short: 10, long: 30 },
  { name: "Marathon",    focus: 90, short: 15, long: 45 }
];
const cfg = { focus: 25, short: 5, long: 15, every: 4, auto: false, sound: false, presets: [] };
const pref = { goal: "", tasks: [], env: "garden", vol: 40, away: true, calm: false };

let savedFocus = null, chimeBefore = false;
try {
  const s = JSON.parse(localStorage.getItem(TIMER_KEY));
  if (s && typeof s === "object") {
    for (const k of KINDS) { const n = Math.round(+s[k]); if (n >= LIM[k].min && n <= LIM[k].max) { cfg[k] = n; if (k === "focus") savedFocus = n; } }
    const ev = Math.round(+s.every); if (ev >= 2 && ev <= 8) cfg.every = ev;
    cfg.auto = !!s.auto; cfg.sound = !!s.sound;
    if (Array.isArray(s.presets)) {
      cfg.presets = s.presets
        .filter(p => p && typeof p.name === "string" && KINDS.every(k => Number.isInteger(p[k]) && p[k] >= LIM[k].min && p[k] <= LIM[k].max))
        .slice(0, 8).map(p => ({ name: p.name.slice(0, 20), focus: p.focus, short: p.short, long: p.long }));
    }
  }
} catch (e) {}
try {
  const s = JSON.parse(localStorage.getItem(KEY));
  if (s && typeof s === "object") {
    if (typeof s.goal === "string") pref.goal = s.goal.slice(0, 80);
    if (["garden", "night", "rain", "minimal"].includes(s.env)) pref.env = s.env;
    const v = Math.round(+s.vol); if (v >= 0 && v <= 100) pref.vol = v;
    if (typeof s.away === "boolean") pref.away = s.away;
    pref.calm = s.calm === true;
    chimeBefore = s.chime === true;                       // old Focus Mode chime setting
    const m = Math.round(+s.mins);                        // old Focus Mode session length
    if (savedFocus === null && m >= LIM.focus.min && m <= LIM.focus.max) cfg.focus = m;
    if (Array.isArray(s.tasks)) pref.tasks = s.tasks.filter(t => t && typeof t.text === "string" && t.text.trim())
      .slice(0, MAXTASKS).map(t => ({ id: String(t.id || Math.random()).slice(0, 20), text: t.text.slice(0, 80), done: t.done === true }));
  }
} catch (e) {}
if (chimeBefore) cfg.sound = true;                        // one chime setting now: on if either page had it on
const persist = () => {
  try {
    localStorage.setItem(TIMER_KEY, JSON.stringify(cfg));
    localStorage.setItem(KEY, JSON.stringify(pref));
  } catch (e) {}
};

// ---------- Elements ----------
const fmain = $("#fmain"), scene = $("#scene"), plantImg = $("#plant");
const dialcard = $("#dialcard"), dial = $("#dial"), arc = $("#arc"), handle = $("#handle"), ticks = $("#ticks");
const timeEl = $("#time"), phaseEl = $("#phaseLabel"), hintEl = $("#hint");
const tabs = [...document.querySelectorAll(".tabs button")];
const minus = $("#minus"), plus = $("#plus"), minsOut = $("#minsOut");
const startBtn = $("#start"), endBtn = $("#end"), skipBtn = $("#skip");
const dots = $("#dots"), cycleLabel = $("#cycleLabel");
const everyMinus = $("#everyMinus"), everyPlus = $("#everyPlus"), everyOut = $("#everyOut"), autoBox = $("#autoStart");
const stageEl = $("#stage"), pctEl = $("#pct"), pfill = $("#pfill"), msgEl = $("#msg"), countEl = $("#count");
const plist = $("#plist"), saveform = $("#saveform"), pname = $("#pname"), pmsg = $("#pmsg");
const goalIn = $("#goal"), goalline = $("#goalline"), goaltext = $("#goaltext");
const tasksEl = $("#tasks"), taskform = $("#taskform"), taskin = $("#taskin"), taskcount = $("#taskcount"), clearDone = $("#clearDone"), taskmsg = $("#taskmsg");
const calmBtn = $("#calmBtn"), awayBox = $("#awayBox"), chimeBox = $("#chimeBox"), vol = $("#vol");
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const fmt = ms => { const t = Math.ceil(ms / 1000); return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); };
const fmtAway = ms => { const s = Math.round(ms / 1000); return s < 60 ? s + " seconds" : Math.floor(s / 60) + " min" + (s % 60 ? " " + (s % 60) + " s" : ""); };

// ---------- State ----------
// elapsed only counts while you are here (during a focus session, if "pause when I leave" is on).
const S = { phase: "focus", status: "idle", elapsed: 0, last: Date.now(), away: false, awayMs: 0, session: 1, grown: false };
let note = "", noteUntil = 0, arm = { k: "", until: 0 };
const total = () => cfg[S.phase] * 60000;
const remaining = () => Math.max(0, total() - S.elapsed);
const setNote = (t, ms) => { note = t; noteUntil = ms ? Date.now() + ms : Infinity; };
const disarm = () => { arm = { k: "", until: 0 }; };

// ---------- Dial drawing ----------
const CX = 150, CY = 150, R = 112, NS = "http://www.w3.org/2000/svg";
arc.setAttribute("pathLength", "100");
let ticksFor = "";
function drawTicks() {
  if (ticksFor === S.phase) return;
  ticksFor = S.phase;
  ticks.textContent = "";
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * 2 * Math.PI, maj = i % 5 === 0, r1 = 128, r2 = maj ? 139 : 133;
    const l = document.createElementNS(NS, "line");
    l.setAttribute("x1", CX + r1 * Math.sin(a)); l.setAttribute("y1", CY - r1 * Math.cos(a));
    l.setAttribute("x2", CX + r2 * Math.sin(a)); l.setAttribute("y2", CY - r2 * Math.cos(a));
    if (maj) l.setAttribute("class", "maj");
    ticks.appendChild(l);
  }
}

// ---------- Pixel plant (drawn from code, grows smoothly) ----------
const cv = document.createElement("canvas"); cv.width = 25; cv.height = 28;
const g = cv.getContext("2d");
const C = { stem: "#3f9a55", stemD: "#2d7a42", leaf: "#62c870", leafD: "#3f9a55", soil: "#4a3226", soilL: "#6b4a3a",
            pot: "#b86f45", potD: "#8f522f", rim: "#cf8156", pet: "#ff8fb8", petD: "#e7639b", ctr: "#ffd84d", seed: "#e0c98a" };
function drawPlant(p) {
  g.clearRect(0, 0, 25, 28);
  const px = (x, y, c) => { g.fillStyle = c; g.fillRect(x, y, 1, 1); };
  const row = (x1, x2, y, c) => { for (let x = x1; x <= x2; x++) px(x, y, c); };
  row(6, 18, 22, C.rim); row(7, 17, 23, C.pot); row(7, 17, 24, C.pot);
  row(8, 16, 25, C.pot); row(8, 16, 26, C.potD); row(9, 15, 27, C.potD);
  px(17, 23, C.potD); px(17, 24, C.potD); px(16, 25, C.pot);
  row(8, 16, 21, C.soil); px(10, 21, C.soilL); px(14, 21, C.soilL);
  const h = Math.min(15, Math.floor(p / 0.8 * 15));
  if (h === 0) { row(10, 14, 20, C.soil); px(12, 20, C.seed); }
  for (let i = 0; i < h; i++) px(12, 20 - i, i % 3 === 2 ? C.stemD : C.stem);
  [[3, 4], [6, 4], [9, 3], [12, 2]].forEach(([hk, cap]) => {
    if (h < hk) return;
    const s = Math.min(cap, 1 + Math.floor((h - hk) / 2)), ly = 20 - hk;
    for (let i = 1; i <= s; i++) {
      const y = ly - Math.floor(i / 2), c = i === s ? C.leafD : C.leaf;
      px(12 - i, y, c); px(12 + i, y, c);
      if (i >= 2) { px(12 - i, y + 1, C.leafD); px(12 + i, y + 1, C.leafD); }
    }
  });
  if (p >= 0.8 && p < 0.9) { px(12, 3, C.petD); row(11, 13, 4, C.pet); row(11, 13, 5, C.pet); row(11, 13, 6, C.leafD); }
  else if (p >= 0.9) {
    const r = p < 1 ? 2 : 3;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const d2 = dx * dx + dy * dy; if (d2 > r * r) continue;
      px(12 + dx, 5 + dy, d2 <= (r === 2 ? 1 : 2) ? C.ctr : (d2 >= r * r - 1 ? C.petD : C.pet));
    }
  }
  plantImg.src = cv.toDataURL();
}
let lastKey = -1;
function updatePlant(p) { const k = p >= 1 ? 150 : Math.min(149, Math.floor(p * 150)); if (k === lastKey) return; lastKey = k; drawPlant(k / 150); }
const stageName = p => p >= 1 ? "Bloom" : p >= 0.9 ? "Opening" : p >= 0.8 ? "Bud" : p >= 0.5 ? "Growing" : p >= 0.2 ? "Seedling" : p > 0.04 ? "Sprout" : "Seed";

// ---------- Plant collection ----------
const plantTotal = () => { try { const a = JSON.parse(localStorage.getItem(PLANTS)); return Array.isArray(a) ? a.length : 0; } catch (e) { return 0; } };
function addPlant() {
  try {
    let a = JSON.parse(localStorage.getItem(PLANTS)); if (!Array.isArray(a)) a = [];
    a.push({ t: Date.now(), mins: cfg.focus, src: "focus", goal: pref.goal.slice(0, 80) });
    localStorage.setItem(PLANTS, JSON.stringify(a.slice(-500)));
  } catch (e) {}
}

// ---------- Sound: ambient noise and a chime, both made in the browser ----------
let ac = null, master = null, cur = null;
const volGain = () => Math.pow(pref.vol / 100, 2) * 0.6;
function audio() {
  try {
    if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); master = ac.createGain(); master.gain.value = volGain(); master.connect(ac.destination); }
    if (ac.state === "suspended") ac.resume();
    return ac;
  } catch (e) { return null; }
}
function noise(kind) {
  const len = ac.sampleRate * 3, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0), fade = Math.floor(ac.sampleRate * 0.05);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "white") d[i] = w; else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    if (i < fade) d[i] *= i / fade; else if (i > len - fade) d[i] *= (len - i) / fade;
  }
  return buf;
}
function stopSound() {
  if (!cur) return;
  const c = cur; cur = null;
  try { c.gain.gain.setTargetAtTime(0, ac.currentTime, 0.12); setTimeout(() => { try { c.src.stop(); c.lfo && c.lfo.stop(); } catch (e) {} }, 700); } catch (e) {}
}
function setSound(name) {
  stopSound();
  if (name === "off") return;
  const t = audio(); if (!t) return;
  try {
    const src = t.createBufferSource(), gn = t.createGain(); let lfo = null;
    src.buffer = noise(name === "rain" ? "white" : "brown"); src.loop = true; gn.gain.value = 0;
    if (name === "rain") {
      const hp = t.createBiquadFilter(), lp = t.createBiquadFilter();
      hp.type = "highpass"; hp.frequency.value = 700; lp.type = "lowpass"; lp.frequency.value = 6500;
      src.connect(hp); hp.connect(lp); lp.connect(gn);
    } else {
      const lp = t.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = name === "wind" ? 450 : 380;
      if (name === "wind") { lfo = t.createOscillator(); const lg = t.createGain(); lfo.frequency.value = 0.09; lg.gain.value = 220; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(); }
      src.connect(lp); lp.connect(gn);
    }
    gn.connect(master); src.start();
    gn.gain.setTargetAtTime(name === "rain" ? 0.35 : 1, t.currentTime, 0.3);
    cur = { src, gain: gn, lfo };
  } catch (e) { cur = null; }
}
function chime() {
  if (!cfg.sound) return;
  const t = audio(); if (!t) return;
  try {
    const c = t.createGain(); c.gain.value = Math.max(0.35, volGain() / 0.6); c.connect(t.destination);
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const o = t.createOscillator(), v = t.createGain(), s = t.currentTime + i * 0.22;
      o.type = "sine"; o.frequency.value = f;
      v.gain.setValueAtTime(0.0001, s); v.gain.exponentialRampToValueAtTime(0.07, s + 0.03); v.gain.exponentialRampToValueAtTime(0.0001, s + 1.3);
      o.connect(v); v.connect(c); o.start(s); o.stop(s + 1.4);
    });
  } catch (e) {}
}

function celebrate() {
  if (reduce) return;
  const cols = ["#ff8fb8", "#f2c14e", "#5cc46a", "#ffffff"];
  for (let i = 0; i < 18; i++) {
    const s = document.createElement("i"); s.className = "fx";
    const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 90;
    s.style.setProperty("--dx", Math.cos(a) * d + "px"); s.style.setProperty("--dy", (Math.sin(a) * d - 40) + "px");
    s.style.background = cols[i % cols.length]; scene.appendChild(s); setTimeout(() => s.remove(), 1300);
  }
}

// ---------- Timekeeping ----------
const awayNow = () => S.phase === "focus" && pref.away && (document.hidden || !document.hasFocus());
function account() {
  const now = Date.now(), raw = Math.max(0, now - S.last); S.last = now;
  if (S.status === "running") {
    if (S.away) S.awayMs += raw;
    else S.elapsed += (S.phase === "focus" && pref.away) ? Math.min(raw, 1500) : raw;
  }
  const a = S.status === "running" && awayNow();
  if (a !== S.away) {
    S.away = a;
    if (!a) setNote("Welcome back! Your plant waited for you.", 8000);
  }
}
function tick() {
  account();
  if (S.status === "running" && S.elapsed >= total()) { chime(); advance(true); return; }
  render();
}

// short animation so the ring smoothly fills out to a full circle when a session starts
let sweepT = 0;
function sweep() {
  if (reduce) return;
  arc.classList.add("sweep");
  clearTimeout(sweepT);
  sweepT = setTimeout(() => arc.classList.remove("sweep"), 700);
}
function setPhase(ph) { S.phase = ph; S.status = "idle"; S.elapsed = 0; S.awayMs = 0; S.away = false; disarm(); }
function start() {
  audio();
  if (S.status === "idle") { S.elapsed = 0; S.awayMs = 0; if (S.phase === "focus") S.grown = false; sweep(); }
  S.away = false; S.last = Date.now(); S.status = "running"; disarm(); setNote("", 1); render();
}
function pause() { account(); S.status = "paused"; S.away = false; disarm(); setNote("", 1); render(); }
function advance(completed) {
  sweep();
  if (S.phase === "focus") {
    if (completed) {
      const stepped = S.awayMs > 3000 ? " You stepped away for " + fmtAway(S.awayMs) + ", and your plant waited." : "";
      S.grown = true; addPlant(); celebrate();
      setNote("Bloom! Your plant is in your collection." + stepped + " Time to rest.", 0);
    } else { S.grown = false; setNote("Skipped. No plant this time, and that's okay.", 0); }
    setPhase(S.session >= cfg.every ? "long" : "short");
  } else if (S.phase === "short") {
    S.session++; S.grown = false; setPhase("focus"); setNote("Break over. Ready for the next plant?", 0);
  } else {
    S.session = 1; S.grown = false; setPhase("focus"); setNote("Cycle complete. Ready to start a new one?", 0);
  }
  if (completed && cfg.auto) start(); else render();
}
// End early (focus) / Reset (break) and Skip ask twice while a focus session has progress, so a plant isn't lost by accident
function guarded(kind, fn) {
  if (!(S.phase === "focus" && S.status !== "idle")) { fn(); return; }
  if (arm.k !== kind || Date.now() > arm.until) { arm = { k: kind, until: Date.now() + 4000 }; render(); return; }
  disarm(); fn();
}
function endEarly() {
  if (S.status === "idle") return;
  const wasFocus = S.phase === "focus";
  account(); sweep(); setPhase(S.phase);
  if (wasFocus) { S.grown = false; setNote("Session ended. No plant this time, and that's okay. Ready when you are.", 0); }
  else setNote("", 1);
  render();
}
startBtn.addEventListener("click", () => { audio(); if (S.status === "running") pause(); else start(); });
endBtn.addEventListener("click", () => guarded("end", endEarly));
skipBtn.addEventListener("click", () => guarded("skip", () => { account(); advance(false); }));
["visibilitychange", "blur", "focus", "pageshow"].forEach(ev => (ev === "visibilitychange" ? document : window).addEventListener(ev, tick));

// ---------- Setting lengths ----------
function setValue(v) {
  const lim = LIM[S.phase];
  v = Math.round(clamp(v, lim.min, lim.max));
  if (S.status !== "idle" || v === cfg[S.phase]) return;
  cfg[S.phase] = v; setNote("", 1); persist(); render();
}
let dragging = false;
function pointerInfo(e) {
  const r = dial.getBoundingClientRect();
  const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
  let a = Math.atan2(dx, -dy); if (a < 0) a += 2 * Math.PI;
  return { frac: a / (2 * Math.PI), dist: Math.hypot(dx, dy) / r.width * 300 };
}
function applyDrag(e, first) {
  const lim = LIM[S.phase], prev = cfg[S.phase];
  let m = Math.round(pointerInfo(e).frac * lim.max);
  if (first) { if (m === 0) m = prev > lim.max / 2 ? lim.max : lim.min; }
  else {
    const d = m - prev;
    if (d > lim.max / 2) m = lim.min; else if (d < -lim.max / 2) m = lim.max;
  }
  setValue(m);
}
dial.addEventListener("pointerdown", e => {
  if (S.status !== "idle") return;
  const d = pointerInfo(e).dist; if (d < 80 || d > 146) return;
  dragging = true; try { dial.setPointerCapture(e.pointerId); } catch (x) {}
  applyDrag(e, true); e.preventDefault();
});
dial.addEventListener("pointermove", e => { if (dragging) applyDrag(e, false); });
["pointerup", "pointercancel"].forEach(t => dial.addEventListener(t, () => { dragging = false; }));
handle.addEventListener("keydown", e => {
  const lim = LIM[S.phase], v = cfg[S.phase];
  const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key];
  if (step) { e.preventDefault(); setValue(v + step); }
  else if (e.key === "Home") { e.preventDefault(); setValue(lim.min); }
  else if (e.key === "End") { e.preventDefault(); setValue(lim.max); }
});
minus.addEventListener("click", () => setValue(cfg[S.phase] - 1));
plus.addEventListener("click", () => setValue(cfg[S.phase] + 1));
tabs.forEach(b => b.addEventListener("click", () => {
  if (S.status !== "idle") return;
  setPhase(b.dataset.phase); setNote("", 1); render();
}));

function changeEvery(d) {
  if (S.status !== "idle") return;
  cfg.every = clamp(cfg.every + d, 2, 8);
  if (S.session > cfg.every) S.session = cfg.every;
  persist(); render();
}
everyMinus.addEventListener("click", () => changeEvery(-1));
everyPlus.addEventListener("click", () => changeEvery(1));
autoBox.addEventListener("change", () => { cfg.auto = autoBox.checked; persist(); });

// ---------- Presets ----------
const same = p => p.focus === cfg.focus && p.short === cfg.short && p.long === cfg.long;
function applyPreset(p) {
  if (S.status !== "idle") return;
  cfg.focus = p.focus; cfg.short = p.short; cfg.long = p.long;
  setNote("Loaded “" + p.name + "”.", 6000); persist(); render();
}
function renderPresets() {
  plist.textContent = "";
  const all = BUILTIN.map(p => ({ ...p, custom: false })).concat(cfg.presets.map((p, i) => ({ ...p, custom: true, i })));
  all.forEach(p => {
    const li = document.createElement("li");
    const b = document.createElement("button"); b.type = "button"; b.className = "load";
    const n = document.createElement("b"); n.textContent = p.name;
    const s = document.createElement("span"); s.textContent = p.focus + " / " + p.short + " / " + p.long + " min";
    b.append(n, s); b.addEventListener("click", () => applyPreset(p));
    li.appendChild(b);
    if (p.custom) {
      b.classList.add("hasdel");
      const d = document.createElement("button"); d.type = "button"; d.className = "del"; d.textContent = "×";
      d.setAttribute("aria-label", "Delete preset " + p.name);
      d.addEventListener("click", () => {
        cfg.presets.splice(p.i, 1); persist(); renderPresets();
        setText(pmsg, "Deleted “" + p.name + "”."); render();
      });
      li.appendChild(d);
    }
    li._p = p; plist.appendChild(li);
  });
}
function updatePresetStates() {
  const idle = S.status === "idle";
  plist.querySelectorAll("li").forEach(li => {
    const b = li.querySelector(".load"), on = String(same(li._p));
    if (b.getAttribute("aria-pressed") !== on) b.setAttribute("aria-pressed", on);
    b.disabled = !idle;
  });
}
saveform.addEventListener("submit", e => {
  e.preventDefault();
  const name = (pname.value.trim() || "My " + cfg.focus + "/" + cfg.short + "/" + cfg.long).slice(0, 20);
  const at = cfg.presets.findIndex(p => p.name.toLowerCase() === name.toLowerCase());
  const entry = { name, focus: cfg.focus, short: cfg.short, long: cfg.long };
  if (at >= 0) cfg.presets[at] = entry;
  else if (cfg.presets.length >= 8) { setText(pmsg, "You can keep 8 of your own presets. Delete one to save another."); return; }
  else cfg.presets.push(entry);
  persist(); renderPresets(); pname.value = "";
  setText(pmsg, "Saved “" + name + "”."); render();
});

// ---------- Goal and steps ----------
goalIn.value = pref.goal;
goalIn.addEventListener("input", () => { pref.goal = goalIn.value.slice(0, 80); persist(); render(); });
const say = t => setText(taskmsg, t);
function renderTasks() {
  tasksEl.textContent = "";
  pref.tasks.forEach(t => {
    const li = document.createElement("li"); if (t.done) li.className = "done";
    const cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = t.done; cb.id = "t" + t.id;
    const lb = document.createElement("label"); lb.htmlFor = cb.id; lb.textContent = t.text;
    const d = document.createElement("button"); d.type = "button"; d.className = "del"; d.textContent = "×"; d.setAttribute("aria-label", "Delete step: " + t.text);
    cb.addEventListener("change", () => {
      t.done = cb.checked; persist(); renderTasks();
      say(t.done ? (pref.tasks.every(x => x.done) ? "Every step is done. That's real progress." : "Nice. One step down.") : "");
    });
    d.addEventListener("click", () => { pref.tasks = pref.tasks.filter(x => x !== t); persist(); renderTasks(); say("Step removed."); });
    li.append(cb, lb, d); tasksEl.appendChild(li);
  });
  const done = pref.tasks.filter(t => t.done).length;
  setText(taskcount, pref.tasks.length ? done + " of " + pref.tasks.length + " done" : "No steps yet. Add the first small one.");
  clearDone.hidden = done === 0;
}
taskform.addEventListener("submit", e => {
  e.preventDefault();
  const text = taskin.value.replace(/\s+/g, " ").trim().slice(0, 80);
  if (!text) { say("Write a step first."); return; }
  if (pref.tasks.length >= MAXTASKS) { say("That's " + MAXTASKS + " steps. Finish or clear some first."); return; }
  pref.tasks.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), text, done: false });
  taskin.value = ""; persist(); renderTasks(); say(""); taskin.focus();
});
clearDone.addEventListener("click", () => { pref.tasks = pref.tasks.filter(t => !t.done); persist(); renderTasks(); say("Finished steps cleared."); });

// ---------- Your space ----------
function paintGroup(box, attr, val) { box.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset[attr] === val))); }
function setEnv(e) { pref.env = e; scene.dataset.env = e; paintGroup($("#envs"), "env", e); persist(); }
$("#envs").addEventListener("click", e => { const b = e.target.closest("button"); if (b) setEnv(b.dataset.env); });
$("#sounds").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; paintGroup($("#sounds"), "sound", b.dataset.sound); setSound(b.dataset.sound); });
vol.value = pref.vol;
vol.addEventListener("input", () => { pref.vol = +vol.value; persist(); if (master) master.gain.setTargetAtTime(volGain(), ac.currentTime, 0.05); });
awayBox.checked = pref.away; chimeBox.checked = cfg.sound; autoBox.checked = cfg.auto;
awayBox.addEventListener("change", () => { pref.away = awayBox.checked; persist(); tick(); });
chimeBox.addEventListener("change", () => { cfg.sound = chimeBox.checked; persist(); if (cfg.sound) chime(); });
function setCalm(on) { pref.calm = on; fmain.classList.toggle("calm", on); calmBtn.setAttribute("aria-pressed", String(on)); setText(calmBtn, on ? "Show everything" : "Distraction-free view"); persist(); }
calmBtn.addEventListener("click", () => setCalm(!pref.calm));



// ---- Dropdown menu ----
const dropdownBtn = document.querySelector('.dropdown-btn');
dropdownBtn.addEventListener('click', toggleDropdown);

function toggleDropdown() {
    document.getElementById("myDropdown")
        .parentElement.classList.toggle("show");
}

// Close dropdown when clicking elsewhere
window.onclick = function(event) {
    if (!event.target.matches('.dropdown-btn')) {
        document.querySelectorAll('.dropdown.show')
            .forEach(dropdown => dropdown.classList.remove('show'));
    }
};


// ---------- Render ----------
let dotsKey = "";
function baseMsg(p) {
  if (S.status === "paused") return "Paused. Your plant waits for you.";
  if (S.phase === "focus") {
    if (S.status === "idle") return "Press Start to plant your seed.";
    if (S.away) return "Paused while you're away. Your plant is waiting for you.";
    if (p < 0.25) return "Your seed is sprouting. One step at a time.";
    if (p < 0.6) return "Growing nicely. You're making progress.";
    if (p < 0.9) return "Almost in bud. Stay with it.";
    return "Nearly in bloom!";
  }
  const nm = S.phase === "long" ? "long break" : "break";
  return S.status === "idle" ? "Press Start when you're ready for your " + nm + "." : "Rest. Look away from the screen for a bit.";
}
function render() {
  const ph = S.phase, lim = LIM[ph], idle = S.status === "idle", running = S.status === "running";
  const rem = remaining();
  dialcard.dataset.phase = ph; dialcard.classList.toggle("locked", !idle);
  drawTicks();
  tabs.forEach(b => { b.setAttribute("aria-pressed", String(b.dataset.phase === ph)); b.disabled = !idle; });

  setText(timeEl, fmt(idle ? total() : rem)); setText(phaseEl, lim.label);
  // Setting the length: the ring is the dial (a full lap = the maximum for this tab).
  // Running or paused: the ring is the chosen length, so it starts as a full circle and empties.
  const frac = idle ? clamp(cfg[ph] / lim.max, 0, 1) : clamp(rem / total(), 0, 1);
  arc.setAttribute("stroke-dasharray", (frac * 100).toFixed(2) + " 100");
  const a = frac * 2 * Math.PI;
  handle.setAttribute("transform", "translate(" + (CX + R * Math.sin(a)).toFixed(2) + " " + (CY - R * Math.cos(a)).toFixed(2) + ")");
  handle.setAttribute("aria-label", lim.label + " length in minutes");
  handle.setAttribute("aria-valuemin", lim.min); handle.setAttribute("aria-valuemax", lim.max);
  handle.setAttribute("aria-valuenow", cfg[ph]); handle.setAttribute("aria-valuetext", cfg[ph] + (cfg[ph] === 1 ? " minute" : " minutes"));
  setText(hintEl, idle ? "Drag the ring to set minutes"
    : !running ? "Paused"
    : ph === "focus" ? (S.away ? "Waiting for you" : "Stay with it") : "Rest your eyes");

  setText(minsOut, cfg[ph] + " min");
  minus.disabled = !idle || cfg[ph] <= lim.min; plus.disabled = !idle || cfg[ph] >= lim.max;
  setText(startBtn, idle ? "Start" : running ? "Pause" : "Resume");

  const armed = arm.k && Date.now() < arm.until ? arm.k : "";
  endBtn.disabled = idle; endBtn.dataset.confirm = armed === "end" ? "1" : "";
  setText(endBtn, armed === "end" ? "Tap again to end" : ph === "focus" ? "End early" : "Reset");
  skipBtn.dataset.confirm = armed === "skip" ? "1" : "";
  setText(skipBtn, armed === "skip" ? "Tap again to skip" : "Skip");

  const key = ph + "|" + S.session + "|" + cfg.every;
  if (key !== dotsKey) {
    dotsKey = key; dots.textContent = "";
    for (let i = 1; i <= cfg.every; i++) {
      const d = document.createElement("span");
      d.className = "dot" + (ph === "long" || i < S.session ? " done" : i === S.session ? " now" : "");
      dots.appendChild(d);
    }
  }
  setText(cycleLabel, ph === "long" ? "Long break: cycle complete" : "Session " + S.session + " of " + cfg.every);
  setText(everyOut, String(cfg.every));
  everyMinus.disabled = !idle || cfg.every <= 2; everyPlus.disabled = !idle || cfg.every >= 8;
  if (autoBox.checked !== cfg.auto) autoBox.checked = cfg.auto;
  if (chimeBox.checked !== cfg.sound) chimeBox.checked = cfg.sound;

  let p = ph === "focus" ? (idle ? 0 : S.elapsed / total()) : (S.grown ? 1 : 0);
  p = clamp(p, 0, 1);
  updatePlant(p); scene.style.setProperty("--p", p.toFixed(3));
  scene.classList.toggle("away", running && S.away);
  const resting = ph !== "focus" && !S.grown;
  setText(stageEl, resting ? "Resting" : stageName(p));
  setText(pctEl, Math.floor(p * 100) + "%"); pfill.style.width = Math.floor(p * 100) + "%";
  setText(msgEl, (note && Date.now() < noteUntil) ? note : baseMsg(p));
  setText(countEl, String(plantTotal()));
  const goal = pref.goal.trim(); goalline.hidden = !goal; setText(goaltext, goal);
  updatePresetStates();
  document.title = running ? fmt(rem) + " · " + lim.label + " | QuizGarden" : "Focus Mode | QuizGarden";
}

renderPresets(); renderTasks(); setEnv(pref.env); setCalm(pref.calm); render();
setInterval(tick, 250);
})();
