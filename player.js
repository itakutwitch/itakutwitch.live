/* =========================================================
   Lecteur cassette — iTaKuTwitch
   ---------------------------------------------------------
   PLAYLIST : ajoute tes morceaux ici (fichiers .mp3 dans
   ressources/musique/). N'utilise que de la musique que tu as
   le droit de diffuser sur un site.
   ========================================================= */
const PLAYLIST = [
  { title: 'Gleam Melody', artist: 'Glixel', src: 'ressources/musique/glixel-gleam-melody.mp3' },
  { title: 'Silver Silvery', artist: 'Glixel', src: 'ressources/musique/glixel-silver-silvery.mp3' },
];

(() => {
  if (!PLAYLIST.length) return;
  const KEY = 'itaku-player';
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} },
  };

  // ---------- Cassette en pixel art (grille 32 × 20) ----------
  const px = (x, y, w, h, c, cls = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"${cls ? ` class="${cls}"` : ''}/>`;
  function reel(cx, cy) {
    const ring = '#8FB3E8', light = '#D7E5FA';
    return [
      px(cx - 1, cy - 2, 3, 1, ring), px(cx - 1, cy + 2, 3, 1, ring),
      px(cx - 2, cy - 1, 1, 3, ring), px(cx + 2, cy - 1, 1, 3, ring),
      px(cx, cy, 1, 1, '#D47A6A'),
      // frame A : +
      `<g class="cp-fa">${px(cx, cy - 1, 1, 1, light)}${px(cx, cy + 1, 1, 1, light)}${px(cx - 1, cy, 1, 1, light)}${px(cx + 1, cy, 1, 1, light)}</g>`,
      // frame B : ×
      `<g class="cp-fb">${px(cx - 1, cy - 1, 1, 1, light)}${px(cx + 1, cy - 1, 1, 1, light)}${px(cx - 1, cy + 1, 1, 1, light)}${px(cx + 1, cy + 1, 1, 1, light)}</g>`,
    ].join('');
  }
  const cassetteSVG = `
  <svg class="cp-cassette" viewBox="0 0 32 20" shape-rendering="crispEdges" aria-hidden="true">
    ${px(1, 0, 30, 20, '#0B1018')}${px(0, 1, 32, 18, '#0B1018')}
    ${px(1, 1, 30, 18, '#365683')}
    ${px(2, 2, 1, 1, '#0B1018')}${px(29, 2, 1, 1, '#0B1018')}${px(2, 17, 1, 1, '#0B1018')}${px(29, 17, 1, 1, '#0B1018')}
    ${px(4, 2, 24, 12, '#D7E5FA')}
    ${px(6, 3, 9, 1, '#365683')}${px(17, 3, 4, 1, '#8FB3E8')}
    ${px(4, 12, 24, 1, '#D47A6A')}
    ${px(8, 5, 16, 7, '#0B1018')}
    ${px(13, 10, 6, 1, '#7A4A42')}${px(10, 11, 12, 1, '#7A4A42')}
    ${reel(11, 8)}${reel(20, 8)}
    ${px(8, 15, 16, 4, '#284268')}
    ${px(11, 16, 2, 2, '#0B1018')}${px(19, 16, 2, 2, '#0B1018')}
  </svg>`;

  // ---------- Interface ----------
  const root = document.createElement('div');
  root.className = 'cp';
  root.innerHTML = `
    <div class="cp-panel" id="cp-panel" role="dialog" aria-label="Lecteur de musique" hidden>
      <div class="cp-head">
        <span class="cp-label"><i></i> SIDE A · LECTEUR</span>
        <button class="cp-close" type="button" aria-label="Fermer le lecteur">×</button>
      </div>
      <div class="cp-track">
        <strong class="cp-title"></strong>
        <span class="cp-artist"></span>
      </div>
      <div class="cp-progress">
        <input class="cp-seek" type="range" min="0" max="1000" value="0" aria-label="Position dans le morceau">
        <div class="cp-times"><span class="cp-cur">0:00</span><span class="cp-dur">0:00</span></div>
      </div>
      <div class="cp-controls">
        <button class="cp-btn cp-prev" type="button" aria-label="Morceau précédent">⏮</button>
        <button class="cp-btn cp-play" type="button" aria-label="Lecture">▶</button>
        <button class="cp-btn cp-next" type="button" aria-label="Morceau suivant">⏭</button>
        <label class="cp-vol"><span aria-hidden="true">VOL</span><input class="cp-volume" type="range" min="0" max="100" value="60" aria-label="Volume"></label>
      </div>
      <ol class="cp-list"></ol>
    </div>
    <button class="cp-toggle" type="button" aria-label="Ouvrir le lecteur de musique" aria-expanded="false" aria-controls="cp-panel">
      ${cassetteSVG}
      <span class="cp-notes" aria-hidden="true"><b>♪</b><b>♫</b></span>
    </button>`;
  document.body.appendChild(root);

  const $ = s => root.querySelector(s);
  const panel = $('.cp-panel'), toggle = $('.cp-toggle'), playBtn = $('.cp-play');
  const seek = $('.cp-seek'), vol = $('.cp-volume'), list = $('.cp-list');
  const audio = new Audio();
  audio.preload = 'none';

  const saved = store.get();
  let index = Number.isInteger(saved.i) && saved.i < PLAYLIST.length ? saved.i : 0;
  audio.volume = typeof saved.vol === 'number' ? saved.vol : .6;
  vol.value = Math.round(audio.volume * 100);

  const fmt = s => !isFinite(s) ? '0:00' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  if (PLAYLIST.length > 1) {
    list.innerHTML = PLAYLIST.map((t, i) => `<li><button type="button" data-i="${i}">${t.title}<span>${t.artist}</span></button></li>`).join('');
  } else {
    list.remove();
    $('.cp-prev').hidden = $('.cp-next').hidden = true;
  }

  function load(i, startAt = 0) {
    index = (i + PLAYLIST.length) % PLAYLIST.length;
    const t = PLAYLIST[index];
    audio.src = t.src;
    $('.cp-title').textContent = t.title;
    $('.cp-artist').textContent = t.artist;
    list.querySelectorAll?.('button').forEach(b => b.classList.toggle('is-current', +b.dataset.i === index));
    if (startAt) audio.addEventListener('loadedmetadata', () => { audio.currentTime = Math.min(startAt, audio.duration - .5); }, { once: true });
  }

  function save() { store.set({ i: index, t: audio.currentTime || 0, playing: !audio.paused, vol: audio.volume }); }

  function setPlaying(on) {
    root.classList.toggle('is-playing', on);
    playBtn.textContent = on ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', on ? 'Pause' : 'Lecture');
  }

  function play() { return audio.play().then(() => { root.classList.remove('needs-click'); }).catch(() => { root.classList.add('needs-click'); }); }

  function open(on) {
    panel.hidden = !on;
    toggle.setAttribute('aria-expanded', String(on));
    toggle.setAttribute('aria-label', on ? 'Fermer le lecteur de musique' : 'Ouvrir le lecteur de musique');
    root.classList.toggle('is-open', on);
  }

  toggle.addEventListener('click', () => open(panel.hidden));
  $('.cp-close').addEventListener('click', () => { open(false); toggle.focus(); });
  document.addEventListener('click', e => { if (!root.contains(e.target)) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { open(false); toggle.focus(); } });

  playBtn.addEventListener('click', () => (audio.paused ? play() : audio.pause()));
  $('.cp-prev').addEventListener('click', () => { const was = !audio.paused; load(index - 1); if (was) play(); });
  $('.cp-next').addEventListener('click', () => { const was = !audio.paused; load(index + 1); if (was) play(); });
  list.addEventListener?.('click', e => { const b = e.target.closest('button[data-i]'); if (b) { load(+b.dataset.i); play(); } });

  vol.addEventListener('input', () => { audio.volume = vol.value / 100; save(); });
  let seeking = false;
  seek.addEventListener('input', () => { seeking = true; if (audio.duration) $('.cp-cur').textContent = fmt(seek.value / 1000 * audio.duration); });
  seek.addEventListener('change', () => { if (audio.duration) audio.currentTime = seek.value / 1000 * audio.duration; seeking = false; });

  audio.addEventListener('play', () => { setPlaying(true); save(); });
  audio.addEventListener('pause', () => { setPlaying(false); save(); });
  audio.addEventListener('ended', () => { load(index + 1); play(); });
  audio.addEventListener('loadedmetadata', () => { $('.cp-dur').textContent = fmt(audio.duration); });
  let last = 0;
  audio.addEventListener('timeupdate', () => {
    if (!seeking && audio.duration) seek.value = Math.round(audio.currentTime / audio.duration * 1000);
    $('.cp-cur').textContent = fmt(audio.currentTime);
    if (Date.now() - last > 2000) { last = Date.now(); save(); }
  });
  window.addEventListener('pagehide', save);

  // Reprise d'une page à l'autre
  load(index, saved.t || 0);
  if (saved.playing) { audio.preload = 'auto'; play(); }
})();
