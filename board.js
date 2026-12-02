/* =========================================================
   Chouette Run : connexion Twitch, envoi des runs, classement
   (Supabase ; le temps officiel est recalculé par le serveur)
   ========================================================= */
(() => {
  const E = window.ChouetteEngine;
  const cfg = window.CHOUETTE_SUPABASE || {};
  const $ = s => document.querySelector(s);
  const el = { list: $('#cr-board-list'), me: $('#cr-board-me'), auth: $('#cr-auth'), status: $('#cr-board-status'), submit: $('#cr-submit') };
  if (!el.list || !E) return;

  const PENDING_KEY = 'chouette-pending-run';
  const SKIN_ICON = { default: 'ressources/jeu/owl-17.png', blue: 'ressources/jeu/owl-17-blue.png', gold: 'ressources/jeu/owl-17-gold.png', itaku: 'ressources/jeu/owl-17-itaku.png' };
  const fmtMs = ms => { const t = ms / 1000, m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`; };
  const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const safeImg = url => (typeof url === 'string' && /^https:\/\//.test(url) ? url : null);
  const setStatus = t => { el.status.textContent = t || ''; };
  const pending = {
    get() { try { return JSON.parse(sessionStorage.getItem(PENDING_KEY)); } catch { return null; } },
    set(r) { try { sessionStorage.setItem(PENDING_KEY, JSON.stringify(r)); } catch {} },
    clear() { try { sessionStorage.removeItem(PENDING_KEY); } catch {} },
  };

  // ---------- Pas encore configuré / bibliothèque indisponible ----------
  if (!cfg.url || !cfg.anonKey || !window.supabase?.createClient) {
    document.body.classList.add('board-off');
    setStatus(!cfg.url || !cfg.anonKey ? 'Le classement en ligne arrive bientôt !' : 'Classement momentanément indisponible.');
    return;
  }

  const sb = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, detectSessionInUrl: true } });
  let session = null, lastRun = null, sending = false;

  // ---------- Connexion Twitch ----------
  function renderAuth() {
    el.auth.replaceChildren();
    if (session) {
      const meta = session.user.user_metadata || {};
      const who = node('span', 'cr-auth-who');
      const av = safeImg(meta.avatar_url || meta.picture);
      if (av) { const i = node('img'); i.src = av; i.alt = ''; i.width = 22; i.height = 22; who.append(i); }
      who.append(node('b', null, meta.nickname || meta.full_name || meta.name || 'Connecté'));
      const out = node('button', 'cr-auth-btn ghost', 'Se déconnecter'); out.type = 'button';
      out.addEventListener('click', async () => { await sb.auth.signOut(); });
      el.auth.append(who, out);
    } else {
      const btn = node('button', 'cr-auth-btn twitch', 'Se connecter avec Twitch'); btn.type = 'button';
      btn.addEventListener('click', login);
      el.auth.append(btn);
    }
  }
  async function login() {
    if (lastRun) pending.set(lastRun);      // la page va être rechargée par Twitch : on garde le run en attente
    const redirectTo = location.origin + location.pathname;
    const { error } = await sb.auth.signInWithOAuth({ provider: 'twitch', options: { redirectTo } });
    if (error) setStatus('Connexion impossible : ' + error.message);
  }

  // ---------- Envoi d'un run ----------
  function showSubmit(text, kind = '', withLogin = false) {
    if (!el.submit) return;
    el.submit.replaceChildren(node('span', null, text));
    el.submit.className = 'cr-submit ' + kind;
    if (withLogin) { const b = node('button', 'cr-auth-btn twitch small', 'Se connecter avec Twitch'); b.type = 'button'; b.addEventListener('click', login); el.submit.append(b); }
    el.submit.hidden = false;
  }
  async function submit(runData, fromPending = false) {
    if (sending) return;
    sending = true;
    showSubmit('Vérification du run par le serveur…', 'is-wait');
    try {
      const { data, error } = await sb.functions.invoke('submit-run', { body: { inputs: runData.inputs, version: runData.version, skin: runData.skin } });
      if (error) {
        let msg = 'Envoi impossible.';
        try { msg = (await error.context.json()).error || msg; } catch {}
        showSubmit(msg, 'is-error');
        if (fromPending) setStatus(msg);
      } else {
        pending.clear();
        const txt = `✓ Run vérifié : ${fmtMs(data.totalMs)}` + (data.rank ? ` · ${data.newBest ? 'nouveau record, ' : ''}#${data.rank} au classement` : '');
        showSubmit(txt, 'is-ok');
        await loadBoard();
        if (fromPending) setStatus(txt);   // après le rechargement du classement, pour qu'il reste affiché
      }
    } catch (e) {
      showSubmit('Envoi impossible : vérifie ta connexion.', 'is-error');
    } finally { sending = false; }
  }
  document.addEventListener('chouette:run', e => {
    lastRun = e.detail;
    if (session) submit(lastRun);
    else showSubmit('Connecte-toi pour faire vérifier ce temps et entrer au classement.', '', true);
  });

  // ---------- Classement ----------
  async function loadBoard() {
    const cols = 'rang, id, user_id, twitch_name, twitch_avatar, total_ms, deaths, skin, created_at';
    const { data, error } = await sb.from('leaderboard').select(cols).eq('game_version', E.VERSION).order('total_ms', { ascending: true }).order('created_at', { ascending: true }).limit(10);
    if (error) { setStatus('Classement indisponible pour le moment.'); return; }
    el.list.replaceChildren();
    if (!data.length) el.list.append(node('li', 'cr-board-empty', 'Aucun temps pour l’instant : sois le premier !'));
    data.forEach(r => el.list.append(row(r, session && r.user_id === session.user.id)));
    el.me.textContent = '';
    if (session && !data.some(r => r.user_id === session.user.id)) {
      const { data: me } = await sb.from('leaderboard').select(cols).eq('game_version', E.VERSION).eq('user_id', session.user.id).maybeSingle();
      if (me) el.me.textContent = `Ta place : #${me.rang} · ${fmtMs(me.total_ms)}`;
    }
    setStatus('');
  }
  function row(r, mine) {
    const li = node('li', 'cr-board-row' + (mine ? ' is-me' : '') + (r.rang <= 3 ? ' top' + r.rang : ''));
    li.append(node('span', 'cr-board-rank', '#' + r.rang));
    const who = node('span', 'cr-board-who');
    const av = safeImg(r.twitch_avatar);
    if (av) { const i = node('img', 'cr-board-avatar'); i.src = av; i.alt = ''; i.loading = 'lazy'; who.append(i); }
    who.append(node('span', 'cr-board-name', r.twitch_name));
    const sk = node('img', 'cr-board-skin'); sk.src = SKIN_ICON[r.skin] || SKIN_ICON.default; sk.alt = ''; sk.width = 17; sk.height = 17; who.append(sk);
    li.append(who);
    li.append(node('span', 'cr-board-deaths', `${r.deaths} ☠`));
    li.append(node('span', 'cr-board-time', fmtMs(r.total_ms)));
    const acts = node('span', 'cr-board-acts');
    const watchBtn = node('button', 'cr-board-act', '▶'); watchBtn.type = 'button';
    watchBtn.title = `Regarder le run de ${r.twitch_name}`; watchBtn.setAttribute('aria-label', watchBtn.title);
    const ghostBtn = node('button', 'cr-board-act', '👻'); ghostBtn.type = 'button';
    ghostBtn.title = `Courir contre le fantôme de ${r.twitch_name}`; ghostBtn.setAttribute('aria-label', ghostBtn.title);
    watchBtn.addEventListener('click', () => useRun(r, 'watch', watchBtn));
    ghostBtn.addEventListener('click', () => useRun(r, 'ghost', ghostBtn));
    acts.append(watchBtn, ghostBtn);
    li.append(acts);
    return li;
  }

  // ---------- Replays et fantômes : on récupère les touches du run ----------
  const inputsCache = new Map();
  async function useRun(r, mode, btn) {
    const game = window.ChouetteGame;
    if (!game || r.id == null) return;
    btn.disabled = true;
    try {
      let inputs = inputsCache.get(r.id);
      if (!inputs) {
        const { data, error } = await sb.from('runs').select('inputs').eq('id', r.id).maybeSingle();
        if (error || !data) { setStatus('Impossible de charger ce run.'); return; }
        inputs = data.inputs; inputsCache.set(r.id, inputs);
      }
      const payload = { inputs, name: r.twitch_name, skin: r.skin };
      if (mode === 'watch') { if (!game.watch(payload)) setStatus('Ce run ne peut pas être rejoué.'); }
      else game.setGhost(payload);
    } finally { btn.disabled = false; }
  }

  // ---------- Démarrage ----------
  sb.auth.onAuthStateChange((_evt, s) => {
    session = s; renderAuth(); loadBoard();
    const p = pending.get();
    if (session && p) submit(p, true);
  });
  sb.auth.getSession().then(({ data }) => { session = data.session; renderAuth(); loadBoard(); });
})();
