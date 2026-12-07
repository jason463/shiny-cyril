// THE SOUNDTRACK: every sound comes from an event in score.js.   node song.js   (STEMS=1 writes stems, LUFS=-14 sets loudness)
// The voices are recorded lines (assets/voice, edited by tools/build-voice.js); everything else is synthesized here:
// crickets, the theme, a lo-fi office groove, telephones, three lever clunks, a blood-moon sting, eight beats of disco,
// a drum roll, the Moon coming on, and one long howl.
const fs = require('fs');
const path = require('path');
const { SR, Bus, reverb, Saw, SVF, OnePole, rng: noise } = require('./engine/audio/dsp');
const I = require('./engine/audio/instruments');
const MIX = require('./engine/audio/mix');
const Genre = require('./engine/audio/genres');
const Voice = require('./engine/audio/voice');
const U = require('./engine/util');
const sc = require('./score');
const { build } = require('./tools/build-voice');
const { DURATION, m, ev } = sc;
const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);

const N = Math.ceil(DURATION * SR);
const bus = () => new Bus(N);
const drums = bus(), bass = bus(), pad = bus(), keys = bus(), lead = bus(), orch = bus(), disco = bus(), fx = bus(), phones = bus(), night = bus(), howl = bus(), verb = bus();
const voice = bus(), voiceClean = bus();
const rnd = U.mulberry32(11);
const buf = (sec) => new Float32Array(Math.ceil(sec * SR));

// ---------- little sound makers ----------
function chirp() { // one cricket chirp: three quick pulses
  const out = buf(0.16);
  for (let k = 0; k < 3; k++) for (let i = 0; i < 0.03 * SR; i++) { const u = i / (0.03 * SR), j = Math.floor(k * 0.045 * SR + i); out[j] += Math.sin(2 * Math.PI * 4300 * (i / SR)) * Math.sin(Math.PI * u) * 0.5; }
  return out;
}
function ringBurst(len = 0.5, pitch = 1) { // an old desk phone: two bells, a clapper between them
  const out = buf(len + 0.4);
  for (let k = 0; k * 0.04 < len; k++) { const b = I.bell((k % 2 ? 1740 : 1420) * pitch, 0.16, 2.6, 1.414); const at = Math.floor(k * 0.04 * SR); for (let i = 0; i < b.length && at + i < out.length; i++) out[at + i] += b[i] * 0.5; }
  return out;
}
function clunk(big = 1) { // a heavy lever going home
  const out = buf(0.9);
  const add = (b, at, g) => { const o = Math.floor(at * SR); for (let i = 0; i < b.length && o + i < out.length; i++) out[o + i] += b[i] * g; };
  add(I.thud(70 / big, 0.12 * big, 5), 0, 1); add(I.woodTick(0.55), 0, 0.8); add(I.tvClick(), 0.002, 0.5); add(I.thud(120, 0.05, 6), 0.09, 0.4);
  return out;
}
function howlSound(len) { // "awooooo": a voiced tone that swoops up, holds, and sags, through two "oo" formants
  const out = buf(len + 0.3), saw = new Saw(), f1 = new SVF(), f2 = new SVF(), lp = new OnePole(), nz = noise(77);
  for (let i = 0; i < out.length; i++) {
    const t = i / SR, u = t / len;
    const f = (u < 0.16 ? U.lerp(196, 440, U.ease.outCubic(u / 0.16)) : u < 0.8 ? 440 + 14 * Math.sin(t * 2 * Math.PI * 5.2) * Math.min(1, (u - 0.16) * 4) : U.lerp(440, 330, (u - 0.8) / 0.2));
    const src = saw.next(f) * 0.6 + nz() * 0.04;
    const y = f1.bp(src, 420 + 160 * Math.min(1, u * 5), 5) * 1.2 + f2.bp(src, 900, 6) * 0.55;
    const env = Math.min(1, t / 0.12) * (u < 0.85 ? 1 : Math.max(0, 1 - (u - 0.85) / 0.15)) * (t > len ? 0 : 1);
    out[i] = lp.lp(y, 2600) * env;
  }
  return out;
}
function phoneFilter(x) { // a voice heard down a telephone line
  const out = new Float32Array(x.length), h1 = new OnePole(), h2 = new OnePole(), l1 = new OnePole(), l2 = new OnePole();
  for (let i = 0; i < x.length; i++) { let v = x[i] - h1.lp(x[i], 500); v = v - h2.lp(v, 500); v = l2.lp(l1.lp(v, 2500), 2500); out[i] = Math.tanh(v * 5) * 0.42; }
  return out;
}
function powerUp(len = 0.9) { // the Moon's lamp warming up
  const out = buf(len + 0.2), saw = new Saw(), lp = new SVF();
  for (let i = 0; i < out.length; i++) { const u = Math.min(1, i / (len * SR)); const f = 55 * Math.pow(6, U.ease.outCubic(u)); out[i] = lp.lp(saw.next(f) + saw.next(f * 1.5) * 0.4, 400 + 3000 * u, 0.8) * Math.sin(Math.PI * Math.min(1, u * 1.02)) * 0.5; }
  return out;
}
const stereo = (b, n, t, g) => b.addStereo(n.L, n.R, t, g);
const chordPad = (b, names, t, dur, g, opts) => { for (const n of names) stereo(b, I.padNote(m(n), dur, opts), t, g); };

