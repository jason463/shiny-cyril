// MOONLIGHTERS, episode 1: "First Night" (16:9, ~83s). An original cut-out cartoon.
// The Moon is run by a tiny night crew. Dot has done it for thirty years; Pip started today.
// Tonight nobody has switched the Moon on, and the customers are starting to call.
// This file is the timeline: every line of dialogue, cut, lever and musical hit is timed here,
// and both the soundtrack (song.js) and the picture (film.js) read it.
(function () {
  const node = typeof require !== 'undefined';
  const U = node ? require('./engine/util') : globalThis.U;
  const MU = node ? require('./engine/music') : globalThis.MUSIC;
  const VD = node ? require('./voicedata') : globalThis.VOICEDATA; // measured from the recorded voices
  const { m, makeClock, makeChords } = MU;

  const FPS = 30;
  const FORMAT = '16:9';
  const [W, H] = U.formatSize(FORMAT);
  const SAFE = U.safeArea(W, H);

  // ---------- the dialogue, chained: each line starts a beat after the one before ----------
  const vo = [];
  const say = (id, at) => { const d = VD[id]; vo.push({ id, at, end: at + d.dur, who: d.who, text: d.text, phone: d.phone }); return at + d.dur; };
  const ev = {};
  let t;

  // cold open: a hill at night, a wolf, and no moon
  ev.open = 0;
  t = say('w1', 1.3);
  ev.inhale = t + 0.1; // the wolf fills his lungs…
  ev.lookUp = ev.inhale + 0.9; // …and notices
  t = say('w2', ev.lookUp + 0.55);
  // title card: the twelve letters stamp on 8th notes, then the hit
  ev.title = t + 0.7;
  const titleClock = makeClock({ bpm: 100, offset: ev.title });
  const EIGHTH = titleClock.BEAT / 2;
  const TITLE = 'MOONLIGHTERS';
  const letters = [...TITLE].map((ch, i) => ({ ch, t: ev.title + i * EIGHTH }));
  ev.titleHit = ev.title + 12 * EIGHTH;
  // the control room, inside the Moon
  ev.office = ev.titleHit + 2.3;
  t = say('d1', ev.office + 0.9);
  t = say('p1', t + 0.22);
  t = say('d2', t + 0.4);
  t = say('p2', t + 0.3);
  ev.leverWall = vo[vo.length - 1].at + 1.75; // "…which one is the big lever?"
  ev.ring1 = t + 0.45;
  ev.pickup = ev.ring1 + 1.5;
  t = say('d3', ev.pickup + 0.25);
  ev.wolfCall = t + 0.3;
  t = say('w3', ev.wolfCall + 0.05);
  ev.idiot = vo[vo.length - 1].at + VD.w3.words[9].t - 0.25; // cut to Dot for "I look like an idiot."
  ev.dotReply = t + 0.25;
  t = say('d4', ev.dotReply);
  ev.chaos = t + 0.25; // every phone at once
  t = say('p3', ev.chaos + 0.6);
  t = say('d5', t + 0.3);
  // the levers: the same gag three times, each bigger
  ev.lever1 = t + 0.75;
  ev.back1 = ev.lever1 + 1.5;
  t = say('d6', ev.back1 + 0.15);
  ev.lever2 = t + 0.6;
  ev.scratch = ev.lever2 + 3.0;
  t = say('d7', ev.scratch + 0.25);
  ev.roll = t + 0.3; // Pip finally sees the enormous lever: a drum roll
  ev.moonOn = ev.roll + 1.9; // the big one
  ev.howl = ev.moonOn + 1.5;
  ev.howlEnd = ev.howl + 2.3;
  t = say('w4', ev.howlEnd + 0.35);
  // wrap-up
  ev.wrap = t + 0.6;
  t = say('d8', ev.wrap + 0.5);
  t = say('p4', t + 0.3);
  t = say('d9', t + 0.4);
  // the stinger: one more call
  ev.ring2 = t + 0.55;
  t = say('d10', ev.ring2 + 1.45);
  ev.sun = t + 0.3;
  t = say('s1', ev.sun + 0.1);
  ev.hangup = t + 0.45;
  ev.endCard = ev.hangup + 0.8;
  const DURATION = ev.endCard + 5.2;

  // ---------- music clocks: each scene's groove starts on its own cut ----------
  const officeClock = makeClock({ bpm: 84, offset: ev.office });
  const discoClock = makeClock({ bpm: 120, offset: ev.lever2 });
  const glowClock = makeClock({ bpm: 100, offset: ev.moonOn });
  const wrapClock = makeClock({ bpm: 84, offset: ev.wrap });
  const endClock = makeClock({ bpm: 100, offset: ev.endCard });
  const TABLE = {
    Cmaj7: { notes: ['E4', 'G4', 'B4'], bass: 'C2' }, Am7: { notes: ['E4', 'G4', 'C5'], bass: 'A1' }, Fmaj7: { notes: ['E4', 'A4', 'C5'], bass: 'F1' }, G7: { notes: ['D4', 'F4', 'B4'], bass: 'G1' },
    C: { notes: ['E4', 'G4', 'C5'], bass: 'C2' }, F: { notes: ['F4', 'A4', 'C5'], bass: 'F1' }, G: { notes: ['D4', 'G4', 'B4'], bass: 'G1' }, Am: { notes: ['E4', 'A4', 'C5'], bass: 'A1' },
  };
  const loop = (clock, bars, names) => makeChords(clock, TABLE, Array.from({ length: bars }, (_, b) => [b, 0, 4, names[b % names.length]]));
  const officeBars = Math.ceil((ev.lever1 - ev.office) / officeClock.BAR) + 1;
  const wrapBars = Math.ceil((ev.endCard - ev.wrap) / wrapClock.BAR) + 1;
  const chordsOf = {
    office: loop(officeClock, officeBars, ['Cmaj7', 'Am7', 'Fmaj7', 'G7']),
    disco: loop(discoClock, 2, ['Am', 'F']),
    glow: loop(glowClock, 4, ['C', 'F', 'C', 'G']),
    wrap: loop(wrapClock, wrapBars, ['Cmaj7', 'Am7', 'Fmaj7', 'G7']),
    end: loop(endClock, 3, ['F', 'G', 'C']),
  };
  // the theme: a rising "moon" figure, one note per title letter (C major)
  const THEME = ['C4', 'E4', 'G4', 'B4', 'C5', 'B4', 'G4', 'E4', 'A4', 'C5', 'E5', 'D5'].map(m);
  const themeNotes = letters.map((l, i) => ({ t: l.t, midi: THEME[i], dur: EIGHTH }));

  // phones: [time, how many rings, which line lights up]
  const rings = [
    { t: ev.ring1, n: 2, line: 1 },
    { t: ev.chaos, n: 3, line: 2 }, { t: ev.chaos + 0.35, n: 3, line: 3 }, { t: ev.chaos + 0.8, n: 5, line: 4 }, { t: ev.chaos + 2.6, n: 4, line: 5 }, { t: ev.chaos + 4.4, n: 4, line: 2 },
    { t: ev.ring2, n: 2, line: 1 },
  ];
  // the complaints board fills up while the Moon is off
  const alerts = [
    { t: ev.ring1 + 0.2, text: 'WOLVES: CONFUSED' },
    { t: ev.chaos + 0.2, text: 'TIDES: LOST' },
    { t: ev.chaos + 1.0, text: 'ROMANCE: DOWN 40%' },
    { t: ev.chaos + 2.7, text: 'OWLS: FINE, ACTUALLY' },
  ];
  // what the Moon is doing: off -> blood -> off -> disco -> off -> ON
  const moonState = (tt) => (tt >= ev.moonOn ? 'on' : tt >= ev.lever2 && tt < ev.scratch ? 'disco' : tt >= ev.lever1 && tt < ev.back1 + 2.0 ? 'blood' : 'off');
  // stars for the night sky, fixed for audio and video alike
  const rng = U.mulberry32(7);
  const stars = Array.from({ length: 150 }, () => ({ x: rng(), y: rng() * 0.78, r: 1.2 + rng() * 2.6, ph: rng() * 6.28, sp: 0.6 + rng() * 2 }));
  const crickets = []; for (let c = 0.15; c < ev.title - 0.3; c += 0.62 + rng() * 0.3) if (c < ev.lookUp - 0.2 || c > ev.lookUp + 0.6) crickets.push(c);

  const S = {
    coldOpen: [0, ev.title], title: [ev.title, ev.office], firstRule: [ev.office, ev.ring1], theCall: [ev.ring1, ev.chaos], chaos: [ev.chaos, ev.lever1],
    levers: [ev.lever1, ev.moonOn], moonOn: [ev.moonOn, ev.wrap], wrap: [ev.wrap, ev.ring2], stinger: [ev.ring2, ev.endCard], endCard: [ev.endCard, DURATION],
  };
  const markers = {
    title: ev.title,
    titleHit: { t: ev.titleHit, sync: 'av' }, // the whole title lands
    office: ev.office,
    ring1: ev.ring1,
    wolfCall: ev.wolfCall,
    chaos: ev.chaos,
    blood: { t: ev.lever1, sync: 'av' }, // wrong lever no. 1: a blood moon
    disco: { t: ev.lever2, sync: 'av' }, // wrong lever no. 2: a disco ball
    scratch: ev.scratch,
    moonOn: { t: ev.moonOn, sync: 'av' }, // the big lever: the Moon comes on
    howl: ev.howl,
    wrap: ev.wrap,
    sun: ev.sun,
    endCard: ev.endCard,
  };
  const subtitles = vo.map((l) => ({ t: l.at, end: l.end, text: l.text, who: l.who }));

  const SCORE = {
    FPS, FORMAT, W, H, SAFE, DURATION, S, m, ev, vo, VD, markers, subtitles, T: officeClock.T,
    titleClock, officeClock, discoClock, glowClock, wrapClock, endClock, EIGHTH, TITLE, letters, themeNotes, THEME, chordsOf, officeBars, wrapBars,
    rings, alerts, moonState, stars, crickets,
  };
  if (node) module.exports = SCORE; else globalThis.SCORE = SCORE;
})();
