// @ts-nocheck
// ⚠️ FICHIER GÉNÉRÉ par supabase/build.mjs — ne pas modifier à la main.
// ---------------------------------------------------------
// Fonction Supabase « submit-run » : vérifie et enregistre un run
// ---------------------------------------------------------
import { createClient } from 'npm:@supabase/supabase-js@2';

// ===== Moteur du jeu (copie exacte de engine.js) =====
/* =========================================================
   CHOUETTE RUN — moteur de plateforme (sans DOM)
   Physique façon Celeste : saut variable, coyote time,
   glissade + saut mural, dash 8 directions.
   Utilisé par game.js (rendu) et par le solveur de test.
   ========================================================= */
(function (root) {
  const T = 16, COLS = 30, ROWS = 17, W = COLS * T, H = ROWS * T;
  const DT = 1 / 60;
  const P = {
    w: 10, h: 13,
    maxRun: 180, runAccel: 2000, airAccel: 1300, overAccel: 500,
    gravity: 1800, halfGravThreshold: 80, maxFall: 320, wallSlideMax: 100,
    jumpSpeed: -210, jumpHBoost: 40, varJumpTime: .2, coyote: .1, buffer: .1,
    wallJumpH: 240, wallJumpForce: .14, wallCheck: 3,
    dashSpeed: 480, dashTime: .15, dashEnd: 240, dashRefillDelay: .1,
    // super (dash horizontal + saut au sol) / hyper (dash diagonal bas + saut au sol)
    superH: 340, hyperMult: 1.25, hyperJumpMult: .5, superWindow: .1, airOverAccel: 260,
    springSpeed: -330, springTime: .2,
    crumbleDelay: .45, crumbleRespawn: 2.2, crystalRespawn: 2.5,
  };

  // ---------- Écrans ----------
  function build(name, level, sky, fn) {
    const g = Array.from({ length: ROWS }, () => Array(COLS).fill('.'));
    const r = {
      fill(ch, x0, y0, x1, y1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = ch; },
      set(ch, x, y) { g[y][x] = ch; },
    };
    fn(r);
    const room = { name, level, sky, grid: g.map(row => row.join('')), spawn: null, crystals: [], crumbles: [], springs: [], spikes: [], flag: null };
    g.forEach((row, y) => row.forEach((ch, x) => {
      if (ch === 'P') { room.spawn = { x: x * T + (T - P.w) / 2, y: (y + 1) * T - P.h }; g[y][x] = '.'; }
      else if (ch === 'o') room.crystals.push({ x, y });
      else if (ch === 'c') room.crumbles.push({ x, y });
      else if (ch === 'S') room.springs.push({ x, y });
      else if (ch === 'F') room.flag = { x, y };
      else if ('^v<>'.includes(ch)) room.spikes.push({ x, y, ch });
    }));
    room.grid = g.map(row => row.join(''));
    return room;
  }

  const ROOMS = [
    // ===== NIVEAU 1 · FORÊT =====
    build('1·1', 0, false, r => {
      r.fill('#', 0, 0, 29, 0); r.fill('#', 0, 0, 0, 16); r.fill('#', 29, 0, 29, 7);
      r.fill('#', 0, 14, 8, 16); r.fill('#', 12, 14, 17, 16); r.fill('#', 22, 12, 29, 16);
      r.fill('#', 15, 12, 15, 13);
      r.set('^', 6, 13);
      r.fill('f', 0, 12, 0, 13); // 🤫 faux mur : on peut le traverser
      r.set('P', 2, 13);
    }),
    build('1·2', 0, false, r => {
      r.fill('#', 0, 0, 29, 0); r.fill('#', 0, 0, 0, 16); r.fill('#', 29, 4, 29, 16);
      r.fill('#', 0, 14, 12, 16);
      r.fill('#', 8, 4, 8, 12);
      r.fill('#', 13, 4, 14, 16); r.fill('#', 13, 4, 16, 4);
      r.fill('#', 21, 5, 23, 5); r.fill('#', 26, 4, 29, 4);
      r.fill('#', 15, 15, 29, 16); r.fill('^', 15, 14, 28, 14);
      r.set('P', 2, 13);
    }),
    build('1·3', 0, false, r => {
      r.fill('#', 0, 0, 29, 0); r.fill('#', 0, 0, 0, 16); r.fill('#', 29, 0, 29, 6);
      r.fill('#', 0, 12, 7, 16); r.fill('#', 17, 12, 20, 16); r.fill('#', 27, 10, 29, 16);
      r.set('o', 23, 7);
      r.set('P', 2, 11);
    }),
    build('1·4', 0, false, r => { // Ronces : sauts muraux entre les troncs épineux
      r.fill('#', 0, 0, 29, 0); r.fill('#', 0, 0, 0, 16); r.fill('#', 29, 0, 29, 2); r.fill('#', 29, 6, 29, 16);
      r.fill('#', 0, 14, 29, 16); r.fill('^', 6, 13, 26, 13);
      r.fill('#', 9, 4, 10, 12); r.fill('>', 11, 8, 11, 10);
      r.fill('#', 15, 2, 16, 10); r.fill('<', 14, 2, 14, 4);
      r.fill('#', 21, 5, 22, 12); r.fill('>', 23, 9, 23, 11);
      r.fill('#', 26, 6, 29, 6);
      r.set('P', 2, 13);
    }),
    build('1·5', 0, false, r => { // Tunnel : plafond d'épines, il faut un hyper
      r.fill('#', 0, 0, 29, 7); r.fill('#', 0, 0, 0, 16); r.fill('#', 29, 12, 29, 16);
      r.fill('v', 5, 8, 22, 8);
      r.fill('#', 0, 12, 6, 16); r.fill('#', 19, 12, 29, 16);
      r.set('P', 2, 11);
    }),
    // ===== NIVEAU 2 · VIEUX CLOCHER =====
    build('2·1', 1, false, r => {
      r.fill('#', 0, 0, 29, 0); r.fill('#', 0, 0, 0, 16); r.fill('#', 29, 0, 29, 5);
      r.fill('#', 0, 16, 29, 16); r.fill('^', 4, 15, 24, 15);
      r.fill('#', 0, 12, 3, 16);
      r.fill('c', 6, 12, 7, 12); r.fill('c', 11, 12, 12, 12); r.fill('c', 16, 11, 17, 11); r.fill('c', 21, 10, 22, 10);
      r.fill('#', 25, 9, 29, 16);
      r.set('P', 1, 11);
    }),
    build('2·2', 1, false, r => {
      r.fill('#', 0, 0, 20, 0); r.fill('#', 27, 0, 29, 0); r.fill('#', 0, 0, 0, 16); r.fill('#', 29, 0, 29, 16);
      r.fill('#', 0, 16, 29, 16); r.fill('^', 7, 15, 28, 15);
      r.fill('#', 1, 14, 6, 15);
      r.fill('#', 10, 11, 14, 11); r.fill('#', 18, 8, 22, 8); r.fill('#', 12, 5, 15, 5); r.fill('#', 20, 3, 26, 3);
      r.set('o', 17, 3);
      r.set('P', 2, 13);
    }),
    build('2·3', 1, false, r => {
      r.fill('#', 0, 0, 29, 16); r.fill('.', 1, 5, 28, 11); r.fill('.', 29, 6, 29, 10);
      r.fill('^', 6, 11, 25, 11); r.fill('v', 6, 5, 25, 5);
      r.set('o', 11, 8); r.set('o', 16, 8); r.set('o', 21, 8);
      r.set('P', 2, 11);
    }),
    build('2·4', 1, false, r => { // Descente : on dévale le clocher jusqu'à la porte en bas à droite
      r.fill('#', 0, 0, 29, 0); r.fill('v', 6, 1, 20, 1); r.fill('#', 0, 0, 0, 16); r.fill('#', 29, 0, 29, 12);
      r.fill('#', 0, 16, 29, 16); r.fill('^', 1, 15, 23, 15);
      r.fill('#', 1, 3, 4, 3);
      r.fill('c', 7, 6, 8, 6);
      r.fill('#', 12, 8, 14, 8); r.set('^', 13, 7);
      r.fill('c', 17, 10, 18, 10);
      r.fill('#', 21, 12, 22, 12);
      r.fill('#', 24, 15, 29, 16);
      r.set('P', 2, 2);
    }),
    build('2·5', 1, false, r => { // Beffroi : montée entre deux murs piégés, sortie par le haut
      r.fill('#', 0, 0, 29, 16); r.fill('.', 8, 1, 21, 15); r.fill('.', 13, 0, 16, 0);
      r.fill('^', 13, 15, 21, 15);
      r.fill('#', 9, 12, 12, 12); r.fill('#', 17, 9, 20, 9); r.fill('#', 10, 6, 13, 6);
      r.fill('>', 8, 7, 8, 10); r.fill('<', 21, 3, 21, 7);
      r.set('o', 17, 4);
      r.set('P', 9, 15);
    }),
    // ===== NIVEAU 3 · CIEL ÉTOILÉ =====
    build('3·1', 2, true, r => {
      r.fill('#', 0, 12, 4, 12);
      r.fill('#', 7, 13, 9, 13); r.set('S', 8, 12);
      r.fill('#', 13, 6, 17, 6);
      r.fill('#', 22, 9, 25, 9);
      r.fill('#', 27, 7, 29, 7);
      r.set('P', 2, 11);
    }),
    build('3·2', 2, true, r => {
      r.fill('#', 0, 14, 9, 14);
      r.fill('#', 5, 3, 6, 12); r.fill('#', 10, 3, 11, 16);
      r.fill('#', 15, 6, 18, 6);
      r.set('o', 21, 4);
      r.fill('#', 24, 5, 29, 5);
      r.set('P', 2, 13);
    }),
    build('3·3', 2, true, r => { // Vent stellaire : tunnel de nuages, enchaîner les hypers
      r.fill('#', 0, 7, 29, 7); r.fill('v', 4, 8, 25, 8);
      r.fill('#', 0, 12, 6, 12); r.fill('#', 15, 12, 16, 12); r.fill('#', 25, 12, 29, 12);
      r.set('P', 2, 11);
    }),
    build('3·4', 2, true, r => { // Nuages fragiles : ressorts et nuages qui se dissipent
      r.fill('#', 0, 10, 3, 10);
      r.fill('c', 6, 11, 7, 11);
      r.fill('#', 10, 13, 11, 13); r.set('S', 10, 12);
      r.fill('c', 15, 5, 16, 5);
      r.fill('#', 20, 9, 22, 9); r.set('S', 21, 8);
      r.fill('#', 25, 3, 29, 3);
      r.set('P', 1, 9);
    }),
    build('3·5', 2, true, r => {
      r.fill('#', 0, 13, 3, 13);
      r.set('o', 8, 10); r.set('o', 14, 8);
      r.fill('#', 9, 15, 15, 15); r.fill('^', 9, 14, 15, 14);
      r.fill('#', 18, 13, 20, 13); r.set('S', 19, 12);
      r.fill('#', 23, 4, 27, 4); r.set('F', 25, 3);
      r.set('P', 1, 12);
    }),
  ];
  const byName = n => ROOMS.find(r => r.name === n);
  byName('2·2').exitTop = true; byName('2·5').exitTop = true; // sorties par le haut du clocher
  byName('3·5').closedRight = true; // écran final : on ne sort qu'en touchant le drapeau
  // dans le ciel, pas de murs : la sortie est une « porte » au-dessus du dernier nuage
  byName('3·1').exitRows = [3, 6]; byName('3·2').exitRows = [1, 4]; byName('3·3').exitRows = [8, 11]; byName('3·4').exitRows = [0, 2];
  byName('1·1').secretRows = [12, 13];
  // pièce secrète (hors parcours) : on y entre par le faux mur du 1·1, on ressort par la droite
  const SECRET = build('???', 3, false, r => {
    r.fill('#', 0, 0, 29, 16);
    r.fill('.', 5, 5, 24, 13);
    r.fill('.', 25, 12, 29, 13);
    r.set('P', 27, 13);
  });
  SECRET.secret = true;
  SECRET.npc = { x: 11 * T + 8, y: 14 * T };
  const LEVELS = ['Forêt', 'Vieux clocher', 'Ciel étoilé'];
  const SPLIT_AFTER = [0, 1, 2].map(l => ROOMS.map(r => r.level).lastIndexOf(l)); // dernier écran de chaque niveau

  // ---------- État d'un écran (cristaux, plateformes fragiles) ----------
  function roomState(room) {
    return {
      crystals: room.crystals.map(c => ({ ...c, timer: 0 })),
      crumbles: room.crumbles.map(c => ({ ...c, state: 'idle', timer: 0 })),
    };
  }

  function newPlayer(room) {
    return {
      x: room.spawn.x, y: room.spawn.y, vx: 0, vy: 0, rx: 0, ry: 0,
      onGround: true, dashes: 1, dashTimer: 0, dashDir: { x: 0, y: 0 },
      varJumpTimer: 0, varJumpSpeed: 0, coyote: 0, jumpBuffer: 0, launch: 0, superWindow: 0,
      forceTimer: 0, forceDir: 0, facing: 1, wallSlide: 0,
      dead: false, exited: false, finished: false, events: [],
    };
  }

  // ---------- Collisions ----------
  function crumbleAt(rs, tx, ty) { return rs.crumbles.find(c => c.x === tx && c.y === ty); }
  function solidTile(room, rs, tx, ty) {
    if (tx < 0) return !(room.secretRows && ty >= room.secretRows[0] && ty <= room.secretRows[1]);
    if (tx >= COLS) { if (room.closedRight) return true; if (room.exitRows) return ty < room.exitRows[0] || ty > room.exitRows[1]; return false; }
    if (ty < 0 || ty >= ROWS) return false;
    const ch = room.grid[ty][tx];
    if (ch === '#') return true;
    if (ch === 'c') { const c = crumbleAt(rs, tx, ty); return !c || c.state !== 'gone'; }
    return false;
  }
  function collides(room, rs, x, y, w, h) {
    const x0 = Math.floor(x / T), x1 = Math.floor((x + w - 1) / T);
    const y0 = Math.floor(y / T), y1 = Math.floor((y + h - 1) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (solidTile(room, rs, tx, ty)) return true;
    return false;
  }
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  function spikeBox(s) {
    const x = s.x * T, y = s.y * T;
    if (s.ch === '^') return { x: x + 2, y: y + 9, w: 12, h: 7 };
    if (s.ch === 'v') return { x: x + 2, y, w: 12, h: 7 };
    if (s.ch === '>') return { x, y: y + 2, w: 7, h: 12 };
    return { x: x + 9, y: y + 2, w: 7, h: 12 };
  }

  const approach = (v, t, d) => v < t ? Math.min(v + d, t) : Math.max(v - d, t);

  function superJump(p) {
    const hyper = p.dashDir.y > 0;
    const sx = Math.sign(p.dashDir.x);
    p.vx = sx * P.superH * (hyper ? P.hyperMult : 1);
    p.vy = P.jumpSpeed * (hyper ? P.hyperJumpMult : 1);
    p.varJumpSpeed = p.vy; p.varJumpTimer = P.varJumpTime;
    p.dashTimer = 0; p.superWindow = 0; p.jumpBuffer = 0; p.coyote = 0; p.facing = sx;
    p.events.push(hyper ? 'hyper' : 'super');
  }

  // ---------- Un pas de simulation (1/60 s) ----------
  // input : { left, right, up, down, jump, jumpPressed, dashPressed }
  function step(room, rs, p, input) {
    p.events.length = 0;
    if (p.dead || p.exited || p.finished) return;
    const box = () => ({ x: p.x, y: p.y, w: P.w, h: P.h });
    let dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir) p.facing = dir;

    // timers d'écran
    for (const c of rs.crystals) if (c.timer > 0) c.timer -= DT;
    for (const c of rs.crumbles) {
      if (c.state === 'shaking') { c.timer -= DT; if (c.timer <= 0) { c.state = 'gone'; c.timer = P.crumbleRespawn; } }
      else if (c.state === 'gone') { c.timer -= DT; if (c.timer <= 0 && !overlap(box(), { x: c.x * T, y: c.y * T, w: T, h: T })) c.state = 'idle'; }
    }

    // timers joueur
    if (p.onGround) { p.coyote = P.coyote; if (p.dashTimer <= P.dashTime - P.dashRefillDelay && p.dashes < 1) { p.dashes = 1; p.events.push('refill'); } }
    if (p.superWindow > 0) p.superWindow -= DT;
    else p.coyote -= DT;
    p.jumpBuffer = input.jumpPressed ? P.buffer : p.jumpBuffer - DT;

    // dash
    if (input.dashPressed && p.dashes > 0) {
      let dx = dir, dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
      if (!dx && !dy) dx = p.facing;
      const n = Math.hypot(dx, dy);
      p.dashDir = { x: dx / n, y: dy / n };
      p.dashes--; p.dashTimer = P.dashTime; p.varJumpTimer = 0; p.launch = 0; p.forceTimer = 0; p.superWindow = 0;
      p.events.push('dash');
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= DT;
      p.vx = p.dashDir.x * P.dashSpeed; p.vy = p.dashDir.y * P.dashSpeed;
      if (p.dashTimer <= 0) { p.vx = p.dashDir.x * P.dashEnd; p.vy = p.dashDir.y * P.dashEnd; p.superWindow = P.superWindow; }
      // saut pendant un dash au sol : super / hyper
      if (p.jumpBuffer > 0 && p.coyote > 0 && p.dashDir.x && p.dashDir.y >= 0) superJump(p);
    } else {
      if (p.forceTimer > 0) { p.forceTimer -= DT; dir = p.forceDir; }
      // horizontal
      const target = dir * P.maxRun;
      let accel = p.onGround ? P.runAccel : P.airAccel;
      if (Math.abs(p.vx) > P.maxRun && Math.sign(p.vx) === dir) accel = p.onGround ? P.overAccel : P.airOverAccel;
      p.vx = approach(p.vx, target, accel * DT);
      // vertical
      const wallDirPush = dir && !p.onGround && p.vy > 0 && collides(room, rs, p.x + dir, p.y, P.w, P.h) ? dir : 0;
      p.wallSlide = wallDirPush;
      const maxFall = wallDirPush ? P.wallSlideMax : P.maxFall;
      let grav = P.gravity;
      if (input.jump && Math.abs(p.vy) < P.halfGravThreshold) grav *= .5;
      if (p.vy > maxFall) p.vy = approach(p.vy, maxFall, grav * DT); else p.vy = Math.min(p.vy + grav * DT, maxFall);
      if (p.launch > 0) { p.launch -= DT; p.vy = Math.min(p.vy, P.springSpeed); }
      else if (p.varJumpTimer > 0) {
        if (input.jump) { p.vy = Math.min(p.vy, p.varJumpSpeed); p.varJumpTimer -= DT; } else p.varJumpTimer = 0;
      }
      // sauts
      if (p.jumpBuffer > 0) {
        if (p.coyote > 0 && p.superWindow > 0 && p.dashDir.x && p.dashDir.y >= 0) {
          superJump(p); p.onGround = false;
        } else if (p.coyote > 0) {
          p.vy = P.jumpSpeed; p.varJumpSpeed = P.jumpSpeed; p.varJumpTimer = P.varJumpTime;
          p.vx += dir * P.jumpHBoost; p.coyote = 0; p.jumpBuffer = 0; p.onGround = false; p.events.push('jump');
        } else {
          let wd = 0;
          if (collides(room, rs, p.x + P.wallCheck, p.y, P.w, P.h)) wd = 1;
          else if (collides(room, rs, p.x - P.wallCheck, p.y, P.w, P.h)) wd = -1;
          if (wd) {
            p.vx = -wd * P.wallJumpH; p.vy = P.jumpSpeed; p.varJumpSpeed = P.jumpSpeed; p.varJumpTimer = P.varJumpTime;
            p.forceTimer = P.wallJumpForce; p.forceDir = -wd; p.facing = -wd; p.jumpBuffer = 0; p.events.push('walljump');
          }
        }
      }
    }

    // déplacement pixel par pixel
    p.rx += p.vx * DT; let mx = Math.round(p.rx); p.rx -= mx;
    const sx = Math.sign(mx);
    while (mx) {
      if (collides(room, rs, p.x + sx, p.y, P.w, P.h)) { p.vx = 0; p.rx = 0; if (p.dashTimer > 0 && !p.dashDir.y) p.dashTimer = 0; break; }
      p.x += sx; mx -= sx;
    }
    p.ry += p.vy * DT; let my = Math.round(p.ry); p.ry -= my;
    const sy = Math.sign(my);
    const wasGround = p.onGround;
    while (my) {
      if (collides(room, rs, p.x, p.y + sy, P.w, P.h)) {
        if (sy > 0 && p.vy > 60 && !wasGround) p.events.push('land');
        p.vy = 0; p.ry = 0; if (sy < 0) p.varJumpTimer = 0;
        // un dash purement vertical s'arrête au contact ; un dash diagonal vers le bas glisse au sol (pour l'hyper)
        if (p.dashTimer > 0 && p.dashDir.y && !(p.dashDir.x && sy > 0)) p.dashTimer = 0;
        break;
      }
      p.y += sy; my -= sy;
    }
    p.onGround = p.vy >= 0 && collides(room, rs, p.x, p.y + 1, P.w, P.h);

    // plateformes fragiles touchées
    if (p.onGround) {
      const ty = Math.floor((p.y + P.h) / T);
      for (let tx = Math.floor(p.x / T); tx <= Math.floor((p.x + P.w - 1) / T); tx++) {
        const c = crumbleAt(rs, tx, ty);
        if (c && c.state === 'idle') { c.state = 'shaking'; c.timer = P.crumbleDelay; p.events.push('crumble'); }
      }
    }

    const b = box();
    // ressorts
    for (const s of room.springs) {
      if (p.vy >= 0 && overlap(b, { x: s.x * T + 2, y: s.y * T + 8, w: 12, h: 8 })) {
        p.vy = P.springSpeed; p.launch = P.springTime; p.dashTimer = 0; p.varJumpTimer = 0; p.onGround = false;
        p.dashes = 1; p.events.push('spring');
      }
    }
    // cristaux
    for (const c of rs.crystals) {
      if (c.timer <= 0 && p.dashes < 1 && overlap(b, { x: c.x * T + 2, y: c.y * T + 2, w: 12, h: 12 })) {
        p.dashes = 1; c.timer = P.crystalRespawn; p.events.push('crystal');
      }
    }
    // pics et chute
    for (const s of room.spikes) if (overlap(b, spikeBox(s))) { p.dead = true; p.events.push('die'); return; }
    if (p.y > H + 8) { p.dead = true; p.events.push('die'); return; }
    // drapeau, sorties
    if (room.secretRows && p.x + P.w / 2 < 0) { p.secret = true; p.events.push('secret'); return; }
    if (room.flag && overlap(b, { x: room.flag.x * T, y: room.flag.y * T, w: T, h: T })) { p.finished = true; p.events.push('finish'); return; }
    if ((!room.closedRight && p.x + P.w / 2 > W) || (room.exitTop && p.y + P.h < 0)) { p.exited = true; p.events.push('exit'); }
  }

  // ---------- Un run complet (partagé par le jeu et par le serveur qui vérifie les temps) ----------
  // ⚠️ Toute modification du moteur ou des écrans change les runs : augmenter VERSION
  // et redéployer la fonction Supabase « submit-run » avec ce même fichier.
  const VERSION = '2026.12.2';
  const DEATH_DELAY = .42;
  function createRun() {
    const run = { roomIndex: 0, room: ROOMS[0], time: 0, deaths: 0, deathTimer: 0, splits: [], done: false, frames: 0, lastSplit: -1, secretVisited: false };
    run.rs = roomState(run.room); run.p = newPlayer(run.room);
    const load = i => { run.roomIndex = i; run.room = ROOMS[i]; run.rs = roomState(run.room); run.p = newPlayer(run.room); };
    run.tick = input => {
      const out = [];
      if (run.done) return out;
      run.frames++;
      if (!run.room.secret) run.time += DT;            // chrono en pause dans la pièce secrète
      if (run.deathTimer > 0) {
        run.deathTimer -= DT;
        if (run.deathTimer <= 0) { run.rs = roomState(run.room); run.p = newPlayer(run.room); out.push('respawn'); }
        return out;
      }
      step(run.room, run.rs, run.p, input);
      for (const ev of run.p.events) {
        out.push(ev);
        if (ev === 'die') { run.deaths++; run.deathTimer = DEATH_DELAY; }
        else if (ev === 'secret') { run.secretVisited = true; run.room = SECRET; run.rs = roomState(SECRET); run.p = newPlayer(SECRET); run.p.facing = -1; out.push('enter-secret'); break; }
        else if (ev === 'exit' && run.room.secret) { load(0); run.p.x = 3; run.p.facing = 1; out.push('leave-secret'); break; }
        else if (ev === 'exit') {
          if (SPLIT_AFTER.includes(run.roomIndex)) { run.lastSplit = run.room.level; run.splits[run.room.level] = run.time; out.push('split'); }
          load(run.roomIndex + 1); out.push('room'); break;
        }
        else if (ev === 'finish') { run.lastSplit = 2; run.splits[2] = run.time; run.done = true; out.push('done'); break; }
      }
      return out;
    };
    return run;
  }

  // ---------- Encodage compact des entrées (1 octet d'état par image, compressé en plages) ----------
  const BITS = ['left', 'right', 'up', 'down', 'jump', 'jumpPressed', 'dashPressed'];
  const packInput = i => BITS.reduce((m, k, b) => m | (i[k] ? 1 << b : 0), 0);
  const unpackInput = m => Object.fromEntries(BITS.map((k, b) => [k, !!(m & (1 << b))]));
  // plages « état × répétitions » → texte : états en base 36 sur 2 caractères, répétitions en base 36 séparées par « . »
  function encodeInputs(masks) {
    const parts = [];
    for (let i = 0; i < masks.length;) {
      let j = i; while (j < masks.length && masks[j] === masks[i] && j - i < 46655) j++;
      parts.push(masks[i].toString(36).padStart(2, '0') + (j - i).toString(36));
      i = j;
    }
    return parts.join('.');
  }
  function decodeInputs(text, maxFrames = 216000) {
    const masks = [];
    if (typeof text !== 'string' || !/^[0-9a-z.]*$/.test(text)) throw new Error('format');
    for (const part of text.split('.')) {
      if (!part) continue;
      if (part.length < 3) throw new Error('format');
      const m = parseInt(part.slice(0, 2), 36), n = parseInt(part.slice(2), 36);
      if (!(m >= 0 && m < 128) || !(n > 0)) throw new Error('format');
      if (masks.length + n > maxFrames) throw new Error('trop long');
      for (let k = 0; k < n; k++) masks.push(m);
    }
    return masks;
  }
  // rejoue un run et renvoie le résultat officiel (ou une erreur)
  function verifyRun(text) {
    const masks = decodeInputs(text);
    const run = createRun();
    let i = 0;
    for (; i < masks.length && !run.done; i++) run.tick(unpackInput(masks[i]));
    if (!run.done) return { ok: false, reason: "le run n'atteint pas le drapeau" };
    if (i !== masks.length) return { ok: false, reason: 'entrées après la fin du run' };
    return { ok: true, totalMs: Math.round(run.time * 1000), splitsMs: run.splits.map(t => Math.round(t * 1000)), deaths: run.deaths, frames: run.frames, secret: run.secretVisited };
  }

  root.ChouetteEngine = { VERSION, createRun, packInput, unpackInput, encodeInputs, decodeInputs, verifyRun, DEATH_DELAY,
    T, COLS, ROWS, W, H, DT, P, ROOMS, SECRET, LEVELS, SPLIT_AFTER, roomState, newPlayer, step, collides, spikeBox };
})(typeof window !== 'undefined' ? window : globalThis);

