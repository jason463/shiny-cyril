// Measure each recorded voice line: where speech starts/ends, pauses, and median pitch.
const { execFileSync } = require('child_process');
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'assets', 'voice');
const SR = 16000;
const out = {};
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.mp3')).sort()) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', path.join(dir, f), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
  const hop = 160, win = 400; // 10 ms hop
  const rms = [];
  for (let i = 0; i + win < x.length; i += hop) { let s = 0; for (let k = 0; k < win; k++) s += x[i + k] * x[i + k]; rms.push(Math.sqrt(s / win)); }
  const peak = Math.max(...rms), th = peak * 0.06;
  const segs = []; let cur = null;
  rms.forEach((r, i) => { if (r > th) { if (!cur) cur = [i, i]; cur[1] = i; } else if (cur && i - cur[1] > 18) { segs.push(cur); cur = null; } });
  if (cur) segs.push(cur);
  const S = segs.filter((s) => s[1] - s[0] >= 4).map((s) => [+(s[0] * hop / SR).toFixed(2), +((s[1] * hop + win) / SR).toFixed(2)]);
  // median f0 by autocorrelation on loud frames
  const f0s = [];
  for (let i = 0; i + 1024 < x.length; i += 320) {
    let e = 0; for (let k = 0; k < 1024; k++) e += x[i + k] * x[i + k];
    if (Math.sqrt(e / 1024) < peak * 0.25) continue;
    let best = 0, bl = 0;
    for (let lag = 40; lag <= 266; lag++) { let c = 0; for (let k = 0; k < 1024 - lag; k++) c += x[i + k] * x[i + k + lag]; c /= (1024 - lag); if (c > best) { best = c; bl = lag; } }
    if (bl && best > 0.3 * e / 1024) f0s.push(SR / bl);
  }
  f0s.sort((a, b) => a - b);
  out[f.replace('.mp3', '')] = { dur: +(x.length / SR).toFixed(2), start: S.length ? S[0][0] : 0, end: S.length ? S[S.length - 1][1] : 0, segs: S, f0: Math.round(f0s[f0s.length >> 1] || 0) };
}
for (const [k, v] of Object.entries(out)) console.log(k.padEnd(4), `dur ${v.dur}`.padEnd(10), `speech ${v.start}-${v.end}`.padEnd(18), `f0 ${v.f0}Hz`.padEnd(10), JSON.stringify(v.segs));
fs.writeFileSync(path.join(dir, 'analysis.json'), JSON.stringify(out, null, 1));
