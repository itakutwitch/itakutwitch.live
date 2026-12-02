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
  // ⚙️ Temps à battre pour débloquer la chouette en or (en secondes). 30 = 0:30.
  const SKIN_GOLD_TIME = 30;

  // ⚙️ Pièce secrète du 1·1 (entrée : le mur à gauche du départ)
  const SECRET_NAME = 'iTaKuTwitch';
  const SECRET_MESSAGE = "Merci énormément de me suivre et de me soutenir dans cette aventure qu'est Twitch.";

  // ---------- Images ----------
  const img = src => { const i = new Image(); i.src = src; return i; };
  const npcImg = img('ressources/jeu/itaku-npc.png');
  const ready = i => i && i.complete && i.naturalWidth > 0; // image chargée et valide (pas « cassée »)
  const SKINS = {
    default: { name: 'Effraie', normal: img('ressources/jeu/owl-17.png'), nodash: img('ressources/jeu/owl-17-nodash.png') },
    blue: { name: 'Effraie bleue', the: "L'effraie bleue", normal: img('ressources/jeu/owl-17-blue.png'), nodash: img('ressources/jeu/owl-17-blue-nodash.png'), dashWord: 'grise', dashColor: '#B9BEC8' },
    itaku: { name: "Chemise d'iTaKu", the: "La chemise d'iTaKu", normal: img('ressources/jeu/owl-17-itaku.png'), nodash: img('ressources/jeu/owl-17-itaku-nodash.png') },
    gold: { name: 'Chouette en or', the: 'La chouette en or', normal: img('ressources/jeu/owl-17-gold.png'), nodash: img('ressources/jeu/owl-17-gold-nodash.png'), dashWord: 'terne', dashColor: '#B8A47E' },
  };
  let replay = null;      // replay en cours (« Regarder ») : { masks, i, name, skin, speed, paused }
  // en replay, on affiche le skin du joueur regardé
  const skinOf = () => (replay ? SKINS[replay.skin] || SKINS.default : SKINS[save && save.unlocked.includes(save.skin) && SKINS[save.skin] ? save.skin : 'default']);

  // ---------- Palettes par niveau ----------
  const PAL = [
    { sky: ['#0B1018', '#13283A'], hill: ['#12233A', '#16303A'], body: '#24352B', mid: '#2E4636', top: '#6FA88F', top2: '#4E8A6F', edge: '#0B1018', spike: '#D7E5FA', spike2: '#8FB3E8' },
    { sky: ['#0E1420', '#1E2740'], hill: ['#1A2236', '#232E47'], body: '#2E3A52', mid: '#3A4A66', top: '#5A6E94', top2: '#4B5D80', edge: '#0B1018', spike: '#E8D6B0', spike2: '#B9935A' },
    { sky: ['#090D18', '#26325E'], hill: ['#1D2850', '#2A3868'], body: '#A9C4EE', mid: '#C8DAF5', top: '#F2F4F7', top2: '#D7E5FA', edge: '#365683', spike: '#D47A6A', spike2: '#9E4E43' },
    { sky: ['#1E1612', '#2C1F19'], hill: ['#1E1612', '#2C1F19'], body: '#2E2621', mid: '#3A302A', top: '#8A6244', top2: '#6B4C37', edge: '#100B09', spike: '#D7E5FA', spike2: '#8FB3E8' },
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
  // ---------- Commandes par défaut (réattribuables, enregistrées par profil) ----------
  // clavier : valeur de e.key (lettres en minuscules) ; manette : 'b<n>' = bouton n, 'a<n>+/-' = axe n
  const ACTIONS = [['left', 'Gauche'], ['right', 'Droite'], ['up', 'Haut'], ['down', 'Bas'], ['jump', 'Saut'], ['dash', 'Dash'], ['reset', 'Recommencer'], ['mute', 'Son on / off']];
  const DEFAULT_CONTROLS = {
    kb: { left: ['ArrowLeft', 'q'], right: ['ArrowRight', 'd'], up: ['ArrowUp', 'z'], down: ['ArrowDown', 's'], jump: [' ', 'c'], dash: ['x', 'Shift'], reset: ['r', null], mute: ['m', null] },
    pad: { left: ['b14', 'a0-'], right: ['b15', 'a0+'], up: ['b12', 'a1-'], down: ['b13', 'a1+'], jump: ['b0', 'b3'], dash: ['b2', 'b1'], reset: ['b9', null], mute: ['b8', null] },
  };
  const cloneControls = () => JSON.parse(JSON.stringify(DEFAULT_CONTROLS));
  function fixControls(c) {
    const d = cloneControls();
    if (!c || typeof c !== 'object') return d;
    for (const dev of ['kb', 'pad']) {
      c[dev] = c[dev] || {};
      for (const [a] of ACTIONS) if (!Array.isArray(c[dev][a]) || c[dev][a].length !== 2) c[dev][a] = d[dev][a];
    }
    return c;
  }

  const PROFILES_KEY = 'chouette-run-profiles';
  const blankProfile = name => ({ name, pb: null, golds: [null, null, null], unlocked: ['default'], skin: 'default' });
  let store = null;
  try { store = JSON.parse(localStorage.getItem(PROFILES_KEY)); } catch {}
  if (!store || !Array.isArray(store.profiles) || store.profiles.length !== 2) {
    store = { active: 0, profiles: [blankProfile('Joueur 1'), blankProfile('Joueur 2')] };
    // reprise de l'ancienne sauvegarde (avant les profils) dans le profil 1
    try { const old = JSON.parse(localStorage.getItem(STORE_KEY)); if (old) Object.assign(store.profiles[0], { pb: old.pb || null, golds: old.golds || [null, null, null] }); } catch {}
  }
  store.profiles.forEach(pr => { if (!Array.isArray(pr.unlocked)) pr.unlocked = ['default']; pr.unlocked = pr.unlocked.filter(k => k !== 'ribbon'); if (!pr.skin || pr.skin === 'ribbon') pr.skin = 'default'; pr.controls = fixControls(pr.controls); });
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
    if (ghostSrc && ghostSrc.local) ghostSrc = localGhost();
    renderProfiles(); reset(); renderGhostUI(); canvas.focus();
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
    save.golds = [null, null, null]; save.pb = null; delete save.pbRun; persist(); if (ghostSrc && ghostSrc.local) setGhost(null); renderGhostUI();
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
  const SKIN_TIMES = { blue: () => SKIN_UNLOCK_TIME, gold: () => SKIN_GOLD_TIME };
  const SECRET_SKINS = ['blue', 'gold']; // du plus facile au plus dur
  const timeLabel = s => fmt(s).replace(/\.00$/, '');
  function renderSkins() {
    skinBtns.forEach(b => {
      const k = b.dataset.skin, open = save.unlocked.includes(k);
      b.classList.toggle('is-locked', !open);
      b.classList.toggle('is-active', open && save.skin === k);
      b.setAttribute('aria-pressed', String(open && save.skin === k));
      b.querySelector('.cr-skin-name').textContent = open ? SKINS[k].name : '???';
      b.title = open ? SKINS[k].name : SKIN_TIMES[k] ? `Skin secret : finis le jeu en moins de ${timeLabel(SKIN_TIMES[k]())}` : 'Skin secret : quelqu’un t’attend quelque part dans la Forêt…';
    });
    const dc = document.querySelector('#cr-dash-color');
    if (dc) { const s = skinOf(); dc.textContent = s.dashWord || 'bleue'; dc.style.color = s.dashColor || ''; }
    const next = SECRET_SKINS.find(k => !save.unlocked.includes(k));
    const lines = [];
    if (next) lines.push(`🔒 Finis le jeu en moins de ${timeLabel(SKIN_TIMES[next]())} pour débloquer un skin secret.`);
    if (!save.unlocked.includes('itaku')) lines.push('🔒 Quelqu’un t’attend quelque part dans la Forêt… avec un cadeau.');
    skinHint.textContent = lines.length ? lines.join('\n') : 'Tous les skins secrets sont débloqués ✓';
  }
  skinBtns.forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.skin;
    if (!save.unlocked.includes(k)) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); return; }
    save.skin = k; persist(); renderSkins(); canvas.focus();
  }));
  const _rp2 = renderProfiles;
  renderProfiles = function () { _rp2(); renderSkins(); if (typeof renderHints === 'function' && ui.reset) { try { renderHints(); if (controlsOpen) renderBinds(); } catch {} } };
  renderSkins();


  // ---------- Commandes : clavier + tactile + manette ----------
  const held = { left: false, right: false, up: false, down: false, jump: false, dash: false };
  const touch = { left: false, right: false, up: false, down: false, jump: false, dash: false };
  const kbKeys = new Set();
  let jumpPressed = false, dashPressed = false, controlsOpen = false;
  const controls = () => save.controls;
  const normKey = e => (e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key);
  const actionsForKey = k => ACTIONS.map(([a]) => a).filter(a => controls().kb[a].includes(k));
  function recompute(a) { if (a in held) held[a] = touch[a] || [...kbKeys].some(k => controls().kb[a].includes(k)); }
  function onPress(a) {
    if (a === 'reset') { reset(); canvas.focus(); return; }
    if (a === 'mute') { toggleMute(); return; }
    if (a === 'jump' && !held.jump && !pad.down.jump) jumpPressed = true;
    if (a === 'dash' && !held.dash && !pad.down.dash) dashPressed = true;
    if (state === 'title') start();
  }
  // tactile
  function pressAction(a) { onPress(a); touch[a] = true; recompute(a); }
  function releaseAction(a) { touch[a] = false; recompute(a); }
  function releaseAll() { kbKeys.clear(); Object.keys(touch).forEach(k => (touch[k] = false)); Object.keys(held).forEach(k => (held[k] = false)); }

  let gameVisible = true;
  new IntersectionObserver(e => { gameVisible = e[0].isIntersecting; }, { threshold: .3 }).observe(canvas);
  window.addEventListener('keydown', e => {
    if (controlsOpen || !gameVisible || e.target.closest?.('input, textarea')) return;
    const k = normKey(e), acts = actionsForKey(k);
    if (!acts.length) return;
    e.preventDefault();
    if (e.repeat) return;
    acts.forEach(a => { onPress(a); });
    kbKeys.add(k); acts.forEach(recompute);
  });
  window.addEventListener('keyup', e => { const k = normKey(e); if (kbKeys.delete(k)) actionsForKey(k).forEach(recompute); });
  window.addEventListener('blur', releaseAll);

  // ---------- Manette (Gamepad API) ----------
  const pad = { down: {}, type: null, id: '' };
  const PAD_LABELS = {
    xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'Croix ↑', 'Croix ↓', 'Croix ←', 'Croix →', 'Xbox'],
    ps: ['✕', '◯', '▢', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', 'Croix ↑', 'Croix ↓', 'Croix ←', 'Croix →', 'PS'],
    switch: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'L3', 'R3', 'Croix ↑', 'Croix ↓', 'Croix ←', 'Croix →', 'Home'],
  };
  const PAD_NAMES = { xbox: 'Xbox', ps: 'PlayStation', switch: 'Switch' };
  function padType(id) {
    id = (id || '').toLowerCase();
    if (/xbox|xinput|045e/.test(id)) return 'xbox';
    if (/054c|playstation|dualsense|dualshock|wireless controller/.test(id)) return 'ps';
    if (/057e|nintendo|pro controller|joy-con/.test(id)) return 'switch';
    return 'xbox';
  }
  function getPad() {
    if (!navigator.getGamepads) return null;
    for (const g of navigator.getGamepads()) if (g && g.connected) return g;
    return null;
  }
  function readPad(gp, code) {
    if (!gp || !code) return false;
    if (code[0] === 'b') { const b = gp.buttons[+code.slice(1)]; return !!b && (b.pressed || b.value > .5); }
    const m = /^a(\d+)([+-])$/.exec(code);
    if (m) { const v = gp.axes[+m[1]] || 0; return m[2] === '+' ? v > .45 : v < -.45; }
    return false;
  }
  function padLabel(code, type = pad.type || 'xbox') {
    if (!code) return '—';
    if (code[0] === 'b') { const n = +code.slice(1); return PAD_LABELS[type][n] || `Bouton ${n}`; }
    const m = /^a(\d+)([+-])$/.exec(code);
    if (!m) return code;
    const stick = m[1] < 2 ? 'Stick G' : m[1] < 4 ? 'Stick D' : `Axe ${m[1]}`;
    const dir = m[1] % 2 === 0 ? (m[2] === '+' ? '→' : '←') : (m[2] === '+' ? '↓' : '↑');
    return `${stick} ${dir}`;
  }
  const KEY_NAMES = { ' ': 'Espace', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Shift: 'Maj', Control: 'Ctrl', Alt: 'Alt', AltGraph: 'Alt Gr', Enter: 'Entrée', Meta: 'Cmd', CapsLock: 'Verr. maj' };
  const keyLabel = k => (k == null ? '—' : KEY_NAMES[k] || (k.length === 1 ? k.toUpperCase() : k));

  function updatePadStatus(gp) {
    const type = gp ? padType(gp.id) : null;
    if (type === pad.type && (gp ? gp.id : '') === pad.id) return;
    pad.type = type; pad.id = gp ? gp.id : '';
    const el = document.querySelector('#cr-padstatus');
    if (el) { el.hidden = !gp; el.textContent = gp ? `🎮 Manette ${PAD_NAMES[type]} connectée` : ''; }
    renderHints();
    if (controlsOpen) renderBinds();
  }
  function pollPad() {
    const gp = getPad();
    updatePadStatus(gp);
    const now = {};
    for (const [a] of ACTIONS) now[a] = !!gp && controls().pad[a].some(c => readPad(gp, c));
    if (!controlsOpen) for (const [a] of ACTIONS) if (now[a] && !pad.down[a]) {
      if (a === 'reset') reset();
      else if (a === 'mute') toggleMute();
      else { if (a === 'jump' && !held.jump) jumpPressed = true; if (a === 'dash' && !held.dash) dashPressed = true; if (state === 'title') start(); }
    }
    pad.down = controlsOpen ? {} : now;
    if (capture && capture.dev === 'pad' && gp) capturePad(gp);
  }
  function rumble(ms, strong, weak) {
    const gp = getPad();
    try { gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); } catch {}
  }
  window.addEventListener('gamepadconnected', () => updatePadStatus(getPad()));
  window.addEventListener('gamepaddisconnected', () => updatePadStatus(getPad()));
  function gatherInput() {
    const d = pad.down;
    return {
      left: held.left || !!d.left, right: held.right || !!d.right, up: held.up || !!d.up, down: held.down || !!d.down,
      jump: held.jump || !!d.jump, jumpPressed, dashPressed,
    };
  }

  // ---------- Aides de l'écran titre et libellés ----------
  function renderHints() {
    const ul = document.querySelector('.cr-keys');
    if (!ul) return;
    const usePad = !!pad.type, dev = usePad ? 'pad' : 'kb', lab = usePad ? (c => padLabel(c)) : keyLabel;
    const c = controls()[dev];
    const kbd = s => `<kbd>${s.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</kbd>`;
    const list = a => c[a].filter(Boolean).map(x => kbd(lab(x))).join(' / ') || kbd('—');
    const move = [0, 1].filter(i => c.left[i] || c.right[i]).map(i => kbd(lab(c.left[i])) + kbd(lab(c.right[i]))).join(' ou ');
    ul.innerHTML = `<li>${move} courir</li><li>${list('jump')} sauter · contre un mur : saut mural</li><li>${list('dash')} dash, dans 8 directions</li>`;
    const hint = document.querySelector('#cr-padhint');
    if (hint) hint.hidden = usePad || !navigator.getGamepads;
    const rk = controls().kb.reset[0] || controls().kb.reset[1];
    ui.reset.textContent = rk ? `RESET (${keyLabel(rk)})` : 'RESET';
    ui.again.textContent = rk ? `Rejouer (${keyLabel(rk)})` : 'Rejouer';
  }

  // ---------- Fenêtre « Commandes » : réattribution ----------
  const modal = document.querySelector('#cr-controls');
  const bindBody = document.querySelector('#cr-binds-body');
  const bindMsg = document.querySelector('#cr-controls-msg');
  let capture = null, captureBaseline = null, msgTimer = null;
  function say(text) { bindMsg.textContent = text; clearTimeout(msgTimer); msgTimer = setTimeout(() => (bindMsg.textContent = ''), 3500); }
  function renderBinds() {
    if (!bindBody) return;
    document.querySelector('#cr-controls-profile').textContent = save.name;
    document.querySelector('#cr-pad-type').textContent = pad.type ? `(${PAD_NAMES[pad.type]})` : '(non détectée)';
    bindBody.innerHTML = ACTIONS.map(([a, name]) => `<tr><th scope="row">${name}</th>${
      ['kb', 'pad'].map(dev => [0, 1].map(i => {
        const code = controls()[dev][a][i];
        const waiting = capture && capture.a === a && capture.dev === dev && capture.slot === i;
        const label = waiting ? (dev === 'kb' ? 'Appuie…' : 'Bouton…') : dev === 'kb' ? keyLabel(code) : padLabel(code);
        return `<td><button type="button" class="cr-bind${waiting ? ' is-waiting' : ''}${code ? '' : ' is-empty'}" data-a="${a}" data-dev="${dev}" data-slot="${i}" aria-label="${name}, ${dev === 'kb' ? 'clavier' : 'manette'} ${i + 1} : ${waiting ? 'en attente' : label}">${label}</button></td>`;
      }).join('')).join('')}</tr>`).join('');
    const missing = ['left', 'right', 'jump', 'dash'].filter(a => !controls().kb[a].some(Boolean)).map(a => ACTIONS.find(x => x[0] === a)[1]);
    document.querySelector('#cr-controls-warn').textContent = missing.length ? `⚠ Sans touche clavier : ${missing.join(', ')}` : '';
  }
  function assign(a, dev, slot, code) {
    const map = controls()[dev];
    if (code) {
      for (const [b] of ACTIONS) for (let i = 0; i < 2; i++) {
        if ((b !== a || i !== slot) && map[b][i] === code) {
          map[b][i] = null;
          if (b !== a) say(`« ${dev === 'kb' ? keyLabel(code) : padLabel(code)} » retiré de « ${ACTIONS.find(x => x[0] === b)[1]} ».`);
        }
      }
    }
    map[a][slot] = code;
    persist(); capture = null; releaseAll(); renderBinds(); renderHints();
  }
  function startCapture(btn) {
    capture = { a: btn.dataset.a, dev: btn.dataset.dev, slot: +btn.dataset.slot };
    const gp = getPad();
    captureBaseline = gp ? { b: gp.buttons.map(b => b.pressed || b.value > .5), a: gp.axes.map(v => Math.abs(v) > .6) } : null;
    renderBinds();
    bindBody.querySelector('.is-waiting')?.focus();
    if (capture.dev === 'pad' && !gp) say('Aucune manette détectée : appuie sur un bouton de ta manette pour la connecter.');
  }
  function capturePad(gp) {
    if (!captureBaseline) { captureBaseline = { b: gp.buttons.map(b => b.pressed || b.value > .5), a: gp.axes.map(v => Math.abs(v) > .6) }; return; }
    for (let i = 0; i < gp.buttons.length; i++) {
      const on = gp.buttons[i].pressed || gp.buttons[i].value > .5;
      if (on && !captureBaseline.b[i]) return assign(capture.a, 'pad', capture.slot, `b${i}`);
      if (!on) captureBaseline.b[i] = false;
    }
    for (let i = 0; i < gp.axes.length; i++) {
      const v = gp.axes[i];
      if (Math.abs(v) > .6 && !captureBaseline.a[i]) return assign(capture.a, 'pad', capture.slot, `a${i}${v > 0 ? '+' : '-'}`);
      if (Math.abs(v) < .3) captureBaseline.a[i] = false;
    }
  }
  function openControls() {
    controlsOpen = true; releaseAll(); capture = null;
    modal.hidden = false; renderBinds();
    document.querySelector('#cr-controls-done').focus();
  }
  function closeControls() {
    controlsOpen = false; capture = null; modal.hidden = true; releaseAll();
    document.querySelector('#cr-controls-open').focus();
  }
  // capture clavier : écouté avant tout le reste
  window.addEventListener('keydown', e => {
    if (!controlsOpen) return;
    if (!capture) { if (e.key === 'Escape') { e.preventDefault(); closeControls(); } return; }
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.key === 'Escape') { capture = null; renderBinds(); return; }
    if (e.key === 'Backspace' || e.key === 'Delete') return assign(capture.a, capture.dev, capture.slot, null);
    if (capture.dev !== 'kb') return;
    if (e.key === 'Tab' || e.key === 'Dead' || e.key === 'Unidentified') { say('Cette touche ne peut pas être utilisée.'); return; }
    assign(capture.a, 'kb', capture.slot, normKey(e));
  }, true);
  if (modal) {
    bindBody.addEventListener('click', e => { const b = e.target.closest('.cr-bind'); if (b) startCapture(b); });
    modal.addEventListener('pointerdown', e => { if (e.target === modal) closeControls(); });
    document.querySelector('#cr-controls-open').addEventListener('click', openControls);
    document.querySelector('#cr-controls-close').addEventListener('click', closeControls);
    document.querySelector('#cr-controls-done').addEventListener('click', closeControls);
    document.querySelector('#cr-controls-default').addEventListener('click', () => {
      save.controls = cloneControls(); persist(); capture = null; releaseAll(); renderBinds(); renderHints(); say('Commandes par défaut rétablies.');
    });
  }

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
        if (want[k] && !touch[k]) pressAction(k); else if (!want[k] && touch[k]) releaseAction(k);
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
  let crouch = 0, crouchWanted = false; // écrasement quand on appuie sur bas au sol

  // ---------- Pièce secrète + dialogue ----------
  const dlg = { open: false, typing: false, shown: 0, seen: false };
  const dlgEl = document.querySelector('#cr-dialog'), dlgText = document.querySelector('#cr-dialog-text');
  if (dlgEl) dlgEl.querySelector('.cr-dialog-name').textContent = SECRET_NAME;
  function openDialog() {
    dlg.open = true; dlg.typing = true; dlg.shown = 0; dlg.seen = true;
    dlgText.textContent = ''; dlgEl.hidden = false; dlgEl.classList.add('is-typing');
    beep(660, 880, .08, 'triangle', .05);
  }
  // cadeau du PNJ : le skin « chemise » (pas pendant un replay)
  function unlockShirt() {
    if (replay || save.unlocked.includes('itaku')) return;
    save.unlocked.push('itaku'); save.skin = 'itaku'; persist(); renderSkins();
    setTimeout(() => { if (state === 'play') showBanner("Skin débloqué : chemise d'iTaKu !"); }, 600);
    [1047, 1319, 1568, 2093].forEach((f, i) => beep(f, f, .1, 'square', .04, .5 + i * .08));
  }
  function closeDialog() { dlg.open = false; dlg.typing = false; if (dlgEl) { dlgEl.hidden = true; dlgEl.classList.remove('is-typing'); } }
  function updateDialog() {
    if (!room.secret) return;
    const near = Math.abs(p.x + P.w / 2 - room.npc.x) < 44;
    if (near && !dlg.open) openDialog();
    else if (!near && dlg.open) closeDialog();
    if (dlg.open && dlg.typing) {
      const before = Math.floor(dlg.shown);
      dlg.shown = Math.min(SECRET_MESSAGE.length, dlg.shown + 38 * DT);
      const now = Math.floor(dlg.shown);
      if (now !== before) {
        dlgText.textContent = SECRET_MESSAGE.slice(0, now);
        const ch = SECRET_MESSAGE[now - 1];
        if (ch && ch !== ' ' && now % 2 === 0) beep(520 + (now % 5) * 40, 520 + (now % 5) * 40, .03, 'square', .018);
      }
      if (now >= SECRET_MESSAGE.length) { dlg.typing = false; dlgEl.classList.remove('is-typing'); unlockShirt(); }
    }
  }
  // le run (chrono, morts, écrans, splits) vit dans le moteur partagé ; ces variables en sont le reflet
  let run = null, recording = [], lastRun = null;
  // replay (« Regarder ») et fantôme : on rejoue des entrées enregistrées dans le moteur partagé
  let ghostSrc = null;    // { inputs, name, skin, local? } : source choisie
  let ghost = null;       // { masks, i, run, name, skin } : fantôme de la partie en cours
  const replayEl = document.querySelector('#cr-replay');
  const doneKicker = ui.done.querySelector('.cr-kicker');
  const doneKickerText = doneKicker ? doneKicker.lastChild.textContent : '';
  function sync() {
    room = run.room; rs = run.rs; p = run.p; roomIndex = run.roomIndex;
    time = run.time; deaths = run.deaths; deathTimer = run.deathTimer; splits = run.splits;
  }
  function onRoomChange() {
    bgCache = renderStatic(room); roomTime = 0; trail = [];
    ui.room.textContent = room.secret ? '???' : room.name;
  }
  function enterSecret() { onRoomChange(); showBanner('???'); sfx.crystal(); }
  function exitSecret() { closeDialog(); onRoomChange(); }

  function reset(keepReplay = false) {
    if (!keepReplay) replay = null;
    crouch = 0; crouchWanted = false;
    if (typeof closeDialog === 'function') closeDialog();
    if (typeof dlg === 'object') dlg.seen = false;
    state = 'title'; particles = []; shake = 0; squash = 0;
    ref = save.pb ? { total: save.pb.total, splits: save.pb.splits.slice() } : null;
    jumpPressed = dashPressed = false;
    run = E.createRun(); recording = []; sync(); onRoomChange();
    ghost = null;
    if (ghostSrc && !replay) { try { ghost = { masks: E.decodeInputs(ghostSrc.inputs), i: 0, run: E.createRun(), name: ghostSrc.name, skin: ghostSrc.skin }; } catch { ghost = null; } }
    ui.done.classList.remove('is-replay');
    if (doneKicker) doneKicker.lastChild.textContent = doneKickerText;
    renderReplayBar();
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

  function recordSplit(level) {   // le temps du split est déjà posé par le run : ici on gère les golds
    if (replay) return;
    const segT = splits[level] - (level ? splits[level - 1] : 0);
    if (save.golds[level] == null || segT < save.golds[level]) { save.golds[level] = segT; ui.splits[level].dataset.gold = '1'; }
    persist();
  }

  function finish() {
    if (replay) return finishReplay();
    recordSplit(2);
    lastRun = { inputs: E.encodeInputs(recording), totalMs: Math.round(splits[2] * 1000), deaths, skin: save.skin, version: E.VERSION };
    document.dispatchEvent(new CustomEvent('chouette:run', { detail: lastRun }));
    state = 'done'; sfx.finish(); rumble(400, .5, .5);
    const total = splits[2], prev = save.pb && save.pb.total, isPB = !save.pb || total < save.pb.total;
    if (isPB) { save.pb = { total, splits: splits.slice() }; save.pbRun = { inputs: lastRun.inputs, version: E.VERSION, skin: save.skin }; }
    persist();
    ui.doneTime.textContent = fmt(total);
    ui.doneMsg.textContent = (isPB
      ? (prev ? `Nouveau PB ! ${fmtDelta(total - prev)} sur l'ancien record.` : 'Premier run terminé : ton PB est posé !')
      : `${fmtDelta(total - save.pb.total)} sur ton PB (${fmt(save.pb.total)}).`) + ` · ${deaths} mort${deaths > 1 ? 's' : ''}`;
    ui.unlock.hidden = true;
    const fresh = SECRET_SKINS.filter(k => total < SKIN_TIMES[k]() && !save.unlocked.includes(k));
    if (fresh.length) {
      fresh.forEach(k => save.unlocked.push(k));
      const best = fresh[fresh.length - 1];   // on équipe le plus prestigieux
      save.skin = best; persist(); renderSkins();
      ui.unlock.querySelector('img').src = SKINS[best].normal.src;
      const names = fresh.map(k => SKINS[k].name);
      ui.unlock.querySelector('b').textContent = names.length > 1 ? names.slice(0, -1).join(', ') + ' et ' + names[names.length - 1] : names[0];
      ui.unlock.querySelector('.cr-unlock-end').textContent = fresh.length > 1 ? ` ! ${SKINS[best].the} est équipée.` : ' ! Elle est équipée.';
      ui.unlock.classList.toggle('is-gold', best === 'gold');
      ui.unlock.hidden = false;
      setTimeout(() => beep(1568, 2093, .25, 'triangle', .07), 700);
      if (best === 'gold') setTimeout(() => [1319, 1568, 2093, 2637].forEach((f, i) => beep(f, f, .12, 'square', .04, i * .08)), 1000);
    }
    ui.done.classList.toggle('is-pb', isPB);
    ui.done.hidden = false;
    burst(p.x + 5, p.y + 6, ['#D47A6A', '#D7E5FA', '#D9A35F', '#F2C14E'], 50, 220);
    renderSplits();
    renderGhostUI();
  }

  function finishReplay() {
    state = 'done'; sfx.finish();
    ui.doneTime.textContent = fmt(splits[2]);
    ui.doneMsg.textContent = `Run de ${replay.name} · ${deaths} mort${deaths > 1 ? 's' : ''}` + (save.pb ? ` · ${fmtDelta(splits[2] - save.pb.total)} sur ton PB` : '');
    if (doneKicker) doneKicker.lastChild.textContent = ' FIN DU REPLAY';
    ui.unlock.hidden = true;
    const sub = document.querySelector('#cr-submit'); if (sub) sub.hidden = true;
    ui.done.classList.remove('is-pb'); ui.done.classList.add('is-replay');
    ui.done.hidden = false;
    burst(p.x + 5, p.y + 6, ['#D47A6A', '#D7E5FA', '#D9A35F', '#F2C14E'], 50, 220);
    renderSplits(); renderReplayBar();
  }

  // ---------- Regarder un run ----------
  function watch(data) {
    let masks;
    try { masks = E.decodeInputs(data.inputs); } catch { return false; }
    if (controlsOpen) closeControls();
    replay = { masks, i: 0, name: String(data.name || '?').slice(0, 40), skin: SKINS[data.skin] ? data.skin : 'default', speed: replay ? replay.speed : 1, paused: false };
    reset(true);
    state = 'play'; ui.title.hidden = true;
    showBanner(`Replay · ${replay.name}`);
    renderSplits(); renderReplayBar();
    return true;
  }
  function stopReplay() { if (replay) { reset(); canvas.focus(); } }
  function renderReplayBar() {
    if (!replayEl) return;
    replayEl.hidden = !replay;
    document.body.classList.toggle('cr-watching', !!replay);
    if (!replay) return;
    replayEl.querySelector('.cr-replay-name').textContent = replay.name;
    const pp = replayEl.querySelector('[data-rp="pause"]');
    pp.textContent = replay.paused ? '▶' : '❚❚'; pp.setAttribute('aria-label', replay.paused ? 'Lecture' : 'Pause');
    replayEl.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('is-on', +b.dataset.speed === replay.speed));
    replayEl.querySelector('[data-rp="step"]').disabled = !replay.paused || state !== 'play';
  }
  if (replayEl) replayEl.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !replay) return;
    const act = b.dataset.rp;
    if (b.dataset.speed) replay.speed = +b.dataset.speed;
    else if (act === 'pause') { if (state === 'done') { watch({ inputs: E.encodeInputs(replay.masks), name: replay.name, skin: replay.skin }); return; } replay.paused = !replay.paused; }
    else if (act === 'step') { if (replay.paused && state === 'play') { update(); } }
    else if (act === 'restart') { watch({ inputs: E.encodeInputs(replay.masks), name: replay.name, skin: replay.skin }); return; }
    else if (act === 'quit') { stopReplay(); return; }
    renderReplayBar();
  });

  // ---------- Fantôme ----------
  const ghostEl = document.querySelector('#cr-ghost');
  function localGhost() { return save.pbRun && save.pbRun.version === E.VERSION ? { inputs: save.pbRun.inputs, name: save.name, skin: save.pbRun.skin, local: true } : null; }
  function setGhost(src) {
    ghostSrc = src;
    if (state === 'title' && !replay) reset();   // prend effet tout de suite si le run n'a pas commencé
    renderGhostUI();
  }
  function renderGhostUI() {
    if (!ghostEl) return;
    const lg = localGhost();
    const btns = ghostEl.querySelectorAll('[data-ghost]');
    btns.forEach(b => {
      const k = b.dataset.ghost;
      if (k === 'pb') b.disabled = !lg;
      b.classList.toggle('is-on', k === 'none' ? !ghostSrc : k === 'pb' ? !!(ghostSrc && ghostSrc.local) : !!(ghostSrc && !ghostSrc.local));
    });
    const other = ghostEl.querySelector('[data-ghost="other"]');
    other.hidden = !(ghostSrc && !ghostSrc.local);
    if (ghostSrc && !ghostSrc.local) other.querySelector('span').textContent = ghostSrc.name;
    const hint = ghostEl.querySelector('.cr-ghost-hint');
    hint.textContent = ghostSrc ? (state === 'play' ? 'Le fantôme apparaîtra au prochain run (R).' : `Tu cours contre ${ghostSrc.local ? 'ton record' : ghostSrc.name}.`)
      : lg ? '' : 'Finis un run pour courir contre ton record, ou choisis un fantôme dans le classement 👻';
  }
  if (ghostEl) ghostEl.addEventListener('click', e => {
    const b = e.target.closest('[data-ghost]'); if (!b || b.disabled) return;
    const k = b.dataset.ghost;
    if (k === 'none') setGhost(null); else if (k === 'pb') setGhost(localGhost());
    canvas.focus();
  });
  function stepGhost() {
    if (!ghost) return;
    // le fantôme suit le même chrono que toi (il « saute » sa visite de la pièce secrète, chrono à l'arrêt)
    let guard = 0;
    while (!ghost.run.done && ghost.i < ghost.masks.length && ghost.run.time < run.time - 1e-9 && guard++ < 20000)
      ghost.run.tick(E.unpackInput(ghost.masks[ghost.i++]));
  }
  function drawGhost() {
    if (!ghost || replay) return;
    const g = ghost.run, gp = g.p;
    if (g.room !== room || g.deathTimer > 0) return;
    const sk = SKINS[ghost.skin] || SKINS.default, sprite = gp.dashes > 0 ? sk.normal : sk.nodash;
    const cx = Math.round(gp.x + P.w / 2), by = Math.round(gp.y + P.h);
    ctx.save(); ctx.globalAlpha = .38; ctx.translate(cx, by);
    if (gp.facing < 0) ctx.scale(-1, 1);
    if (ready(sprite)) ctx.drawImage(sprite, -9, -17, 17, 17);
    ctx.restore();
    ctx.save(); ctx.globalAlpha = .6; ctx.font = 'bold 8px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#0B1018'; ctx.fillText(ghost.name.slice(0, 16), cx + 1, by - 20);
    ctx.fillStyle = '#D7E5FA'; ctx.fillText(ghost.name.slice(0, 16), cx, by - 21); ctx.restore();
  }

  // ---------- Simulation ----------
  function update() {
    particles.forEach(q => { q.x += q.vx * DT; q.y += q.vy * DT; q.vy += q.g * DT; q.life -= DT; });
    particles = particles.filter(q => q.life > 0);
    shake = Math.max(0, shake - DT); squash *= .82;
    if (state !== 'play') { jumpPressed = dashPressed = false; return; }

    let input;
    if (replay) {
      if (replay.i >= replay.masks.length) { replay.paused = true; renderReplayBar(); return; }
      input = E.unpackInput(replay.masks[replay.i++]);
      gatherInput();                                 // on vide les appuis du joueur pendant le replay
    } else {
      input = gatherInput();
      recording.push(E.packInput(input));           // pour la vérification du run côté serveur
    }
    jumpPressed = dashPressed = false;
    const alive = run.deathTimer <= 0;
    if (alive) {
      // squish : bas maintenu au sol (purement visuel, la hitbox ne change pas)
      const wantCrouch = input.down && p.onGround && p.dashTimer <= 0;
      if (wantCrouch && !crouchWanted) burst(p.x + P.w / 2, p.y + P.h, ['#D7E5FA', '#8FB3E8'], 4, 40, 0);
      crouchWanted = wantCrouch;
      crouch += ((wantCrouch ? 1 : 0) - crouch) * .35;
    }
    const wasDashing = p.dashTimer > 0;
    const evs = run.tick(input);
    sync();
    stepGhost();
    if (!room.secret) roomTime += DT;
    updateDialog();
    if (!alive) { if (evs.includes('respawn')) trail = []; return; }

    if (p.dashTimer > 0 || wasDashing || Math.abs(p.vx) > P.maxRun + 40) trail.push({ x: p.x, y: p.y, f: p.facing, life: .22 });
    trail.forEach(t => (t.life -= DT)); trail = trail.filter(t => t.life > 0);
    if (p.wallSlide && Math.random() < .3) particles.push({ x: p.x + (p.wallSlide > 0 ? P.w : 0), y: p.y + P.h - 2, vx: 0, vy: -20, life: .25, c: '#D7E5FA', g: 0 });

    for (const ev of evs) {
      if (sfx[ev]) sfx[ev]();
      if (ev === 'super' || ev === 'hyper') { squash = -.3; shake = ev === 'hyper' ? .12 : .06; burst(p.x + P.w / 2, p.y + P.h, ev === 'hyper' ? ['#D47A6A', '#F2C14E', '#F2F4F7'] : ['#D47A6A', '#F2F4F7'], ev === 'hyper' ? 16 : 10, 140, 0); }
      if (ev === 'jump' || ev === 'walljump') { squash = -.25; burst(p.x + P.w / 2, p.y + P.h, ['#D7E5FA'], 5, 50, 0); }
      if (ev === 'land') { squash = .25; burst(p.x + P.w / 2, p.y + P.h, ['#D7E5FA', '#8FB3E8'], 6, 60, 0); }
      if (ev === 'dash') { if (!replay) rumble(70, .15, .35); shake = .08; burst(p.x + P.w / 2, p.y + P.h / 2, ['#D47A6A', '#F2F4F7'], 8, 90, 0); }
      if (ev === 'crystal' || ev === 'spring') burst(p.x + P.w / 2, p.y + P.h / 2, ['#D47A6A', '#D7E5FA', '#F2C14E'], 12, 120, 0);
      if (ev === 'die') {
        if (!replay) rumble(220, .7, .5); shake = .25;
        burst(p.x + P.w / 2, p.y + P.h / 2, ['#D9A35F', '#FBF7F0', '#B7743F', '#D47A6A'], 22, 170, 0);
        renderSplits();
      }
      if (ev === 'enter-secret') enterSecret();
      if (ev === 'leave-secret') exitSecret();
      if (ev === 'split') { recordSplit(run.lastSplit); sfx.split(); }
      if (ev === 'room') {
        const prevLevel = ROOMS[roomIndex - 1] ? ROOMS[roomIndex - 1].level : room.level;
        onRoomChange();
        showBanner(room.level !== prevLevel ? `${LEVELS[room.level]} · ${room.name}` : room.name);
        renderSplits();
      }
      if (ev === 'done') finish();
    }
  }

  // ---------- Rendu ----------
  function px(c, x, y, w, h, color) { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), w, h); }

  function renderStatic(rm) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); const pal = PAL[rm.level];
    const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, pal.sky[0]); grad.addColorStop(1, pal.sky[1]);
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    if (rm.secret) drawInterior(g);
    // étoiles fixes (graine = index de l'écran)
    let seed = ROOMS.indexOf(rm) * 999 + 7;
    if (!rm.secret) { const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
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
    }
    const solid = (x, y) => x < 0 || (y >= 0 && y < ROWS && x < COLS && (rm.grid[y][x] === '#' || rm.grid[y][x] === 'f'));
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const ch = rm.grid[y][x], X = x * T, Y = y * T;
      if (ch === '#' || ch === 'f') {
        px(g, X, Y, T, T, pal.body);
        if (ch === 'f') { const c = '#3F6553'; px(g, X + 7, Y + 2, 1, 3, c); px(g, X + 8, Y + 5, 1, 3, c); px(g, X + 7, Y + 8, 1, 2, c); px(g, X + 9, Y + 10, 1, 3, c); px(g, X + 10, Y + 6, 2, 1, c); } // petit indice : une fissure
        if (rm.secret) { px(g, X, Y + 7, T, 1, pal.mid); px(g, X + ((y % 2) ? 5 : 12), Y, 1, 7, pal.mid); px(g, X + ((y % 2) ? 12 : 5), Y + 8, 1, 8, pal.mid); }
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

  // décor de la pièce secrète (fond)
  function drawInterior(g) {
    // mur en planches
    for (let x = 0; x < W; x += 12) { px(g, x, 0, 12, H, (x / 12) % 2 ? '#3A2A21' : '#40302A'); px(g, x, 0, 1, H, '#2A1E18'); }
    for (let x = 6; x < W; x += 24) for (let y = 90; y < 220; y += 46) px(g, x, y, 1, 1, '#22180F');
    // fenêtre sur la nuit étoilée
    px(g, 290, 100, 56, 44, '#120C0A'); px(g, 293, 103, 50, 38, '#13233A');
    px(g, 293, 103, 50, 12, '#1A3050'); px(g, 317, 103, 2, 38, '#120C0A'); px(g, 293, 121, 50, 2, '#120C0A');
    [[300,108],[310,112],[330,107],[337,117],[325,130],[302,133]].forEach(([x, y]) => px(g, x, y, 1, 1, '#D7E5FA'));
    for (let dy = -4; dy <= 4; dy++) { const w = Math.round(Math.sqrt(16 - dy * dy)); px(g, 334 - w, 129 + dy, w * 2, 1, '#D7E5FA'); }
    px(g, 288, 144, 60, 3, '#6B4C37');
    // étagère avec livres
    px(g, 110, 112, 70, 4, '#6B4C37'); px(g, 110, 116, 70, 1, '#2A1E18');
    [['#B02F42', 8], ['#365683', 6], ['#D9A35F', 7], ['#6FA88F', 5], ['#8FB3E8', 8], ['#D47A6A', 6]].forEach(([c, h], i) => px(g, 114 + i * 7, 112 - h - 6, 5, h + 6, c));
    px(g, 162, 100, 10, 12, '#D7E5FA'); px(g, 164, 102, 6, 8, '#8FB3E8'); // petite photo encadrée
    // tapis
    px(g, 120, 220, 150, 4, '#7A2A2A'); px(g, 124, 221, 142, 2, '#B02F42');
    for (let x = 126; x < 266; x += 8) px(g, x, 221, 3, 2, '#D9A35F');
    // table + bougie (la flamme est animée)
    px(g, 330, 196, 46, 4, '#8A6244'); px(g, 330, 200, 46, 2, '#5A3E2C'); px(g, 334, 202, 3, 22, '#5A3E2C'); px(g, 369, 202, 3, 22, '#5A3E2C');
    px(g, 350, 182, 5, 14, '#F2E6C8'); px(g, 350, 182, 5, 1, '#FFF8E6');
  }

  // petit chat noir qui dort dans son panier (zzz)
  function drawCat(t) {
    const X = 88, FLOOR = 224;
    const breath = (t % 2.6) < 1.3 ? 0 : 1;           // respiration lente
    // coussin + bord arrière du panier
    px(ctx, X + 2, FLOOR - 15, 26, 3, '#7A5230'); px(ctx, X + 4, FLOOR - 14, 22, 2, '#8E2A3A');
    // corps en boule (dépasse bien du panier)
    const top = FLOOR - 25 + breath;
    px(ctx, X + 8, top, 13, 2, '#17151D');
    px(ctx, X + 5, top + 2, 19, 11 - breath, '#17151D');
    px(ctx, X + 4, top + 5, 21, 8 - breath, '#17151D');
    px(ctx, X + 9, top + 1, 8, 1, '#34303F'); px(ctx, X + 6, top + 3, 3, 1, '#34303F'); // reflets sur le dos
    // tête posée à droite, oreilles, yeux fermés
    const hx = X + 18, hy = top + 2;
    px(ctx, hx, hy, 9, 7, '#17151D');
    px(ctx, hx, hy - 3, 2, 3, '#17151D'); px(ctx, hx + 7, hy - 3, 2, 3, '#17151D');
    px(ctx, hx + 1, hy - 2, 1, 2, '#6A4558'); px(ctx, hx + 7, hy - 2, 1, 2, '#6A4558');
    px(ctx, hx + 1, hy + 3, 3, 1, '#6A6782'); px(ctx, hx + 5, hy + 3, 3, 1, '#6A6782');
    px(ctx, hx + 4, hy + 5, 1, 1, '#C98A98');                 // petit nez
    // queue enroulée devant
    px(ctx, X + 3, top + 10 - breath, 15, 2, '#17151D'); px(ctx, X + 2, top + 8 - breath, 2, 3, '#17151D'); px(ctx, X + 3, top + 10 - breath, 3, 1, '#34303F');
    // panier en osier (devant)
    px(ctx, X, FLOOR - 11, 30, 11, '#5A3A22');
    px(ctx, X + 1, FLOOR - 10, 28, 9, '#A9773F');
    for (let yy = 0; yy < 9; yy += 3) for (let xx = (yy / 3) % 2 ? 2 : 0; xx < 28; xx += 4) px(ctx, X + 1 + xx, FLOOR - 10 + yy, 2, 2, '#8A5E30');
    px(ctx, X, FLOOR - 12, 30, 2, '#C99A62'); px(ctx, X + 1, FLOOR - 12, 28, 1, '#E0B87C');
    // zzz qui montent et s'effacent
    for (let i = 0; i < 3; i++) {
      const u = ((t + i * .85) % 2.55) / 2.55;
      if (u > .9) continue;
      const zx = Math.round(hx + 10 + u * 10 + Math.sin(u * 6 + i) * 2), zy = Math.round(hy - 4 - u * 26);
      const s = u < .3 ? 4 : u < .6 ? 5 : 6;
      ctx.globalAlpha = Math.min(1, (1 - u) * 1.4);
      px(ctx, zx, zy, s, 1, '#D7E5FA'); px(ctx, zx, zy + s - 1, s, 1, '#D7E5FA');
      for (let k = 1; k < s - 1; k++) px(ctx, zx + s - 1 - k, zy + k, 1, 1, '#D7E5FA');
      ctx.globalAlpha = 1;
    }
  }

  function drawSecretDynamic(t) {
    // lueur + flamme de la bougie
    const fl = Math.sin(t * 13) + Math.sin(t * 7.3);
    ctx.fillStyle = `rgba(242,193,78,${.06 + fl * .01})`; ctx.beginPath(); ctx.arc(352, 178, 40 + fl * 2, 0, Math.PI * 2); ctx.fill();
    px(ctx, 351, 177 + (fl > 0 ? 0 : 1), 3, 5, '#F2C14E'); px(ctx, 352, 175 + (fl > .8 ? 0 : 1), 1, 3, '#FFF2C0'); px(ctx, 351, 181, 3, 1, '#D47A6A');
    drawCat(t);
    // le PNJ : cligne des yeux, parle pendant que le texte s'écrit, se tourne vers la chouette
    const n = room.npc;
    let frame = 0;
    if (dlg.typing) frame = Math.floor(t * 8) % 2 ? 2 : 0;
    else if ((t % 3.2) < .14) frame = 1;
    const face = p.x + P.w / 2 < n.x ? -1 : 1;
    ctx.save(); ctx.translate(Math.round(n.x), n.y - 30);
    if (face < 0) ctx.scale(-1, 1);
    if (ready(npcImg)) ctx.drawImage(npcImg, frame * 20, 0, 20, 30, -10, 0, 20, 30);
    ctx.restore();
    // bulle « ! » tant qu'on ne lui a pas parlé
    if (!dlg.seen) {
      const by = n.y - 44 + Math.round(Math.sin(t * 4) * 2);
      px(ctx, n.x - 4, by - 1, 9, 11, '#120C0A'); px(ctx, n.x - 3, by, 7, 9, '#F2F4F7');
      px(ctx, n.x - 1, by + 1, 2, 4, '#D47A6A'); px(ctx, n.x - 1, by + 6, 2, 2, '#D47A6A');
    }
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
    if (skinOf() === SKINS.gold && p.dashes > 0 && Math.random() < .12) particles.push({ x: p.x + Math.random() * P.w, y: p.y + Math.random() * P.h, vx: 0, vy: -18, life: .45, c: Math.random() < .5 ? '#FFF1A6' : '#F2C14E', g: 0 });
    for (const tr of trail) {
      ctx.globalAlpha = tr.life / .22 * .5;
      if (ready(skinOf().nodash)) ctx.drawImage(skinOf().nodash, Math.round(tr.x + P.w / 2 - 8.5), Math.round(tr.y + P.h - 17));
    }
    ctx.globalAlpha = 1;
    const sprite = p.dashes > 0 ? skinOf().normal : skinOf().nodash;
    const sw = Math.round(17 * (1 + squash) * (1 + .24 * crouch)), sh = Math.round(17 * (1 - squash) * (1 - .32 * crouch));
    const cx = Math.round(p.x + P.w / 2), by = Math.round(p.y + P.h);
    ctx.save(); ctx.translate(cx, by);
    if (p.facing < 0) ctx.scale(-1, 1);
    if (ready(sprite)) ctx.drawImage(sprite, -Math.round(sw / 2), -sh, sw, sh);
    else { ctx.fillStyle = '#D9A35F'; ctx.fillRect(-Math.round(sw / 2), -sh, sw, sh); } // secours si l'image manque
    ctx.restore();
  }

  function render(now) {
    const t = now / 1000;
    ctx.save();
    if (shake > 0) ctx.translate(Math.round((Math.random() - .5) * 5), Math.round((Math.random() - .5) * 5));
    ctx.drawImage(bgCache, 0, 0);
    if (room.secret) drawSecretDynamic(t);
    drawDynamic(t);
    drawGhost();
    drawOwl();
    particles.forEach(q => px(ctx, q.x, q.y, 2, 2, q.c));
    if (deathTimer > .3) { ctx.fillStyle = 'rgba(242,244,247,.12)'; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }

  function updateTimer() {
    // Affichage fluide : on ajoute le temps écoulé depuis la dernière étape de calcul (≤ 1/60 s).
    // Sans ça, sur un écran 120/144 Hz le chrono répète la même valeur plusieurs images puis saute.
    const running = state === 'play' && !room.secret && !controlsOpen && !(replay && replay.paused);
    const shown = state === 'done' ? splits[2] : time + (running ? Math.min(acc, DT) : 0);
    ui.timer.textContent = fmt(shown);
    ui.timer.classList.toggle('is-paused', state === 'play' && !!room.secret);
    ui.timer.classList.toggle('is-done', state === 'done');
    if (ref && running) {
      const lvl = room.level;
      if (lvl < 3 && splits[lvl] == null) {   // pas d'écart « en direct » dans la pièce secrète
        const el = ui.splits[lvl].querySelector('.cr-split-delta'), d = shown - ref.splits[lvl];
        if (d > 0) { el.textContent = fmtDelta(d); el.className = 'cr-split-delta behind live'; }
        else if (el.classList.contains('live')) { el.textContent = ''; el.className = 'cr-split-delta'; }
      }
    }
  }

  // ---------- Boucle à pas fixe (60 Hz) ----------
  let last = performance.now(), acc = 0;
  function loop(now) {
    requestAnimationFrame(loop); // on planifie l'image suivante d'abord : une erreur ne peut plus figer le jeu
    const frame = Math.min(.1, (now - last) / 1000); last = now;
    if (document.hidden) return;
    try {
      pollPad();
      if (controlsOpen) acc = 0; // jeu en pause pendant le réglage des commandes
      acc += controlsOpen ? 0 : frame * (replay ? (replay.paused ? 0 : replay.speed) : 1);
      while (acc >= DT) { update(); acc -= DT; }
    } catch (err) { acc = 0; console.error('[Chouette Run] mise à jour', err); }
    try { render(now); updateTimer(); } catch (err) { console.error('[Chouette Run] affichage', err); try { ctx.restore(); } catch {} }
  }
  document.addEventListener('visibilitychange', () => { last = performance.now(); acc = 0; });

  // accès en lecture pour les tests automatiques
  window.__chouette = {
    get: () => ({ state, room: roomIndex, secret: !!room.secret, x: p.x, y: p.y, time, deaths, splits: splits.slice(), dashes: p.dashes, dialog: dlg.open, typing: dlg.typing }),
    // rejoue une liste d'entrées image par image (tests)
    feed(frames) { this.queue = frames.slice(); },
    lastRun: () => lastRun,
    replay: () => replay && { i: replay.i, n: replay.masks.length, paused: replay.paused, speed: replay.speed },
    ghost: () => ghost && { x: ghost.run.p.x, y: ghost.run.p.y, room: ghost.run.roomIndex, time: ghost.run.time, done: ghost.run.done },
  };
  // utilisé par le classement (board.js)
  window.ChouetteGame = {
    watch(data) { const ok = watch(data); if (ok) canvas.closest('.cr-frame').scrollIntoView({ behavior: 'smooth', block: 'center' }); return ok; },
    setGhost(data) { setGhost(data ? { inputs: data.inputs, name: String(data.name || '?').slice(0, 40), skin: SKINS[data.skin] ? data.skin : 'default' } : null); canvas.closest('.cr-frame').scrollIntoView({ behavior: 'smooth', block: 'center' }); },
  };
  const origUpdate = update;
  update = function () {
    const q = window.__chouette.queue;
    if (q && q.length && state === 'play' && run.deathTimer <= 0) {
      const f = q.shift();
      held.left = f.left; held.right = f.right; held.up = f.up; held.down = f.down; held.jump = f.jump;
      jumpPressed = f.jumpPressed; dashPressed = f.dashPressed;
      if (!q.length) Object.keys(held).forEach(k => (held[k] = false));
    }
    origUpdate();
  };

  reset();
  renderGhostUI();
  renderHints();
  requestAnimationFrame(loop);
})();
