# Site iTaKuTwitch

Site perso d'iTaKu — https://itakutwitch.live (GitHub Pages, voir `CNAME`).
Direction artistique « Night Studio » : #0B1018, #365683, #8FB3E8, #D7E5FA, #D47A6A.

## Fichiers
- `index.html` : accueil (à propos, live Twitch, vidéos, réseaux, contact)
- `speedrun.html` : Personal Best et casts
- `jeu.html` : Chouette Run, jeu de plateforme die & retry (3 niveaux × 5 écrans)
  - `engine.js` : physique et écrans (les 9 écrans sont dessinés avec `r.fill(...)` en haut du fichier ; `#` mur, `^ v` pics, `o` cristal, `c` plateforme fragile, `S` ressort, `F` drapeau, `P` départ, `< >` pics muraux ; dans le ciel, `exitRows` fixe la porte de sortie)
  - `game.js` : rendu, commandes clavier/tactiles, chrono et splits
  - 2 profils de sauvegarde (PB, splits, segments en or), renommables avec ✎, PB + golds effaçables par profil (bouton sous le chrono, avec confirmation) ; stockés dans le navigateur sous `chouette-run-profiles`
  - Skin secret « Effraie bleue » (nom caché tant qu'il est verrouillé), débloqué par profil en finissant sous `SKIN_UNLOCK_TIME` secondes : réglage en haut de `game.js` (60 = 1:00)
  - Manette (Gamepad API) : stick gauche + croix, A/Y saut, X/B dash, Start recommencer, Select son ; vibrations ; type détecté (Xbox / PlayStation / Switch)
  - Commandes réattribuables par profil (bouton « ⚙ Commandes ») : 2 touches clavier + 2 boutons manette par action ; défauts dans `DEFAULT_CONTROLS` en haut de `game.js`
  - 🤫 Pièce secrète : faux mur à gauche du départ du 1·1 (tuile `f`), chrono en pause, dialogue avec `SECRET_NAME` / `SECRET_MESSAGE` en haut de `game.js` ; sprite `ressources/jeu/itaku-npc.png`, portrait `itaku-portrait.png`, chat noir endormi dans son panier (`drawCat` dans `game.js`)
  - Skin secret « Chouette en or » débloqué sous `SKIN_GOLD_TIME` secondes (30 = 0:30), réglage en haut de `game.js`
  - Techniques : super (dash → puis saut au sol) et hyper (dash ↘ puis saut au sol) ; réglages `superH`, `hyperMult`, `hyperJumpMult`, `superWindow` en haut d'`engine.js`
- `style.css` : design responsive
- `script.js` : menu mobile + animations d'apparition
- `player.js` : lecteur cassette (uniquement sur la page du jeu)
- `ressources/logo/` : la chouette effraie en pixel art (SVG 34×34 + PNG 272 px)
- `favicon.ico`, `favicon.png`, `apple-touch-icon.png` : icônes du site (chouette)
- `ressources/` : photos (WebP), visuels des jeux, `og-image.jpg` (aperçu des liens sur Discord / Twitter)

## Mettre à jour
- **Vidéo à la une** : dans `index.html`, section `#videos`, remplacer l'identifiant `JE6RVfvJtSA` (2 endroits : l'iframe et le lien « Voir sur YouTube »).
- **Planning** : section `#stream` d'`index.html` (+ mentions « 20h – 00h » dans le hero et dans `og-image.jpg`).
- **Nouveau speedrun** : copier un bloc `<article class="run-card">` dans `speedrun.html`, image en `.webp` dans `ressources/speedruns/`.
- **Ko-fi** : section `#soutenir` d'`index.html` (animation : `ressources/kofi.webp`) et liste `#reseaux`.
- **Musique** : déposer les .mp3 dans `ressources/musique/` puis les ajouter dans la liste `PLAYLIST` en haut de `player.js` (titre, artiste, chemin). Uniquement de la musique que tu as le droit de diffuser. Playlist actuelle : Gleam Melody (Glixel).
- **Après une modif du CSS ou du JS** : augmenter le numéro `?v=29` dans les pages (index, speedrun, jeu) pour forcer le rechargement chez les visiteurs.
- **Nouveau cast** : copier un bloc `<article class="cast-card">` dans `speedrun.html`.

## Classement en ligne (Supabase)
- `board.js` : connexion Twitch, envoi du run et affichage du top 10 sur `jeu.html`.
- `supabase-config.js` : URL du projet et clé **publishable**, à remplir. Ne jamais y mettre la clé secret ou service_role.
- `supabase/schema.sql` : table `runs` et vue `leaderboard`.
- `supabase/handler.ts` + `supabase/build.mjs` : source de la fonction `submit-run`. Elle rejoue chaque run avec `engine.js` pour calculer le temps officiel.
- `supabase/functions/submit-run/index.ts` : fichier généré, à déployer.
- Mise en place pas à pas : **`supabase/GUIDE.md`**.
- Après une modif de `engine.js` : changer `VERSION`, lancer `node supabase/build.mjs`, puis redéployer.
- Replays et fantômes : chaque ligne du classement a ▶ (regarder le run, avec pause, image par image et vitesse ×¼ à ×2) et 👻 (courir contre ce run en transparence). « Mon record » utilise le PB du profil, gardé dans le navigateur. Les touches sont rejouées par `engine.js` : un run n'est visible que dans la version du jeu où il a été fait.
- Skin « Chemise d'iTaKu » (`owl-17-itaku*.png`) : offert par le PNJ de la pièce secrète (1·1) quand il a fini son message. Une fois débloqué, il est utilisable sur tous les runs, y compris au classement.

## Mentions légales
- `mentions-legales.html` : éditeur (site personnel non professionnel, anonymat via l'hébergeur), hébergement (GitHub Pages, Supabase), propriété intellectuelle, données personnelles (classement Twitch), cookies et stockage local, droits RGPD. Lien dans le pied de page de toutes les pages.
- Le lecteur Twitch de l'accueil ne se charge qu'après un clic (il dépose des cookies Twitch) ; case « toujours l'afficher » mémorisée dans le navigateur.
- À mettre à jour si le site change (nouvelle collecte de données, statistiques, nouveau service tiers…).
