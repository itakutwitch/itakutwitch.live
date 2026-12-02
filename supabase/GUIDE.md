# Classement en ligne de Chouette Run (Supabase + Twitch)

Comment ça marche :
1. Le jeu enregistre les touches appuyées à chaque image (pas le temps).
2. À la fin d'un run, ces touches sont envoyées à la fonction `submit-run`.
3. La fonction **rejoue le run** avec exactement le même moteur (`engine.js`) et calcule le temps officiel elle-même. Un temps trafiqué dans le navigateur ne sert donc à rien.
4. Seuls les joueurs connectés avec **Twitch** peuvent envoyer un temps. Tout le monde peut voir le classement.

> ✅ **Déjà fait par Claude le 2 décembre 2026** : étapes 1, 2, 6 et 7 (projet `uuvinulkvwecbybtibdp`). Il reste les étapes 3, 4 et 5 (Twitch).

Durée : environ 20 minutes, sans rien installer.

---

## 1. Créer le projet Supabase
- Va sur https://supabase.com, connecte-toi, puis clique sur **New project**.
- Choisis un nom (ex. `chouette-run`), un mot de passe de base de données (garde-le) et une région proche (ex. *West EU (Paris)*).
- Attends que le projet soit prêt.

Note **l'URL du projet**. Elle ressemble à `https://abcdefgh.supabase.co`. La partie `abcdefgh` est la *référence du projet*.

## 2. Créer la table et le classement
- Ouvre **SQL Editor**, puis **New query**.
- Colle tout le contenu de `supabase/schema.sql` et clique sur **Run**.

Résultat : une table `runs`, lisible par tous et non modifiable depuis le site, et une vue `leaderboard` qui garde le meilleur temps de chaque joueur.

## 3. Créer l'application Twitch
- Va sur https://dev.twitch.tv/console/apps, puis **Register Your Application**.
- Nom : `Chouette Run` (ou ce que tu veux).
- **OAuth Redirect URLs** : `https://abcdefgh.supabase.co/auth/v1/callback`. Remplace `abcdefgh` par ta référence.
- Catégorie : *Website Integration*. Client type : **Confidential**.
- Crée l'application, puis note le **Client ID** et génère un **Client Secret** (**New Secret**).

## 4. Brancher Twitch dans Supabase
- **Authentication**, puis **Sign In / Providers**, puis **Twitch**.
- Active le fournisseur et colle le Client ID et le Client Secret.
- Clique sur **Save**.

## 5. Autoriser le retour vers ton site
Dans **Authentication**, puis **URL Configuration** :
- **Site URL** : `https://itakutwitch.live`
- **Redirect URLs** : ajoute
  - `https://itakutwitch.live/jeu.html`
  - `https://www.itakutwitch.live/jeu.html`
  - (pour tester en local) `http://localhost:8000/jeu.html`

## 6. Déployer la fonction `submit-run`
**Option simple, depuis le tableau de bord :**
- **Edge Functions**, puis **Deploy a new function**, puis **Via Editor**.
- Nomme-la exactement `submit-run`.
- Remplace tout le code par le contenu de `supabase/functions/submit-run/index.ts`.
- Clique sur **Deploy function**.
- Garde la vérification du jeton JWT **activée** : c'est le réglage par défaut.

**Option ligne de commande** (si tu as Node.js) :
```
npx supabase login
npx supabase functions deploy submit-run --use-api --project-ref abcdefgh
```

Rien d'autre à configurer : l'URL et les clés du projet sont fournies automatiquement à la fonction.

## 7. Relier le site
- Dans **Project Settings**, puis **API Keys**, copie la clé **publishable** (`sb_publishable_…`). Si ton projet n'affiche que les anciennes clés, prends la clé `anon`.
- Ouvre `supabase-config.js` et remplis-le :
```js
window.CHOUETTE_SUPABASE = {
  url: 'https://abcdefgh.supabase.co',
  anonKey: 'sb_publishable_xxxxxxxxxxxx'
};
```
- Envoie les fichiers sur GitHub. C'est en ligne.

⚠️ **Ne mets JAMAIS la clé `secret` ni la clé `service_role` dans le site.** Elles donnent tous les droits sur la base. La clé publishable, elle, est faite pour être publique.

## 8. Tester
- Va sur `https://itakutwitch.live/jeu.html` et clique sur **Se connecter avec Twitch**.
- Finis un run : le message « ✓ Run vérifié » doit s'afficher et ton nom apparaît dans le classement.
- Si tu finis un run sans être connecté, il est gardé : connecte-toi juste après et il sera envoyé automatiquement.

En cas de souci :

| Message | Cause probable |
|---|---|
| « Le classement en ligne arrive bientôt ! » | `supabase-config.js` est vide, ou l'ancienne version est en cache. |
| Erreur de redirection Twitch | L'URL de callback de l'étape 3 ne correspond pas exactement. |
| Retour sur le site sans être connecté | `jeu.html` manque dans les Redirect URLs (étape 5). |
| « Le jeu a été mis à jour » | La version du site et celle de la fonction ne sont pas les mêmes. |

Les journaux d'erreurs sont dans **Edge Functions**, puis `submit-run`, puis **Logs**.

---

## Quand tu modifies le jeu
Toute modification de `engine.js` (physique, salles, timer) change les temps. Dans ce cas :
1. Change `VERSION` en haut de la partie « run partagé » de `engine.js` (ex. `2026.12.3`).
2. Lance `node supabase/build.mjs` pour régénérer `supabase/functions/submit-run/index.ts`.
3. Redéploie la fonction (étape 6) et mets le site en ligne.

Chaque version a son propre classement. Les anciens temps restent en base mais ne s'affichent plus.

Les changements purement visuels (`game.js`, sprites, CSS) ne demandent rien de tout ça.

## Modérer
Pour supprimer un temps : **Table Editor**, puis `runs`, puis sélectionne la ligne et supprime-la. Les touches (colonne `inputs`) ne sont gardées que pour le meilleur run de chaque joueur : la base efface automatiquement celles des autres runs à chaque nouvel envoi.
