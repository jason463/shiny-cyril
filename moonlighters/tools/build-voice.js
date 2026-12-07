// Turns the recorded voice lines (assets/voice/*.mp3) into edited, levelled clips:
//   - long pauses the voice engine left between sentences are tightened (comic timing is set per line)
//   - each character gets a pitch treatment (the intern a little higher and quicker, the wolf a little deeper)
//   - word times are estimated from where the speech actually is, for captions and lip-sync
// `node tools/build-voice.js` writes voicedata.js (durations + word times) that score.js reads.
// song.js calls build() to get the audio itself.
const fs = require('fs'), path = require('path');
const Voice = require('../engine/audio/voice');
const SR = 48000;
const DIR = path.join(__dirname, '..', 'assets', 'voice');

// who says what. gaps: the pause (seconds) kept between the spoken chunks of a line. rate: pitch/speed.
const RATE = { dot: 1.0, pip: 1.13, wolf: 0.94, sun: 0.97 };
const LINES = [
  { id: 'w1', who: 'wolf', text: 'Okay. Big howl. Here we go.', gaps: [0.38, 0.38] },
  { id: 'w2', who: 'wolf', text: "Where's the moon?" },
  { id: 'd1', who: 'dot', text: 'Pip. First rule of the night shift.', gaps: [0.42] },
  { id: 'p1', who: 'pip', text: "Yes, ma'am!", keep: 2, gaps: [0.1] },
  { id: 'd2', who: 'dot', text: 'At dusk, you pull the big lever. That turns on the Moon.', gaps: [0.16, 0.34] },
  { id: 'p2', who: 'pip', text: 'Big lever. Got it! Which one is the big lever?', gaps: [0.28, 0.75] },
  { id: 'd3', who: 'dot', text: 'Moon. Night shift.', gaps: [0.26] },
  { id: 'w3', who: 'wolf', text: "Hi. I've been howling at nothing for twenty minutes. I look like an idiot.", gaps: [0.3, 0.4], phone: true },
  { id: 'd4', who: 'dot', text: "We're aware of the outage, sir.", gaps: [0.14] },
  { id: 'p3', who: 'pip', text: "The ocean's on line two! It says it doesn't know where to go!", gaps: [0.2, 0.3, 0.14] },
  { id: 'd5', who: 'dot', text: 'Pip. The lever.', gaps: [0.5] },
  { id: 'd6', who: 'dot', text: "That's the blood moon. Wrong one.", gaps: [0.4] },
  { id: 'd7', who: 'dot', text: "That's Saturday's.", gaps: [0.12] },
  { id: 'w4', who: 'wolf', text: 'Thank you!' },
  { id: 'd8', who: 'dot', text: 'Not bad, kid. Only forty minutes late.', gaps: [0.14, 0.4] },
  { id: 'p4', who: 'pip', text: 'What happens tomorrow?' },
  { id: 'd9', who: 'dot', text: "Tomorrow's a full moon. We'll need the big bulb.", gaps: [0.36] },
  { id: 'd10', who: 'dot', text: 'Moon.' },
  { id: 's1', who: 'sun', text: "It's the Sun. You're in my light again.", gaps: [0.4], phone: true },
];

const syl = (w) => Math.max(1, (w.toLowerCase().replace(/[^a-z]/g, '').replace(/e$/, '').match(/[aeiouy]+/g) || []).length);

function resample(x, r) { // r > 1: higher and quicker
  if (r === 1) return x;
  const n = Math.floor(x.length / r), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = i * r, j = Math.floor(p), u = p - j; y[i] = x[j] * (1 - u) + (x[j + 1] || 0) * u; }
  return y;
}
function segments(x) {
  const hop = 480, win = 1200, rms = [];
  for (let i = 0; i + win < x.length; i += hop) { let s = 0; for (let k = 0; k < win; k++) s += x[i + k] * x[i + k]; rms.push(Math.sqrt(s / win)); }
  const peak = Math.max(...rms), th = peak * 0.06, segs = [];
  let cur = null;
  rms.forEach((r, i) => { if (r > th) { if (!cur) cur = [i, i]; cur[1] = i; } else if (cur && i - cur[1] > 16) { segs.push(cur); cur = null; } });
  if (cur) segs.push(cur);
  return segs.filter((s) => s[1] - s[0] >= 4).map((s) => [Math.max(0, s[0] * hop - 0.03 * SR), Math.min(x.length, s[1] * hop + win + 0.07 * SR)]);
}

