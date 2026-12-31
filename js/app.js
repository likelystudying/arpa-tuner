import { buildStrings, cleanConfig, colorOf, locate, nearestLow, KEYS, LETTERS, LIMITS } from './harp.js';
import { Listener, toleranceFor } from './listener.js';
import { Metronome, Tapper, BPM, BEATS, clampBpm } from './metronome.js';
import { pitchAny, rms } from './pitch.js';
import { Audio } from './audio.js';
import { LANGS, strings as words, guessLang, noteName } from './i18n.js';
import { harpSVG, moveMark, stringAt, laceSVG, dialSVG, setZone, moveNeedle } from './draw.js';

const $ = (q) => document.querySelector(q);
const app = $('#app');
const audio = new Audio();
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

// ---- saved things. Storage can be blocked, so never depend on it.
const load = (k) => { try { return JSON.parse(localStorage.getItem('arpa.' + k)); } catch { return null; } };
const store = (k, v) => { try { localStorage.setItem('arpa.' + k, JSON.stringify(v)); } catch { /* private mode */ } };

let cfg, lang, t, harp;
const query = () => new URLSearchParams({ ...cfg, lang }).toString();

function readConfig() {
  const q = location.search;
  const p = Object.fromEntries(new URLSearchParams(q));
  // A link wins the first time it is opened; later changes made here are kept.
  const fromLink = 'key' in p || 'n' in p;
  const useLink = fromLink && load('link') !== q;
  const saved = load('config');
  const raw = useLink || !saved ? p : saved;
  cfg = cleanConfig(raw);
  lang = LANGS.includes(raw.lang) ? raw.lang : LANGS.includes(p.lang) ? p.lang : guessLang();
  if (useLink) { store('link', q); store('config', { ...cfg, lang }); store('progress', null); }
  return fromLink || !!saved;
}
function applyConfig() {
  t = words(lang);
  harp = buildStrings(cfg);
  document.documentElement.lang = lang;
  document.title = t.title;
}

// ---- progress: per string, 1 = tuned, 0 = not yet
let at = 0, tuned = [], queue = null;
const saveProgress = () => store('progress', { at, tuned, when: Date.now() });
function loadProgress() {
  const p = load('progress');
  if (p && p.tuned?.length === cfg.n && p.at < cfg.n && Date.now() - p.when < 6 * 3600e3) ({ at, tuned } = p);
  else { at = 0; tuned = Array(cfg.n).fill(0); }
}

function render(html, handlers = {}) {
  app.innerHTML = html;
  for (const [q, fn] of Object.entries(handlers)) app.querySelectorAll(q).forEach((el) => el.addEventListener('click', fn));
  scrollTo(0, 0);
}

// ---- speech
function say(text) {
  if (!cfg.voice || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = t.speech; u.rate = 0.95;
  audio.hush(400 + text.length * (lang === 'ja' ? 190 : 85)); // do not listen to ourselves
  speechSynthesis.speak(u);
}

// ---- tabs
const tabs = (now) => `<nav class="tabs">${[['tuner', t.tuner], ['metro', t.metro]]
  .map(([k, label]) => `<button class="tab-${k}" ${k === now ? 'aria-current="page"' : ''}>${label}</button>`).join('')}</nav>`;
const tabClicks = { '.tab-tuner': () => showStart(), '.tab-metro': () => showMetronome() };

// ---- start
function showStart() {
  stop();
  loadProgress();
  const mid = at > 0 || tuned.some(Boolean);
  render(`<div class="page">${tabs('tuner')}<div class="mid"><div class="lace">${laceSVG(cfg.n, mid ? tuned : Array(cfg.n).fill(1))}</div>
    <h1>${t.title}</h1><p>${t.how}</p></div>
    <div class="stack"><button class="main go">${mid ? t.resume(at + 1) : t.start}</button>
    ${mid ? `<button class="wide over">${t.over}</button>` : ''}<button class="quiet set-b">${t.settings}</button></div></div>`, {
    ...tabClicks, '.go': () => begin(),
    '.over': () => { at = 0; tuned = Array(cfg.n).fill(0); begin(); },
    '.set-b': showSettings,
  });
}

let wake = null, busy = false;
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* not allowed */ } }

