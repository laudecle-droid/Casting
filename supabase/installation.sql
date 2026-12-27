-- ============================================================
--  Base de données du site de casting
--  À coller une seule fois dans Supabase : SQL Editor > New query > Run.
--  Le script peut être relancé sans effacer les données.
-- ============================================================
--  Principe : le site public ne touche jamais aux tables. Il passe par
--  quelques fonctions qui vérifient le code de la classe ou le code
--  personnel, et ne renvoient que ce que la personne a le droit de voir.
--  Seul l'administrateur connecté lit et modifie les tables.
-- ============================================================

create schema if not exists prive;
revoke all on schema prive from public;

-- ---------- Tables ----------
create table if not exists public.admins (
  id uuid primary key references auth.users(id) on delete cascade
);

create table if not exists public.reglages (
  id int primary key default 1 check (id = 1),
  visible jsonb not null default '{}',        -- lu par toute personne qui a le lien
  code_acces text not null
);

create table if not exists public.contenus (   -- rôles, scènes, jours, matériel, diapos
  id text primary key default gen_random_uuid()::text,
  type text not null check (type in ('role','scene','jour','materiel','diapo')),
  ordre int not null default 0,
  data jsonb not null default '{}'
);
create index if not exists contenus_type on public.contenus(type, ordre);

create table if not exists public.scenario (
  id int primary key default 1 check (id = 1),
  texte text not null default '',
  publie boolean not null default false
);

create table if not exists public.candidats (
  id uuid primary key default gen_random_uuid(),
  code_empreinte bytea not null unique,        -- jamais le code lui-même
  controle text not null,                      -- 4 chiffres à comparer en présentiel
  prenom text not null check (length(prenom) between 1 and 60),
  nom text not null check (length(nom) between 1 and 60),
  classe text not null default '' check (length(classe) <= 40),
  age text not null check (age in ('15-17','18+')),
  voeux jsonb not null default '[]',
  motivation text not null default '' check (length(motivation) <= 1500),
  dispos jsonb not null default '{}',
  presences jsonb not null default '{}',
  statut text not null default 'attente' check (statut in ('attente','accepte','refuse')),
  roles jsonb not null default '[]',
  decision text check (decision in ('accepte','refuse')),
  decision_roles jsonb not null default '[]',
  decision_mot text not null default '',
  engage_le timestamptz,
  engage_nom text,
  engage_regles jsonb,
  identite boolean not null default false,
  autorisation boolean not null default false,
  notes text not null default '',
  lecture_le timestamptz,
  cree_le timestamptz not null default now()
);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  candidat uuid not null references public.candidats(id) on delete cascade,
  de text not null check (de in ('admin','candidat')),
  texte text not null check (length(texte) between 1 and 2000),
  lu boolean not null default false,
  le timestamptz not null default now()
);
create index if not exists messages_candidat on public.messages(candidat, le);

-- ---------- Sécurité ----------
create or replace function prive.est_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.admins where id = auth.uid()) $$;
grant usage on schema prive to authenticated;
revoke all on function prive.est_admin() from public;
grant execute on function prive.est_admin() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['admins','reglages','contenus','scenario','candidats','messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists admin_seul on public.%I', t);
    if t <> 'admins' then
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
      execute format('create policy admin_seul on public.%I for all to authenticated
        using ((select prive.est_admin())) with check ((select prive.est_admin()))', t);
    end if;
  end loop;
end $$;

-- ---------- Outils internes ----------
create or replace function prive.empreinte(p text) returns bytea
language sql immutable set search_path = '' as
$$ select sha256(convert_to(upper(regexp_replace(coalesce(p,''), '[^A-Za-z0-9]', '', 'g')), 'UTF8')) $$;

-- 12 caractères tirés au hasard (60 bits), sans I, L, O ni U pour éviter les confusions
create or replace function prive.nouveau_code() returns text
language plpgsql volatile set search_path = '' as $$
declare b bytea := uuid_send(gen_random_uuid()); a text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  r text := ''; i int;
begin
  foreach i in array array[0,1,2,3,4,5,9,10,11,12,13,14] loop
    r := r || substr(a, get_byte(b, i) % 32 + 1, 1);
    if length(r) in (4, 9) then r := r || '-'; end if;
  end loop;
  return r;
end $$;

create or replace function prive.acces_ok(p text) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.reglages where prive.empreinte(code_acces) = prive.empreinte(p)) $$;

