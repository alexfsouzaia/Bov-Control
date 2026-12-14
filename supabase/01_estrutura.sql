-- Bov Control — estrutura do banco (Supabase / Postgres)
-- Rode este arquivo inteiro no SQL Editor do Supabase, uma única vez.


-- ---------- Tabelas ----------
create table if not exists public.fazendas (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  criado_em timestamptz not null default now()
);

create table if not exists public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  nome text,
  dono boolean not null default false,
  criado_em timestamptz not null default now()
);

create table if not exists public.acessos (
  usuario uuid not null references public.perfis(id) on delete cascade,
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  nivel text not null check (nivel in ('admin','gerente','operador','consulta')),
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(),
  primary key (usuario, fazenda)
);

create table if not exists public.config (
  chave text primary key,
  valor jsonb not null
);
insert into public.config (chave, valor) values ('max_usuarios', '8') on conflict (chave) do nothing;

create table if not exists public.animais (
  id text primary key default gen_random_uuid()::text,
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  brinco text not null,
  status text not null default 'Ativo',
  categoria text, sexo text, raca text, mae text, pai text,
  nascimento date, entrada date, lote text,
  peso_entrada numeric, valor_compra numeric,
  origem text, obs text,
  data_venda date, valor_venda numeric,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (fazenda, brinco)
);

create table if not exists public.pesagens (
  id uuid primary key default gen_random_uuid(),
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  animal text not null references public.animais(id) on delete cascade,
  data date not null,
  peso numeric not null check (peso > 0),
  obs text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);

create table if not exists public.movs (
  id uuid primary key default gen_random_uuid(),
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  animal text not null references public.animais(id) on delete cascade,
  data date,
  lote_de text, lote_para text, faz_de text, faz_para text, obs text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);

create table if not exists public.repro (
  id uuid primary key default gen_random_uuid(),
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  animal text not null references public.animais(id) on delete cascade,
  tipo text, data date, resultado text, diag date,
  touro text, semen text, doadora text, previsao date, obs text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);

create table if not exists public.despesas (
  id uuid primary key default gen_random_uuid(),
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  data date not null,
  tipo text not null default 'Gasto',
  valor numeric not null check (valor > 0),
  lote text, brinco text, obs text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);

create index if not exists pesagens_faz on public.pesagens(fazenda);
create index if not exists pesagens_animal on public.pesagens(animal);
create index if not exists movs_faz on public.movs(fazenda);
create index if not exists repro_faz on public.repro(fazenda);
create index if not exists despesas_faz on public.despesas(fazenda);
create index if not exists animais_faz on public.animais(fazenda);

-- ---------- Funções de permissão ----------
create or replace function public.e_dono() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select dono from public.perfis where id = auth.uid()), false)
$$;