// ---------- cold open: night on the hill ----------
for (const c of sc.crickets) night.addMono(chirp(), c, 0.05 + rnd() * 0.03, rnd() < 0.5 ? -0.6 : 0.5);
night.addMono(I.noiseSweep(ev.title + 0.4, 240, 420, { q: 0.6, pink: true, shape: (x) => 0.5 + 0.5 * Math.sin(x * 9) }), 0, 0.05);
chordPad(pad, ['A2', 'E3', 'C4'], 0.2, ev.lookUp - 0.6, 0.05, { cutoff: 900, attack: 1.2, release: 0.5 });
for (const [i, n] of ['A3', 'C4', 'E4', 'G4'].entries()) keys.addMono(I.pizz(m(n)), ev.inhale + i * 0.2, 0.2, 0.2); // tiptoeing up to the howl
fx.addMono(I.noiseSweep(0.85, 300, 1800, { q: 1, pink: true, shape: (x) => x }), ev.inhale, 0.1); // the big breath in
night.addMono(chirp(), ev.lookUp + 1.9, 0.09, 0.4); // …one cricket

// ---------- title card: one theme note per letter, then the hit ----------
sc.themeNotes.forEach((n, i) => {
  lead.addMono(I.musicBox(n.midi + 12, { decay: 1.1 }), n.t, 0.3, (i / 11 - 0.5) * 0.8);
  keys.addMono(I.epiano(n.midi, 0.5, { index: 1.4 }), n.t, 0.22);
  fx.addMono(I.paperFwip(0.9 + i * 0.03), n.t, 0.16, (i / 11 - 0.5) * 0.9);
  fx.addMono(I.thud(110, 0.05, i), n.t, 0.28);
  if (i % 2 === 0) bass.addMono(I.bass(m(i < 8 ? 'C2' : 'F2'), sc.EIGHTH * 1.8, { bright: 0.3, sub: 1 }), n.t, 0.3);
});
{
  const t = ev.titleHit;
  drums.addMono(I.kick({ punch: 1.2 }), t, 1.0); drums.addMono(I.crash(4), t, 0.4); drums.addMono(I.snare({ snap: 1.2, decay: 0.1 }), t, 0.5);
  for (const b of [lead, keys, fx, bass]) MIX.gate(b, t - 0.13, t - 0.004, 0.004); // a held breath before the hit
  fx.addMono(I.subBoom(0.5, 80, 40), t, 0.3);
  for (const n of ['G3', 'C4', 'E4', 'G4', 'C5']) stereo(orch, I.brassNote(m(n), 0.45, { stab: true, bright: 1.2, seed: m(n) }), t, 0.1);
  chordPad(pad, ['C3', 'G3', 'E4'], t, 1.6, 0.1, { cutoff: 2200, attack: 0.02, release: 0.9 });
  bass.addMono(I.bass(m('C2'), 1.4, { bright: 0.3, sub: 1 }), t, 0.5);
  for (const [i, n] of ['E5', 'C5', 'G4', 'E4'].entries()) lead.addMono(I.marimba(m(n)), t + 0.9 + i * 0.15, 0.2, 0.3 - i * 0.2);
}