create or replace function prive.qui(p_code text) returns public.candidats
language plpgsql stable security definer set search_path = '' as $$
declare c public.candidats;
begin
  select * into c from public.candidats where code_empreinte = prive.empreinte(p_code);
  if c.id is null then raise exception 'code_inconnu'; end if;
  return c;
end $$;

-- Garde seulement des dates valides, dans la période prévue, et les valeurs connues
create or replace function prive.trier_dispos(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, v), '{}') from (
    select e.key k, e.value v
    from jsonb_each_text(case when jsonb_typeof(p) = 'object' then p else '{}' end) e, public.reglages r
    where e.key ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$'
      and e.value in ('oui','peutetre') and e.key <= r.visible->>'fin'
    limit 200) t
$$;

create or replace function prive.compter_oui(p jsonb) returns int
language sql immutable set search_path = '' as
$$ select count(*)::int from jsonb_each_text(p) where value = 'oui' $$;

-- Vrai si les deux listes ont un élément en commun
create or replace function prive.croise(a jsonb, b jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(a) = 'array' then a else '[]' end) x where b ? x)
$$;

-- Rôles publiés, sans leur fiche réservée à la distribution
create or replace function prive.roles_publics() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(c.data - 'fiche' - 'places' - 'alias' || jsonb_build_object('id', c.id)
    order by c.ordre, c.id), '[]')
  from public.contenus c where c.type = 'role' and coalesce(c.data->>'dispo', 'disponible') <> 'cache'
$$;