function build() {
  const out = {};
  for (const L of LINES) {
    const src = resample(Voice.decode(path.join(DIR, L.id + '.mp3')), RATE[L.who]);
    let segs = segments(src);
    if (L.keep) segs = segs.slice(0, L.keep);
    const gaps = segs.slice(1).map((s, i) => (L.gaps && L.gaps[i] !== undefined ? L.gaps[i] : Math.min(0.3, (s[0] - segs[i][1]) / SR)));
    const total = segs.reduce((a, s) => a + (s[1] - s[0]), 0) + gaps.reduce((a, g) => a + g * SR, 0);
    const audio = new Float32Array(Math.ceil(total) + 64);
    const placed = [];
    let at = 0, e2 = 0, n2 = 0;
    segs.forEach((s, i) => {
      const len = s[1] - s[0], fade = 0.012 * SR;
      for (let k = 0; k < len; k++) { const v = src[s[0] + k] * Math.min(1, k / fade, (len - k) / fade); audio[Math.round(at) + k] = v; if (Math.abs(v) > 0.02) { e2 += v * v; n2++; } }
      placed.push([at / SR, (at + len) / SR]);
      at += len + (gaps[i] || 0) * SR;
    });
    const g = 0.11 / Math.sqrt(e2 / Math.max(1, n2)); // level every line to the same speaking loudness
    for (let i = 0; i < audio.length; i++) audio[i] *= g;
    // words: shared out over the spoken chunks by syllable count
    const ws = L.text.split(' '), w8 = ws.map(syl), sum = w8.reduce((a, b) => a + b, 0);
    const speech = placed.reduce((a, p) => a + (p[1] - p[0]), 0);
    const words = [];
    const spread = (idx, p) => { // put these words inside one spoken chunk
      const ms = idx.reduce((a, k) => a + w8[k], 0), span = p[1] - p[0] - 0.1;
      let t = p[0] + 0.03;
      for (const k of idx) { const d = (span * w8[k]) / ms; words.push({ w: ws[k], t: +t.toFixed(3), end: +(t + d).toFixed(3) }); t += d; }
    };
    // phrases end at punctuation; when there is one spoken chunk per phrase, they pair up exactly
    const phrases = []; let cur = [];
    ws.forEach((w, k) => { cur.push(k); if (/[.,!?]$/.test(w)) { phrases.push(cur); cur = []; } });
    if (cur.length) phrases.push(cur);
    if (phrases.length === placed.length) phrases.forEach((idx, i) => spread(idx, placed[i]));
    else {
      let wi = 0, acc = 0, used = 0;
      placed.forEach((p, pi) => {
        const mine = [];
        used += (p[1] - p[0]) / speech;
        while (wi < ws.length && (pi === placed.length - 1 || (acc + w8[wi] / 2) / sum <= used + 1e-6 || !mine.length)) { mine.push(wi); acc += w8[wi]; wi++; if (ws.length - wi <= placed.length - 1 - pi) break; }
        spread(mine, p);
      });
    }
    out[L.id] = { id: L.id, who: L.who, text: L.text, phone: !!L.phone, dur: +(total / SR).toFixed(3), words, chunks: placed.map((p) => [+p[0].toFixed(3), +p[1].toFixed(3)]), audio };
  }
  return out;
}

if (require.main === module) {
  const v = build(), data = {};
  for (const [id, l] of Object.entries(v)) { const { audio, ...rest } = l; data[id] = rest; console.log(id.padEnd(4), l.who.padEnd(5), String(l.dur).padEnd(6), l.words.map((w) => `${w.w}@${w.t.toFixed(2)}`).join(' ')); }
  fs.writeFileSync(path.join(__dirname, '..', 'voicedata.js'), `// generated by tools/build-voice.js from the recorded lines: do not edit by hand\n(function () { const VOICEDATA = ${JSON.stringify(data)};\n  if (typeof module !== 'undefined' && module.exports) module.exports = VOICEDATA; else globalThis.VOICEDATA = VOICEDATA; })();\n`);
  console.log('wrote voicedata.js');
}
module.exports = { build, LINES };
