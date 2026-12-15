-- Bov Control — 02: histórico de alterações, lotes, pastos, veterinária, fazendas
-- Aplicado depois de 01_estrutura.sql.

-- ---------- Fazendas: dados extras ----------
alter table public.fazendas add column if not exists municipio text;
alter table public.fazendas add column if not exists area_ha numeric;
alter table public.fazendas add column if not exists obs text;

-- quem cadastrou o animal
alter table public.animais add column if not exists criado_por uuid default auth.uid();

-- ---------- Lotes ----------
create table if not exists public.lotes (
  id uuid primary key default gen_random_uuid(),
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  nome text not null,
  obs text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(),
  unique (fazenda, nome)
);
insert into public.lotes (fazenda, nome, criado_por)
select distinct a.fazenda, a.lote, (select id from public.perfis where dono limit 1)
from public.animais a where coalesce(a.lote,'') <> ''
on conflict (fazenda, nome) do nothing;

-- ---------- Pastos ----------
create table if not exists public.pastos (
  id uuid primary key default gen_random_uuid(),
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  nome text not null,
  area_ha numeric check (area_ha is null or area_ha > 0),
  forrageira text,
  obs text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(),
  unique (fazenda, nome)
);
alter table public.animais add column if not exists pasto uuid references public.pastos(id) on delete set null;

create table if not exists public.pasto_movs (
  id uuid primary key default gen_random_uuid(),
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  animal text not null references public.animais(id) on delete cascade,
  data date not null,
  pasto_de uuid references public.pastos(id) on delete set null,
  pasto_para uuid references public.pastos(id) on delete set null,
  obs text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);

-- ---------- Veterinária ----------
create table if not exists public.medicamentos (
  id uuid primary key default gen_random_uuid(),
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  nome text not null,
  principio text,
  unidade text not null default 'ml',
  dose_padrao numeric check (dose_padrao is null or dose_padrao > 0),
  carencia_dias int,
  obs text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(),
  unique (fazenda, nome)
);

create table if not exists public.aplicacoes (
  id uuid primary key default gen_random_uuid(),
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  animal text not null references public.animais(id) on delete cascade,
  data date not null,
  tipo text not null default 'Medicamento' check (tipo in ('Medicamento','Procedimento')),
  medicamento uuid references public.medicamentos(id) on delete set null,
  dose numeric check (dose is null or dose > 0),
  via text,
  procedimento text,
  responsavel text,
  pesagem uuid references public.pesagens(id) on delete set null,
  despesa uuid references public.despesas(id) on delete set null,
  obs text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);

-- movimentos de estoque: compra (+), ajuste (+/-), perda (-), aplicação (-, automático)
create table if not exists public.estoque_movs (
  id uuid primary key default gen_random_uuid(),
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  medicamento uuid not null references public.medicamentos(id) on delete cascade,
  data date not null,
  quantidade numeric not null check (quantidade <> 0),
  motivo text not null default 'Compra' check (motivo in ('Compra','Ajuste','Perda','Aplicação')),
  aplicacao uuid unique references public.aplicacoes(id) on delete cascade,
  despesa uuid references public.despesas(id) on delete set null,
  obs text,
  criado_em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);

create index if not exists lotes_faz on public.lotes(fazenda);
create index if not exists pastos_faz on public.pastos(fazenda);
create index if not exists pmovs_faz on public.pasto_movs(fazenda);
create index if not exists pmovs_animal on public.pasto_movs(animal);
create index if not exists meds_faz on public.medicamentos(fazenda);
create index if not exists apl_faz on public.aplicacoes(fazenda);
create index if not exists apl_animal on public.aplicacoes(animal);
create index if not exists estq_faz on public.estoque_movs(fazenda);

-- baixa automática no estoque a cada aplicação de medicamento
create or replace function public.apl_estoque() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.medicamento is not distinct from old.medicamento
     and new.dose is not distinct from old.dose and new.data = old.data then
    return new;
  end if;
  delete from public.estoque_movs where aplicacao = new.id;
  if new.medicamento is not null and coalesce(new.dose,0) > 0 then
    insert into public.estoque_movs (fazenda, medicamento, data, quantidade, motivo, aplicacao, criado_por)
    select m.fazenda, m.id, new.data, -new.dose, 'Aplicação', new.id, new.criado_por
    from public.medicamentos m where m.id = new.medicamento;
  end if;
  return new;
end $$;
drop trigger if exists apl_estoque on public.aplicacoes;
create trigger apl_estoque after insert or update on public.aplicacoes
  for each row execute function public.apl_estoque();
revoke execute on function public.apl_estoque() from public, anon, authenticated;