-- ---------- Fonctions appelées par le site ----------
create or replace function public.accueil(p_acces text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not prive.acces_ok(p_acces) then raise exception 'acces_refuse'; end if;
  return jsonb_build_object('reglages', (select visible from public.reglages),
                            'roles', prive.roles_publics());
end $$;

create or replace function public.diapos(p_acces text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not prive.acces_ok(p_acces) then raise exception 'acces_refuse'; end if;
  return (select coalesce(jsonb_agg(data || jsonb_build_object('id', id) order by ordre, id), '[]')
    from public.contenus where type = 'diapo' and not coalesce((data->>'masquee')::boolean, false));
end $$;

create or replace function public.postuler(p_acces text, p jsonb) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb; code text; d jsonb; v jsonb; pr text; nm text;
begin
  if not prive.acces_ok(p_acces) then raise exception 'acces_refuse'; end if;
  perform pg_advisory_xact_lock(74201);
  select visible into r from public.reglages;
  if not coalesce((r->>'ouvert')::boolean, false) then raise exception 'ferme'; end if;
  if (select count(*) from public.candidats) >= 200
     or (select count(*) from public.candidats where cree_le > now() - interval '1 hour') >= 60
  then raise exception 'trop'; end if;
  pr := btrim(regexp_replace(coalesce(p->>'prenom',''), '\s+', ' ', 'g'));
  nm := btrim(regexp_replace(coalesce(p->>'nom',''), '\s+', ' ', 'g'));
  if pr = '' or nm = '' or length(pr) > 60 or length(nm) > 60 then raise exception 'nom_incomplet'; end if;
  if coalesce(p->>'age','') not in ('15-17','18+') then raise exception 'age'; end if;
  if p->>'accord' is distinct from 'true' then raise exception 'accord'; end if;
  if exists (select 1 from public.candidats where lower(prenom) = lower(pr) and lower(nom) = lower(nm))
  then raise exception 'deja_candidat'; end if;
  select coalesce(jsonb_agg(id), '[]') into v from (
    select e.id from jsonb_array_elements_text(case when jsonb_typeof(p->'voeux') = 'array' then p->'voeux' else '[]' end)
      with ordinality e(id, n)
    where exists (select 1 from public.contenus c where c.id = e.id and c.type = 'role'
      and coalesce(c.data->>'dispo', 'disponible') not in ('attribue', 'cache'))
    order by e.n limit coalesce((r->>'maxVoeux')::int, 3)) t;
  if jsonb_array_length(v) = 0 then raise exception 'role'; end if;
  d := prive.trier_dispos(p->'dispos');
  if prive.compter_oui(d) < coalesce((r->>'minDispos')::int, 0) then raise exception 'dispos'; end if;
  code := prive.nouveau_code();
  insert into public.candidats (code_empreinte, controle, prenom, nom, classe, age, voeux, motivation, dispos)
  values (prive.empreinte(code), (1000 + (get_byte(uuid_send(gen_random_uuid()),0) * 256
            + get_byte(uuid_send(gen_random_uuid()),1)) % 9000)::text,
          pr, nm, left(btrim(coalesce(p->>'classe','')), 40), p->>'age', v,
          left(btrim(coalesce(p->>'motivation','')), 1500), d);
  return code;
end $$;

create or replace function public.espace(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.candidats := prive.qui(p_code); r jsonb; membre boolean; tech boolean;
begin
  membre := c.statut = 'accepte' and c.engage_le is not null;
  tech := exists (select 1 from public.contenus where type = 'role' and c.roles ? id and data->>'genre' = 'technique');
  r := jsonb_build_object(
    'moi', jsonb_build_object('prenom', c.prenom, 'nom', c.nom, 'classe', c.classe, 'age', c.age,
      'voeux', c.voeux, 'motivation', c.motivation, 'dispos', c.dispos, 'presences', c.presences,
      'statut', c.statut, 'roles', c.roles, 'controle', c.controle, 'engage', c.engage_le,
      'autorisation', c.autorisation, 'le', c.cree_le),
    'reglages', (select visible from public.reglages),
    'roles', prive.roles_publics(),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'de', m.de, 'texte', m.texte,
        'lu', m.lu, 'le', m.le) order by m.le, m.id), '[]') from public.messages m where m.candidat = c.id),
    'membre', membre);
  if membre then
    r := r || jsonb_build_object(
      'mesRoles', (select coalesce(jsonb_agg(data || jsonb_build_object('id', id) order by ordre), '[]')
        from public.contenus where type = 'role' and c.roles ? id),
      'technique', tech,
      -- Un acteur ne reçoit que ses scènes, ses jours et ses affaires. La technique reçoit tout le planning.
      'scenes', (select coalesce(jsonb_agg(data - 'note' || jsonb_build_object('id', id) order by ordre), '[]')
        from public.contenus where type = 'scene' and (tech or prive.croise(data->'roles', c.roles))),
      'jours', (select coalesce(jsonb_agg(j.data - 'note' - (case when tech then '' else 'roles' end)
          || jsonb_build_object('id', j.id) order by j.data->>'date'), '[]')
        from public.contenus j where j.type = 'jour' and (tech or prive.croise(j.data->'roles', c.roles)
          or exists (select 1 from public.contenus s where s.type = 'scene'
            and j.data->'scenes' ? s.id and prive.croise(s.data->'roles', c.roles)))),
      'materiel', (select coalesce(jsonb_agg(data - 'note' - 'cout' || jsonb_build_object('id', id) order by ordre), '[]')
        from public.contenus where type = 'materiel'
          and (tech or (data->>'par' = 'role' and prive.croise(data->'roles', c.roles)))),
      'scenarioPret', (select publie from public.scenario));
  end if;
  return r;
end $$;