// ---------- the control room: a lo-fi groove under the talking ----------
const lofi = { drums: bus(), bass: bus(), pad: bus(), keys: bus() };
Genre.play('lofi', { clock: sc.officeClock, from: 0, to: sc.officeBars, chordAt: sc.chordsOf.office.chordAt, buses: lofi, gain: 0.8 });
// when every phone rings at once, the hats double up and a nervous string line climbs
for (let t = ev.chaos, i = 0; t < ev.lever1 - 0.1; t += sc.officeClock.BEAT / 4, i++) lofi.drums.addMono(I.hat(false, i), t, 0.1 + 0.08 * (i % 4 === 0), 0.3);
for (let i = 0; i < 8; i++) { const t = ev.chaos + 0.4 + i * ((ev.lever1 - ev.chaos - 0.6) / 8); stereo(orch, I.strings(m('E4') + i, (ev.lever1 - ev.chaos) / 8, { attack: 0.05, release: 0.1, bright: 1.1, seed: i }), t, 0.035 + i * 0.004); }
// the wrap-up scene gets the same groove back
Genre.play('lofi', { clock: sc.wrapClock, from: 0, to: sc.wrapBars, chordAt: sc.chordsOf.wrap.chordAt, buses: lofi, gain: 0.8 });
for (const b of Object.values(lofi)) { MIX.gate(b, 0, ev.office, 0.01); MIX.gate(b, ev.lever1 - 0.02, ev.wrap, 0.01); MIX.gate(b, ev.sun - 0.02, DURATION, 0.01); }
MIX.lofi(lofi.keys, { wow: 0.7, flutter: 0.5, lowpass: 5200 });

// ---------- telephones ----------
for (const r of sc.rings) for (let k = 0; k < r.n; k++) phones.addMono(ringBurst(0.5, 1 + (r.line - 1) * 0.035), r.t + k * 0.72, r.line === 1 ? 0.3 : 0.14, r.line === 1 ? -0.2 : ((r.line % 3) - 1) * 0.6);
MIX.gate(phones, ev.pickup - 0.08, ev.chaos, 0.02); // Dot picks up
MIX.gate(phones, ev.lever1 - 0.03, ev.ring2, 0.02); // the first lever shuts them all up
MIX.gate(phones, ev.ring2 + 1.3, DURATION, 0.02);
fx.addMono(I.tvClick(), ev.pickup, 0.35); fx.addMono(I.tvClick(), ev.ring2 + 1.32, 0.35);

// ---------- wrong lever no. 1: the blood moon ----------
fx.addMono(clunk(1), ev.lever1, 0.55);
drums.addMono(I.timpani(m('D2'), { decay: 1.4 }), ev.lever1, 0.7);
for (const n of ['D3', 'F3', 'G#3', 'B3', 'D4']) stereo(orch, I.strings(m(n), 1.2, { attack: 0.01, release: 0.25, bright: 1.3, seed: m(n) }), ev.lever1, 0.09);
for (const n of ['D3', 'G#3']) stereo(orch, I.brassNote(m(n), 0.5, { stab: true, bright: 1.3, seed: m(n) }), ev.lever1, 0.12);
fx.addMono(I.bwomp(), ev.back1, 0.22); // back in the office: well, that was wrong

// ---------- wrong lever no. 2: a disco ball ----------
fx.addMono(clunk(1), ev.lever2, 0.55);
drums.addMono(I.crash(9), ev.lever2, 0.25);
Genre.play('edm', { clock: sc.discoClock, from: 0, to: 2, chordAt: sc.chordsOf.disco.chordAt, buses: { drums: disco, bass: disco, pad: disco, keys: disco }, gain: 0.9 });
for (let i = 0; i < 12; i++) { const n = [m('A4'), m('C5'), m('E5'), m('A5')][i % 4]; disco.addMono(I.pluck(n, { decay: 0.12, cutoff: 3200 }), ev.lever2 + i * sc.discoClock.BEAT / 2, 0.22, i % 2 ? 0.4 : -0.4); }
MIX.gate(disco, 0, ev.lever2 - 0.001, 0.001); MIX.gate(disco, ev.scratch, DURATION, 0.004);
fx.addMono(I.scratch(0.34), ev.scratch, 0.5);

