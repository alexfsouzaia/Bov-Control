-- Bov Control — 06: contas a pagar e metas de gasto (22/12/2026)
-- AINDA NÃO APLICADO (22/12/2026): aguardando confirmação do Alex. Aplicar antes do arquivo 04. Sem ele, o app só esconde contas e metas.
-- Só acrescenta tabelas; nada do que já existia muda. A Produção continua funcionando igual.
-- Conta a pagar fica fora de "despesas" até ser paga; ao pagar, vira uma despesa ligada a ela.
-- Pendente = despesa vazia. Se a despesa do pagamento for excluída, a conta volta a ficar pendente.

create table if not exists public.contas (
  id uuid primary key default gen_random_uuid(),
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  descricao text not null,
  valor numeric not null check (valor > 0),
  vencimento date not null,
  categoria text not null,
  lote text,
  despesa uuid references public.despesas(id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid()
);
create index if not exists contas_faz on public.contas(fazenda);
create index if not exists contas_desp on public.contas(despesa);

create table if not exists public.metas (
  id uuid primary key default gen_random_uuid(),
  fazenda uuid not null references public.fazendas(id) on delete cascade,
  categoria text not null,
  valor numeric not null check (valor > 0), -- limite por mês
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  criado_por uuid default auth.uid(),
  unique (fazenda, categoria)
);

-- ---------- Regras de acesso: as mesmas das despesas ----------
alter table public.contas enable row level security;
alter table public.metas  enable row level security;
revoke all on public.contas, public.metas from anon;
grant select, insert, update, delete on public.contas, public.metas to authenticated;

do $$
declare t text;
begin
  foreach t in array array['contas','metas'] loop
    execute format('drop policy if exists %1$s_sel on public.%1$I', t);
    execute format('create policy %1$s_sel on public.%1$I for select to authenticated using (public.pode_ver_despesas(fazenda))', t);
    execute format('drop policy if exists %1$s_ins on public.%1$I', t);
    execute format('create policy %1$s_ins on public.%1$I for insert to authenticated with check (public.pode_editar(fazenda))', t);
    execute format('drop policy if exists %1$s_upd on public.%1$I', t);
    execute format('create policy %1$s_upd on public.%1$I for update to authenticated using (public.pode_editar(fazenda)) with check (public.pode_editar(fazenda))', t);
    execute format('drop policy if exists %1$s_del on public.%1$I', t);
    execute format('create policy %1$s_del on public.%1$I for delete to authenticated using (public.pode_editar(fazenda))', t);
    execute format('drop trigger if exists hist on public.%I', t);
    execute format('create trigger hist after insert or update or delete on public.%I for each row execute function public.registra_historico()', t);
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Pagar conta: cria a despesa e baixa a conta de uma vez ----------
-- Roda com as permissões de quem chama (as regras acima valem). Repetir a mesma chamada não duplica;
-- se outra pessoa já pagou, recusa.
create or replace function public.pagar_conta(p_id uuid, p_despesa uuid, p_data date, p_valor numeric) returns void
language plpgsql security invoker set search_path = public as $$
declare c public.contas;
begin
  select * into c from public.contas where id = p_id for update;
  if c.id is null then raise exception 'Conta não encontrada ou sem permissão'; end if;
  if c.despesa = p_despesa then return; end if;
  if c.despesa is not null then raise exception 'Esta conta já foi paga'; end if;
  insert into public.despesas (id, fazenda, data, tipo, valor, lote, obs, categoria)
  values (p_despesa, c.fazenda, p_data, 'Gasto', p_valor, c.lote, c.descricao, c.categoria);
  update public.contas set despesa = p_despesa, atualizado_em = now() where id = p_id;
end $$;
revoke execute on function public.pagar_conta(uuid, uuid, date, numeric) from public, anon;
grant execute on function public.pagar_conta(uuid, uuid, date, numeric) to authenticated;

-- ---------- Excluir fazenda: contas também contam como lançamento ----------
create or replace function public.excluir_fazenda(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare n_an int; n_lc int;
begin
  if not exists (select 1 from public.fazendas where id = p_id) then raise exception 'Fazenda não encontrada'; end if;
  if public.nivel(p_id) is distinct from 'admin' then raise exception 'Só o dono do sistema ou o Administrador desta fazenda pode excluí-la'; end if;
  select count(*) into n_an from public.animais where fazenda = p_id;
  select (select count(*) from public.pesagens where fazenda = p_id) + (select count(*) from public.movs where fazenda = p_id)
       + (select count(*) from public.repro where fazenda = p_id) + (select count(*) from public.despesas where fazenda = p_id)
       + (select count(*) from public.aplicacoes where fazenda = p_id) + (select count(*) from public.estoque_movs where fazenda = p_id)
       + (select count(*) from public.pasto_movs where fazenda = p_id) + (select count(*) from public.contas where fazenda = p_id)
    into n_lc;
  if n_an > 0 or n_lc > 0 then
    raise exception 'A fazenda tem % animais e % lançamentos. Transfira ou apague antes de excluir.', n_an, n_lc;
  end if;
  perform set_config('bov.apagando_fazenda', '1', true);
  delete from public.fazendas where id = p_id;
end $$;
