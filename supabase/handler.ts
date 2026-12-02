// ---------------------------------------------------------
// Fonction Supabase « submit-run » : vérifie et enregistre un run
// ---------------------------------------------------------
import { createClient } from 'npm:@supabase/supabase-js@2';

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