// ---------- the big lever: a drum roll, a held breath, and the Moon comes on ----------
{
  const t0 = ev.roll, t1 = ev.moonOn - 0.16; // the last 0.16 s is silence
  for (let t = t0, i = 0; t < t1; i++) { const u = (t - t0) / (t1 - t0); drums.addMono(I.snare({ tone: 0.9, snap: 0.7, decay: 0.06, seed: i }), t, 0.1 + 0.3 * u * u, 0.1); t += U.lerp(0.11, 0.045, u); }
  for (let t = t0; t < t1; t += 0.22) drums.addMono(I.timpani(m('G2'), { decay: 0.4, seed: 3 }), t, 0.12 + 0.3 * ((t - t0) / (t1 - t0)));
  fx.addMono(I.noiseSweep(t1 - t0, 300, 5000, { q: 1.1, pink: true, shape: (x) => x * x }), t0, 0.16);
  for (const b of [drums, fx, orch]) MIX.gate(b, t1, ev.moonOn - 0.004, 0.004);
}
{
  const t = ev.moonOn, C = sc.glowClock;
  fx.addMono(clunk(1.5), t, 0.7);
  fx.addMono(I.subBoom(1.6, 90, 32), t, 0.45);
  fx.addMono(powerUp(0.9), t + 0.02, 0.4);
  drums.addMono(I.crash(2), t, 0.5); drums.addMono(I.kick({ punch: 1.3 }), t, 0.9); drums.addMono(I.timpani(m('C2'), { decay: 1.6 }), t, 0.6);
  // a warm glow: strings and brass on C F C G, the theme on a music box over it
  for (const c of sc.chordsOf.glow.chords.slice(0, 3)) {
    for (const n of c.notes) stereo(orch, I.strings(n, c.t1 - c.t0, { attack: c.bar ? 0.2 : 0.03, release: 0.6, bright: 1, seed: n }), c.t0, 0.085);
    stereo(orch, I.strings(c.bass + 24, c.t1 - c.t0, { attack: 0.1, release: 0.6, seed: 2 }), c.t0, 0.07);
    bass.addMono(I.bass(c.bass, (c.t1 - c.t0) * 0.95, { bright: 0.25, sub: 1 }), c.t0, 0.4);
    if (c.bar) drums.addMono(I.timpani(c.bass + 12, { decay: 1 }), c.t0, 0.3);
  }
  for (const n of ['C4', 'E4', 'G4', 'C5']) stereo(orch, I.brassNote(m(n), 1.4, { bright: 1.15, seed: m(n) + 3 }), t, 0.09);
  sc.THEME.slice(0, 8).forEach((n, i) => lead.addMono(I.musicBox(n + 12, { decay: 1.6 }), C.T(0, 1 + i * 0.5), 0.26, (i / 7 - 0.5) * 0.7));
  for (const b of [orch, bass, lead]) MIX.fadeOut(b, ev.wrap - 0.9, ev.wrap + 0.3); // …and settle back into the office
}
// the howl, out on the hill
{ const h = howlSound(ev.howlEnd - ev.howl); howl.addMono(h, ev.howl, 0.5, -0.1); verb.addMono(h, ev.howl, 0.35); }

// ---------- the stinger: the Sun calls ----------
for (const [i, ns] of [['G3', 'B3', 'D4'], ['C4', 'E4', 'G4', 'C5']].entries()) for (const n of ns) stereo(disco, I.brassNote(m(n), i ? 0.7 : 0.16, { stab: !i, bright: 1.4, seed: m(n) + 9 }), ev.sun + i * 0.2, 0.1); // a far-too-cheerful "ta-daa"
disco.addMono(I.bell(2093, 0.5, 2, 3.01), ev.sun + 0.2, 0.2, 0.4);
fx.addMono(clunk(0.9), ev.hangup, 0.4); fx.addMono(I.tvClick(), ev.hangup, 0.5); // Dot hangs up