create or replace function public.lire_scenario(p_code text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare c public.candidats := prive.qui(p_code); t text;
begin
  if c.statut <> 'accepte' or c.engage_le is null then raise exception 'reserve_membres'; end if;
  select texte into t from public.scenario where publie;
  if t is null then raise exception 'pas_publie'; end if;
  update public.candidats set lecture_le = now() where id = c.id;
  return t;
end $$;

create or replace function public.maj_dispos(p_code text, p_dispos jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare c public.candidats := prive.qui(p_code); d jsonb := prive.trier_dispos(p_dispos);
begin
  if prive.compter_oui(d) < (select coalesce((visible->>'minDispos')::int, 0) from public.reglages)
  then raise exception 'dispos'; end if;
  update public.candidats set dispos = d where id = c.id;
end $$;

create or replace function public.repondre_jour(p_code text, p_jour text, p_reponse text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare c public.candidats := prive.qui(p_code);
begin
  if c.statut <> 'accepte' or c.engage_le is null then raise exception 'reserve_membres'; end if;
  if p_reponse not in ('oui','non') or not exists (select 1 from public.contenus where id = p_jour and type = 'jour')
  then raise exception 'invalide'; end if;
  update public.candidats set presences = presences || jsonb_build_object(p_jour, p_reponse) where id = c.id;
end $$;

create or replace function public.ecrire(p_code text, p_texte text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare c public.candidats := prive.qui(p_code);
begin
  if (select count(*) from public.messages where candidat = c.id and de = 'candidat'
      and le > now() - interval '1 hour') >= 30 then raise exception 'trop'; end if;
  if btrim(coalesce(p_texte,'')) = '' then raise exception 'invalide'; end if;
  insert into public.messages (candidat, de, texte) values (c.id, 'candidat', left(btrim(p_texte), 2000));
end $$;

create or replace function public.tout_lu(p_code text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare c public.candidats := prive.qui(p_code);
begin update public.messages set lu = true where candidat = c.id and de = 'admin' and not lu; end $$;

create or replace function public.engager(p_code text, p_nom text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare c public.candidats := prive.qui(p_code);
begin
  if c.statut <> 'accepte' then raise exception 'reserve_membres'; end if;
  if lower(btrim(regexp_replace(coalesce(p_nom,''), '\s+', ' ', 'g'))) <> lower(c.prenom || ' ' || c.nom)
  then raise exception 'signature'; end if;
  update public.candidats set engage_le = now(), engage_nom = btrim(p_nom),
    engage_regles = (select visible->'regles' from public.reglages) where id = c.id and engage_le is null;
end $$;

create or replace function public.retirer(p_code text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare c public.candidats := prive.qui(p_code);
begin delete from public.candidats where id = c.id; end $$;

-- ---------- Fonctions de l'administrateur ----------
create or replace function public.publier_decisions(p_ids uuid[]) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  if not prive.est_admin() then raise exception 'admin'; end if;
  -- Personne n'entre dans l'équipe sans vérification d'identité en présentiel
  if exists (select 1 from public.candidats where id = any(p_ids) and decision = 'accepte' and not identite)
  then raise exception 'identite'; end if;
  insert into public.messages (candidat, de, texte)
    select id, 'admin', decision_mot from public.candidats
    where id = any(p_ids) and decision is not null and btrim(decision_mot) <> '';
  update public.candidats set statut = decision,
      roles = case when decision = 'accepte' then decision_roles else '[]' end,
      engage_le = case when decision = 'accepte' then engage_le end,
      decision = null, decision_mot = ''
    where id = any(p_ids) and decision is not null;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.changer_code(p_id uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare code text := prive.nouveau_code();
begin
  if not prive.est_admin() then raise exception 'admin'; end if;
  update public.candidats set code_empreinte = prive.empreinte(code) where id = p_id;
  if not found then raise exception 'code_inconnu'; end if;
  return code;
end $$;

-- ---------- Droits d'appel ----------
revoke all on all functions in schema prive from public, anon;
grant execute on function prive.est_admin() to authenticated;
do $$
declare f text;
begin
  foreach f in array array['accueil(text)','diapos(text)','postuler(text,jsonb)','espace(text)','lire_scenario(text)',
    'maj_dispos(text,jsonb)','repondre_jour(text,text,text)','ecrire(text,text)','tout_lu(text)','engager(text,text)','retirer(text)'] loop
    execute 'revoke all on function public.' || f || ' from public';
    execute 'grant execute on function public.' || f || ' to anon, authenticated';
  end loop;
  foreach f in array array['publier_decisions(uuid[])','changer_code(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

-- ---------- Première mise en route ----------
insert into public.reglages (id, visible, code_acces)
values (1, '{"ouvert": false, "minDispos": 6, "maxVoeux": 3, "fin": "2027-03-31"}', prive.nouveau_code())
on conflict (id) do nothing;
insert into public.scenario (id) values (1) on conflict (id) do nothing;

-- Dernière étape, une fois ton compte créé dans Authentication > Users :
-- le premier (et seul) compte existant devient administrateur.
do $$
begin
  if (select count(*) from auth.users) = 1 and not exists (select 1 from public.admins) then
    insert into public.admins select id from auth.users;
  end if;
end $$;
select case when exists (select 1 from public.admins)
  then 'Tout est prêt : tu es administrateur.'
  else 'Base créée. Crée ton compte dans Authentication > Users, puis relance ce script.' end as resultat;