async function begin() {
  if (busy) return;
  busy = true;
  try { await audio.open(); showTuning(); keepAwake(); } catch { showMicHelp(begin); } finally { busy = false; }
}

function showMicHelp(retry) {
  stop();
  render(`<div class="page"><div class="mid"><h1>${t.micTitle}</h1><p>${t.micText}</p></div><button class="main">${t.retry}</button></div>`, { '.main': retry });
}

// ---- tuning
let timer = 0, listener = null, state = 'wait', spoken = '', heardAt = 0, advance = 0;
const SIGN = {
  wait: '<path d="M8 30q10-26 22 0t22 0" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>',
  low: '<path d="M30 54V10M10 29 30 8l20 21" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>',
  high: '<path d="M30 6v44M10 31l20 21 20-21" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>',
  good: '<path d="M8 32l15 16 29-36" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>',
  far: '<path d="M18 20q0-13 12-13t12 12q0 8-12 14v6" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round"/><circle cx="30" cy="53" r="5" fill="currentColor"/>',
};
const signFor = (s) => SIGN[s === 'done' ? 'good' : s.startsWith('far') ? 'far' : s] || SIGN.wait;

function stop() {
  metro.stop(); cancelAnimationFrame(frame);
  clearInterval(timer); clearTimeout(advance); timer = advance = 0;
  wake?.release?.().catch(() => {}); wake = null;
  audio.close();
  window.speechSynthesis?.cancel();
}

function whereText() {
  const l = locate(harp, at, cfg);
  if (at === 0) return t.longest;
  if (at === cfg.n - 1) return t.shortest;
  if (l.kind === 'is') return t.is[l.color];
  if (l.kind === 'none') return t.nth(at + 1);
  return t[l.kind](l.k, l.color);
}

function showTuning() {
  render(`<div class="tune"><div class="top"><b class="count"></b><button class="stop">${t.stop}</button></div>
    <div class="bar"><i></i></div><div class="harp">${harpSVG(harp, cfg)}</div>
    <div class="which"><h2></h2></div>
    <div class="dial">${dialSVG(t)}</div>
    <div class="say"><div class="lead"><svg class="sign" viewBox="0 0 60 60" aria-hidden="true"></svg><div class="word" aria-live="polite"></div></div><div class="sub"></div></div>
    <div class="row"><button class="back">${t.back}</button><button class="hear">${t.hear}</button><button class="next">${t.next}</button></div></div>`, {
    '.stop': () => { saveProgress(); showStart(); },
    '.back': () => goTo(queue ? prevInQueue() : at - 1),
    '.next': goNext,
    '.hear': hear,
  });
  $('.harp').addEventListener('click', (e) => { queue = null; goTo(stringAt($('.harp svg'), cfg.n, e)); });
  goTo(at);
  clearInterval(timer);
  timer = setInterval(tick, 40);
}