-- ---------- Histórico de alterações ----------
create table if not exists public.historico (
  id bigserial primary key,
  fazenda uuid,
  tabela text not null,
  registro text,
  acao text not null check (acao in ('insert','update','delete')),
  antes jsonb,
  depois jsonb,
  usuario uuid default auth.uid(),
  usuario_nome text,
  em timestamptz not null default now()
);
create index if not exists hist_faz on public.historico(fazenda, em desc);
create index if not exists hist_reg on public.historico(registro);

create or replace function public.registra_historico() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb; n jsonb; a jsonb := '{}'; d jsonb := '{}'; k text; f uuid; reg text; u uuid := auth.uid();
begin
  if current_setting('bov.silencio', true) = '1' then return null; end if;
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(n) loop
      if k not in ('atualizado_em') and (o->k) is distinct from (n->k) then
        a := a || jsonb_build_object(k, o->k); d := d || jsonb_build_object(k, n->k);
      end if;
    end loop;
    if d = '{}'::jsonb then return null; end if;
  else
    a := o; d := n;
  end if;
  if tg_table_name = 'fazendas' then f := coalesce(n->>'id', o->>'id')::uuid;
  else f := coalesce(n->>'fazenda', o->>'fazenda')::uuid; end if;
  reg := coalesce(n->>'id', o->>'id', n->>'usuario', o->>'usuario');
  insert into public.historico (fazenda, tabela, registro, acao, antes, depois, usuario, usuario_nome)
  values (f, tg_table_name, reg, lower(tg_op),
          case when tg_op = 'INSERT' then null else a end,
          case when tg_op = 'DELETE' then null else d end,
          u, (select coalesce(nome, email) from public.perfis where id = u));
  return null;
end $$;
revoke execute on function public.registra_historico() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['fazendas','acessos','animais','pesagens','movs','repro','despesas',
                           'lotes','pastos','pasto_movs','medicamentos','aplicacoes','estoque_movs'] loop
    execute format('drop trigger if exists hist on public.%I', t);
    execute format('create trigger hist after insert or update or delete on public.%I for each row execute function public.registra_historico()', t);
  end loop;
end $$;

-- ---------- Nomes de quem lançou (visível para quem tem acesso) ----------
create or replace function public.nomes_pessoas() returns table (id uuid, nome text)
language sql stable security definer set search_path = public as $$
  select p.id, coalesce(p.nome, p.email) from public.perfis p
  where auth.uid() is not null and (
    p.id = auth.uid() or p.dono or public.e_dono()
    or exists (select 1 from public.acessos x where x.usuario = p.id and public.pode_ler(x.fazenda)))
$$;
revoke execute on function public.nomes_pessoas() from public, anon;
grant execute on function public.nomes_pessoas() to authenticated;

