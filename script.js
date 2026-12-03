const menu = document.querySelector('.menu-btn');
const nav = document.querySelector('.nav');

function setMenu(open) {
  nav.classList.toggle('menu-open', open);
  menu?.setAttribute('aria-expanded', String(open));
  menu?.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
}

menu?.addEventListener('click', () => setMenu(!nav.classList.contains('menu-open')));
document.querySelectorAll('.nav a').forEach(a => a.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

const year = document.getElementById('year');
if (year) year.textContent = new Date().getFullYear();

// Apparition au scroll (désactivée si l'utilisateur a choisi de réduire les animations)
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!reduceMotion && 'IntersectionObserver' in window) {
  const style = document.createElement('style');
  style.textContent = '.reveal{opacity:0;transform:translateY(20px);transition:opacity .7s ease,transform .7s ease}.reveal.revealed{opacity:1;transform:none}';
  document.head.appendChild(style);

  const reveal = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const el = entry.target;
        el.classList.add('revealed');
        reveal.unobserve(el);
        // On retire les classes une fois l'animation finie pour rendre la main aux effets de survol
        setTimeout(() => el.classList.remove('reveal', 'revealed'), 750);
      }
    });
  }, { threshold: .12 });

  document.querySelectorAll('.section, .video-card, .info-card, .run-card, .cast-card, .support-card').forEach(el => {
    el.classList.add('reveal');
    reveal.observe(el);
  });
}

// Lecteur Twitch : chargé seulement après accord (il dépose des cookies Twitch)
const twitchBox = document.querySelector('.twitch-player[data-src]');
if (twitchBox) {
  const KEY = 'itaku-twitch-embed';
  const load = () => {
    const f = document.createElement('iframe');
    f.title = "Lecteur Twitch d'iTaKuTwitch";
    f.src = twitchBox.dataset.src;
    f.allowFullscreen = true;
    twitchBox.replaceChildren(f);
  };
  let remembered = false;
  try { remembered = localStorage.getItem(KEY) === '1'; } catch {}
  if (remembered) load();
  twitchBox.querySelector('[data-twitch-load]')?.addEventListener('click', () => {
    if (twitchBox.querySelector('[data-twitch-remember]')?.checked) { try { localStorage.setItem(KEY, '1'); } catch {} }
    load();
  });
}