// ---------- end card: the theme's last three bars ----------
{
  const C = sc.endClock, t = ev.endCard;
  drums.addMono(I.kick({ punch: 1.2 }), t, 0.9); drums.addMono(I.crash(6), t, 0.35);
  Genre.play('lofi', { clock: C, from: 0, to: 2, chordAt: sc.chordsOf.end.chordAt, buses: { drums, bass, pad, keys }, gain: 0.9 });
  [...sc.THEME.slice(8), ...sc.THEME.slice(8)].forEach((n, i) => { lead.addMono(I.musicBox(n + 12, { decay: 1.2 }), C.T(0, i * 0.5), 0.26, (i / 7 - 0.5) * 0.6); keys.addMono(I.epiano(n, 0.4), C.T(0, i * 0.5), 0.14); });
  [m('G4'), m('B4'), m('D5'), m('G5')].forEach((n, i) => lead.addMono(I.musicBox(n + 12, { decay: 1.2 }), C.T(1, i), 0.24, 0.2));
  const end = C.T(2);
  for (const n of ['C3', 'G3', 'E4', 'G4', 'C5']) stereo(pad, I.padNote(m(n), 1.8, { cutoff: 2000, attack: 0.02, release: 1.2 }), end, 0.09);
  lead.addMono(I.musicBox(m('C6'), { decay: 2.4 }), end, 0.35); lead.addMono(I.musicBox(m('E6'), { decay: 2.4 }), end + 0.12, 0.25, 0.3); lead.addMono(I.musicBox(m('G6'), { decay: 2.4 }), end + 0.24, 0.22, -0.3);
  bass.addMono(I.bass(m('C2'), 1.8, { bright: 0.3, sub: 1 }), end, 0.5); drums.addMono(I.kick(), end, 0.7);
  MIX.gate(drums, C.T(1, 3.5), end - 0.01, 0.01);
}

// ---------- the voices ----------
const lines = build();
const PAN = { dot: -0.15, pip: 0.18, wolf: 0.05, sun: 0 };
const GAINV = { dot: 1, pip: 1, wolf: 1.05, sun: 1 };
for (const l of sc.vo) {
  const a = lines[l.id].audio;
  voiceClean.addMono(a, l.at, 1);
  voice.addMono(l.phone ? phoneFilter(a) : a, l.at, GAINV[l.who], PAN[l.who]);
  if (l.who === 'wolf' && !l.phone) verb.addMono(a, l.at, 0.12); // outdoors
}
const voJson = {
  engine: 'recorded',
  lines: sc.vo.map((l) => ({ t: +l.at.toFixed(3), end: +l.end.toFixed(3), text: l.text, who: l.who, words: sc.VD[l.id].words.map((w) => ({ w: w.w, t: +(l.at + w.t).toFixed(3), end: +(l.at + w.end).toFixed(3) })) })),
  mouth: Voice.mouthTrack(voiceClean, sc.FPS),
};
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out', 'voice.json'), JSON.stringify(voJson));

// ---------- mix ----------
const room = reverb(verb, { room: 0.75, damp: 0.35 });
const music = [drums, bass, pad, keys, lead, orch, disco, ...Object.values(lofi), phones, night];
MIX.duck(music, voice, { depth: 0.6 });
const stems = { drums, bass, pad, keys, lead, orch, disco, lofiDrums: lofi.drums, lofiBass: lofi.bass, lofiPad: lofi.pad, lofiKeys: lofi.keys, fx, phones, night, howl, voice, verb: room };
const GAIN = { drums: 1, bass: 0.8, pad: 1, keys: 1, lead: 1.3, orch: 1.5, disco: 0.9, lofiDrums: 0.75, lofiBass: 0.6, lofiPad: 0.8, lofiKeys: 0.8, fx: 1.1, phones: 1, night: 1, howl: 1.6, voice: 2.3, verb: 0.5 }; // set with engine/tools/levels.js: the voices sit on top
const mix = MIX.mixdown(stems, GAIN, { stemDir: process.env.STEMS ? path.join(__dirname, 'out') : null });
MIX.highpass(mix, 28);
MIX.fadeOut(mix, DURATION - 0.6, DURATION);
const res = MIX.master(mix, 0.8, undefined, { lufs: process.env.LUFS ? +process.env.LUFS : -14 });
MIX.writeWav(path.join(__dirname, 'out', 'music.wav'), mix);
console.log(`out/music.wav  ${DURATION.toFixed(1)}s  ${res.lufs.toFixed(1)} LUFS  voices: ${sc.vo.length} recorded lines`);