// ===== Fin du moteur =====

const E = (globalThis as any).ChouetteEngine;

// Sites autorisés à appeler la fonction
const ALLOWED_ORIGINS = ['https://itakutwitch.live', 'https://www.itakutwitch.live', 'http://localhost:8000', 'http://127.0.0.1:8000'];
const COOLDOWN_MS = 10_000;           // 1 envoi toutes les 10 s par joueur
const SKIN_MAX_MS: Record<string, number> = { default: Infinity, blue: 60_000, gold: 30_000, itaku: Infinity };

// Clés fournies automatiquement par Supabase : nouvelles clés (publishable / secret)
// en priorité, anciennes clés (anon / service_role) en secours.
function envKey(listName: string, legacyName: string): string {
  try {
    const keys = JSON.parse(Deno.env.get(listName) ?? '{}');
    if (keys && typeof keys.default === 'string' && keys.default) return keys.default;
  } catch { /* pas de nouvelles clés */ }
  return Deno.env.get(legacyName) ?? '';
}

function corsHeaders(origin: string) {
  return {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}

Deno.serve(async (req: Request) => {
  const headers = corsHeaders(req.headers.get('origin') ?? '');
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return reply(405, { error: 'Méthode non autorisée.' });

  const url = Deno.env.get('SUPABASE_URL')!;
  // 1) qui envoie ? (jeton de connexion Twitch obligatoire)
  const userClient = createClient(url, envKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: { user }, error: userError } = await userClient.auth.getUser();
  if (userError || !user) return reply(401, { error: 'Connecte-toi avec Twitch pour envoyer un temps.' });
  const isTwitch = user.app_metadata?.provider === 'twitch' || (user.identities ?? []).some((i: any) => i.provider === 'twitch');
  if (!isTwitch) return reply(403, { error: 'Un compte Twitch est nécessaire.' });

  // 2) le run envoyé
  let body: any;
  try { body = await req.json(); } catch { return reply(400, { error: 'Requête invalide.' }); }
  if (body?.version !== E.VERSION) return reply(409, { error: 'Le jeu a été mis à jour : recharge la page puis refais un run.', expected: E.VERSION });
  if (typeof body.inputs !== 'string' || body.inputs.length > 200_000) return reply(400, { error: 'Run invalide.' });

  // 3) on REJOUE le run avec le moteur du jeu : le temps officiel vient d'ici, pas du navigateur
  let result: any;
  try { result = E.verifyRun(body.inputs); } catch { return reply(400, { error: 'Run illisible.' }); }
  if (!result.ok) return reply(422, { error: `Run refusé : ${result.reason}.` });

  const admin = createClient(url, envKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

  // 4) anti-spam
  const { data: last } = await admin.from('runs').select('created_at').eq('user_id', user.id)
    .order('created_at', { ascending: false }).limit(1);
  if (last?.[0] && Date.now() - new Date(last[0].created_at).getTime() < COOLDOWN_MS)
    return reply(429, { error: 'Doucement ! Attends quelques secondes avant de renvoyer un run.' });

  // 5) skin : seulement s'il est réellement mérité (meilleur temps vérifié de ce joueur)
  const { data: bestRow } = await admin.from('runs').select('total_ms').eq('user_id', user.id).eq('game_version', E.VERSION)
    .order('total_ms', { ascending: true }).limit(1);
  const best = Math.min(result.totalMs, bestRow?.[0]?.total_ms ?? Infinity);
  const wanted = typeof body.skin === 'string' && body.skin in SKIN_MAX_MS ? body.skin : 'default';
  // (la chemise d'iTaKu, offerte dans la pièce secrète, reste disponible une fois débloquée : pas de condition de temps)
  const skin = best < SKIN_MAX_MS[wanted] || wanted === 'default' ? wanted : 'default';

  // 6) enregistrement
  const meta = user.user_metadata ?? {};
  const name = String(meta.nickname || meta.full_name || meta.name || meta.slug || 'Anonyme').slice(0, 40);
  const { error: insertError } = await admin.from('runs').insert({
    user_id: user.id, twitch_name: name, twitch_avatar: meta.avatar_url ?? meta.picture ?? null,
    total_ms: result.totalMs, splits_ms: result.splitsMs, deaths: result.deaths, skin,
    game_version: E.VERSION, inputs: body.inputs, secret_visited: !!result.secret,
  });
  if (insertError) return reply(500, { error: "Le temps n'a pas pu être enregistré." });

  const { data: me } = await admin.from('leaderboard').select('rang, total_ms')
    .eq('game_version', E.VERSION).eq('user_id', user.id).maybeSingle();
  return reply(200, { ok: true, totalMs: result.totalMs, splitsMs: result.splitsMs, deaths: result.deaths, rank: me?.rang ?? null, best: me?.total_ms ?? result.totalMs, newBest: (me?.total_ms ?? result.totalMs) === result.totalMs });
});
