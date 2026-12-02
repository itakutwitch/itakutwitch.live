-- =========================================================
-- Chouette Run · classement (à exécuter une fois dans Supabase → SQL Editor)
-- =========================================================

create table if not exists public.runs (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users (id) on delete cascade,
  twitch_name   text not null check (char_length(twitch_name) between 1 and 40),
  twitch_avatar text,
  total_ms      integer not null check (total_ms > 0),
  splits_ms     integer[] not null check (array_length(splits_ms, 1) = 3),
  deaths        integer not null check (deaths >= 0),
  skin          text not null default 'default' check (skin in ('default', 'blue', 'gold', 'itaku')),
  game_version  text not null,
  inputs        text,                      -- touches du run (gardées seulement pour le meilleur run de chaque joueur)
  secret_visited boolean not null default false, -- le run est passé par la pièce secrète (skin « chemise »)
  created_at    timestamptz not null default now()
);

create index if not exists runs_version_time_idx on public.runs (game_version, total_ms);
create index if not exists runs_user_idx on public.runs (user_id, created_at desc);

-- Sécurité : tout le monde peut LIRE, personne ne peut ÉCRIRE depuis le site.
-- Seule la fonction « submit-run » (clé service, côté serveur) insère des runs, après les avoir rejoués.
alter table public.runs enable row level security;
drop policy if exists "Classement lisible par tous" on public.runs;
create policy "Classement lisible par tous" on public.runs for select using (true);
-- droits : lecture seule (les touches « inputs » sont lisibles : elles servent aux replays et aux fantômes)
revoke all on public.runs from anon, authenticated;
grant select (id, user_id, twitch_name, twitch_avatar, total_ms, splits_ms, deaths, skin, game_version, created_at, inputs, secret_visited)
  on public.runs to anon, authenticated;

-- Meilleur temps de chaque joueur, par version du jeu, avec son rang
create or replace view public.leaderboard with (security_invoker = true) as
select rank() over (partition by game_version order by total_ms, created_at) as rang, best.*
from (
  select distinct on (game_version, user_id)
         game_version, user_id, twitch_name, twitch_avatar, total_ms, splits_ms, deaths, skin, created_at, id
  from public.runs
  order by game_version, user_id, total_ms, created_at
) best;

revoke all on public.leaderboard from anon, authenticated;
grant select on public.leaderboard to anon, authenticated;

-- la fonction « submit-run » écrit avec le rôle serveur : il lui faut ces droits
-- (nécessaire si le projet ne donne aucun droit par défaut sur les nouvelles tables)
grant select, insert on public.runs to service_role;
grant select on public.leaderboard to service_role;

-- Ménage automatique : à chaque nouveau run, on efface les touches des runs qui ne sont pas
-- le meilleur du joueur (pour cette version). Le meilleur garde les siennes pour les replays / fantômes.
create or replace function public.prune_run_inputs()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.runs r set inputs = null
   where r.user_id = new.user_id and r.game_version = new.game_version and r.inputs is not null
     and r.id <> (select b.id from public.runs b where b.user_id = new.user_id and b.game_version = new.game_version
                   order by b.total_ms, b.created_at limit 1);
  return null;
end; $$;
revoke execute on function public.prune_run_inputs() from public, anon, authenticated;
drop trigger if exists runs_prune_inputs on public.runs;
create trigger runs_prune_inputs after insert on public.runs for each row execute function public.prune_run_inputs();
