/* =========================================================
   CHOUETTE RUN — rendu, commandes, chrono et splits
   (la physique et les écrans sont dans engine.js)
   ========================================================= */
(() => {
  const E = window.ChouetteEngine;
  const canvas = document.getElementById('cr-canvas');
  if (!E || !canvas) return;
  const { T, COLS, ROWS, W, H, DT, P, ROOMS, LEVELS, SPLIT_AFTER } = E;
  const ctx = canvas.getContext('2d');
  canvas.width = W; canvas.height = H;
  ctx.imageSmoothingEnabled = false;
  const STORE_KEY = 'chouette-run-v2';

  // ⚙️ Temps à battre pour débloquer le skin secret (en secondes). 60 = 1:00.
  const SKIN_UNLOCK_TIME = 60;

  // ---------- Images ----------
  const img = src => { const i = new Image(); i.src = src; return i; };
  const SKINS = {
    default: { name: 'Effraie', normal: img('ressources/jeu/owl-17.png'), nodash: img('ressources/jeu/owl-17-nodash.png') },
    blue: { name: 'Effraie bleue', normal: img('ressources/jeu/owl-17-blue.png'), nodash: img('ressources/jeu/owl-17-blue-nodash.png') },
  };
  const skinOf = () => SKINS[save && save.unlocked.includes(save.skin) ? save.skin : 'default'];

  // ---------- Palettes par niveau ----------
  const PAL = [
    { sky: ['#0B1018', '#13283A'], hill: ['#12233A', '#16303A'], body: '#24352B', mid: '#2E4636', top: '#6FA88F', top2: '#4E8A6F', edge: '#0B1018', spike: '#D7E5FA', spike2: '#8FB3E8' },
    { sky: ['#0E1420', '#1E2740'], hill: ['#1A2236', '#232E47'], body: '#2E3A52', mid: '#3A4A66', top: '#5A6E94', top2: '#4B5D80', edge: '#0B1018', spike: '#E8D6B0', spike2: '#B9935A' },
    { sky: ['#090D18', '#26325E'], hill: ['#1D2850', '#2A3868'], body: '#A9C4EE', mid: '#C8DAF5', top: '#F2F4F7', top2: '#D7E5FA', edge: '#365683', spike: '#D47A6A', spike2: '#9E4E43' },
  ];

  // ---------- Sons ----------
  let actx = null, muted = false;
  try { muted = localStorage.getItem('chouette-mute') === '1'; } catch {}
  function beep(f1, f2, dur, type = 'square', vol = .05, delay = 0) {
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
    jump: () => beep(420, 640, .08, 'square', .03),
    walljump: () => beep(380, 720, .09, 'square', .035),
    dash: () => beep(900, 220, .14, 'sawtooth', .035),
    land: () => beep(160, 90, .05, 'triangle', .05),
    die: () => { beep(500, 70, .3, 'sawtooth', .05); beep(120, 40, .25, 'square', .03, .05); },
    crystal: () => { beep(988, 988, .06, 'square', .04); beep(1319, 1319, .09, 'square', .04, .06); },
    spring: () => beep(300, 900, .16, 'triangle', .07),
    crumble: () => beep(120, 80, .12, 'triangle', .05),
    refill: () => {},
    split: () => { beep(784, 784, .08, 'triangle', .08); beep(1175, 1175, .14, 'triangle', .08, .08); },
    super: () => { beep(500, 1100, .12, 'square', .04); },
    hyper: () => { beep(420, 1400, .16, 'square', .045); beep(1400, 1800, .08, 'triangle', .04, .1); },
    finish: () => [523, 659, 784, 1047, 1319].forEach((f, i) => beep(f, f, .16, 'square', .045, i * .1)),
  };

  // ---------- Interface ----------
  const $ = s => document.querySelector(s);
  const ui = {
    timer: $('#cr-timer'), pb: $('#cr-pb'), deaths: $('#cr-deaths'), sob: $('#cr-sob'), room: $('#cr-room'),
    splits: [...document.querySelectorAll('.cr-split')],
    title: $('#cr-title'), done: $('#cr-done'), banner: $('#cr-banner'),
    doneTime: $('#cr-done-time'), doneMsg: $('#cr-done-msg'), copy: $('#cr-copy'), again: $('#cr-again'),
    mute: $('#cr-mute'), reset: $('#cr-reset'), unlock: $('#cr-unlock'),
  };
  const fmt = t => { if (t == null) return '—'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
  const fmtDelta = d => `${d < 0 ? '−' : '+'}${Math.abs(d) < 60 ? Math.abs(d).toFixed(2) : fmt(Math.abs(d))}`;

  // ---------- Profils (2 joueurs sur le même navigateur) ----------
  const PROFILES_KEY = 'chouette-run-profiles';
  const blankProfile = name => ({ name, pb: null, golds: [null, null, null], unlocked: ['default'], skin: 'default' });
  let store = null;
  try { store = JSON.parse(localStorage.getItem(PROFILES_KEY)); } catch {}
  if (!store || !Array.isArray(store.profiles) || store.profiles.length !== 2) {
    store = { active: 0, profiles: [blankProfile('Joueur 1'), blankProfile('Joueur 2')] };
    // reprise de l'ancienne sauvegarde (avant les profils) dans le profil 1
    try { const old = JSON.parse(localStorage.getItem(STORE_KEY)); if (old) Object.assign(store.profiles[0], { pb: old.pb || null, golds: old.golds || [null, null, null] }); } catch {}
  }
  store.profiles.forEach(pr => { if (!Array.isArray(pr.unlocked)) pr.unlocked = ['default']; if (!pr.skin) pr.skin = 'default'; });
  let save = store.profiles[store.active];
  const persist = () => { try { localStorage.setItem(PROFILES_KEY, JSON.stringify(store)); } catch {} };
  persist();

  const profBtns = [...document.querySelectorAll('.cr-profile')];
  const renameBtn = document.querySelector('#cr-rename');
  function renderProfiles() {
    profBtns.forEach((b, i) => {
      b.textContent = store.profiles[i].name;
      b.classList.toggle('is-active', i === store.active);
      b.setAttribute('aria-selected', String(i === store.active));
    });
  }
  function switchProfile(i) {
    if (i === store.active) return;
    if (state === 'play' && !confirmSwitch()) return;
    store.active = i; save = store.profiles[i]; persist();
    renderProfiles(); reset(); canvas.focus();
  }
  // changer de profil en plein run abandonne le run en cours
  let switchArmed = 0;
  function confirmSwitch() {
    if (Date.now() - switchArmed < 2500) return true;
    switchArmed = Date.now(); showBanner('Run en cours : reclique pour changer de profil');
    return false;
  }
  profBtns.forEach((b, i) => b.addEventListener('click', () => switchProfile(i)));
  renameBtn.addEventListener('click', () => {
    const btn = profBtns[store.active];
    const input = document.createElement('input');
    input.className = 'cr-profile-input'; input.maxLength = 14; input.value = store.profiles[store.active].name;
    input.setAttribute('aria-label', 'Nom du profil');
    btn.replaceWith(input); input.focus(); input.select();
    let closed = false;
    const done = (ok) => {
      if (closed) return; closed = true;
      if (ok) { const v = input.value.trim(); if (v) store.profiles[store.active].name = v; persist(); }
      input.replaceWith(btn); renderProfiles(); canvas.focus();
    };
    input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
    input.addEventListener('blur', () => done(true), { once: true });
  });
  renderProfiles();

  // effacer le PB et les golds (meilleurs segments) du profil actif, avec confirmation
  const clearBtn = document.querySelector('#cr-clear-golds');
  let clearArmed = null;
  const clearLabel = () => `Effacer PB et golds de ${save.name}`;
  function disarmClear() { clearTimeout(clearArmed); clearArmed = null; clearBtn.classList.remove('is-armed'); clearBtn.textContent = clearLabel(); }
  clearBtn.addEventListener('click', () => {
    if (!save.pb && !save.golds.some(g => g != null)) { clearBtn.textContent = 'Rien à effacer'; clearTimeout(clearArmed); clearArmed = setTimeout(disarmClear, 1600); return; }
    if (!clearBtn.classList.contains('is-armed')) {
      clearBtn.classList.add('is-armed'); clearBtn.textContent = 'Confirmer : effacer PB et golds ?';
      clearTimeout(clearArmed); clearArmed = setTimeout(disarmClear, 3000); return;
    }
    save.golds = [null, null, null]; save.pb = null; persist();
    if (state !== 'play') ref = null;
    ui.splits.forEach(el => (el.dataset.gold = '0'));
    disarmClear(); clearBtn.textContent = 'PB et golds effacés ✓';
    clearArmed = setTimeout(disarmClear, 1600);
    renderSplits(); canvas.focus();
  });
  const _renderProfiles = renderProfiles;
  renderProfiles = function () { _renderProfiles(); if (!clearArmed) clearBtn.textContent = clearLabel(); };
  renderProfiles();

  // ---------- Skins ----------
  const skinBtns = [...document.querySelectorAll('.cr-skin')];
  const skinHint = document.querySelector('#cr-skin-hint');
  function renderSkins() {
    skinBtns.forEach(b => {
      const k = b.dataset.skin, open = save.unlocked.includes(k);
      b.classList.toggle('is-locked', !open);
      b.classList.toggle('is-active', open && save.skin === k);
      b.setAttribute('aria-pressed', String(open && save.skin === k));
      b.querySelector('.cr-skin-name').textContent = open ? SKINS[k].name : '???';
      b.title = open ? SKINS[k].name : `Skin secret : finis le jeu en moins de ${fmt(SKIN_UNLOCK_TIME).replace(/\.00$/, "")}`;
    });
    const dc = document.querySelector('#cr-dash-color');
    if (dc) { const blue = skinOf() === SKINS.blue; dc.textContent = blue ? 'grise' : 'bleue'; dc.style.color = blue ? '#B9BEC8' : ''; }
    skinHint.textContent = save.unlocked.includes('blue')
      ? 'Skin secret débloqué ✓'
      : `🔒 Finis le jeu en moins de ${fmt(SKIN_UNLOCK_TIME).replace(/\.00$/, "")} pour débloquer un skin secret.`;
  }
  skinBtns.forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.skin;
    if (!save.unlocked.includes(k)) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); return; }
    save.skin = k; persist(); renderSkins(); canvas.focus();
  }));
  const _rp2 = renderProfiles;
  renderProfiles = function () { _rp2(); renderSkins(); };
  renderSkins();


  // ---------- Commandes ----------
  const held = { left: false, right: false, up: false, down: false, jump: false, dash: false };
  let jumpPressed = false, dashPressed = false;
  const KEYS = {
    ArrowLeft: 'left', a: 'left', q: 'left', ArrowRight: 'right', d: 'right',
    ArrowUp: 'up', w: 'up', z: 'up', ArrowDown: 'down', s: 'down',
    ' ': 'jump', c: 'jump', j: 'jump', x: 'dash', k: 'dash', Shift: 'dash',
  };
  function pressAction(a) {
    if (a === 'jump' && !held.jump) jumpPressed = true;
    if (a === 'dash' && !held.dash) dashPressed = true;
    held[a] = true;
    if (state === 'title') start();
  }
  function releaseAction(a) { held[a] = false; }
  let gameVisible = true;
  new IntersectionObserver(e => { gameVisible = e[0].isIntersecting; }, { threshold: .3 }).observe(canvas);
  window.addEventListener('keydown', e => {
    if (!gameVisible || e.target.closest?.('input, textarea')) return;
    const a = KEYS[e.key] || KEYS[e.key.toLowerCase?.()];
    if (a) { e.preventDefault(); if (!e.repeat) pressAction(a); }
    else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); reset(); }
    else if (e.key === 'm' || e.key === 'M') toggleMute();
  });
  window.addEventListener('keyup', e => { const a = KEYS[e.key] || KEYS[e.key.toLowerCase?.()]; if (a) releaseAction(a); });
  window.addEventListener('blur', () => Object.keys(held).forEach(k => (held[k] = false)));
  // boutons tactiles
  // croix directionnelle : une seule zone tactile, 8 directions selon la position du pouce
  const dpad = document.querySelector('.cr-dpad');
  if (dpad) {
    const dirBtns = { left: dpad.querySelector('[data-act=left]'), right: dpad.querySelector('[data-act=right]'), up: dpad.querySelector('[data-act=up]'), down: dpad.querySelector('[data-act=down]') };
    let padPointer = null;
    const setDir = (e) => {
      const r = dpad.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const dead = r.width * .12;
      const ang = Math.atan2(dy, dx), dist = Math.hypot(dx, dy);
      const want = { left: false, right: false, up: false, down: false };
      if (dist > dead) {
        const oct = Math.round(ang / (Math.PI / 4)); // -4..4
        if ([-1, 0, 1].includes(oct)) want.right = true;
        if ([3, 4, -3, -4].includes(oct)) want.left = true;
        if ([1, 2, 3].includes(oct)) want.down = true;
        if ([-1, -2, -3].includes(oct)) want.up = true;
      }
      for (const k in want) {
        if (want[k] && !held[k]) pressAction(k); else if (!want[k] && held[k]) releaseAction(k);
        dirBtns[k].classList.toggle('on', want[k]);
      }
    };
    const clear = () => { padPointer = null; ['left', 'right', 'up', 'down'].forEach(k => { releaseAction(k); dirBtns[k].classList.remove('on'); }); };
    dpad.addEventListener('pointerdown', e => { e.preventDefault(); padPointer = e.pointerId; try { dpad.setPointerCapture(e.pointerId); } catch {} setDir(e); });
    dpad.addEventListener('pointermove', e => { if (e.pointerId === padPointer) { e.preventDefault(); setDir(e); } });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => dpad.addEventListener(ev, e => { if (e.pointerId === padPointer) clear(); }));
    dpad.addEventListener('contextmenu', e => e.preventDefault());
  }
  document.querySelectorAll('.cr-ab [data-act]').forEach(btn => {
    const a = btn.dataset.act;
    const down = e => { e.preventDefault(); try { btn.setPointerCapture(e.pointerId); } catch {} btn.classList.add('on'); pressAction(a); };
    const up = e => { e.preventDefault(); btn.classList.remove('on'); releaseAction(a); };
    btn.addEventListener('pointerdown', down);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => btn.addEventListener(ev, up));
    btn.addEventListener('contextmenu', e => e.preventDefault());
  });
  ui.title.addEventListener('pointerdown', e => { e.preventDefault(); start(); });
  canvas.addEventListener('pointerdown', () => { if (state === 'title') start(); canvas.focus(); });
  ui.again.addEventListener('click', () => { reset(); canvas.focus(); });
  ui.reset.addEventListener('click', () => { reset(); canvas.focus(); });
  function toggleMute() { muted = !muted; try { localStorage.setItem('chouette-mute', muted ? '1' : '0'); } catch {} ui.mute.textContent = muted ? 'SON : OFF' : 'SON : ON'; ui.mute.setAttribute('aria-pressed', String(muted)); }
  ui.mute.textContent = muted ? 'SON : OFF' : 'SON : ON';
  ui.mute.addEventListener('click', toggleMute);
  ui.copy.addEventListener('click', async () => {
    const txt = `🦉 ${save.name} a terminé Chouette Run en ${fmt(splits[2])} avec ${deaths} mort${deaths > 1 ? 's' : ''} ! À toi : https://itakutwitch.live/jeu.html`;
    try { await navigator.clipboard.writeText(txt); ui.copy.textContent = 'Copié ✓'; } catch { ui.copy.textContent = 'Copie impossible'; }
    setTimeout(() => (ui.copy.textContent = 'Copier mon temps'), 1800);
  });

  // ---------- État de la partie ----------
  let state, roomIndex, room, rs, p, time, splits, deaths, deathTimer, particles, trail, shake, squash, ref, bgCache, roomTime;

  function loadRoom(i) {
    roomIndex = i; room = ROOMS[i]; rs = E.roomState(room); p = E.newPlayer(room);
    bgCache = renderStatic(room); roomTime = 0; trail = [];
    ui.room.textContent = room.name;
  }

  function reset() {
    state = 'title'; time = 0; splits = []; deaths = 0; deathTimer = 0; particles = []; shake = 0; squash = 0;
    ref = save.pb ? { total: save.pb.total, splits: save.pb.splits.slice() } : null;
    jumpPressed = dashPressed = false;
    loadRoom(0);
    ui.title.hidden = false; ui.done.hidden = true; ui.banner.classList.remove('show');
    ui.splits.forEach(el => (el.dataset.gold = '0'));
    renderSplits();
  }

  function start() {
    if (state !== 'title') return;
    state = 'play'; ui.title.hidden = true;
    if (matchMedia('(hover:none) and (pointer:coarse)').matches) canvas.closest('.cr-frame').scrollIntoView({ behavior: 'smooth', block: 'start' });
    jumpPressed = dashPressed = false;
    showBanner(`${LEVELS[0]} · ${room.name}`);
    renderSplits();
  }

  const levelOf = i => ROOMS[i].level;

  function renderSplits() {
    const cur = state === 'play' ? levelOf(roomIndex) : -1;
    ui.splits.forEach((el, i) => {
      const done = splits[i] != null;
      el.classList.toggle('is-current', i === cur);
      el.classList.toggle('is-pending', !done);
      el.querySelector('.cr-split-time').textContent = done ? fmt(splits[i]) : (ref ? fmt(ref.splits[i]) : '—');
      const dEl = el.querySelector('.cr-split-delta');
      dEl.className = 'cr-split-delta'; dEl.textContent = '';
      if (done && ref) { const d = splits[i] - ref.splits[i]; dEl.textContent = fmtDelta(d); dEl.classList.add(el.dataset.gold === '1' ? 'gold' : d < 0 ? 'ahead' : 'behind'); }
      else if (done && el.dataset.gold === '1') { dEl.textContent = 'OR'; dEl.classList.add('gold'); }
    });
    ui.pb.textContent = save.pb ? fmt(save.pb.total) : '—';
    ui.deaths.textContent = deaths;
    ui.sob.textContent = save.golds.every(g => g != null) ? fmt(save.golds.reduce((a, b) => a + b, 0)) : '—';
  }

  function showBanner(text) { ui.banner.textContent = text; ui.banner.classList.remove('show'); void ui.banner.offsetWidth; ui.banner.classList.add('show'); }

  function burst(x, y, colors, n, spd, grav = 300) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = spd * (.3 + Math.random() * .9);
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .35 + Math.random() * .4, c: colors[i % colors.length], g: grav });
    }
  }

  function recordSplit(level) {
    splits[level] = time;
    const segT = time - (level ? splits[level - 1] : 0);
    if (save.golds[level] == null || segT < save.golds[level]) { save.golds[level] = segT; ui.splits[level].dataset.gold = '1'; }
    persist();
  }

  function finish() {
    recordSplit(2);
    state = 'done'; sfx.finish();
    const total = splits[2], prev = save.pb && save.pb.total, isPB = !save.pb || total < save.pb.total;
    if (isPB) save.pb = { total, splits: splits.slice() };
    persist();
    ui.doneTime.textContent = fmt(total);
    ui.doneMsg.textContent = (isPB
      ? (prev ? `Nouveau PB ! ${fmtDelta(total - prev)} sur l'ancien record.` : 'Premier run terminé : ton PB est posé !')
      : `${fmtDelta(total - save.pb.total)} sur ton PB (${fmt(save.pb.total)}).`) + ` · ${deaths} mort${deaths > 1 ? 's' : ''}`;
    ui.unlock.hidden = true;
    if (total < SKIN_UNLOCK_TIME && !save.unlocked.includes('blue')) {
      save.unlocked.push('blue'); save.skin = 'blue'; persist(); renderSkins();
      ui.unlock.hidden = false;
      setTimeout(() => beep(1568, 2093, .25, 'triangle', .07), 700);
    }
    ui.done.classList.toggle('is-pb', isPB);
    ui.done.hidden = false;
    burst(p.x + 5, p.y + 6, ['#D47A6A', '#D7E5FA', '#D9A35F', '#F2C14E'], 50, 220);
    renderSplits();
  }

  // ---------- Simulation ----------
  function update() {
    particles.forEach(q => { q.x += q.vx * DT; q.y += q.vy * DT; q.vy += q.g * DT; q.life -= DT; });
    particles = particles.filter(q => q.life > 0);
    shake = Math.max(0, shake - DT); squash *= .82;
    if (state !== 'play') { jumpPressed = dashPressed = false; return; }
    time += DT; roomTime += DT;

    if (deathTimer > 0) {
      deathTimer -= DT;
      if (deathTimer <= 0) { rs = E.roomState(room); p = E.newPlayer(room); trail = []; }
      jumpPressed = dashPressed = false;
      return;
    }

    const input = { ...held, jumpPressed, dashPressed };
    jumpPressed = dashPressed = false;
    const wasDashing = p.dashTimer > 0;
    E.step(room, rs, p, input);

    if (p.dashTimer > 0 || wasDashing || Math.abs(p.vx) > P.maxRun + 40) trail.push({ x: p.x, y: p.y, f: p.facing, life: .22 });
    trail.forEach(t => (t.life -= DT)); trail = trail.filter(t => t.life > 0);
    if (p.wallSlide && Math.random() < .3) particles.push({ x: p.x + (p.wallSlide > 0 ? P.w : 0), y: p.y + P.h - 2, vx: 0, vy: -20, life: .25, c: '#D7E5FA', g: 0 });

    for (const ev of p.events) {
      if (sfx[ev]) sfx[ev]();
      if (ev === 'super' || ev === 'hyper') { squash = -.3; shake = ev === 'hyper' ? .12 : .06; burst(p.x + P.w / 2, p.y + P.h, ev === 'hyper' ? ['#D47A6A', '#F2C14E', '#F2F4F7'] : ['#D47A6A', '#F2F4F7'], ev === 'hyper' ? 16 : 10, 140, 0); }
      if (ev === 'jump' || ev === 'walljump') { squash = -.25; burst(p.x + P.w / 2, p.y + P.h, ['#D7E5FA'], 5, 50, 0); }
      if (ev === 'land') { squash = .25; burst(p.x + P.w / 2, p.y + P.h, ['#D7E5FA', '#8FB3E8'], 6, 60, 0); }
      if (ev === 'dash') { shake = .08; burst(p.x + P.w / 2, p.y + P.h / 2, ['#D47A6A', '#F2F4F7'], 8, 90, 0); }
      if (ev === 'crystal' || ev === 'spring') burst(p.x + P.w / 2, p.y + P.h / 2, ['#D47A6A', '#D7E5FA', '#F2C14E'], 12, 120, 0);
      if (ev === 'die') {
        deaths++; deathTimer = .42; shake = .25;
        burst(p.x + P.w / 2, p.y + P.h / 2, ['#D9A35F', '#FBF7F0', '#B7743F', '#D47A6A'], 22, 170, 0);
        renderSplits();
      }
      if (ev === 'exit') {
        const lvl = room.level;
        if (SPLIT_AFTER.includes(roomIndex)) { recordSplit(lvl); sfx.split(); }
        loadRoom(roomIndex + 1);
        showBanner(room.level !== lvl ? `${LEVELS[room.level]} · ${room.name}` : room.name);
        renderSplits();
      }
      if (ev === 'finish') finish();
    }
  }

  // ---------- Rendu ----------
  function px(c, x, y, w, h, color) { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h); }

  function renderStatic(rm) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); const pal = PAL[rm.level];
    const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, pal.sky[0]); grad.addColorStop(1, pal.sky[1]);
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    // étoiles fixes (graine = index de l'écran)
    let seed = ROOMS.indexOf(rm) * 999 + 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 70; i++) px(g, rnd() * W, rnd() * H * .7, 1, 1, rnd() > .8 ? '#D7E5FA' : '#365683');
    // lune
    for (let dy = -9; dy <= 9; dy++) { const w = Math.round(Math.sqrt(81 - dy * dy)); px(g, 420 - w, 40 + dy, w * 2, 1, '#D7E5FA'); }
    px(g, 414, 35, 4, 3, '#B9C9E6'); px(g, 423, 43, 3, 3, '#B9C9E6');
    // collines / silhouettes
    for (let x = 0; x < W; x += 2) {
      const h1 = 70 + Math.sin(x * .013 + rm.level) * 18 + Math.sin(x * .031) * 9;
      px(g, x, H - h1, 2, h1, pal.hill[0]);
      const h2 = 38 + Math.sin(x * .021 + 2 + rm.level) * 12 + Math.sin(x * .047) * 5;
      px(g, x, H - h2, 2, h2, pal.hill[1]);
    }
    if (rm.level === 1) for (let i = 0; i < 6; i++) { const x = 30 + i * 80; px(g, x, 60 + (i % 3) * 20, 4, 6, '#F2C14E'); }
    const solid = (x, y) => x < 0 || (y >= 0 && y < ROWS && x < COLS && rm.grid[y][x] === '#');
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const ch = rm.grid[y][x], X = x * T, Y = y * T;
      if (ch === '#') {
        px(g, X, Y, T, T, pal.body);
        if (rm.level === 0) { if ((x * 7 + y * 3) % 5 === 0) px(g, X + 4, Y + 6, 3, 2, pal.mid); if ((x + y * 5) % 4 === 0) px(g, X + 10, Y + 11, 2, 2, pal.mid); }
        if (rm.level === 1) { px(g, X, Y + 7, T, 1, pal.edge + '88'); px(g, X + ((y % 2) ? 4 : 11), Y, 1, 7, pal.edge + '88'); px(g, X + ((y % 2) ? 11 : 4), Y + 8, 1, 8, pal.edge + '88'); }
        if (rm.level === 2) { px(g, X + 2, Y + 10, 12, 3, pal.mid); }
        if (!solid(x, y - 1)) { px(g, X, Y, T, 3, pal.top); px(g, X, Y + 3, T, 1, pal.top2); if (rm.level === 0 && (x % 3 === 0)) px(g, X + 5, Y - 2, 1, 2, pal.top); }
        if (!solid(x - 1, y)) px(g, X, Y, 1, T, pal.edge);
        if (!solid(x + 1, y) && x < COLS - 1) px(g, X + T - 1, Y, 1, T, pal.edge);
        if (y < ROWS - 1 && !solid(x, y + 1)) px(g, X, Y + T - 1, T, 1, pal.edge);
      } else if ('^v<>'.includes(ch)) {
        if (ch === '^') { for (let k = 0; k < 4; k++) { px(g, X + k * 4 + 1, Y + 9, 2, 1, pal.spike); px(g, X + k * 4 + 1, Y + 10, 2, 6, pal.spike2); px(g, X + k * 4, Y + 13, 4, 3, pal.spike2); } }
        if (ch === '>') { for (let k = 0; k < 4; k++) { px(g, X, Y + k * 4, 3, 4, pal.spike2); px(g, X, Y + k * 4 + 1, 6, 2, pal.spike2); px(g, X + 6, Y + k * 4 + 1, 1, 2, pal.spike); } }
        if (ch === '<') { for (let k = 0; k < 4; k++) { px(g, X + 13, Y + k * 4, 3, 4, pal.spike2); px(g, X + 10, Y + k * 4 + 1, 6, 2, pal.spike2); px(g, X + 9, Y + k * 4 + 1, 1, 2, pal.spike); } }
        if (ch === 'v') { for (let k = 0; k < 4; k++) { px(g, X + k * 4, Y, 4, 3, pal.spike2); px(g, X + k * 4 + 1, Y, 2, 6, pal.spike2); px(g, X + k * 4 + 1, Y + 6, 2, 1, pal.spike); } }
      }
    }
    return c;
  }

  function drawDynamic(t) {
    const pal = PAL[room.level];
    // plateformes fragiles
    for (const c of rs.crumbles) {
      if (c.state === 'gone') { for (let i = 0; i < T; i += 4) px(ctx, c.x * T + i, c.y * T, 2, 1, '#8FB3E855'); continue; }
      const j = c.state === 'shaking' ? Math.round(Math.sin(t * 90) * 1) : 0;
      const X = c.x * T + j, Y = c.y * T;
      if (room.level === 2) { // nuage qui se dissipe
        px(ctx, X, Y + 1, T, 6, '#8FB3E8'); px(ctx, X + 1, Y, T - 2, 6, '#E4EDFA'); px(ctx, X + 3, Y + 2, 3, 1, '#F2F4F7'); px(ctx, X + 9, Y + 3, 4, 1, '#C8DAF5');
      } else {
        px(ctx, X, Y, T, 7, '#0B1018'); px(ctx, X + 1, Y + 1, T - 2, 5, '#B9935A'); px(ctx, X + 1, Y + 1, T - 2, 1, '#E8D6B0');
        px(ctx, X + 5, Y + 2, 1, 3, '#7A5A33'); px(ctx, X + 11, Y + 3, 1, 3, '#7A5A33');
      }
    }
    // ressorts
    for (const s of room.springs) {
      const X = s.x * T, Y = s.y * T, comp = p.launch > P.springTime - .08 && Math.abs(p.x + 5 - (X + 8)) < 14;
      px(ctx, X + 2, Y + 13, 12, 3, '#365683');
      for (let i = 0; i < (comp ? 1 : 3); i++) px(ctx, X + 4 + (i % 2) * 2, Y + 12 - i * 2, 6, 1, '#8FB3E8');
      px(ctx, X + 1, comp ? Y + 10 : Y + 6, 14, 3, '#D47A6A'); px(ctx, X + 1, comp ? Y + 10 : Y + 6, 14, 1, '#F0A898');
    }
    // cristaux
    for (const c of rs.crystals) {
      const X = c.x * T + 8, Y = c.y * T + 8 + Math.round(Math.sin(t * 3 + c.x) * 2);
      if (c.timer > 0) { px(ctx, X - 1, Y - 5, 2, 1, '#8FB3E866'); px(ctx, X - 1, Y + 4, 2, 1, '#8FB3E866'); px(ctx, X - 5, Y, 1, 1, '#8FB3E866'); px(ctx, X + 4, Y, 1, 1, '#8FB3E866'); continue; }
      for (let r = -5; r <= 5; r++) { const w = 6 - Math.abs(r); px(ctx, X - w, Y + r, w * 2, 1, r < 0 ? '#F2A898' : '#D47A6A'); }
      px(ctx, X - 2, Y - 3, 2, 2, '#FFF2EE');
    }
    // porte de sortie des écrans du ciel
    if (room.exitRows) {
      const y0 = room.exitRows[0] * T, y1 = (room.exitRows[1] + 1) * T;
      for (let y = y0; y < y1; y += 4) px(ctx, W - 3, y + (Math.floor(t * 8) % 2) * 2, 3, 2, '#D7E5FA');
      px(ctx, W - 6, y0, 6, 2, '#D47A6A'); px(ctx, W - 6, y1 - 2, 6, 2, '#D47A6A');
    }
    // drapeau
    if (room.flag) {
      const X = room.flag.x * T + 4, Y = room.flag.y * T;
      px(ctx, X, Y - 18, 2, 34, '#D7E5FA');
      const wave = Math.round(Math.sin(t * 6) * 1.5);
      for (let i = 0; i < 9; i++) px(ctx, X + 2 + i, Y - 18 + (i > 4 ? wave : 0), 1, 7 - Math.floor(i / 3), '#D47A6A');
    }
  }

  function drawOwl() {
    if (deathTimer > 0) return;
    for (const tr of trail) {
      ctx.globalAlpha = tr.life / .22 * .5;
      ctx.drawImage(skinOf().nodash, Math.round(tr.x + P.w / 2 - 8.5), Math.round(tr.y + P.h - 17));
    }
    ctx.globalAlpha = 1;
    const sprite = p.dashes > 0 ? skinOf().normal : skinOf().nodash;
    const sw = Math.round(17 * (1 + squash)), sh = Math.round(17 * (1 - squash));
    const cx = Math.round(p.x + P.w / 2), by = Math.round(p.y + P.h);
    ctx.save(); ctx.translate(cx, by);
    if (p.facing < 0) ctx.scale(-1, 1);
    ctx.drawImage(sprite, -Math.round(sw / 2), -sh, sw, sh);
    ctx.restore();
  }

  function render(now) {
    const t = now / 1000;
    ctx.save();
    if (shake > 0) ctx.translate(Math.round((Math.random() - .5) * 5), Math.round((Math.random() - .5) * 5));
    ctx.drawImage(bgCache, 0, 0);
    drawDynamic(t);
    drawOwl();
    particles.forEach(q => px(ctx, q.x, q.y, 2, 2, q.c));
    if (deathTimer > .3) { ctx.fillStyle = 'rgba(242,244,247,.12)'; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }

  function updateTimer() {
    ui.timer.textContent = fmt(state === 'done' ? splits[2] : time);
    ui.timer.classList.toggle('is-done', state === 'done');
    if (ref && state === 'play') {
      const lvl = room.level;
      if (splits[lvl] == null) {
        const el = ui.splits[lvl].querySelector('.cr-split-delta'), d = time - ref.splits[lvl];
        if (d > 0) { el.textContent = fmtDelta(d); el.className = 'cr-split-delta behind live'; }
        else if (el.classList.contains('live')) { el.textContent = ''; el.className = 'cr-split-delta'; }
      }
    }
  }

  // ---------- Boucle à pas fixe (60 Hz) ----------
  let last = performance.now(), acc = 0;
  function loop(now) {
    const frame = Math.min(.1, (now - last) / 1000); last = now;
    if (!document.hidden) {
      acc += frame;
      while (acc >= DT) { update(); acc -= DT; }
      render(now); updateTimer();
    }
    requestAnimationFrame(loop);
  }
  document.addEventListener('visibilitychange', () => { last = performance.now(); acc = 0; });

  // accès en lecture pour les tests automatiques
  window.__chouette = {
    get: () => ({ state, room: roomIndex, x: p.x, y: p.y, time, deaths, splits: splits.slice(), dashes: p.dashes }),
    // rejoue une liste d'entrées image par image (tests)
    feed(frames) { this.queue = frames.slice(); },
  };
  const origUpdate = update;
  update = function () {
    const q = window.__chouette.queue;
    if (q && q.length && state === 'play' && deathTimer <= 0) {
      const f = q.shift();
      held.left = f.left; held.right = f.right; held.up = f.up; held.down = f.down; held.jump = f.jump;
      jumpPressed = f.jumpPressed; dashPressed = f.dashPressed;
      if (!q.length) Object.keys(held).forEach(k => (held[k] = false));
    }
    origUpdate();
  };

  reset();
  requestAnimationFrame(loop);
})();