create or replace function public.nivel(f uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when public.e_dono() then 'admin'
              else (select nivel from public.acessos where usuario = auth.uid() and fazenda = f) end
$$;

create or replace function public.pode_ler(f uuid) returns boolean
language sql stable as $$ select public.nivel(f) is not null $$;

create or replace function public.pode_lancar(f uuid) returns boolean
language sql stable as $$ select public.nivel(f) in ('admin','gerente','operador') $$;

create or replace function public.pode_editar(f uuid) returns boolean
language sql stable as $$ select public.nivel(f) in ('admin','gerente') $$;

create or replace function public.pode_ver_despesas(f uuid) returns boolean
language sql stable as $$ select public.nivel(f) in ('admin','gerente','consulta') $$;

create or replace function public.e_admin_alguma() returns boolean
language sql stable security definer set search_path = public as $$
  select public.e_dono() or exists (select 1 from public.acessos where usuario = auth.uid() and nivel = 'admin')
$$;

-- ---------- Perfil criado automaticamente no cadastro ----------
create or replace function public.novo_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, email, nome)
  values (new.id, new.email, coalesce(nullif(new.raw_user_meta_data->>'nome',''), split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists ao_cadastrar on auth.users;
create trigger ao_cadastrar after insert on auth.users
  for each row execute function public.novo_perfil();

-- ---------- Limite de pessoas com acesso ----------
create or replace function public.limite_pessoas() returns trigger
language plpgsql security definer set search_path = public as $$
declare maximo int; total int;
begin
  if exists (select 1 from public.acessos where usuario = new.usuario) then
    return new; -- a pessoa já conta no limite
  end if;
  select (valor)::text::int into maximo from public.config where chave = 'max_usuarios';
  select count(*) into total from (
    select usuario as u from public.acessos
    union select id from public.perfis where dono
  ) x where u <> new.usuario;
  if total + 1 > coalesce(maximo, 8) then
    raise exception 'Limite de % pessoas com acesso atingido', coalesce(maximo, 8);
  end if;
  return new;
end $$;

drop trigger if exists antes_acesso on public.acessos;
create trigger antes_acesso before insert on public.acessos
  for each row execute function public.limite_pessoas();

-- ---------- Movimentação de lote (operador também pode) ----------
create or replace function public.mover_lote(p_animal text, p_para text, p_obs text)
returns public.movs
language plpgsql security definer set search_path = public as $$
declare a public.animais; m public.movs; fnome text;
begin
  select * into a from public.animais where id = p_animal;
  if a.id is null then raise exception 'Animal não encontrado'; end if;
  if not public.pode_lancar(a.fazenda) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if coalesce(a.lote,'') = coalesce(p_para,'') then raise exception 'O animal já está nesse lote'; end if;
  select nome into fnome from public.fazendas where id = a.fazenda;
  update public.animais set lote = p_para, atualizado_em = now() where id = a.id;
  insert into public.movs (fazenda, animal, data, lote_de, lote_para, faz_de, faz_para, obs)
  values (a.fazenda, a.id, (now() at time zone 'America/Sao_Paulo')::date, a.lote, p_para, fnome, fnome, p_obs)
  returning * into m;
  return m;
end $$;

-- ---------- Regras de acesso (RLS) ----------
alter table public.fazendas enable row level security;
alter table public.perfis   enable row level security;
alter table public.acessos  enable row level security;
alter table public.config   enable row level security;
alter table public.animais  enable row level security;
alter table public.pesagens enable row level security;
alter table public.movs     enable row level security;
alter table public.repro    enable row level security;
alter table public.despesas enable row level security;

drop policy if exists faz_sel on public.fazendas;
create policy faz_sel on public.fazendas for select to authenticated using (public.pode_ler(id));
drop policy if exists faz_ins on public.fazendas;
create policy faz_ins on public.fazendas for insert to authenticated with check (public.e_dono());
drop policy if exists faz_upd on public.fazendas;
create policy faz_upd on public.fazendas for update to authenticated using (public.e_dono()) with check (public.e_dono());
drop policy if exists faz_del on public.fazendas;
create policy faz_del on public.fazendas for delete to authenticated using (public.e_dono());

drop policy if exists perf_sel on public.perfis;
create policy perf_sel on public.perfis for select to authenticated using (id = auth.uid() or public.e_admin_alguma());

drop policy if exists ac_sel on public.acessos;
create policy ac_sel on public.acessos for select to authenticated using (usuario = auth.uid() or public.nivel(fazenda) = 'admin');
drop policy if exists ac_ins on public.acessos;
create policy ac_ins on public.acessos for insert to authenticated with check (public.nivel(fazenda) = 'admin');
drop policy if exists ac_upd on public.acessos;
create policy ac_upd on public.acessos for update to authenticated using (public.nivel(fazenda) = 'admin') with check (public.nivel(fazenda) = 'admin');
drop policy if exists ac_del on public.acessos;
create policy ac_del on public.acessos for delete to authenticated using (public.nivel(fazenda) = 'admin');

drop policy if exists cfg_sel on public.config;
create policy cfg_sel on public.config for select to authenticated using (true);
drop policy if exists cfg_upd on public.config;
create policy cfg_upd on public.config for update to authenticated using (public.e_dono()) with check (public.e_dono());

drop policy if exists an_sel on public.animais;
create policy an_sel on public.animais for select to authenticated using (public.pode_ler(fazenda));
drop policy if exists an_ins on public.animais;
create policy an_ins on public.animais for insert to authenticated with check (public.pode_editar(fazenda));
drop policy if exists an_upd on public.animais;
create policy an_upd on public.animais for update to authenticated using (public.pode_editar(fazenda)) with check (public.pode_editar(fazenda));
drop policy if exists an_del on public.animais;
create policy an_del on public.animais for delete to authenticated using (public.pode_editar(fazenda));

drop policy if exists pe_sel on public.pesagens;
create policy pe_sel on public.pesagens for select to authenticated using (public.pode_ler(fazenda));
drop policy if exists pe_ins on public.pesagens;
create policy pe_ins on public.pesagens for insert to authenticated with check (public.pode_lancar(fazenda) and exists (select 1 from public.animais a where a.id = animal and a.fazenda = pesagens.fazenda));
drop policy if exists pe_upd on public.pesagens;
create policy pe_upd on public.pesagens for update to authenticated using (public.pode_editar(fazenda)) with check (public.pode_editar(fazenda));
drop policy if exists pe_del on public.pesagens;
create policy pe_del on public.pesagens for delete to authenticated using (public.pode_editar(fazenda));

drop policy if exists mv_sel on public.movs;
create policy mv_sel on public.movs for select to authenticated using (public.pode_ler(fazenda));
drop policy if exists mv_del on public.movs;
create policy mv_del on public.movs for delete to authenticated using (public.pode_editar(fazenda));

drop policy if exists rp_sel on public.repro;
create policy rp_sel on public.repro for select to authenticated using (public.pode_ler(fazenda));
drop policy if exists rp_ins on public.repro;
create policy rp_ins on public.repro for insert to authenticated with check (public.pode_lancar(fazenda) and exists (select 1 from public.animais a where a.id = animal and a.fazenda = repro.fazenda));
drop policy if exists rp_upd on public.repro;
create policy rp_upd on public.repro for update to authenticated using (public.pode_lancar(fazenda)) with check (public.pode_lancar(fazenda) and exists (select 1 from public.animais a where a.id = animal and a.fazenda = repro.fazenda));
drop policy if exists rp_del on public.repro;
create policy rp_del on public.repro for delete to authenticated using (public.pode_editar(fazenda));

drop policy if exists de_sel on public.despesas;
create policy de_sel on public.despesas for select to authenticated using (public.pode_ver_despesas(fazenda));
drop policy if exists de_ins on public.despesas;
create policy de_ins on public.despesas for insert to authenticated with check (public.pode_editar(fazenda));
drop policy if exists de_upd on public.despesas;
create policy de_upd on public.despesas for update to authenticated using (public.pode_editar(fazenda)) with check (public.pode_editar(fazenda));
drop policy if exists de_del on public.despesas;
create policy de_del on public.despesas for delete to authenticated using (public.pode_editar(fazenda));

grant execute on function public.mover_lote(text, text, text) to authenticated;

-- ---------- Atualização em tempo real ----------
do $$
declare t text;
begin
  foreach t in array array['animais','pesagens','movs','repro','despesas','acessos'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ---------- Funções fechadas para quem não fez login ----------
revoke execute on function public.mover_lote(text,text,text) from public, anon;
revoke execute on function public.novo_perfil() from public, anon, authenticated;
revoke execute on function public.limite_pessoas() from public, anon, authenticated;
revoke execute on function public.e_dono() from public, anon;
revoke execute on function public.nivel(uuid) from public, anon;
revoke execute on function public.e_admin_alguma() from public, anon;
revoke execute on function public.pode_ler(uuid) from public, anon;
revoke execute on function public.pode_lancar(uuid) from public, anon;
revoke execute on function public.pode_editar(uuid) from public, anon;
revoke execute on function public.pode_ver_despesas(uuid) from public, anon;
grant execute on function public.e_dono(), public.nivel(uuid), public.e_admin_alguma(), public.pode_ler(uuid), public.pode_lancar(uuid), public.pode_editar(uuid), public.pode_ver_despesas(uuid) to authenticated;

-- ---------- Apagar cadastro (só o dono) ----------
create or replace function public.remover_pessoa(p_id uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.e_dono() then raise exception 'Só o dono do sistema pode apagar cadastros'; end if;
  if p_id = auth.uid() then raise exception 'Você não pode apagar o seu próprio cadastro'; end if;
  if exists (select 1 from public.perfis where id = p_id and dono) then raise exception 'Não é possível apagar o dono do sistema'; end if;
  delete from auth.users where id = p_id;
  if not found then raise exception 'Pessoa não encontrada'; end if;
end $$;
revoke execute on function public.remover_pessoa(uuid) from public, anon;
grant execute on function public.remover_pessoa(uuid) to authenticated;

-- ---------- Editar nome e e-mail (só o dono) ----------
create or replace function public.editar_pessoa(p_id uuid, p_nome text, p_email text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare v_email text := lower(trim(p_email)); v_nome text := trim(p_nome);
begin
  if not public.e_dono() then raise exception 'Só o dono do sistema pode editar cadastros'; end if;
  if coalesce(v_nome,'') = '' then raise exception 'Informe o nome'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido'; end if;
  if not exists (select 1 from auth.users where id = p_id) then raise exception 'Pessoa não encontrada'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email and id <> p_id) then
    raise exception 'Já existe outra pessoa cadastrada com este e-mail';
  end if;
  update auth.users set email = v_email,
    raw_user_meta_data = coalesce(raw_user_meta_data,'{}'::jsonb) || jsonb_build_object('nome', v_nome), updated_at = now()
  where id = p_id;
  update auth.identities set identity_data = identity_data || jsonb_build_object('email', v_email), updated_at = now()
  where user_id = p_id and provider = 'email';
  update public.perfis set nome = v_nome, email = v_email where id = p_id;
end $$;
revoke execute on function public.editar_pessoa(uuid,text,text) from public, anon;
grant execute on function public.editar_pessoa(uuid,text,text) to authenticated;
