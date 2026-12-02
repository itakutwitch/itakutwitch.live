/* =========================================================
   CHOUETTE RUN — mini-jeu speedrun d'iTaKuTwitch
   Parcours fixe en 3 segments, chrono façon LiveSplit,
   PB / splits / segments en or enregistrés dans le navigateur.
   ========================================================= */
(() => {
  const canvas = document.getElementById('cr-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = 480, H = 270, GROUND = 24;
  canvas.width = W; canvas.height = H;
  ctx.imageSmoothingEnabled = false;

  // ---------- Réglages ----------
  const GRAVITY = 820, FLAP = -250, MAX_FALL = 330, GLIDE_FALL = 70;
  const SPEED = 140, BOOST_SPEED = 235, BOOST_TIME = 1.3;
  const SEG_LEN = 2400, CHECKPOINTS = [0, SEG_LEN, SEG_LEN * 2], FINISH = SEG_LEN * 3;
  const SEGMENTS = ['Forêt', 'Vieux clocher', 'Ciel étoilé'];
  const OWL_SCREEN_X = 110, HW = 9, HH = 11;
  const STORE_KEY = 'chouette-run-v1';

  // ---------- Générateur pseudo-aléatoire à graine fixe (même parcours pour tout le monde) ----------
  function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // ---------- Construction du niveau ----------
  const pillars = [], rings = [];
  (function buildLevel() {
    const rng = mulberry32(2026);
    const spacing = [235, 210, 190], gapH = [118, 104, 94];
    let center = H / 2 - 10;
    for (let s = 0; s < 3; s++) {
      let x = CHECKPOINTS[s] + 360;
      const end = CHECKPOINTS[s] + SEG_LEN - 170;
      while (x < end) {
        const g = gapH[s];
        const minC = 18 + g / 2, maxC = H - GROUND - 14 - g / 2;
        center = Math.max(minC, Math.min(maxC, center + (rng() * 2 - 1) * 78));
        pillars.push({ x, w: 30, top: Math.round(center - g / 2), bot: Math.round(center + g / 2), seg: s, v: Math.floor(rng() * 4) });
        const sp = spacing[s] + Math.floor(rng() * 36);
        if (rng() < 0.42) {
          const next = Math.max(minC, Math.min(maxC, center + (rng() * 2 - 1) * 40));
          rings.push({ x: x + 15 + sp / 2, y: Math.round((center + next) / 2), taken: false });
        }
        x += sp;
      }
    }
  })();
  // exposé pour les tests de faisabilité
  window.__chouetteLevel = { pillars, rings, W, H, GROUND, HW, HH, GRAVITY, FLAP, MAX_FALL, GLIDE_FALL, SPEED, FINISH };

  // ---------- Décor (déterministe) ----------
  const stars = Array.from({ length: 70 }, (_, i) => { const r = mulberry32(i * 97 + 3); return { x: r() * 900, y: r() * 150, b: r() }; });
  const hill = (x, a, b, c) => Math.sin(x * a) * b + Math.sin(x * c + 1.7) * (b * .6);
  const PAL = [
    { sky: ['#0B1018', '#13233A'], far: '#142338', near: '#1A2E3F', ground: '#1B3A35', groundTop: '#2E5B4F', body: '#22463E', detail: '#2F5D53', edge: '#0B1018', accent: '#6FA88F' },
    { sky: ['#0E1420', '#1E2740'], far: '#1A2236', near: '#232E47', ground: '#2A3247', groundTop: '#3E4A66', body: '#3A4A66', detail: '#4B5D80', edge: '#0B1018', accent: '#D47A6A' },
    { sky: ['#090D18', '#24305A'], far: '#1D2850', near: '#2A3868', ground: '#2E3C70', groundTop: '#8FB3E8', body: '#8FB3E8', detail: '#D7E5FA', edge: '#365683', accent: '#F2F4F7' },
  ];

  // ---------- Sprite chouette ----------
  const owlImg = new Image();
  owlImg.src = 'ressources/logo/itaku-logo-272.png';

  // ---------- Sons (WebAudio, générés) ----------
  let actx = null, muted = false;
  try { muted = localStorage.getItem('chouette-mute') === '1'; } catch {}
  function beep(f1, f2, dur, type = 'square', vol = .06, delay = 0) {
    if (muted) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur + .02);
    } catch {}
  }
  const sfx = {
    flap: () => beep(520, 820, .07, 'square', .035),
    ring: () => { beep(660, 660, .07, 'square', .05); beep(880, 880, .07, 'square', .05, .07); beep(1320, 1320, .1, 'square', .05, .14); },
    hit: () => beep(300, 60, .35, 'sawtooth', .06),
    split: () => { beep(784, 784, .08, 'triangle', .09); beep(1175, 1175, .14, 'triangle', .09, .08); },
    finish: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, f, .16, 'square', .05, i * .11)),
  };

  // ---------- Interface HTML ----------
  const $ = s => document.querySelector(s);
  const ui = {
    timer: $('#cr-timer'), pb: $('#cr-pb'), deaths: $('#cr-deaths'), sob: $('#cr-sob'),
    splits: [...document.querySelectorAll('.cr-split')],
    title: $('#cr-title'), done: $('#cr-done'), banner: $('#cr-banner'), hover: $('#cr-hover'),
    doneTime: $('#cr-done-time'), doneMsg: $('#cr-done-msg'), copy: $('#cr-copy'), again: $('#cr-again'),
    mute: $('#cr-mute'), reset: $('#cr-reset'), frame: $('.cr-frame'),
  };
  const fmt = t => { if (t == null) return '—'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
  const fmtDelta = d => `${d < 0 ? '−' : '+'}${Math.abs(d) < 60 ? Math.abs(d).toFixed(2) : fmt(Math.abs(d))}`;

  let save = { pb: null, golds: [null, null, null] };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(STORE_KEY)) || {}); } catch {}
  const persist = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(save)); } catch {} };

  // ---------- État ----------
  let state, owl, time, seg, splits, deaths, boost, particles, deadTimer, flapAnim, holding, bannerTimer, shake;
  let ref = null; // PB de référence, figé au début du run

  function reset() {
    state = 'title';
    owl = { x: 0, y: H / 2 - 20, vy: 0 };
    time = 0; seg = 0; splits = []; deaths = 0; boost = 0; particles = []; deadTimer = 0; flapAnim = 0; shake = 0;
    rings.forEach(r => (r.taken = false));
    ref = save.pb ? { total: save.pb.total, splits: save.pb.splits.slice() } : null;
    ui.title.hidden = false; ui.done.hidden = true; ui.hover.hidden = true; ui.banner.classList.remove('show');
    renderSplits();
  }

  function renderSplits() {
    ui.splits.forEach((el, i) => {
      const done = splits[i] != null;
      el.classList.toggle('is-current', state !== 'title' && state !== 'done' && i === seg);
      el.querySelector('.cr-split-time').textContent = done ? fmt(splits[i]) : (ref ? fmt(ref.splits[i]) : '—');
      el.classList.toggle('is-pending', !done);
      const dEl = el.querySelector('.cr-split-delta');
      dEl.className = 'cr-split-delta'; dEl.textContent = '';
      if (done && ref) {
        const d = splits[i] - ref.splits[i];
        dEl.textContent = fmtDelta(d);
        dEl.classList.add(el.dataset.gold === '1' ? 'gold' : d < 0 ? 'ahead' : 'behind');
      } else if (done && el.dataset.gold === '1') { dEl.textContent = 'OR'; dEl.classList.add('gold'); }
    });
    ui.pb.textContent = save.pb ? fmt(save.pb.total) : '—';
    ui.deaths.textContent = deaths;
    const sob = save.golds.every(g => g != null) ? save.golds.reduce((a, b) => a + b, 0) : null;
    ui.sob.textContent = fmt(sob);
  }

  function showBanner(text) {
    ui.banner.textContent = text;
    ui.banner.classList.remove('show'); void ui.banner.offsetWidth; ui.banner.classList.add('show');
  }

  function burst(x, y, colors, n = 10, spd = 120) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = spd * (.4 + Math.random() * .8);
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .5 + Math.random() * .4, c: colors[i % colors.length] });
    }
  }

  // ---------- Commandes ----------
  function press() {
    if (state === 'done') return;
    if (state === 'title') {
      state = 'run'; ui.title.hidden = true; showBanner(`1 · ${SEGMENTS[0]}`);
      ui.splits.forEach(el => (el.dataset.gold = '0'));
      renderSplits();
    }
    if (state === 'hover') { state = 'run'; ui.hover.hidden = true; }
    if (state === 'run') { owl.vy = FLAP; flapAnim = .14; sfx.flap(); burst(owl.x - 4, owl.y + 6, ['#D7E5FA', '#8FB3E8'], 3, 40); }
  }
  let gameVisible = true;
  new IntersectionObserver(e => { gameVisible = e[0].isIntersecting; }, { threshold: .4 }).observe(canvas);
  const isFlapKey = k => k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'z' || k === 'W' || k === 'Z';
  window.addEventListener('keydown', e => {
    if (!gameVisible || e.target.closest?.('input, textarea')) return;
    if (isFlapKey(e.key)) { e.preventDefault(); if (!e.repeat) press(); holding = true; }
    else if (e.key === 'r' || e.key === 'R') { reset(); }
    else if (e.key === 'm' || e.key === 'M') toggleMute();
  });
  window.addEventListener('keyup', e => { if (isFlapKey(e.key)) holding = false; });
  canvas.addEventListener('pointerdown', e => { e.preventDefault(); canvas.setPointerCapture?.(e.pointerId); holding = true; press(); });
  canvas.addEventListener('pointerup', () => { holding = false; });
  canvas.addEventListener('pointercancel', () => { holding = false; });
  ui.title.addEventListener('pointerdown', e => { e.preventDefault(); holding = true; press(); });
  ui.hover.addEventListener('pointerdown', e => { e.preventDefault(); holding = true; press(); });
  window.addEventListener('pointerup', () => { holding = false; });
  ui.again.addEventListener('click', () => { reset(); canvas.focus(); });
  ui.reset.addEventListener('click', () => { reset(); canvas.focus(); });
  function toggleMute() { muted = !muted; try { localStorage.setItem('chouette-mute', muted ? '1' : '0'); } catch {} ui.mute.textContent = muted ? 'SON : OFF' : 'SON : ON'; ui.mute.setAttribute('aria-pressed', String(muted)); }
  ui.mute.textContent = muted ? 'SON : OFF' : 'SON : ON';
  ui.mute.addEventListener('click', toggleMute);
  ui.copy.addEventListener('click', async () => {
    const txt = `🦉 J'ai fini Chouette Run en ${fmt(splits[2])} (${deaths} chute${deaths > 1 ? 's' : ''}) ! À toi de battre ça : https://itakutwitch.live/jeu.html`;
    try { await navigator.clipboard.writeText(txt); ui.copy.textContent = 'Copié ✓'; } catch { ui.copy.textContent = 'Copie impossible'; }
    setTimeout(() => (ui.copy.textContent = 'Copier mon temps'), 1800);
  });

  // ---------- Simulation ----------
  function die() {
    state = 'dead'; deadTimer = .7; deaths++; shake = .25; boost = 0; sfx.hit();
    burst(owl.x, owl.y, ['#D9A35F', '#FBF7F0', '#B7743F'], 16, 150);
    renderSplits();
  }

  function step(dt) {
    flapAnim = Math.max(0, flapAnim - dt);
    shake = Math.max(0, shake - dt);
    particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt; });
    particles = particles.filter(p => p.life > 0);

    if (state === 'title') { owl.y = H / 2 - 20 + Math.sin(performance.now() / 300) * 4; return; }
    if (state === 'done') return;
    time += dt;

    if (state === 'hover') { owl.y = H / 2 - 20 + Math.sin(time * 5) * 4; return; }
    if (state === 'dead') {
      deadTimer -= dt;
      if (deadTimer <= 0) {
        owl.x = CHECKPOINTS[seg] + 40; owl.y = H / 2 - 20; owl.vy = 0;
        rings.forEach(r => { if (r.x > owl.x) r.taken = false; });
        state = 'hover'; ui.hover.hidden = false;
      }
      return;
    }

    // vol
    owl.vy = Math.min(owl.vy + GRAVITY * dt, MAX_FALL);
    if (holding && owl.vy > GLIDE_FALL) owl.vy = GLIDE_FALL;
    owl.y += owl.vy * dt;
    boost = Math.max(0, boost - dt);
    const spd = boost > 0 ? SPEED + (BOOST_SPEED - SPEED) * Math.min(1, boost / .4) : SPEED;
    owl.x += spd * dt;
    if (boost > 0 && Math.random() < .5) particles.push({ x: owl.x - 14, y: owl.y + (Math.random() * 16 - 8), vx: -60, vy: 0, life: .3, c: '#D47A6A' });

    if (owl.y < HH) { owl.y = HH; owl.vy = Math.max(owl.vy, 0); }
    if (owl.y > H - GROUND - HH) return die();

    for (const p of pillars) {
      if (p.x > owl.x + HW || p.x + p.w < owl.x - HW) continue;
      if (owl.y - HH < p.top || owl.y + HH > p.bot) return die();
    }
    for (const r of rings) {
      if (!r.taken && Math.abs(r.x - owl.x) < 16 && Math.abs(r.y - owl.y) < 18) {
        r.taken = true; boost = BOOST_TIME; sfx.ring(); burst(r.x, r.y, ['#D7E5FA', '#D47A6A', '#8FB3E8'], 12, 110);
      }
    }

    // splits
    const nextMark = seg < 2 ? CHECKPOINTS[seg + 1] : FINISH;
    if (owl.x >= nextMark) {
      splits[seg] = time;
      const segTime = time - (seg ? splits[seg - 1] : 0);
      if (save.golds[seg] == null || segTime < save.golds[seg]) { save.golds[seg] = segTime; ui.splits[seg].dataset.gold = '1'; }
      if (seg < 2) {
        seg++; sfx.split(); showBanner(`${seg + 1} · ${SEGMENTS[seg]}`);
      } else {
        state = 'done'; sfx.finish(); finish();
      }
      persist(); renderSplits();
    }
  }

  function finish() {
    const total = splits[2];
    const isPB = !save.pb || total < save.pb.total;
    const prev = save.pb && save.pb.total;
    if (isPB) save.pb = { total, splits: splits.slice() };
    persist();
    ui.doneTime.textContent = fmt(total);
    ui.doneMsg.textContent = isPB
      ? (prev ? `Nouveau PB ! ${fmtDelta(total - prev)} sur l'ancien record.` : 'Premier run terminé : ton PB est posé !')
      : `${fmtDelta(total - save.pb.total)} sur ton PB (${fmt(save.pb.total)}).`;
    ui.done.classList.toggle('is-pb', isPB);
    ui.done.hidden = false;
    burst(owl.x, owl.y, ['#D47A6A', '#D7E5FA', '#D9A35F', '#8FB3E8'], 40, 200);
  }

  // ---------- Rendu ----------
  function px(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

  function drawBackground(cam, pal) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, pal.sky[0]); g.addColorStop(1, pal.sky[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const tw = performance.now() / 600;
    for (const s of stars) {
      const x = ((s.x - cam * .08) % 900 + 900) % 900;
      if (x > W) continue;
      const on = Math.sin(tw + s.b * 20) > -.3;
      px(x, s.y, 1, 1, on ? (s.b > .8 ? '#D7E5FA' : '#8FB3E8') : '#365683');
    }
    // lune
    // lune ronde
    for (let dy = -9; dy <= 9; dy++) { const w = Math.round(Math.sqrt(81 - dy * dy)); px(404 - w, 42 + dy, w * 2, 1, '#D7E5FA'); }
    px(398, 37, 4, 3, '#B9C9E6'); px(407, 45, 3, 3, '#B9C9E6'); px(403, 48, 2, 2, '#B9C9E6');
    for (let x = 0; x < W; x += 2) {
      const wx = x + cam * .25;
      px(x, H - GROUND - 70 - hill(wx, .011, 18, .027), 2, 200, pal.far);
    }
    for (let x = 0; x < W; x += 2) {
      const wx = x + cam * .5;
      px(x, H - GROUND - 34 - hill(wx, .019, 12, .041), 2, 200, pal.near);
    }
  }

  function drawPillar(p, cam) {
    const pal = PAL[p.seg], x = Math.round(p.x - cam);
    if (x > W || x + p.w < 0) return;
    const parts = [[0, p.top, true], [p.bot, H - GROUND - p.bot, false]];
    for (const [y, h, isTop] of parts) {
      if (h <= 0) continue;
      px(x - 1, y, p.w + 2, h, pal.edge);
      px(x + 1, y, p.w - 2, h, pal.body);
      if (p.seg === 0) { // troncs et lianes
        for (let yy = y + 4; yy < y + h - 2; yy += 9) px(x + 4 + ((yy / 9 | 0) % 3) * 6, yy, 3, 5, pal.detail);
        px(x - 3, isTop ? y + h - 7 : y, p.w + 6, 7, pal.edge); px(x - 2, isTop ? y + h - 6 : y + 1, p.w + 4, 5, pal.accent);
      } else if (p.seg === 1) { // tours de pierre, fenêtres allumées
        for (let yy = y + 3; yy < y + h; yy += 8) { px(x + 1, yy, p.w - 2, 1, pal.detail); px(x + ((yy / 8 | 0) % 2 ? 8 : 18), yy - 7, 1, 7, pal.detail); }
        const wy = isTop ? y + h - 26 : y + 16;
        if (h > 34) { px(x + 11, wy, 8, 10, pal.edge); px(x + 12, wy + 1, 6, 9, (p.v % 2) ? pal.accent : '#F2C14E'); }
        px(x - 3, isTop ? y + h - 5 : y, p.w + 6, 5, pal.edge); px(x - 2, isTop ? y + h - 4 : y + 1, p.w + 4, 3, pal.detail);
      } else { // colonnes de nuages
        for (let yy = y; yy < y + h; yy += 10) px(x + 3 + ((yy / 10 | 0) % 2) * 4, yy + 2, p.w - 12, 4, pal.detail);
        const cy = isTop ? y + h - 8 : y;
        px(x - 5, cy, p.w + 10, 8, pal.detail); px(x - 3, cy + (isTop ? 6 : -2), p.w + 6, 4, pal.detail);
      }
    }
  }

  function drawRing(r, cam) {
    if (r.taken) return;
    const x = Math.round(r.x - cam), y = Math.round(r.y), t = performance.now() / 120;
    if (x < -20 || x > W + 20) return;
    const pts = [[-2, -9], [2, -9], [5, -8], [7, -6], [8, -3], [8, 1], [7, 4], [5, 7], [2, 8], [-2, 8], [-5, 7], [-7, 4], [-8, 1], [-8, -3], [-7, -6], [-5, -8]];
    pts.forEach(([dx, dy], i) => px(x + dx, y + dy, 2, 2, (i + Math.floor(t)) % 4 === 0 ? '#D47A6A' : '#D7E5FA'));
    px(x - 1, y - 1, 2, 2, '#D47A6A');
  }

  function drawOwl(cam) {
    if (!owlImg.complete) return;
    if (state === 'dead' && Math.floor(deadTimer * 20) % 2) return;
    const x = Math.round(owl.x - cam), y = Math.round(owl.y);
    const tilt = state === 'run' ? Math.max(-.35, Math.min(.45, owl.vy / 700)) : 0;
    ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.translate(-17, -17);
    // ailes : chaque rangée = largeur de plume depuis le flanc (x = 4)
    const gliding = holding && owl.vy >= GLIDE_FALL - 1 && state === 'run';
    const WINGS = {
      up:    [10, [1, 2, 3, 4, 5, 5, 4]],
      mid:   [14, [3, 5, 6, 5, 3]],
      glide: [14, [4, 7, 8, 6, 3]],
      down:  [16, [2, 3, 4, 4, 3, 2]],
    };
    const [wy, rows] = WINGS[flapAnim > .07 ? 'up' : flapAnim > 0 ? 'mid' : gliding ? 'glide' : 'down'];
    for (const mirror of [false, true]) {
      rows.forEach((w, i) => { const x0 = mirror ? 30 : 4 - w; px(x0 - 1, wy + i - 1, w + 2, 3, '#3a2a1f'); });
      rows.forEach((w, i) => {
        const x0 = mirror ? 30 : 4 - w;
        px(x0, wy + i, w, 1, '#d9a35f');
        px(mirror ? x0 + w - 1 : x0, wy + i, 1, 1, '#b7743f');
      });
    }
    ctx.drawImage(owlImg, 0, 0, 34, 34);
    ctx.restore();
  }

  function render() {
    const cam = owl.x - OWL_SCREEN_X;
    const segView = Math.min(2, Math.max(0, Math.floor((cam + OWL_SCREEN_X) / SEG_LEN)));
    ctx.save();
    if (shake > 0) ctx.translate(Math.round((Math.random() - .5) * 6), Math.round((Math.random() - .5) * 6));
    drawBackground(cam, PAL[segView]);
    // checkpoints et arrivée
    [CHECKPOINTS[1], CHECKPOINTS[2], FINISH].forEach((mx, i) => {
      const x = Math.round(mx - cam); if (x < -20 || x > W + 20) return;
      for (let y = 0; y < H - GROUND; y += 8) px(x, y, 2, 4, i === 2 ? '#F2F4F7' : '#D47A6A');
      if (i === 2) for (let y = 0; y < H - GROUND; y += 8) { px(x + 2, y + ((y / 8 | 0) % 2) * 4, 4, 4, '#0B1018'); px(x + 6, y + (((y / 8 | 0) + 1) % 2) * 4, 4, 4, '#F2F4F7'); }
      px(x + 2, H - GROUND - 40, 14, 9, i === 2 ? '#F2F4F7' : '#D47A6A'); px(x, H - GROUND - 40, 2, 40, '#D7E5FA');
    });
    pillars.forEach(p => drawPillar(p, cam));
    rings.forEach(r => drawRing(r, cam));
    // sol
    for (let x = 0; x < W; x += 1) {
      const wx = Math.floor(x + cam);
      const pal = PAL[Math.min(2, Math.max(0, Math.floor(wx / SEG_LEN)))];
      px(x, H - GROUND, 1, GROUND, pal.ground);
      px(x, H - GROUND, 1, 3, pal.groundTop);
      if (((wx % 16) + 16) % 16 < 2) px(x, H - GROUND + 8 + (((wx / 16 | 0) % 3) * 4), 1, 2, pal.groundTop);
    }
    particles.forEach(p => px(p.x - cam, p.y, 2, 2, p.c));
    drawOwl(cam);
    if (boost > 0) { px(0, 0, W, 2, '#D47A6A'); px(0, H - 2, W, 2, '#D47A6A'); }
    // barre de progression
    const prog = Math.min(1, owl.x / FINISH);
    px(9, 9, 122, 6, '#0B1018'); px(10, 10, 120, 4, '#365683');
    px(10, 10, Math.round(120 * prog), 4, '#D47A6A');
    [1, 2].forEach(i => px(10 + 40 * i, 9, 1, 6, '#D7E5FA'));
    ctx.restore();
  }

  function updateTimer() {
    ui.timer.textContent = fmt(state === 'title' ? 0 : (state === 'done' ? splits[2] : time));
    ui.timer.classList.toggle('is-done', state === 'done');
    // delta en direct quand on passe derrière le PB sur le split en cours
    if (ref && (state === 'run' || state === 'hover' || state === 'dead') && splits[seg] == null) {
      const el = ui.splits[seg].querySelector('.cr-split-delta');
      const d = time - ref.splits[seg];
      if (d > 0) { el.textContent = fmtDelta(d); el.className = 'cr-split-delta behind live'; }
      else if (el.classList.contains('live')) { el.textContent = ''; el.className = 'cr-split-delta'; }
    }
  }

  // ---------- Boucle (pas fixe de 1/120 s) ----------
  let last = performance.now(), acc = 0;
  const DT = 1 / 120;
  function loop(now) {
    const frame = Math.min(.1, (now - last) / 1000); last = now;
    if (!document.hidden) {
      acc += frame;
      while (acc >= DT) { step(DT); acc -= DT; }
      render(); updateTimer();
    }
    requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', () => { last = performance.now(); acc = 0; });

  // lecture seule, pour les tests automatiques
  window.__chouetteState = () => ({ state, x: owl.x, y: owl.y, vy: owl.vy, time, seg, splits: splits.slice(), deaths });

  reset();
  owlImg.onload = render;
  requestAnimationFrame(loop);
})();