const hz = (f) => `${f.toFixed(1)} Hz`;
const centsText = (c) => { const n = Math.round(c); return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} ${t.cents}`; };
const prevInQueue = () => queue[Math.max(0, queue.indexOf(at) - 1)];

function goTo(i) {
  clearTimeout(advance); advance = 0;
  at = Math.max(0, Math.min(cfg.n - 1, i));
  const s = harp[at], c = colorOf(s, cfg);
  audio.focus(s.freq);
  listener ? listener.setTarget(s.freq) : (listener = new Listener(s.freq));
  $('.count').textContent = t.count(at + 1, cfg.n);
  $('.bar i').style.width = `${(100 * tuned.filter(Boolean).length) / cfg.n}%`;
  const h = $('.which h2');
  h.textContent = whereText();
  h.className = c || '';
  $('.dial .note').textContent = noteName(t, s);
  setZone($('.dial'), toleranceFor(s.freq));
  $('.goal-hz').textContent = hz(s.freq);
  $('.back').disabled = queue ? queue.indexOf(at) <= 0 : at === 0;
  moveMark($('.harp svg'), cfg.n, at);
  spoken = '';
  show('wait', t.pluck, t.pluckSub);
  saveProgress();
}

function show(s, word, sub, cents = null) {
  state = s;
  const box = $('.say');
  box.className = `say ${s}`;
  $('.dial').className = `dial ${s}`;
  const w = $('.word');
  if (w.textContent !== word) { w.textContent = word; w.classList.toggle('long', word.length > (lang === 'ja' ? 5 : 9)); $('.sign').innerHTML = signFor(s); }
  if ($('.sub').textContent !== sub) $('.sub').textContent = sub;
  $('.now-hz').textContent = cents === null ? '–' : hz(harp[at].freq * 2 ** (cents / 1200));
  $('.dial .cents').textContent = cents === null ? '' : centsText(cents);
  moveNeedle($('.dial'), cents);
}

function advice({ state: s, cents }) {
  const off = Math.abs(cents);
  if (s.startsWith('far')) return t.farSub;
  if (s === 'good') return t.hold;
  if (off > 80) return s === 'low' ? t.bigLow : t.bigHigh;
  return off < 15 ? t.tiny : off < 45 ? t.some : t.lots;
}

function tick() {
  if (advance) return;
  if (!audio.running) { if (document.visibilityState === 'visible') showPaused(); return; }
  if (audio.quiet) { listener.mute(); return; }
  if (state === 'playing') goTo(at);
  const { near, raw, rate, t: now } = audio.read();
  const r = listener.feed(near, raw, rate, now);
  if (!r) {
    // Keep the last advice on screen while the peg is turned.
    if (state !== 'wait' && performance.now() - heardAt > 900) $('.say').classList.add('stale');
    return;
  }
  heardAt = performance.now();
  if (r.state === 'done') return finishString(r.cents);
  show(r.state, t[r.state], advice(r), r.cents);
  if (spoken !== r.state && r.state !== 'good') { spoken = r.state; say(t[r.state]); }
}

function finishString(cents) {
  tuned[at] = 1;
  show('done', t.done, t.next1, cents);
  $('.bar i').style.width = `${(100 * tuned.filter(Boolean).length) / cfg.n}%`;
  audio.chime();
  saveProgress();
  advance = setTimeout(goNext, 1000);
}

function goNext() {
  clearTimeout(advance); advance = 0;
  const i = queue ? queue[queue.indexOf(at) + 1] : at + 1;
  if (i === undefined || i >= cfg.n) return showFinish();
  goTo(i);
}

function hear() {
  if (advance) return;
  audio.playNote(harp[at].freq);
  show('playing', t.playing, t.playingSub);
}

function showPaused() {
  clearInterval(timer);
  render(`<div class="page"><div class="mid"><h1>${t.paused}</h1><p>${t.pausedText}</p></div><button class="main">${t.goOn}</button></div>`, { '.main': begin });
}
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !timer) return;
  try { await audio.ctx.resume(); keepAwake(); } catch { /* tick() shows the pause screen */ }
});

function showFinish() {
  stop();
  const missing = tuned.flatMap((v, i) => (v ? [] : [i]));
  queue = null;
  store('progress', null);
  render(`<div class="page"><div class="mid"><div class="lace">${laceSVG(cfg.n, tuned)}</div>
    <h1>${missing.length ? t.partDone(missing.length) : t.allDone}</h1><p>${missing.length ? '' : t.againWhy}</p></div>
    <div class="stack">${missing.length ? `<button class="main fix">${t.skipped}</button>` : ''}
    <button class="${missing.length ? '' : 'main '}wide again">${t.again}</button><button class="quiet end">${t.finish}</button></div></div>`, {
    '.fix': () => { queue = missing; at = missing[0]; begin(); },
    '.again': () => { at = 0; tuned = Array(cfg.n).fill(0); begin(); },
    '.end': showStart,
  });
}

// ---- metronome
const metro = new Metronome(() => document.visibilityState !== 'visible');
let frame = 0;

function showMetronome() {
  stop();
  const saved = load('metronome');
  if (saved) { metro.bpm = clampBpm(+saved.bpm || 80); metro.beats = BEATS.includes(saved.beats) ? saved.beats : 3; }
  const tapper = new Tapper();
  render(`<div class="page metro">${tabs('metro')}
    <div class="beats" aria-hidden="true"></div>
    <div class="tempo"><button class="slow"><b>−</b>${t.slower}</button><div><output></output><span>${t.bpm}</span></div><button class="fast"><b>+</b>${t.faster}</button></div>
    <input type="range" min="${BPM.min}" max="${BPM.max}" aria-label="${t.speed}">
    <button class="wide tap">${t.tap}</button>
    <section><h2>${t.group}</h2><div class="group">${BEATS.map((n) => `<button data-n="${n}">${n}</button>`).join('')}</div></section>
    <button class="main play"></button></div>`, { ...tabClicks, '.play': toggle, '[data-n]': (e) => { metro.setBeats(+e.currentTarget.dataset.n); lights(); keep(); } });

  const keep = () => store('metronome', { bpm: metro.bpm, beats: metro.beats });
  function setBpm(v) {
    metro.bpm = clampBpm(v);
    $('output').textContent = metro.bpm;
    $('.metro input').value = metro.bpm;
    keep();
  }
  function lights() {
    $('.beats').innerHTML = Array.from({ length: metro.beats }, (_, i) => `<i>${i + 1}</i>`).join('');
    app.querySelectorAll('[data-n]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.n === metro.beats));
  }
  function label() {
    $('.play').textContent = metro.on ? t.mStop : t.mStart;
    $('.play').classList.toggle('stop-now', metro.on);
  }
  function draw() {
    const b = metro.due();
    if (b !== null) app.querySelectorAll('.beats i').forEach((el, i) => el.classList.toggle('on', i === b));
    frame = requestAnimationFrame(draw);
  }
  async function toggle() {
    if (metro.on) { stop(); lights(); return label(); }
    if (busy) return;
    busy = true;
    try {
      const ctx = await audio.openOut();
      if (!$('.metro')) return; // left the tab meanwhile
      metro.start(ctx); label(); draw(); keepAwake();
    } finally { busy = false; }
  }

  // Hold − or + to keep going.
  for (const [q, d] of [['.slow', -1], ['.fast', 1]]) {
    let hold = 0;
    const el = $(q), end = () => { clearTimeout(hold); hold = 0; };
    const go = (wait) => { setBpm(metro.bpm + d); hold = setTimeout(go, wait, 90); };
    el.addEventListener('pointerdown', (e) => { if (e.button === 0) { end(); go(450); } });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) el.addEventListener(ev, end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('click', (e) => { if (e.detail === 0) setBpm(metro.bpm + d); }); // keyboard, VoiceOver
  }
  const tap = () => { const v = tapper.tap(performance.now()); $('.tap').textContent = t.tapMore; if (v) setBpm(v); clearTimeout(tap.t); tap.t = setTimeout(() => { if ($('.tap')) $('.tap').textContent = t.tap; }, 2200); };
  $('.tap').addEventListener('pointerdown', tap);
  $('.tap').addEventListener('click', (e) => { if (e.detail === 0) tap(); });
  $('.metro input').addEventListener('input', (e) => setBpm(+e.target.value));
  setBpm(metro.bpm); lights(); label();
}
document.addEventListener('visibilitychange', async () => {
  if (!metro.on) return;
  metro.tick(); // queue ahead right away when the page is hidden
  if (document.visibilityState === 'visible') { try { await audio.ctx.resume(); keepAwake(); } catch { /* Stop and Start again */ } }
});

// ---- settings
function showSettings(_, first = false) {
  stop();
  const d = { ...cfg };
  let l = lang, hint = '', earTimer = 0;
  const lows = () => LETTERS.flatMap((_, i) => [1, 2, 3, 4].map((o) => LETTERS[i] + o)).sort((a, b) => a[1] - b[1] || LETTERS.indexOf(a[0]) - LETTERS.indexOf(b[0]));
  const chips = (name, items, cur) => `<div class="chips">${items.map(([v, label]) => `<button data-k="${name}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${label}</button>`).join('')}</div>`;
  const step = (name, val) => `<div class="step"><button data-step="${name}" data-d="-1" aria-label="${t.less}">−</button><b>${val}</b><button data-step="${name}" data-d="1" aria-label="${t.more}">+</button></div>`;
  const endEar = () => { clearInterval(earTimer); earTimer = 0; audio.close(); };

  function draw() {
    t = words(l);
    document.documentElement.lang = l;
    const s = buildStrings(d), y = scrollY;
    const colour = [...s.slice(0, 7)].sort((a, b) => LETTERS.indexOf(a.letter) - LETTERS.indexOf(b.letter)).map((x) => [x.letter, noteName(t, x)]);
    render(`${first ? tabs('tuner') : ''}<div class="set"><div><h1>${t.setTitle}</h1><p class="note">${t.setIntro}</p></div>
      <section><h2>${t.sLang}</h2>${chips('lang', LANGS.map((x) => [x, words(x).lang]), l)}</section>
      <section><h2>${t.sKey}</h2>${chips('key', Object.keys(KEYS).map((k) => [k, t.major(noteName(t, { letter: k[0], acc: k[1] ? -1 : 0 }))]), d.key)}</section>
      <section><h2>${t.sLow}</h2>${step('low', noteName(t, s[0], 1))}<button class="wide ear">${hint || t.listen}</button></section>
      <section><h2>${t.sN}</h2>${step('n', d.n)}<p class="note">${t.range(noteName(t, s[0], 1), noteName(t, s.at(-1), 1))}</p></section>
      <section><h2>${t.sRed}</h2>${chips('red', [...colour, ['-', t.none]], d.red)}</section>
      <section><h2>${t.sBlue}</h2>${chips('blue', [...colour, ['-', t.none]], d.blue)}</section>
      <section><h2>${t.sVoice}</h2>${chips('voice', [[1, t.on], [0, t.off]], d.voice)}</section>
      <section><h2>${t.sA4}</h2>${step('a4', d.a4)}</section>
      <div class="stack"><button class="main save">${t.save}</button><button class="wide copy">${t.copy}</button></div></div>`, {
      ...(first ? { '.tab-metro': () => { endEar(); t = words(l); showMetronome(); } } : {}),
      '[data-k]': (e) => { const { k, v } = e.currentTarget.dataset; if (k === 'lang') l = v; else d[k] = k === 'voice' ? +v : v; hint = ''; endEar(); draw(); },
      '[data-step]': (e) => {
        const { step: k, d: dir } = e.currentTarget.dataset;
        if (k === 'low') { const a = lows(); d.low = a[Math.max(0, Math.min(a.length - 1, a.indexOf(d.low) + +dir))]; }
        else d[k] = Math.max(LIMITS[k][0], Math.min(LIMITS[k][1], d[k] + +dir));
        hint = ''; endEar(); draw();
      },
      '.ear': ear, '.save': () => { save(); showStart(); }, '.copy': copy,
    });
    scrollTo(0, y);
  }

  async function ear() {
    if (earTimer) return;
    try { await audio.open(); } catch { return showMicHelp(showSettings); }
    hint = t.listening; draw();
    const got = [], until = performance.now() + 12000;
    earTimer = setInterval(() => {
      const { raw, rate } = audio.read();
      if (rms(raw) > 0.003) {
        const f = pitchAny(raw, rate, 28, 1000);
        if (f) got.push(nearestLow(f, d.key, d.a4)); else got.length = 0;
      }
      const same = got.length >= 6 && got.slice(-6).every((x) => x === got.at(-1));
      if (same || performance.now() > until) {
        endEar();
        if (same) { d.low = got.at(-1); hint = t.heard(noteName(t, buildStrings(d)[0], 1)); } else hint = t.notHeard;
        draw();
      }
    }, 80);
  }

  function save() {
    endEar();
    const changed = d.n !== cfg.n || d.low !== cfg.low || d.key !== cfg.key || d.a4 !== cfg.a4;
    cfg = cleanConfig(d); lang = l;
    store('config', { ...cfg, lang });
    if (changed) store('progress', null);
    // Keep settings in the address too: "Add to Home Screen" copies the
    // address, but not Safari's saved data.
    if (!standalone) { history.replaceState(null, '', '?' + query()); store('link', location.search); }
    applyConfig();
  }

  async function copy() {
    save();
    const url = location.origin + location.pathname + '?' + query();
    try { await navigator.clipboard.writeText(url); $('.copy').textContent = t.copied; } catch { prompt(t.copy, url); }
  }
  draw();
}

const ready = readConfig();
applyConfig();
ready ? showStart() : showSettings(null, true);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
