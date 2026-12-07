// THE FILM: Moonlighters, episode 1. A list of shots (Shots.film); every frame is a pure function of t.
// Three sets (a hill at night, the control room inside the Moon, the Sun's office) and four characters.
// Mouths move with the recorded voices (out/voice.json, written by song.js); the captions are their words.
(function () {
  const U = globalThis.U, G = globalThis.G, Ch = globalThis.Ch, Subs = globalThis.Subs, Shots = globalThis.Shots, S = globalThis.SCORE, Studio = globalThis.Studio;
  const { clamp, lerp, ease } = U;
  const { ev } = S;
  const W = G.W, H = G.H;
  const INK = '#2A2320';
  let VO = null, SUBS = [];

  // ---------- the cast ----------
  const CAST = {
    dot: { skin: '#C98A62', hair: '#C9C6D4', hairStyle: 'bun', glasses: 'square', glassesColor: '#2A2320', outfit: 'shirt', shirt: '#3D7A74', collar: '#F6F0E2', bottoms: 'pants', shorts: '#27305C', shoes: '#2A2320' },
    pip: { skin: '#8D5A3B', hair: '#2A2320', hairStyle: 'curly', outfit: 'hoodie', shirt: '#E0703E', print: 'NEW', printColor: '#F6F0E2', bottoms: 'pants', shorts: '#3A3A44', build: 'slim', shoes: '#F4F1EA' },
  };
  globalThis.CAST = CAST;
  const WHO_COLOR = { dot: '#7FE0D2', pip: '#FFB27A', wolf: '#C9D2FF', sun: '#FFD23F' };

  // ---------- helpers ----------
  const line = (id) => S.vo.find((l) => l.id === id);
  const mouthOf = (who, t) => { const mm = Subs.mouth(VO, t, who); return mm.talking ? mm : null; };
  const talking = (who, t) => S.vo.some((l) => l.who === who && t >= l.at && t <= l.end);
  const blink = (t, seed) => { const k = Math.floor(t / 2.7 + seed * 0.37), at = (k + 0.3 + 0.5 * U.hash(k, seed)) * 2.7 - seed * 0.37 * 2.7; return Math.abs(t - at) < 0.07 ? 1 : 0; };
  const camOn = (px, py, z0, z1 = z0) => (s) => ({ x: px - W / 2, y: py - H / 2, zoom: lerp(z0, z1, ease.inOutQuad(s.u)) });
  const withCam = (ctx, px, py, zoom, fn) => { ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom); ctx.translate(-px, -py); fn(); ctx.restore(); };
  const glow = (ctx, x, y, r, color, a = 1) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore(); };
  const moonAt = (t) => S.moonState(t);

  // =====================================================================================
  // THE MOON (seen from Earth): off, blood, disco, on
  // =====================================================================================
  function moon(ctx, x, y, r, t, state) {
    const craters = [[-0.35, -0.3, 0.2], [0.3, -0.1, 0.26], [-0.1, 0.4, 0.17], [0.42, 0.42, 0.11], [-0.5, 0.15, 0.1]];
    if (state === 'off') {
      G.ellipse(ctx, x, y, r, r, { fill: '#1B2150', stroke: '#39407C', lw: 4, seed: 40 });
      for (const [cx, cy, cr] of craters) G.ellipse(ctx, x + cx * r, y + cy * r, cr * r, cr * r, { fill: '#171C46', stroke: '#2C3370', lw: 3, seed: 41 + cx * 10 });
    } else if (state === 'blood') {
      glow(ctx, x, y, r * 3.2, 'rgba(255,60,40,0.55)');
      G.ellipse(ctx, x, y, r, r, { fill: '#C8362B', lw: 6, seed: 40, hatch: { color: 'rgba(80,0,0,0.3)', gap: 9 } });
      for (const [cx, cy, cr] of craters) G.ellipse(ctx, x + cx * r, y + cy * r, cr * r, cr * r, { fill: '#A12820', lw: 3.5, seed: 41 + cx * 10 });
    } else if (state === 'disco') {
      const a = t - ev.lever2, beat = S.discoClock.beatPos ? (a / S.discoClock.BEAT) : 0;
      // light beams
      const cols = ['#E8718D', '#3FA89B', '#F2B84B', '#8E7CE8'];
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      for (let k = 0; k < 8; k++) {
        const ang = k * (Math.PI / 4) + a * 1.4, len = 1500;
        ctx.globalAlpha = 0.2 + 0.1 * Math.sin(a * 9 + k);
        ctx.fillStyle = cols[k % 4];
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang - 0.07) * len, y + Math.sin(ang - 0.07) * len); ctx.lineTo(x + Math.cos(ang + 0.07) * len, y + Math.sin(ang + 0.07) * len); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      G.line(ctx, [[x, y - r - 260], [x, y - r]], { color: '#8C90A8', lw: 5, seed: 39 });
      G.ellipse(ctx, x, y, r, r, { fill: '#B9BED3', lw: 6, seed: 40 });
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r - 3, 0, Math.PI * 2); ctx.clip();
      const n = 7, spin = a * 0.9;
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
        const u = (i + (spin % 1)) / n, v = j / n; if (u * u + v * v > 1.05) continue;
        const px = x + Math.sin(u * 1.45) * r, py = y + Math.sin(v * 1.45) * r, sz = (r / n) * 0.8 * Math.cos(u * 1.2) * Math.cos(v * 1.2);
        const h = U.hash(i + Math.floor(spin), j, Math.floor(beat * 2));
        ctx.fillStyle = h > 0.8 ? '#FFFFFF' : h > 0.55 ? cols[(i + j + 40) % 4] : h > 0.3 ? '#DADFF0' : '#8E94B0';
        ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
      }
      ctx.restore();
      for (let k = 0; k < 5; k++) { const h = U.hash(k, Math.floor(beat * 2)); G.star(ctx, x + (h - 0.5) * r * 1.6, y + (U.hash(k, 7, Math.floor(beat * 2)) - 0.5) * r * 1.6, 16 + 14 * h, { fill: '#FFFFFF', rot: a }); }
    } else {
      const on = clamp((t - ev.moonOn) / 0.5), flick = t - ev.moonOn < 0.5 ? [1.4, 0.3, 1.1, 0.6, 1][Math.min(4, Math.floor((t - ev.moonOn) / 0.06))] : 1;
      glow(ctx, x, y, r * (3.4 + 0.15 * Math.sin(t * 1.3)), 'rgba(255,244,205,0.8)', Math.min(1, flick));
      glow(ctx, x, y, r * 6, 'rgba(160,180,255,0.35)', on);
      G.ellipse(ctx, x, y, r, r, { fill: '#FBF3DC', stroke: '#E9D9A8', lw: 6, seed: 40 });
      for (const [cx, cy, cr] of craters) G.ellipse(ctx, x + cx * r, y + cy * r, cr * r, cr * r, { fill: '#EADFC0', stroke: '#D8C99A', lw: 3.5, seed: 41 + cx * 10 });
    }
  }

  // =====================================================================================
  // THE WOLF (built from primitives)
  // =====================================================================================
  function wolf(ctx, o) {
    const { x, y, s = 1, head = 0, eyes = 'normal', open = 0, brows = 'flat', look = 0, seed = 300, phone = false, lit = 0, bob = 0, pawsUp = 0, t = G.t } = o;
    const fur = lit > 0.5 ? '#8E93AB' : '#6C7190', light = lit > 0.5 ? '#E3E6F2' : '#B9BDD2', dark = '#484C68';
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(8,6,30,0.3)'; ctx.beginPath(); ctx.ellipse(0, 4, 120, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(0, -bob);
    // tail
    const wag = Math.sin(t * 2.2) * 0.08;
    ctx.save(); ctx.translate(58, -28); ctx.rotate(wag);
    G.limb(ctx, [[0, 0], [60, -8], [96, -52], [104, -100]], { color: fur, lw: 36, seed: seed + 1 });
    G.ellipse(ctx, 104, -104, 17, 22, { fill: light, lw: 3.5, seed: seed + 2 });
    ctx.restore();
    // haunches + body
    for (const sd of [-1, 1]) G.ellipse(ctx, sd * 54, -26, 40, 30, { fill: fur, lw: 4.5, seed: seed + 3 + sd });
    G.ellipse(ctx, 0, -92, 76, 96, { fill: fur, lw: 4.5, seed: seed + 6, hatch: { color: 'rgba(20,20,60,0.18)', gap: 9 } });
    G.ellipse(ctx, 0, -84, 42, 66, { fill: light, lw: 0, seed: seed + 7 });
    for (const sd of [-1, 1]) G.ellipse(ctx, sd * 60, -6, 28, 14, { fill: light, lw: 4, seed: seed + 8 + sd });
    // front legs (or paws up, dancing)
    for (const sd of [-1, 1]) {
      if (pawsUp > 0.05 || (phone && sd === 1)) continue;
      G.limb(ctx, [[sd * 26, -120], [sd * 28, -14]], { color: fur, lw: 26, seed: seed + 10 + sd });
      G.ellipse(ctx, sd * 30, -8, 20, 12, { fill: light, lw: 3.5, seed: seed + 12 + sd });
    }
    if (pawsUp > 0.05) for (const sd of [-1, 1]) { const w = Math.sin(t * Math.PI * 4 + sd) * 14; G.limb(ctx, [[sd * 40, -130], [sd * 92, -160 - pawsUp * 30], [sd * (118 + w), -214 - pawsUp * 40]], { color: fur, lw: 24, seed: seed + 10 + sd }); G.ellipse(ctx, sd * (118 + w), -220 - pawsUp * 40, 18, 16, { fill: light, lw: 3.5, seed: seed + 12 + sd }); }
    // head
    ctx.save(); ctx.translate(look * 8, -206); ctx.rotate(head);
    for (const sd of [-1, 1]) {
      const back = eyes === 'wide' ? 0.35 : 0;
      ctx.save(); ctx.translate(sd * 44, -44); ctx.rotate(sd * back);
      G.poly(ctx, [[-22, 14], [sd * 6, -70], [24, 10]], { fill: fur, lw: 4.5, seed: seed + 20 + sd, step: 14 });
      G.poly(ctx, [[-10, 8], [sd * 4, -44], [12, 6]], { fill: dark, lw: 0, seed: seed + 22 + sd, step: 14 });
      ctx.restore();
    }
    for (const sd of [-1, 1]) G.poly(ctx, [[sd * 62, -12], [sd * 108, 22], [sd * 60, 40]], { fill: fur, lw: 4.5, seed: seed + 24 + sd, step: 14 });
    G.ellipse(ctx, 0, 0, 78, 64, { fill: fur, lw: 4.5, seed: seed + 26 });
    G.ellipse(ctx, 0, 26, 44, 34, { fill: light, lw: 3.5, seed: seed + 27 });
    // eyes
    for (const sd of [-1, 1]) {
      const ex = sd * 32, ey = -16;
      if (eyes === 'closed') G.line(ctx, [[ex - 13, ey + 2], [ex, ey - 7], [ex + 13, ey + 2]], { color: INK, lw: 4.5, seed: seed + 30 + sd });
      else {
        const big = eyes === 'wide' ? 1.35 : 1;
        G.ellipse(ctx, ex, ey, 14 * big, 15 * big, { fill: '#F4D35E', lw: 3.5, seed: seed + 30 + sd });
        ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(ex + look * 5, ey + (o.lookY || 0) * 5, eyes === 'wide' ? 4 : 6, eyes === 'wide' ? 5 : 8, 0, 0, Math.PI * 2); ctx.fill();
        if (eyes === 'flat') { ctx.fillStyle = fur; ctx.fillRect(ex - 17, ey - 18, 34, 13); G.line(ctx, [[ex - 16, ey - 5], [ex + 16, ey - 5]], { color: INK, lw: 4, seed: seed + 33 + sd }); }
      }
      const by = -40 - (brows === 'up' ? 10 : 0);
      if (brows === 'worried') G.line(ctx, [[ex - sd * 16, by - 2], [ex + sd * 14, by + 9]].sort((a, b) => a[0] - b[0]), { color: INK, lw: 5, seed: seed + 36 + sd });
      else if (brows === 'angry') G.line(ctx, [[ex - sd * 16, by + 8], [ex + sd * 14, by - 3]].sort((a, b) => a[0] - b[0]), { color: INK, lw: 5, seed: seed + 36 + sd });
      else if (brows === 'up') G.line(ctx, [[ex - 14, by], [ex + 14, by]], { color: INK, lw: 5, seed: seed + 36 + sd });
    }
    G.ellipse(ctx, 0, 10, 15, 10, { fill: INK, lw: 2, seed: seed + 40 });
    if (open > 0.08) { G.ellipse(ctx, 0, 42, 13 + open * 5, 5 + open * 17, { fill: '#3A1D1A', lw: 3.5, seed: seed + 41 }); if (open > 0.5) G.ellipse(ctx, 0, 48 + open * 8, 8, 6, { fill: '#E8718D', lw: 0, seed: seed + 42 }); }
    else G.line(ctx, [[-16, 38], [0, 43], [16, 38]], { color: INK, lw: 4, seed: seed + 43 });
    ctx.restore();
    if (phone) { // holding a handset to his ear
      G.limb(ctx, [[30, -130], [84, -150], [86, -214]], { color: fur, lw: 24, seed: seed + 50 });
      ctx.save(); ctx.translate(92, -226); ctx.rotate(-0.25);
      G.rrect(ctx, -13, -52, 26, 104, 12, { fill: '#D9463B', lw: 4, seed: seed + 51 });
      G.ellipse(ctx, -8, -46, 17, 13, { fill: '#D9463B', lw: 4, seed: seed + 52 }); G.ellipse(ctx, -8, 46, 17, 13, { fill: '#D9463B', lw: 4, seed: seed + 53 });
      ctx.restore();
      const cord = []; for (let i = 0; i <= 24; i++) { const u = i / 24; cord.push([96 + u * 150 + Math.sin(u * 30) * 8, -176 + u * 60 + Math.sin(u * 3.1) * 50]); }
      G.line(ctx, cord, { color: '#1E1A1A', lw: 4, seed: seed + 54, step: 80 });
    }
    ctx.restore();
  }

  // =====================================================================================
  // SET 1: THE HILL AT NIGHT
  // =====================================================================================
  const MOON = [1500, 250, 150];
  function sky(ctx, t, state) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (state === 'on') { g.addColorStop(0, '#18205C'); g.addColorStop(1, '#4A4690'); }
    else if (state === 'blood') { g.addColorStop(0, '#2A0E24'); g.addColorStop(1, '#5A1E2E'); }
    else if (state === 'disco') { g.addColorStop(0, '#1A1244'); g.addColorStop(1, '#3C2A70'); }
    else { g.addColorStop(0, '#0B0F2C'); g.addColorStop(1, '#221F4C'); }
    ctx.fillStyle = g; ctx.fillRect(-200, -200, W + 400, H + 400);
    for (const st of S.stars) {
      const tw = 0.55 + 0.45 * Math.sin(t * st.sp + st.ph);
      ctx.globalAlpha = tw * (state === 'on' ? 0.75 : 1);
      ctx.fillStyle = state === 'blood' ? '#FFC9C0' : '#FFFFFF';
      ctx.beginPath(); ctx.arc(st.x * W, st.y * H, st.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function booth(ctx, x, y, s, lit) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    G.rrect(ctx, -70, -330, 140, 330, 8, { fill: '#C0392B', lw: 5, seed: 500 });
    G.rrect(ctx, -84, -356, 168, 34, 8, { fill: '#D9463B', lw: 5, seed: 501 });
    G.rrect(ctx, -52, -296, 104, 210, 4, { fill: lit ? '#FFE9A8' : '#F2D58A', lw: 4, seed: 502 });
    G.line(ctx, [[0, -296], [0, -86]], { color: INK, lw: 4, seed: 503 }); G.line(ctx, [[-52, -226], [52, -226]], { color: INK, lw: 4, seed: 504 }); G.line(ctx, [[-52, -156], [52, -156]], { color: INK, lw: 4, seed: 505 });
    G.text(ctx, 'PHONE', 0, -330, { size: 26, align: 'center', color: '#FFF3D6', fam: 'Bungee', weight: 400 });
    ctx.restore();
    if (lit) glow(ctx, x, y - 190 * s, 260 * s, 'rgba(255,220,130,0.35)');
  }
  function ext(ctx, t, { state = moonAt(t) } = {}) {
    sky(ctx, t, state);
    moon(ctx, MOON[0], MOON[1], MOON[2], t, state);
    const on = state === 'on';
    // far hills and a sleeping town
    const far = on ? '#2B3270' : state === 'blood' ? '#3A1630' : '#161A44';
    const pts = [[-40, H + 20]]; for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push([u * (W + 80) - 40, 800 - 70 * Math.sin(u * 5.2 + 1) - 46 * Math.sin(u * 11)]); } pts.push([W + 40, H + 20]);
    G.shape(ctx, pts, { fill: far, lw: 0, seed: 600, amp: 0.5 });
    for (let k = 0; k < 9; k++) {
      const hx = 90 + k * 62, hh = 50 + U.hash(k, 3) * 70, hy = 842 - hh;
      G.rrect(ctx, hx, hy, 46, hh + 40, 2, { fill: on ? '#232A62' : '#10143A', lw: 0, seed: 610 + k });
      if (k % 2 === 0) G.poly(ctx, [[hx - 6, hy], [hx + 23, hy - 30], [hx + 52, hy]], { fill: on ? '#232A62' : '#10143A', lw: 0, seed: 630 + k, step: 20 });
      for (let wv = 0; wv < 2; wv++) if (U.hash(k, wv, 9) > 0.4) { ctx.fillStyle = '#F2B84B'; ctx.globalAlpha = 0.85; ctx.fillRect(hx + 8 + wv * 18, hy + 14 + (k % 3) * 9, 10, 13); ctx.globalAlpha = 1; }
    }
    // the hill
    const hill = [[380, H + 40]]; for (let i = 0; i <= 30; i++) { const u = i / 30; hill.push([380 + u * 1700, H + 40 - 420 * Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.8 - 30 * Math.sin(u * 7)]); } hill.push([2100, H + 40]);
    G.shape(ctx, hill, { fill: on ? '#3D7A74' : state === 'blood' ? '#4A2038' : '#1D2B4A', stroke: on ? '#2A5651' : '#0E1530', lw: 6, seed: 640, amp: 0.8, hatch: { color: on ? 'rgba(20,60,50,0.3)' : 'rgba(0,0,20,0.3)', gap: 13, angle: 0.5 } });
    // pines
    for (const [px, py, ps] of [[640, 930, 1], [760, 840, 0.8], [1660, 800, 0.9], [1790, 880, 1.15]]) {
      const c = on ? '#2A5651' : '#101A36';
      G.rrect(ctx, px - 8 * ps, py - 30 * ps, 16 * ps, 44 * ps, 2, { fill: '#2B1D1A', lw: 0, seed: 650 + px });
      for (let k = 0; k < 3; k++) G.poly(ctx, [[px - (70 - k * 14) * ps, py - (30 + k * 60) * ps], [px, py - (140 + k * 60) * ps], [px + (70 - k * 14) * ps, py - (30 + k * 60) * ps]], { fill: c, stroke: '#0A1026', lw: 4, seed: 660 + px + k, step: 22 });
    }
    booth(ctx, 1420, 706, 0.62, false);
  }
  // the wolf's performance in the wide exterior shots
  function wolfExt(ctx, t) {
    const state = moonAt(t), x = 1090, y = 708;
    const m = mouthOf('wolf', t);
    let o = { x, y, s: 1.05, look: -0.2, open: m ? 0.2 + m.open * 0.8 : 0, eyes: 'normal', brows: 'flat', lit: state === 'on' ? 1 : 0, t };
    if (t < ev.title) {
      if (t >= ev.inhale && t < ev.lookUp) { const u = (t - ev.inhale) / (ev.lookUp - ev.inhale); o = { ...o, head: -0.5 * ease.outCubic(u), eyes: 'closed', open: 0.3 * u, bob: 14 * u }; }
      else if (t >= ev.lookUp) { const u = clamp((t - ev.lookUp) / 0.15); o = { ...o, head: -0.5 + 0.38 * u, eyes: 'wide', brows: 'up', look: 0.9, lookY: -0.8, open: m ? 0.2 + m.open * 0.8 : 0 }; }
      else o = { ...o, eyes: blink(t, 3) ? 'closed' : 'normal', look: m ? 0.2 : -0.3 };
    } else if (state === 'blood') { o = { ...o, eyes: 'wide', brows: 'worried', look: 0.9, lookY: -0.8, head: -0.12, open: 0.5, bob: 30 * Math.max(0, Math.sin(Math.PI * clamp((t - ev.lever1) / 0.3))) }; }
    else if (state === 'disco') { const b = (t - ev.lever2) / S.discoClock.BEAT, a = clamp((t - ev.lever2 - 0.5) / 0.4); o = { ...o, eyes: a < 1 ? 'wide' : 'flat', brows: a < 1 ? 'up' : 'flat', look: 0.6 * (1 - a), bob: a * 22 * Math.abs(Math.sin(Math.PI * b)), pawsUp: a, head: a * 0.14 * Math.sin(Math.PI * b) }; }
    else if (state === 'on') {
      if (t < ev.howl) { const u = clamp((t - ev.moonOn) / 0.2); o = { ...o, eyes: 'wide', brows: 'up', look: 0.9, lookY: -0.8, head: -0.15 * u, open: 0.3 }; }
      else if (t < ev.howlEnd) { const u = (t - ev.howl) / (ev.howlEnd - ev.howl); o = { ...o, head: -0.62 * ease.outBack(clamp(u * 6)), eyes: 'closed', open: 0.9 * Math.sin(Math.PI * clamp(u * 1.02)) ** 0.4, bob: 10 }; }
      else o = { ...o, eyes: 'normal', brows: 'up', look: -0.1, head: 0.06 * Math.sin(t * 5), open: m ? 0.3 + m.open * 0.7 : 0.25 };
    }
    wolf(ctx, o);
    if (t >= ev.lookUp && t < ev.lookUp + 0.9) G.text(ctx, '?', x + 120, y - 330 - 20 * ease.outBack(clamp((t - ev.lookUp) / 0.2)), { size: 110, fam: 'Bungee', weight: 400, color: '#F6F0E2', stroke: INK, strokeW: 8, align: 'center' });
    if (state === 'blood') G.text(ctx, '!', x + 120, y - 340, { size: 120, fam: 'Bungee', weight: 400, color: '#FFD23F', stroke: INK, strokeW: 8, align: 'center' });
    if (t >= ev.howl && t < ev.howlEnd + 0.3) { // the howl, lettered up into the sky
      const str = 'AWOOOOOOO', a = t - ev.howl, fade = 1 - clamp((t - ev.howlEnd) / 0.3);
      [...str].forEach((ch, i) => {
        const at = i * 0.16; if (a < at) return;
        const u = clamp((a - at) / 0.18);
        const lx = x - 250 + i * 60, ly = y - 330 - i * 16 - i * i * 1.6 + 8 * Math.sin(t * 7 + i);
        ctx.save(); ctx.globalAlpha = fade; ctx.translate(lx, ly); ctx.rotate(-0.22 + 0.08 * Math.sin(t * 9 + i)); ctx.scale(ease.outBack(u), ease.outBack(u));
        G.text(ctx, ch, 0, 0, { size: 62 + i * 5, fam: 'Permanent Marker', weight: 400, color: '#FBF3DC', stroke: '#18205C', strokeW: 8, align: 'center' });
        ctx.restore();
      });
    }
  }
  function extShot(ctx, t) { ext(ctx, t); wolfExt(ctx, t); if (moonAt(t) === 'on') { const f = Math.exp(-(t - ev.moonOn) * 5); if (f > 0.01) { ctx.save(); ctx.globalAlpha = f * 0.9; ctx.fillStyle = '#FFF8E0'; ctx.fillRect(-300, -300, W + 600, H + 600); ctx.restore(); } } }

  // =====================================================================================
  // SET 2: THE CONTROL ROOM, INSIDE THE MOON
  // =====================================================================================
  const SMALL = [{ x: 1030, label: 'TIDES' }, { x: 1140, label: 'FOG' }, { x: 1250, label: '???' }, { x: 1360, label: 'DO NOT' }];
  const BIG = { x: 1690, y: 850, len: 400 };
  const leverAngle = (i, t) => {
    const flip = (t0, t1) => (t >= t0 && t < t1 ? ease.outBack(clamp((t - t0) / 0.12)) : t >= t1 ? 1 - ease.outCubic(clamp((t - t1) / 0.2)) : 0);
    if (i === 2) return lerp(-0.55, 0.55, flip(ev.lever1 - 0.12, ev.back1 + 1.6));
    if (i === 3) return lerp(-0.55, 0.55, flip(ev.lever2 - 0.12, ev.scratch + 0.1));
    return -0.55;
  };
  const bigAngle = (t) => {
    if (t < ev.roll) return -0.6;
    if (t < ev.moonOn - 0.16) { const u = (t - ev.roll) / (ev.moonOn - 0.16 - ev.roll); return -0.6 + 0.5 * u * u + 0.02 * Math.sin(t * 60) * u; }
    if (t < ev.moonOn - 0.1) return -0.1;
    return lerp(-0.1, 0.62, ease.outBack(clamp((t - (ev.moonOn - 0.1)) / 0.12)));
  };
  function lever(ctx, x, y, len, ang, { knob = '#D9463B', label, seed = 0, big = false }) {
    const w = big ? 150 : 70;
    G.rrect(ctx, x - w / 2, y - (big ? 26 : 14), w, big ? 70 : 40, 8, { fill: '#8C90A8', lw: big ? 6 : 4, seed: 700 + seed, hatch: { color: 'rgba(0,0,30,0.18)', gap: 8 } });
    G.rrect(ctx, x - w * 0.3, y - (big ? 14 : 8), w * 0.6, big ? 20 : 10, 5, { fill: '#2A2A3E', lw: 3, seed: 701 + seed });
    const kx = x + Math.sin(ang) * len, ky = y - Math.cos(ang) * len;
    G.limb(ctx, [[x, y], [kx, ky]], { color: '#D8DBE8', lw: big ? 26 : 12, seed: 702 + seed });
    G.ellipse(ctx, kx, ky, big ? 46 : 20, big ? 46 : 20, { fill: knob, lw: big ? 6 : 4, seed: 703 + seed });
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(kx - (big ? 14 : 6), ky - (big ? 16 : 7), big ? 12 : 5, big ? 8 : 3.5, -0.6, 0, Math.PI * 2); ctx.fill();
    if (label) { G.tornPaper(ctx, x - (big ? 130 : 46), y + (big ? 56 : 32), big ? 260 : 92, big ? 62 : 36, { fill: '#F6F0E2', seed: 705 + seed }); G.text(ctx, label, x, y + (big ? 100 : 58), { size: big ? 40 : 21, align: 'center', fam: 'Permanent Marker', weight: 400, color: INK }); }
    return [kx, ky];
  }
  function handset(ctx, x, y, rot, seed) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    G.rrect(ctx, -11, -46, 22, 92, 10, { fill: '#D9463B', lw: 4, seed });
    G.ellipse(ctx, -7, -40, 15, 12, { fill: '#D9463B', lw: 4, seed: seed + 1 }); G.ellipse(ctx, -7, 40, 15, 12, { fill: '#D9463B', lw: 4, seed: seed + 2 });
    ctx.restore();
  }
  const lineRinging = (n, t) => S.rings.some((r) => r.line === n && t >= r.t && t < r.t + r.n * 0.72 && !(n === 1 && ((t >= ev.pickup && t < ev.chaos) || t >= ev.ring2 + 1.32)) && !(t >= ev.lever1 && t < ev.ring2));
  const dotOnPhone = (t) => (t >= ev.pickup && t < ev.chaos) || (t >= ev.ring2 + 1.32 && t < ev.hangup);
  function mug(ctx, x, y, s, seed) {
    G.rrect(ctx, x - 22 * s, y - 30 * s, 44 * s, 54 * s, 6, { fill: '#F6F0E2', lw: 4, seed });
    G.line(ctx, [[x + 22 * s, y - 16 * s], [x + 40 * s, y - 10 * s], [x + 38 * s, y + 8 * s], [x + 22 * s, y + 12 * s]], { color: INK, lw: 5, seed: seed + 1 });
    G.star(ctx, x, y - 2 * s, 11 * s, { fill: '#F2B84B' });
  }
  function room(ctx, t, { noPeople = false } = {}) {
    const state = moonAt(t), on = state === 'on';
    // rock wall and floor
    ctx.fillStyle = '#3F3E5E'; ctx.fillRect(-400, -400, W + 800, H + 800);
    for (const [cx, cy, r] of [[170, 560, 60], [900, 110, 44], [1500, 500, 36], [1840, 300, 70], [760, 620, 30], [1260, 70, 26], [420, 60, 34]]) G.ellipse(ctx, cx, cy, r, r * 0.8, { fill: '#38375A', stroke: '#2E2D4C', lw: 4, seed: 800 + cx });
    G.rrect(ctx, -420, 880, W + 840, 500, 0, { fill: '#5B5A7C', stroke: '#2E2D4C', lw: 5, seed: 810, hatch: { color: 'rgba(20,20,50,0.18)', gap: 14, angle: 0.2 } });
    // the complaints board
    G.rrect(ctx, 60, 110, 330, 320, 10, { fill: '#2E4638', lw: 6, seed: 820, hatch: { color: 'rgba(255,255,255,0.05)', gap: 8 } });
    G.text(ctx, on ? 'ALL QUIET' : 'COMPLAINTS', 225, 168, { size: 36, align: 'center', color: '#F6F2E8', fam: 'Permanent Marker', weight: 400 });
    G.line(ctx, [[84, 186], [366, 186]], { color: '#F6F2E8', lw: 3, seed: 821 });
    if (on) { const u = clamp((t - ev.moonOn - 0.3) / 0.4); if (u > 0) G.line(ctx, [[150, 300], [205, 360], [300, 240]].slice(0, u < 0.5 ? 2 : 3), { color: '#9BE08A', lw: 14, seed: 822 }); }
    else S.alerts.forEach((a, i) => { if (t < a.t) return; const u = clamp((t - a.t) / 0.25); ctx.save(); ctx.globalAlpha = u; G.text(ctx, '• ' + a.text, 84, 232 + i * 52, { size: 25, color: i === 3 ? '#B9D8C0' : '#F2D08A', fam: 'Permanent Marker', weight: 400 }); ctx.restore(); });
    // the porthole: space, and home
    G.ellipse(ctx, 660, 300, 214, 214, { fill: '#8C90A8', lw: 7, seed: 830 });
    ctx.save(); ctx.beginPath(); ctx.arc(660, 300, 184, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#080B22'; ctx.fillRect(440, 80, 440, 440);
    for (let k = 0; k < 26; k++) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * (1 + U.hash(k, 4)) + k); ctx.fillStyle = '#FFF'; ctx.beginPath(); ctx.arc(476 + U.hash(k, 1) * 368, 116 + U.hash(k, 2) * 368, 1.5 + U.hash(k, 3) * 2.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    G.ellipse(ctx, 700, 330, 92, 92, { fill: '#3F7FD0', lw: 4, seed: 831 });
    ctx.save(); ctx.beginPath(); ctx.arc(700, 330, 89, 0, Math.PI * 2); ctx.clip();
    for (const [dx, dy, rx, ry] of [[-40, -30, 40, 26], [30, 20, 46, 30], [-20, 56, 30, 16], [50, -50, 22, 14]]) G.ellipse(ctx, 700 + dx + Math.sin(t * 0.1) * 6, 330 + dy, rx, ry, { fill: '#5DB075', lw: 0, seed: 832 + dx });
    ctx.fillStyle = 'rgba(5,8,30,0.45)'; ctx.beginPath(); ctx.arc(760, 330, 110, 0, Math.PI * 2); ctx.fill();
    ctx.restore(); ctx.restore();
    G.ellipse(ctx, 660, 300, 186, 186, { stroke: INK, lw: 5, seed: 836 });
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.4; G.ellipse(ctx, 660 + Math.cos(a) * 200, 300 + Math.sin(a) * 200, 7, 7, { fill: '#5E6280', lw: 2.5, seed: 837 + k }); }
    // the MOON CAM monitor
    G.rrect(ctx, 950, 110, 400, 300, 18, { fill: '#D8D2C2', lw: 6, seed: 840 });
    ctx.save(); ctx.beginPath(); ctx.roundRect(972, 130, 356, 216, 14); ctx.clip();
    ctx.fillStyle = state === 'blood' ? '#3A1228' : state === 'disco' ? '#2A1C5C' : on ? '#232C70' : '#0B0F2C'; ctx.fillRect(972, 130, 356, 216);
    for (let k = 0; k < 14; k++) { ctx.fillStyle = '#FFF'; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.arc(980 + U.hash(k, 11) * 340, 138 + U.hash(k, 12) * 150, 1.6, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
    moon(ctx, 1150, 226, 62, t, state);
    G.shape(ctx, [[972, 346], [972, 318], [1060, 300], [1180, 322], [1328, 296], [1328, 346]], { fill: on ? '#3D7A74' : '#141A3C', lw: 0, seed: 841 });
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; for (let yy = 130; yy < 346; yy += 6) ctx.fillRect(972, yy, 356, 2);
    ctx.restore();
    G.rrect(ctx, 972, 130, 356, 216, 14, { stroke: INK, lw: 5, seed: 842 });
    G.text(ctx, 'MOON CAM', 990, 388, { size: 26, color: INK, fam: 'Bungee', weight: 400 });
    const lamp = on ? '#58C76A' : '#D9463B';
    G.ellipse(ctx, 1306, 378, 13, 13, { fill: (on || Math.sin(t * 6) > 0) ? lamp : '#5A2622', lw: 3, seed: 843 });
    G.text(ctx, on ? 'ON' : 'OFF', 1284, 388, { size: 26, color: on ? '#2E7D3E' : '#B0392F', fam: 'Bungee', weight: 400, align: 'right' });
    // the small levers
    G.rrect(ctx, 970, 440, 450, 240, 12, { fill: '#6B6A8E', lw: 6, seed: 850, hatch: { color: 'rgba(10,10,40,0.14)', gap: 10 } });
    SMALL.forEach((L, i) => lever(ctx, L.x, 590, 100, leverAngle(i, t), { knob: ['#3FA89B', '#8E7CE8', '#D9463B', '#F2B84B'][i], label: L.label, seed: i * 10 }));
    // …and the big one, which is hard to miss
    const bl = ease.outCubic(clamp((Math.sin(t * 5) + 1) / 2));
    G.tornPaper(ctx, 1500, 90, 380, 200, { fill: '#F2B84B', seed: 860 });
    G.text(ctx, 'THE BIG', 1690, 160, { size: 60, align: 'center', fam: 'Bungee', weight: 400, color: INK });
    G.text(ctx, 'LEVER', 1690, 224, { size: 60, align: 'center', fam: 'Bungee', weight: 400, color: INK });
    for (let k = 0; k < 9; k++) { const lit = (Math.floor(t * 4) + k) % 3 === 0; G.ellipse(ctx, 1522 + k * 42, 104, 9, 9, { fill: lit ? '#FFF3B0' : '#B8862A', lw: 2.5, seed: 861 + k }); G.ellipse(ctx, 1522 + k * 42, 276, 9, 9, { fill: !lit ? '#FFF3B0' : '#B8862A', lw: 2.5, seed: 871 + k }); }
    G.poly(ctx, [[1650, 306], [1730, 306], [1730, 356 + bl * 8], [1768, 356 + bl * 8], [1690, 428 + bl * 8], [1612, 356 + bl * 8], [1650, 356 + bl * 8]], { fill: '#D9463B', lw: 5, seed: 880, step: 24 });
    lever(ctx, BIG.x, BIG.y, BIG.len, bigAngle(t), { knob: on ? '#58C76A' : '#D9463B', label: 'MOON: ON / OFF', seed: 90, big: true });
    // the desk with five telephones
    G.rrect(ctx, 40, 760, 560, 60, 8, { fill: '#B98A5E', lw: 6, seed: 890, hatch: { color: 'rgba(90,50,20,0.25)', gap: 9 } });
    for (const lx of [70, 550]) G.rrect(ctx, lx, 818, 26, 140, 4, { fill: '#8E6444', lw: 5, seed: 891 + lx });
    for (let n = 1; n <= 5; n++) {
      const ring = lineRinging(n, t), px = 100 + (n - 1) * 92 + (ring ? Math.sin(t * 70 + n) * 4 : 0), py = 760 - (ring ? Math.abs(Math.sin(t * 35 + n)) * 6 : 0);
      G.rrect(ctx, px - 34, py - 34, 68, 36, 8, { fill: '#2A2A3E', lw: 4, seed: 900 + n });
      if (!(n === 1 && dotOnPhone(t))) { ctx.save(); ctx.translate(px, py - 44); ctx.rotate(Math.PI / 2 + (ring ? Math.sin(t * 60) * 0.06 : 0)); handset(ctx, 0, 0, 0, 910 + n * 5); ctx.restore(); }
      G.ellipse(ctx, px, py - 14, 7, 7, { fill: ring && Math.sin(t * 18) > 0 ? '#FF5A4A' : '#5A2622', lw: 2, seed: 905 + n });
      if (ring) for (const sd of [-1, 1]) G.line(ctx, [[px + sd * 44, py - 70], [px + sd * 58, py - 86]], { color: '#FFD23F', lw: 5, seed: 930 + n + sd });
    }
    if (noPeople) return;
    people(ctx, t);
  }
  // Dot and Pip in the room
  function people(ctx, t) {
    const state = moonAt(t);
    const chaos = t >= ev.chaos && t < ev.lever1 - 0.7;
    // ---- Dot: unhurried, a mug in her hand ----
    const dm = mouthOf('dot', t), phone = dotOnPhone(t);
    const sip = (t0) => { const a = t - t0; return a > 0 && a < 1.5 ? Math.sin(Math.PI * clamp(a / 1.5)) ** 0.5 : 0; };
    const sp = Math.max(sip(ev.idiot + 0.1), sip(line('p3').at + 1.6), sip(ev.howl - 0.3), sip(line('d8').at - 0.42 + 1.2 > 0 ? -99 : -99), sip(line('p4').at - 0.05));
    const DX = 400, DY = 1010, DS = 1.22;
    const hl = [lerp(-74, -26, sp), lerp(-208, -356, sp)];
    const reach = t >= ev.ring1 + 0.9 && t < ev.pickup ? ease.inOutQuad(clamp((t - ev.ring1 - 0.9) / 0.6)) : t >= ev.ring2 + 0.75 && t < ev.ring2 + 1.32 ? ease.inOutQuad(clamp((t - ev.ring2 - 0.75) / 0.57)) : 0;
    const hang = t >= ev.hangup - 0.25 && t < ev.hangup + 0.4 ? clamp((t - ev.hangup + 0.25) / 0.25) : 0;
    let hr = phone ? [lerp(52, -150, hang), lerp(-398, -230, hang)] : reach ? [lerp(86, -150, reach), lerp(-170, -228, reach)] : undefined;
    const dLook = t >= ev.leverWall && t < ev.ring1 ? 0.9 : chaos ? 0.5 : (t >= ev.lever1 && t < ev.moonOn) ? 0.8 : phone ? -0.3 : 0.55;
    Ch.person(ctx, {
      x: DX, y: DY, s: DS, pose: 'stand', style: CAST.dot, handL: hl, handR: hr,
      mouth: dm || (sp > 0.6 ? 'flat' : state === 'on' && t > ev.wrap ? 'smirk' : 'flat'), eyes: sp > 0.7 ? 'closed' : 'normal', blink: blink(t, 1), look: dLook,
      brows: t >= ev.sun - 0.2 && t < ev.endCard ? 'neutral' : (t >= ev.back1 && t < ev.lever2) || (t >= ev.scratch && t < ev.roll) ? 'up' : 'neutral',
      headRot: dm ? 0.03 * Math.sin(t * 7) : 0, seed: 1000,
    });
    mug(ctx, DX + hl[0] * DS - 4, DY + hl[1] * DS - 4, 1.05, 1050);
    if (phone && hang < 1) handset(ctx, DX + hr[0] * DS + 16, DY + hr[1] * DS + 8, lerp(0.2, Math.PI / 2, hang), 1060);
    if (phone && hang < 0.2) { const cord = []; for (let i = 0; i <= 20; i++) { const u = i / 20; cord.push([lerp(DX + hr[0] * DS + 22, 100, u) + Math.sin(u * 28) * 7, lerp(DY + hr[1] * DS + 56, 742, u) + Math.sin(u * Math.PI) * 120]); } G.line(ctx, cord, { color: '#1E1A1A', lw: 4, seed: 1061, step: 80 }); }
    // ---- Pip: first night, trying very hard ----
    const pm = mouthOf('pip', t);
    let px = 840, py = 1010, o = { eyes: 'normal', brows: 'up', mouth: 'smile', look: -0.6, gesture: null };
    const salute = t >= line('p1').at - 0.1 && t < line('p1').end + 0.4;
    if (salute) o = { ...o, handR: [70, -410], eyes: 'wide', mouth: 'grin' };
    if (t >= line('p2').at && t < ev.ring1) o = { ...o, gesture: t < line('p2').at + 1.7 ? 'thumbsUp' : 'think', look: t < line('p2').at + 1.7 ? -0.6 : 0.9, brows: t < line('p2').at + 1.7 ? 'up' : 'worried', mouth: 'flat' };
    if (t >= ev.ring1 && t < ev.chaos) o = { ...o, look: -0.8, brows: 'worried', mouth: 'o', eyes: 'wide' };
    if (chaos) { // running between the desk and the levers with a phone in each hand
      const a = t - ev.chaos, u = ease.inOutQuad(clamp(a / 0.6));
      px = lerp(840, 700, u) + Math.sin(a * 5) * 26; py = 1010 - Math.abs(Math.sin(a * 10)) * 14;
      o = { ...o, handL: [-120, -360 + Math.sin(a * 11) * 16], handR: [120, -372 + Math.cos(a * 11) * 16], eyes: 'wide', brows: 'worried', mouth: 'open', look: Math.sin(a * 5) > 0 ? -0.8 : 0.5, sweat: 1 };
    }
    if (t >= ev.lever1 - 0.7 && t < ev.moonOn) { // at the levers
      const tgt = t < ev.back1 ? 2 : t < ev.scratch + 0.2 ? 3 : -1;
      const bk = BIG.x + Math.sin(bigAngle(t)) * BIG.len; // the big lever's knob
      px = t < ev.back1 ? lerp(700, SMALL[2].x - 150, ease.inOutQuad(clamp((t - (ev.lever1 - 0.7)) / 0.4))) : t < ev.roll ? lerp(SMALL[2].x - 150, SMALL[3].x - 150, ease.inOutQuad(clamp((t - (ev.lever2 - 0.9)) / 0.4))) : lerp(SMALL[3].x - 150, bk - 150, ease.inOutQuad(clamp((t - ev.roll) / 0.45)));
      o = { ...o, look: 0.7, brows: (t >= ev.lever1 && t < ev.back1 + 2.3) || (t >= ev.lever2 && t < ev.roll) ? 'worried' : 'determined', eyes: (t >= ev.lever1 && t < ev.lever1 + 1.8) || (t >= ev.lever2 && t < ev.lever2 + 1) ? 'wide' : 'normal', mouth: (t >= ev.lever1 && t < ev.back1 + 2.3) || (t >= ev.lever2 && t < ev.roll) ? 'wavy' : 'flat', sweat: 0.8 };
      if (tgt >= 0 && ((tgt === 2 && t < ev.lever1 + 0.5) || (tgt === 3 && t >= ev.lever2 - 0.6 && t < ev.lever2 + 0.5))) { const L = SMALL[tgt], ang = leverAngle(tgt, t); o.handR = [(L.x + Math.sin(ang) * 100 - px) / 1.12, (590 - Math.cos(ang) * 100 - py) / 1.12]; }
      if (t >= ev.roll + 0.4) { const ang = bigAngle(t), kx = BIG.x + Math.sin(ang) * BIG.len, ky = BIG.y - Math.cos(ang) * BIG.len; o.handR = [(kx - px) / 1.12 - 6, (ky - py) / 1.12 + 4]; o.handL = [(kx - px) / 1.12 - 40, (ky - py) / 1.12 + 40]; o.look = 0.9; o.eyes = 'closed'; o.mouth = 'grin'; o.brows = 'determined'; }
    }
    if (t >= ev.moonOn && t < ev.wrap) { px = BIG.x + Math.sin(0.62) * BIG.len - 150; o = { ...o, eyes: 'wide', mouth: 'open', look: -0.6 }; }
    if (t >= ev.wrap) { px = 840; o = { ...o, eyes: 'happy', brows: 'up', mouth: 'grin', look: -0.6, gesture: t < line('d8').end ? 'cheer' : null };
      if (t >= line('d8').at + 1.0) o = { ...o, gesture: null, eyes: 'normal', mouth: 'smile' };
      if (t >= line('d9').at + 1.6) o = { ...o, eyes: 'wide', brows: 'worried', mouth: 'o' };
      if (t >= ev.ring2) o = { ...o, eyes: 'normal', brows: 'up', mouth: 'flat', look: -0.8 };
    }
    Ch.person(ctx, { x: px, y: py, s: 1.12, pose: 'stand', style: CAST.pip, ...o, mouth: pm || o.mouth, blink: blink(t, 2), headRot: pm ? 0.04 * Math.sin(t * 9) : 0, seed: 1100 });
    if (chaos) { handset(ctx, px + o.handL[0] * 1.12 - 6, py + o.handL[1] * 1.12 - 10, -0.3, 1150); handset(ctx, px + o.handR[0] * 1.12 + 6, py + o.handR[1] * 1.12 - 10, 0.3, 1160); }
  }
  function roomShot(ctx, t) { room(ctx, t); }
  function roomIntro(ctx, t, s) {
    room(ctx, t);
    G.caption(ctx, { t: ev.office + 0.15, end: ev.office + 3.4, text: 'INSIDE THE MOON  ·  6:02 PM', x: 640, y: 78, rot: -0.015, size: 50 }, t);
  }

  // the phone call: Dot on the left, the wolf in his phone box on the right
  function callShot(ctx, t, s) {
    const a = t - ev.wolfCall, slide = ease.outCubic(clamp(a / 0.3));
    // left: the control room, pushed in on Dot
    ctx.save(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(1060, 0); ctx.lineTo(860, H); ctx.lineTo(0, H); ctx.closePath(); ctx.clip();
    withCam(ctx, 470, 560, 1.7, () => room(ctx, t));
    ctx.restore();
    // right: night on the hill, close on the phone box
    ctx.save(); ctx.translate((1 - slide) * 1000, 0);
    ctx.beginPath(); ctx.moveTo(1076, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(876, H); ctx.closePath(); ctx.clip();
    sky(ctx, t, 'off');
    G.shape(ctx, [[860, H + 20], [860, 900], [1200, 850], [1600, 870], [W + 40, 840], [W + 40, H + 20]], { fill: '#1D2B4A', stroke: '#0E1530', lw: 6, seed: 1200, hatch: { color: 'rgba(0,0,20,0.3)', gap: 13, angle: 0.5 } });
    booth(ctx, 1690, 900, 1.9, true);
    const m = mouthOf('wolf', t);
    const mad = t >= ev.idiot;
    wolf(ctx, { x: 1330, y: 900, s: 1.5, phone: true, open: m ? 0.2 + m.open * 0.8 : 0, eyes: mad ? 'flat' : blink(t, 5) ? 'closed' : 'normal', brows: mad ? 'angry' : 'worried', look: -0.5, head: 0.05 * Math.sin(t * 3), t });
    ctx.restore();
    // the divider
    ctx.save(); ctx.translate((1 - slide) * 1000, 0);
    G.line(ctx, [[1068, -10], [868, H + 10]], { color: '#F6F0E2', lw: 16, seed: 1210 });
    ctx.restore();
  }

  // close on the big lever during the drum roll
  function bigLeverShot(ctx, t, s) {
    const u = clamp((t - ev.roll) / (ev.moonOn - ev.roll));
    const sh = u * u * 9;
    withCam(ctx, 1600 + U.noise1(t * 40, 3) * sh, 600 + U.noise1(t * 40, 9) * sh, lerp(1.25, 1.75, ease.inQuad(u)), () => room(ctx, t));
  }

  // =====================================================================================
  // SET 3: THE SUN'S OFFICE
  // =====================================================================================
  function sunShot(ctx, t, s) {
    ctx.fillStyle = '#FFD98A'; ctx.fillRect(-300, -300, W + 600, H + 600);
    G.rays(ctx, 900, 470, { n: 18, r0: 300, r1: 1500, color: '#FFE9B0', lw: 46, alpha: 0.55, spin: t * 0.12 });
    // a window full of blue sky
    G.rrect(ctx, 1320, 130, 430, 330, 12, { fill: '#8FD0F2', lw: 7, seed: 1300 });
    for (const [cx, cy] of [[1420, 240], [1600, 330]]) for (const [dx, r] of [[-40, 26], [0, 36], [44, 28]]) G.ellipse(ctx, cx + dx + Math.sin(t * 0.3) * 6, cy, r, r * 0.7, { fill: '#FFFFFF', lw: 0, seed: 1301 + cx + dx });
    G.line(ctx, [[1535, 130], [1535, 460]], { color: INK, lw: 6, seed: 1305 }); G.line(ctx, [[1320, 295], [1750, 295]], { color: INK, lw: 6, seed: 1306 });
    // a motivational poster he made about himself
    G.rrect(ctx, 130, 150, 300, 380, 6, { fill: '#F6F0E2', lw: 6, seed: 1310 });
    G.star(ctx, 280, 300, 80, { fill: '#F2B84B', rot: 0.2 });
    G.text(ctx, '#1 STAR', 280, 440, { size: 48, align: 'center', fam: 'Bungee', weight: 400, color: INK });
    G.text(ctx, '(in this solar system)', 280, 490, { size: 26, align: 'center', fam: 'Caveat', weight: 700, color: INK });
    // the Sun himself
    const m = mouthOf('sun', t), cx = 900, cy = 500 + Math.sin(t * 2.4) * 6, R = 200;
    ctx.save(); ctx.translate(cx, cy);
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6 + t * 0.35; G.poly(ctx, [[Math.cos(a - 0.17) * (R + 14), Math.sin(a - 0.17) * (R + 14)], [Math.cos(a) * (R + 104), Math.sin(a) * (R + 104)], [Math.cos(a + 0.17) * (R + 14), Math.sin(a + 0.17) * (R + 14)]], { fill: '#F2994A', lw: 5, seed: 1320 + k, step: 26 }); }
    G.ellipse(ctx, 0, 0, R, R, { fill: '#FFC83D', lw: 7, seed: 1340, hatch: { color: 'rgba(200,110,0,0.22)', gap: 12 } });
    for (const sd of [-1, 1]) G.ellipse(ctx, sd * 124, 52, 24, 16, { fill: '#F5A25B', lw: 0, seed: 1341 + sd });
    // sunglasses, obviously
    for (const sd of [-1, 1]) G.rrect(ctx, sd * 76 - 58, -64, 116, 78, 26, { fill: '#17131F', lw: 6, seed: 1345 + sd });
    G.line(ctx, [[-20, -40], [20, -40]], { color: INK, lw: 9, seed: 1350 });
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sd * 76 - 22, -42, 20, 8, -0.5, 0, Math.PI * 2); ctx.fill(); }
    G.line(ctx, [[-110, -104], [-40, -92]], { color: INK, lw: 8, seed: 1351 }); G.line(ctx, [[40, -98], [110, -82]], { color: INK, lw: 8, seed: 1352 }); // one raised eyebrow
    if (m) G.ellipse(ctx, 22, 84, 34 + m.wide * 14, 8 + m.open * 34, { fill: '#5A1E14', lw: 5, seed: 1355 });
    else G.line(ctx, [[-36, 80], [10, 96], [64, 66]], { color: INK, lw: 8, seed: 1356 }); // the smirk
    ctx.restore();
    // the desk, the phone, the nameplate
    G.limb(ctx, [[cx - 176, cy + 96], [cx - 290, cy + 120], [cx - 246, cy - 20]], { color: '#FFC83D', lw: 30, seed: 1360 });
    handset(ctx, cx - 240, cy - 44, -0.2, 1362);
    G.limb(ctx, [[cx + 176, cy + 96], [cx + 300, cy + 190], [cx + 330, cy + 290]], { color: '#FFC83D', lw: 30, seed: 1364 });
    G.rrect(ctx, 250, 800, 1420, 70, 10, { fill: '#C9743A', lw: 7, seed: 1370, hatch: { color: 'rgba(90,40,10,0.25)', gap: 10 } });
    G.rrect(ctx, 300, 868, 1320, 300, 4, { fill: '#A85C2C', lw: 7, seed: 1371 });
    G.rrect(ctx, 610, 728, 580, 78, 8, { fill: '#F6F0E2', lw: 6, seed: 1372 });
    G.text(ctx, 'THE SUN  ·  DAY SHIFT', 900, 784, { size: 44, align: 'center', fam: 'Bungee', weight: 400, color: INK });
    mug(ctx, cx + 338, cy + 270, 1.5, 1380);
  }

  // =====================================================================================
  // TITLE AND END CARDS
  // =====================================================================================
  const CARD_COLS = ['#E0703E', '#F6F0E2', '#F6F0E2', '#3FA89B', '#F2B84B', '#E8718D', '#F6F0E2', '#8E7CE8', '#3FA89B', '#E0703E', '#F2B84B', '#E8718D'];
  function titleWord(ctx, t, cx, cy, size, t0s, tHit) {
    const n = S.TITLE.length, cw = size * 1.06, x0 = cx - (n - 1) * cw / 2;
    [...S.TITLE].forEach((ch, i) => {
      const t0 = t0s ? t0s[i] : -9; if (t < t0) return;
      const u = clamp((t - t0) / 0.13), sc = lerp(2.4, 1, ease.outBack(u, 2)) * (1 + 0.12 * U.pulse(t, tHit, 7));
      const rot = (U.hash(i, 5) - 0.5) * 0.2, x = x0 + i * cw, y = cy + (U.hash(i, 6) - 0.5) * size * 0.14 - 16 * U.pulse(t, tHit, 6);
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
      const isMoon = i === 1 || i === 2; // the two O's are little moons
      G.tornPaper(ctx, -cw * 0.47, -size * 0.66, cw * 0.94, size * 1.3, { fill: isMoon ? '#27305C' : CARD_COLS[i], seed: 1400 + i });
      if (isMoon) {
        G.ellipse(ctx, 0, 0, size * 0.36, size * 0.36, { fill: '#FBF3DC', stroke: '#E9D9A8', lw: 4, seed: 1420 + i });
        for (const [dx, dy, r] of [[-0.12, -0.1, 0.08], [0.12, 0.05, 0.1], [-0.04, 0.17, 0.06]]) G.ellipse(ctx, dx * size, dy * size, r * size, r * size, { fill: '#EADFC0', stroke: '#D8C99A', lw: 2.5, seed: 1430 + i + dx * 10 });
      } else G.text(ctx, ch, 0, size * 0.34, { size: size * 0.92, align: 'center', fam: 'Bungee', weight: 400, color: INK });
      ctx.restore();
    });
  }
  function titleShot(ctx, t, s) {
    sky(ctx, t, 'off');
    const hit = t >= ev.titleHit;
    if (hit) { const g = ctx.createRadialGradient(960, 480, 100, 960, 480, 1100); g.addColorStop(0, '#3B3F92'); g.addColorStop(1, '#161A4C'); ctx.fillStyle = g; ctx.fillRect(-200, -200, W + 400, H + 400); for (const st of S.stars) { ctx.fillStyle = '#FFF'; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * st.sp + st.ph); ctx.beginPath(); ctx.arc(st.x * W, st.y * H * 1.3, st.r, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; G.rays(ctx, 960, 470, { n: 16, r0: 640, r1: 1500, color: '#F2B84B', lw: 10, alpha: 0.5, spin: t * 0.2 }); }
    titleWord(ctx, t, 960, 470, 138, S.letters.map((l) => l.t), ev.titleHit);
    if (hit) {
      const u = ease.outBack(clamp((t - ev.titleHit) / 0.22), 2);
      ctx.save(); ctx.translate(960, 730); ctx.rotate(-0.02); ctx.scale(u, u);
      G.tornPaper(ctx, -420, -52, 840, 104, { fill: '#F6F0E2', seed: 1450 });
      G.text(ctx, 'EPISODE 1  ·  FIRST NIGHT', 0, 20, { size: 54, align: 'center', fam: 'Permanent Marker', weight: 400, color: INK });
      ctx.restore();
      const u2 = clamp((t - ev.titleHit - 0.5) / 0.3);
      if (u2 > 0) { ctx.save(); ctx.globalAlpha = u2; G.text(ctx, 'somebody has to turn it on.', 960, 250, { size: 62, align: 'center', fam: 'Caveat', weight: 700, color: '#F6F0E2' }); ctx.restore(); }
      const f = Math.exp(-(t - ev.titleHit) * 9); ctx.save(); ctx.globalAlpha = f * 0.85; ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-200, -200, W + 400, H + 400); ctx.restore();
    }
  }
  function endShot(ctx, t, s) {
    const a = t - ev.endCard;
    const g = ctx.createRadialGradient(960, 420, 100, 960, 420, 1200); g.addColorStop(0, '#3B3F92'); g.addColorStop(1, '#12163F'); ctx.fillStyle = g; ctx.fillRect(-200, -200, W + 400, H + 400);
    for (const st of S.stars) { ctx.fillStyle = '#FFF'; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * st.sp + st.ph); ctx.beginPath(); ctx.arc(st.x * W, st.y * H * 1.3, st.r, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
    moon(ctx, 1640, 190, 96, t, 'on');
    titleWord(ctx, t, 960, 360, 124, null, ev.endCard);
    const u = ease.outBack(clamp((a - 0.5) / 0.25), 2);
    if (a > 0.5) { ctx.save(); ctx.translate(960, 640); ctx.rotate(0.015); ctx.scale(u, u); G.tornPaper(ctx, -560, -100, 1120, 200, { fill: '#F6F0E2', seed: 1500 }); G.text(ctx, 'NEXT TIME', 0, -32, { size: 40, align: 'center', fam: 'Bungee', weight: 400, color: '#E0703E' }); G.text(ctx, '"The Full Moon Is Understaffed"', 0, 48, { size: 60, align: 'center', fam: 'Permanent Marker', weight: 400, color: INK }); ctx.restore(); }
    const u3 = clamp((a - 1.4) / 0.4);
    if (u3 > 0) { ctx.save(); ctx.globalAlpha = u3; G.text(ctx, 'drawn and scored in code  ·  character voices recorded with Higgsfield', 960, 900, { size: 34, align: 'center', fam: 'Patrick Hand', weight: 400, color: '#C9D2FF' }); ctx.restore(); }
    const f = Math.exp(-a * 9); ctx.save(); ctx.globalAlpha = f * 0.8; ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-200, -200, W + 400, H + 400); ctx.restore();
  }

  // =====================================================================================
  // THE CUT
  // =====================================================================================
  const DOT = [430, 590], PIP = [850, 600];
  const film = Shots.film([
    { at: 0, draw: extShot, cam: (s) => ({ x: lerp(-60, 40, ease.inOutQuad(s.u)), y: lerp(20, -10, s.u), zoom: lerp(1.0, 1.12, ease.inOutQuad(s.u)) }) },
    { at: ev.lookUp, draw: extShot, cam: camOn(1150, 480, 1.5, 1.56) }, // …wait
    { at: ev.title, draw: titleShot, in: 'cut' },
    { at: ev.office, draw: roomIntro, in: { type: 'wipe', dur: 0.4 }, cam: camOn(960, 540, 1.0, 1.05) },
    { at: line('d2').at - 0.1, draw: roomShot, cam: camOn(DOT[0] + 120, DOT[1], 1.55, 1.62) },
    { at: line('p2').at - 0.1, draw: roomShot, cam: camOn(PIP[0], PIP[1], 1.6, 1.66) },
    { at: ev.leverWall, draw: roomShot, cam: (s) => ({ x: lerp(1080, 1500, ease.inOutCubic(clamp(s.u * 1.5))) - W / 2, y: lerp(520, 500, s.u) - H / 2, zoom: lerp(1.75, 1.3, ease.inOutCubic(clamp(s.u * 1.5))) }) },
    { at: ev.ring1, draw: roomShot, cam: camOn(360, 620, 1.5, 1.56) },
    { at: ev.wolfCall, draw: callShot },
    { at: ev.chaos, draw: roomShot, in: 'whip', cam: Shots.combine(camOn(700, 560, 1.12, 1.16), Shots.handheld(12)) },
    { at: line('p3').at + 1.5, draw: roomShot, cam: Shots.combine(camOn(700, 600, 1.5, 1.56), Shots.handheld(10)) },
    { at: line('d5').at - 0.1, draw: roomShot, cam: camOn(DOT[0] + 60, DOT[1], 1.7, 1.78) },
    { at: ev.lever1 - 0.72, draw: roomShot, cam: camOn(1190, 600, 1.6, 1.75) },
    { at: ev.lever1, draw: extShot, cam: Shots.combine(camOn(1240, 470, 1.25, 1.3), Shots.shake(16, ev.lever1, 5)) },
    { at: ev.back1, draw: roomShot, cam: camOn(760, 560, 1.22, 1.27) },
    { at: ev.lever2 - 0.62, draw: roomShot, cam: camOn(1260, 600, 1.6, 1.75) },
    { at: ev.lever2, draw: extShot, cam: (s) => ({ x: 1240 - W / 2, y: 470 - H / 2, zoom: 1.25 * (1 + 0.02 * U.pulse(s.t, ev.lever2 + Math.floor((s.t - ev.lever2) / S.discoClock.BEAT) * S.discoClock.BEAT, 9)) }) },
    { at: ev.scratch, draw: roomShot, cam: camOn(760, 560, 1.22, 1.27) },
    { at: ev.roll, draw: bigLeverShot },
    { at: ev.moonOn, draw: extShot, cam: Shots.combine((s) => ({ zoom: lerp(1.16, 1.0, ease.outCubic(clamp((s.t - ev.moonOn) / 1.6))), x: lerp(180, 0, ease.outCubic(clamp((s.t - ev.moonOn) / 1.6))), y: lerp(-110, 0, ease.outCubic(clamp((s.t - ev.moonOn) / 1.6))) }), Shots.shake(26, ev.moonOn, 4)) },
    { at: ev.howlEnd + 0.15, draw: extShot, cam: camOn(1150, 500, 1.55, 1.6) },
    { at: ev.wrap, draw: roomShot, in: { type: 'fade', dur: 0.5 }, cam: camOn(940, 550, 1.05, 1.1) },
    { at: line('p4').at - 0.1, draw: roomShot, cam: camOn(PIP[0], PIP[1], 1.6, 1.64) },
    { at: line('d9').at - 0.1, draw: roomShot, cam: camOn(660, 570, 1.3, 1.36) },
    { at: ev.ring2, draw: roomShot, cam: camOn(360, 620, 1.5, 1.56) },
    { at: ev.sun, draw: sunShot, in: 'cut', cam: camOn(960, 540, 1.0, 1.06) },
    { at: ev.hangup - 0.3, draw: roomShot, cam: camOn(380, 600, 1.6, 1.6) },
    { at: ev.endCard, draw: endShot, in: 'cut' },
  ]);

  Studio.film({
    post: { vignette: 0.28, grain: 0.05, paper: 0.42 },
    fadeOut: 0.8,
    async init() {
      VO = await Studio.loadJSON('out/voice.json');
      SUBS = Subs.fromVoice(VO, { maxWords: 7, hold: 0.25 });
    },
    draw(ctx, t) {
      film(ctx, t);
      const cur = SUBS.find((q) => t >= q.t && t < q.end + 0.15);
      if (cur) Subs.draw(ctx, t, SUBS, { style: 'pop', highlight: WHO_COLOR[cur.who] || '#FFD23F', size: 54, y: 1000 });
    },
  });
})();