-- ---------- Mover animal: lote, pasto e/ou fazenda ----------
-- p: {animal, lote?, pasto?, fazenda?, data?, obs?, mov_id?, pmov_id?}
-- As chaves presentes indicam o que muda. mov_id/pmov_id tornam a chamada segura para repetir (fila sem internet).
create or replace function public.mover_animal(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  a public.animais; dest uuid; transf boolean; novo_lote text; novo_pasto uuid; dt date;
  m public.movs; pm public.pasto_movs; fde text; fpara text; v_obs text := nullif(trim(p->>'obs'),'');
  v_mov uuid := nullif(p->>'mov_id','')::uuid; v_pmov uuid := nullif(p->>'pmov_id','')::uuid;
begin
  if (v_mov is not null and exists (select 1 from public.movs where id = v_mov))
     or (v_pmov is not null and exists (select 1 from public.pasto_movs where id = v_pmov)) then
    return jsonb_build_object('repetida', true);
  end if;
  select * into a from public.animais where id = p->>'animal' for update;
  if a.id is null then raise exception 'Animal não encontrado'; end if;
  if not public.pode_lancar(a.fazenda) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  dest := coalesce(nullif(p->>'fazenda','')::uuid, a.fazenda);
  transf := dest <> a.fazenda;
  if transf then
    if not public.pode_editar(a.fazenda) then raise exception 'Só Administrador ou Gerente pode transferir animal de fazenda' using errcode = '42501'; end if;
    if not public.pode_lancar(dest) then raise exception 'Sem permissão na fazenda de destino' using errcode = '42501'; end if;
    if exists (select 1 from public.animais where fazenda = dest and lower(brinco) = lower(a.brinco)) then
      raise exception 'Já existe um animal com o brinco % na fazenda de destino', a.brinco;
    end if;
  end if;
  novo_lote := case when p ? 'lote' then nullif(trim(p->>'lote'),'') else a.lote end;
  if novo_lote is not null and (transf or novo_lote is distinct from a.lote)
     and not exists (select 1 from public.lotes where fazenda = dest and nome = novo_lote) then
    raise exception 'O lote % não está cadastrado nesta fazenda', novo_lote;
  end if;
  novo_pasto := case when p ? 'pasto' then nullif(p->>'pasto','')::uuid when transf then null else a.pasto end;
  if novo_pasto is not null and not exists (select 1 from public.pastos where id = novo_pasto and fazenda = dest) then
    raise exception 'Pasto não encontrado nesta fazenda';
  end if;
  if not transf and novo_lote is not distinct from a.lote and novo_pasto is not distinct from a.pasto then
    raise exception 'Nada a alterar';
  end if;
  dt := coalesce(nullif(p->>'data','')::date, (now() at time zone 'America/Sao_Paulo')::date);
  select nome into fde from public.fazendas where id = a.fazenda;
  select nome into fpara from public.fazendas where id = dest;
  if transf then
    perform set_config('bov.silencio', '1', true);
    update public.pesagens set fazenda = dest where animal = a.id;
    update public.movs set fazenda = dest where animal = a.id;
    update public.repro set fazenda = dest where animal = a.id;
    update public.pasto_movs set fazenda = dest where animal = a.id;
    update public.aplicacoes set fazenda = dest where animal = a.id;
    perform set_config('bov.silencio', '0', true);
  end if;
  update public.animais set fazenda = dest, lote = novo_lote, pasto = novo_pasto, atualizado_em = now() where id = a.id;
  if transf or novo_lote is distinct from a.lote then
    insert into public.movs (id, fazenda, animal, data, lote_de, lote_para, faz_de, faz_para, obs)
    values (coalesce(v_mov, gen_random_uuid()), dest, a.id, dt, a.lote, novo_lote, fde, fpara, v_obs)
    returning * into m;
  end if;
  if novo_pasto is distinct from a.pasto then
    insert into public.pasto_movs (id, fazenda, animal, data, pasto_de, pasto_para, obs)
    values (coalesce(v_pmov, gen_random_uuid()), dest, a.id, dt, a.pasto, novo_pasto, v_obs)
    returning * into pm;
  end if;
  return jsonb_build_object('animal', (select to_jsonb(x) from public.animais x where x.id = a.id),
                            'mov', case when m.id is null then null else to_jsonb(m) end,
                            'pmov', case when pm.id is null then null else to_jsonb(pm) end);
end $$;
revoke execute on function public.mover_animal(jsonb) from public, anon;
grant execute on function public.mover_animal(jsonb) to authenticated;

-- ---------- Renomear lote (atualiza os animais) ----------
create or replace function public.renomear_lote(p_id uuid, p_nome text) returns void
language plpgsql security definer set search_path = public as $$
declare l public.lotes; v text := nullif(trim(p_nome),'');
begin
  select * into l from public.lotes where id = p_id;
  if l.id is null then raise exception 'Lote não encontrado'; end if;
  if not public.pode_editar(l.fazenda) then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if v is null then raise exception 'Informe o nome do lote'; end if;
  if v = l.nome then return; end if;
  if exists (select 1 from public.lotes where fazenda = l.fazenda and nome = v) then raise exception 'Já existe um lote com esse nome'; end if;
  update public.lotes set nome = v where id = l.id;
  update public.animais set lote = v, atualizado_em = now() where fazenda = l.fazenda and lote = l.nome;
end $$;
revoke execute on function public.renomear_lote(uuid, text) from public, anon;
grant execute on function public.renomear_lote(uuid, text) to authenticated;

-- não deixa apagar lote com animais
create or replace function public.lote_vazio() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('bov.apagando_fazenda', true) = '1' then return old; end if;
  if exists (select 1 from public.animais where fazenda = old.fazenda and lote = old.nome) then
    raise exception 'O lote % ainda tem animais. Mova os animais antes de excluir.', old.nome;
  end if;
  return old;
end $$;
drop trigger if exists lote_vazio on public.lotes;
create trigger lote_vazio before delete on public.lotes for each row execute function public.lote_vazio();
revoke execute on function public.lote_vazio() from public, anon, authenticated;

-- ---------- Excluir fazenda (só o dono, só sem animais/lançamentos) ----------
create or replace function public.excluir_fazenda(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare n_an int; n_lc int;
begin
  if not public.e_dono() then raise exception 'Só o dono do sistema pode excluir fazendas'; end if;
  if not exists (select 1 from public.fazendas where id = p_id) then raise exception 'Fazenda não encontrada'; end if;
  select count(*) into n_an from public.animais where fazenda = p_id;
  select (select count(*) from public.pesagens where fazenda = p_id) + (select count(*) from public.movs where fazenda = p_id)
       + (select count(*) from public.repro where fazenda = p_id) + (select count(*) from public.despesas where fazenda = p_id)
       + (select count(*) from public.aplicacoes where fazenda = p_id) + (select count(*) from public.estoque_movs where fazenda = p_id)
       + (select count(*) from public.pasto_movs where fazenda = p_id)
    into n_lc;
  if n_an > 0 or n_lc > 0 then
    raise exception 'A fazenda tem % animais e % lançamentos. Transfira ou apague antes de excluir.', n_an, n_lc;
  end if;
  perform set_config('bov.apagando_fazenda', '1', true);
  delete from public.fazendas where id = p_id;
end $$;
revoke execute on function public.excluir_fazenda(uuid) from public, anon;
grant execute on function public.excluir_fazenda(uuid) to authenticated;
drop policy if exists faz_del on public.fazendas;

-- ---------- Regras de acesso (RLS) ----------
alter table public.lotes        enable row level security;
alter table public.pastos       enable row level security;
alter table public.pasto_movs   enable row level security;
alter table public.medicamentos enable row level security;
alter table public.aplicacoes   enable row level security;
alter table public.estoque_movs enable row level security;
alter table public.historico    enable row level security;

do $$
declare t text;
begin
  -- cadastros: todos com acesso veem; Administrador e Gerente criam, editam e excluem
  foreach t in array array['lotes','pastos','medicamentos'] loop
    execute format('drop policy if exists %1$s_sel on public.%1$I', t);
    execute format('create policy %1$s_sel on public.%1$I for select to authenticated using (public.pode_ler(fazenda))', t);
    execute format('drop policy if exists %1$s_ins on public.%1$I', t);
    execute format('create policy %1$s_ins on public.%1$I for insert to authenticated with check (public.pode_editar(fazenda))', t);
    execute format('drop policy if exists %1$s_upd on public.%1$I', t);
    execute format('create policy %1$s_upd on public.%1$I for update to authenticated using (public.pode_editar(fazenda)) with check (public.pode_editar(fazenda))', t);
    execute format('drop policy if exists %1$s_del on public.%1$I', t);
    execute format('create policy %1$s_del on public.%1$I for delete to authenticated using (public.pode_editar(fazenda))', t);
  end loop;
end $$;

drop policy if exists pm_sel on public.pasto_movs;
create policy pm_sel on public.pasto_movs for select to authenticated using (public.pode_ler(fazenda));
drop policy if exists pm_del on public.pasto_movs;
create policy pm_del on public.pasto_movs for delete to authenticated using (public.pode_editar(fazenda));

drop policy if exists ap_sel on public.aplicacoes;
create policy ap_sel on public.aplicacoes for select to authenticated using (public.pode_ler(fazenda));
drop policy if exists ap_ins on public.aplicacoes;
create policy ap_ins on public.aplicacoes for insert to authenticated with check (
  public.pode_editar(fazenda)
  and exists (select 1 from public.animais a where a.id = animal and a.fazenda = aplicacoes.fazenda)
  and (medicamento is null or exists (select 1 from public.medicamentos m where m.id = medicamento and m.fazenda = aplicacoes.fazenda)));
drop policy if exists ap_upd on public.aplicacoes;
create policy ap_upd on public.aplicacoes for update to authenticated using (public.pode_editar(fazenda)) with check (
  public.pode_editar(fazenda)
  and (medicamento is null or exists (select 1 from public.medicamentos m where m.id = medicamento and m.fazenda = aplicacoes.fazenda)));
drop policy if exists ap_del on public.aplicacoes;
create policy ap_del on public.aplicacoes for delete to authenticated using (public.pode_editar(fazenda));

drop policy if exists eq_sel on public.estoque_movs;
create policy eq_sel on public.estoque_movs for select to authenticated using (public.pode_ler(fazenda));
drop policy if exists eq_ins on public.estoque_movs;
create policy eq_ins on public.estoque_movs for insert to authenticated with check (
  public.pode_editar(fazenda) and motivo <> 'Aplicação' and aplicacao is null
  and exists (select 1 from public.medicamentos m where m.id = medicamento and m.fazenda = estoque_movs.fazenda));
drop policy if exists eq_upd on public.estoque_movs;
create policy eq_upd on public.estoque_movs for update to authenticated using (public.pode_editar(fazenda) and motivo <> 'Aplicação')
  with check (public.pode_editar(fazenda) and motivo <> 'Aplicação' and aplicacao is null);
drop policy if exists eq_del on public.estoque_movs;
create policy eq_del on public.estoque_movs for delete to authenticated using (public.pode_editar(fazenda) and motivo <> 'Aplicação');

drop policy if exists hi_sel on public.historico;
create policy hi_sel on public.historico for select to authenticated using (
  case when fazenda is null then public.e_dono() else public.nivel(fazenda) = 'admin' end);

-- ---------- Tempo real ----------
do $$
declare t text;
begin
  foreach t in array array['lotes','pastos','pasto_movs','medicamentos','aplicacoes','estoque_movs','fazendas'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
