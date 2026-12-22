-- Bov Control — permissões editáveis por nível e por pessoa (21/12/2026)
-- ORDEM: depende do arquivo 06 (contas a pagar e metas), já aplicado em 22/12/2026.
-- Só o dono do sistema edita. Valem para todas as fazendas; o nível de cada pessoa continua sendo por fazenda.
-- Tudo aditivo: sem nada editado, cada nível continua podendo exatamente o que podia antes.

-- ATENÇÃO: conferir se já foi aplicado no Supabase (migração permissoes_por_nivel_e_pessoa). A Homologação funciona com ou sem ele.
-- ---------- Onde ficam guardadas ----------
alter table public.perfis add column if not exists permissoes jsonb not null default '{}'::jsonb; -- exceções da pessoa
insert into public.config (chave, valor) values ('permissoes_niveis', '{}'::jsonb) on conflict (chave) do nothing; -- diferenças do padrão, por nível

-- ---------- Padrão de cada nível (a mesma tabela está em PERMS, no app.js) ----------
create or replace function public.perm_padrao(p_nivel text, p_chave text) returns boolean
language sql immutable set search_path = public as $$
  select case
    when p_chave in ('painel','exportar','vet_ver','repro_ver') then p_nivel in ('admin','gerente','operador','consulta')
    when p_chave in ('pesagem_lancar','mover','repro_lancar') then p_nivel in ('admin','gerente','operador')
    when p_chave = 'desp_ver' then p_nivel in ('admin','gerente','consulta')
    when p_chave in ('animais_editar','animais_excluir','pesagem_excluir','transferir','lotes','vet_lancar','repro_excluir','desp_editar') then p_nivel in ('admin','gerente')
    when p_chave in ('hist_ver','acessos','fazendas') then p_nivel = 'admin'
    else false end
$$;

-- Permissão que depende de outra (não dá para lançar despesa sem ver despesas, por exemplo)
create or replace function public.perm_depende(p_chave text) returns text
language sql immutable set search_path = public as $$
  select case p_chave when 'vet_lancar' then 'vet_ver' when 'repro_lancar' then 'repro_ver' when 'repro_excluir' then 'repro_ver'
    when 'desp_editar' then 'desp_ver' when 'transferir' then 'mover' end
$$;

-- Pessoa logada pode fazer isso nesta fazenda? Dono: tudo. Senão: exceção da pessoa > nível editado > padrão do nível
create or replace function public.tem_perm(f uuid, p_chave text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare p public.perfis; n text; cfg jsonb; dep text; r boolean;
begin
  if auth.uid() is null then return false; end if;
  select * into p from public.perfis where id = auth.uid();
  if p.id is null then return false; end if;
  if p.dono then return true; end if;
  select nivel into n from public.acessos where usuario = p.id and fazenda = f;
  if n is null then return false; end if;
  select valor -> n into cfg from public.config where chave = 'permissoes_niveis';
  r := coalesce((p.permissoes ->> p_chave)::boolean, (cfg ->> p_chave)::boolean, public.perm_padrao(n, p_chave));
  dep := public.perm_depende(p_chave);
  if r and dep is not null then
    r := coalesce((p.permissoes ->> dep)::boolean, (cfg ->> dep)::boolean, public.perm_padrao(n, dep));
  end if;
  return coalesce(r, false);
end $$;

create or replace function public.tem_perm_alguma(p_chave text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.e_dono() or exists (select 1 from public.acessos a where a.usuario = auth.uid() and public.tem_perm(a.fazenda, p_chave))
$$;

revoke execute on function public.tem_perm(uuid, text), public.tem_perm_alguma(text) from public, anon;
grant execute on function public.tem_perm(uuid, text), public.tem_perm_alguma(text) to authenticated;

-- ---------- Gravar (só o dono) ----------
create or replace function public.perm_valida(p jsonb) returns boolean
language sql immutable set search_path = public as $$
  select jsonb_typeof(p) = 'object' and not exists (
    select 1 from jsonb_each(p) e where jsonb_typeof(e.value) <> 'boolean' or e.key not in
      ('painel','exportar','animais_editar','animais_excluir','pesagem_lancar','pesagem_excluir','mover','transferir','lotes',
       'vet_ver','vet_lancar','repro_ver','repro_lancar','repro_excluir','desp_ver','desp_editar','hist_ver','acessos','fazendas'))
$$;

create or replace function public.salvar_permissoes_nivel(p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if not public.e_dono() then raise exception 'Só o dono do sistema pode mudar as permissões'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Permissões inválidas'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('admin','gerente','operador','consulta') or not public.perm_valida(p -> k) then raise exception 'Permissões inválidas'; end if;
  end loop;
  insert into public.config (chave, valor) values ('permissoes_niveis', p) on conflict (chave) do update set valor = excluded.valor;
end $$;

create or replace function public.salvar_permissoes_pessoa(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.e_dono() then raise exception 'Só o dono do sistema pode mudar as permissões'; end if;
  if p is null or not public.perm_valida(p) then raise exception 'Permissões inválidas'; end if;
  update public.perfis set permissoes = p where id = p_id and not dono;
  if not found then raise exception 'Pessoa não encontrada'; end if;
end $$;
revoke execute on function public.salvar_permissoes_nivel(jsonb), public.salvar_permissoes_pessoa(uuid, jsonb) from public, anon;
grant execute on function public.salvar_permissoes_nivel(jsonb), public.salvar_permissoes_pessoa(uuid, jsonb) to authenticated;

-- ---------- Regras de acesso ----------
alter policy an_ins on public.animais with check (public.tem_perm(fazenda, 'animais_editar'));
alter policy an_upd on public.animais using (public.tem_perm(fazenda, 'animais_editar')) with check (public.tem_perm(fazenda, 'animais_editar'));
alter policy an_del on public.animais using (public.tem_perm(fazenda, 'animais_excluir'));

alter policy pe_ins on public.pesagens with check (public.tem_perm(fazenda, 'pesagem_lancar')
  and exists (select 1 from public.animais a where a.id = pesagens.animal and a.fazenda = pesagens.fazenda));
alter policy pe_upd on public.pesagens using (public.tem_perm(fazenda, 'pesagem_excluir')) with check (public.tem_perm(fazenda, 'pesagem_excluir'));
alter policy pe_del on public.pesagens using (public.tem_perm(fazenda, 'pesagem_excluir'));

alter policy mv_del on public.movs using (public.tem_perm(fazenda, 'animais_excluir'));
alter policy pm_del on public.pasto_movs using (public.tem_perm(fazenda, 'animais_excluir'));

alter policy lotes_ins on public.lotes with check (public.tem_perm(fazenda, 'lotes'));
alter policy lotes_upd on public.lotes using (public.tem_perm(fazenda, 'lotes')) with check (public.tem_perm(fazenda, 'lotes'));
alter policy lotes_del on public.lotes using (public.tem_perm(fazenda, 'lotes'));
alter policy pastos_ins on public.pastos with check (public.tem_perm(fazenda, 'lotes'));
alter policy pastos_upd on public.pastos using (public.tem_perm(fazenda, 'lotes')) with check (public.tem_perm(fazenda, 'lotes'));
alter policy pastos_del on public.pastos using (public.tem_perm(fazenda, 'lotes'));

alter policy medicamentos_sel on public.medicamentos using (public.tem_perm(fazenda, 'vet_ver'));
alter policy medicamentos_ins on public.medicamentos with check (public.tem_perm(fazenda, 'vet_lancar'));
alter policy medicamentos_upd on public.medicamentos using (public.tem_perm(fazenda, 'vet_lancar')) with check (public.tem_perm(fazenda, 'vet_lancar'));
alter policy medicamentos_del on public.medicamentos using (public.tem_perm(fazenda, 'vet_lancar'));

alter policy ap_sel on public.aplicacoes using (public.tem_perm(fazenda, 'vet_ver'));
alter policy ap_ins on public.aplicacoes with check (public.tem_perm(fazenda, 'vet_lancar')
  and exists (select 1 from public.animais a where a.id = aplicacoes.animal and a.fazenda = aplicacoes.fazenda)
  and (medicamento is null or exists (select 1 from public.medicamentos m where m.id = aplicacoes.medicamento and m.fazenda = aplicacoes.fazenda)));
alter policy ap_upd on public.aplicacoes using (public.tem_perm(fazenda, 'vet_lancar')) with check (public.tem_perm(fazenda, 'vet_lancar')
  and (medicamento is null or exists (select 1 from public.medicamentos m where m.id = aplicacoes.medicamento and m.fazenda = aplicacoes.fazenda)));
alter policy ap_del on public.aplicacoes using (public.tem_perm(fazenda, 'vet_lancar'));

alter policy eq_sel on public.estoque_movs using (public.tem_perm(fazenda, 'vet_ver'));
alter policy eq_ins on public.estoque_movs with check (public.tem_perm(fazenda, 'vet_lancar') and motivo <> 'Aplicação' and aplicacao is null
  and exists (select 1 from public.medicamentos m where m.id = estoque_movs.medicamento and m.fazenda = estoque_movs.fazenda));
alter policy eq_upd on public.estoque_movs using (public.tem_perm(fazenda, 'vet_lancar') and motivo <> 'Aplicação')
  with check (public.tem_perm(fazenda, 'vet_lancar') and motivo <> 'Aplicação' and aplicacao is null);
alter policy eq_del on public.estoque_movs using (public.tem_perm(fazenda, 'vet_lancar') and motivo <> 'Aplicação');

alter policy rp_sel on public.repro using (public.tem_perm(fazenda, 'repro_ver'));
alter policy rp_ins on public.repro with check (public.tem_perm(fazenda, 'repro_lancar')
  and exists (select 1 from public.animais a where a.id = repro.animal and a.fazenda = repro.fazenda));
alter policy rp_upd on public.repro using (public.tem_perm(fazenda, 'repro_lancar')) with check (public.tem_perm(fazenda, 'repro_lancar')
  and exists (select 1 from public.animais a where a.id = repro.animal and a.fazenda = repro.fazenda));
alter policy rp_del on public.repro using (public.tem_perm(fazenda, 'repro_excluir'));

alter policy de_sel on public.despesas using (public.tem_perm(fazenda, 'desp_ver'));
alter policy de_ins on public.despesas with check (public.tem_perm(fazenda, 'desp_editar'));
alter policy de_upd on public.despesas using (public.tem_perm(fazenda, 'desp_editar')) with check (public.tem_perm(fazenda, 'desp_editar'));
alter policy de_del on public.despesas using (public.tem_perm(fazenda, 'desp_editar'));
-- contas a pagar e metas (arquivo 06, 22/12/2026): mesmas permissões das despesas
alter policy contas_sel on public.contas using (public.tem_perm(fazenda, 'desp_ver'));
alter policy contas_ins on public.contas with check (public.tem_perm(fazenda, 'desp_editar'));
alter policy contas_upd on public.contas using (public.tem_perm(fazenda, 'desp_editar')) with check (public.tem_perm(fazenda, 'desp_editar'));
alter policy contas_del on public.contas using (public.tem_perm(fazenda, 'desp_editar'));
alter policy metas_sel on public.metas using (public.tem_perm(fazenda, 'desp_ver'));
alter policy metas_ins on public.metas with check (public.tem_perm(fazenda, 'desp_editar'));
alter policy metas_upd on public.metas using (public.tem_perm(fazenda, 'desp_editar')) with check (public.tem_perm(fazenda, 'desp_editar'));
alter policy metas_del on public.metas using (public.tem_perm(fazenda, 'desp_editar'));

-- Histórico: quem não vê despesas, reprodução ou veterinária também não vê isso no histórico
alter policy hi_sel on public.historico using (case when fazenda is null then public.e_dono()
  else public.tem_perm(fazenda, 'hist_ver')
    and (tabela not in ('despesas','contas','metas') or public.tem_perm(fazenda, 'desp_ver'))
    and (tabela <> 'repro' or public.tem_perm(fazenda, 'repro_ver'))
    and (tabela not in ('medicamentos','aplicacoes','estoque_movs') or public.tem_perm(fazenda, 'vet_ver')) end);

alter policy ac_sel on public.acessos using (usuario = auth.uid() or public.tem_perm(fazenda, 'acessos'));
alter policy ac_ins on public.acessos with check (public.tem_perm(fazenda, 'acessos'));
alter policy ac_upd on public.acessos using (public.tem_perm(fazenda, 'acessos')) with check (public.tem_perm(fazenda, 'acessos'));
alter policy ac_del on public.acessos using (public.tem_perm(fazenda, 'acessos'));
alter policy perf_sel on public.perfis using (id = auth.uid() or public.tem_perm_alguma('acessos'));

alter policy faz_ins on public.fazendas with check (public.tem_perm_alguma('fazendas'));
alter policy faz_upd on public.fazendas using (public.tem_perm(id, 'fazendas')) with check (public.tem_perm(id, 'fazendas'));

-- ---------- Proteções ----------
-- Ninguém muda o próprio nível, e só Administrador (ou o dono) dá ou tira o nível Administrador
create or replace function public.protege_acesso() returns trigger
language plpgsql security definer set search_path = public as $$
declare f uuid;
begin
  if auth.uid() is null or public.e_dono() or current_setting('bov.nova_fazenda', true) = '1' or current_setting('bov.apagando_fazenda', true) = '1' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if (tg_op <> 'INSERT' and old.usuario = auth.uid()) or (tg_op <> 'DELETE' and new.usuario = auth.uid()) then
    raise exception 'Você não pode mudar o seu próprio acesso';
  end if;
  if (tg_op <> 'INSERT' and old.nivel = 'admin' and public.nivel(old.fazenda) is distinct from 'admin')
     or (tg_op <> 'DELETE' and new.nivel = 'admin' and public.nivel(new.fazenda) is distinct from 'admin') then
    raise exception 'Só um Administrador pode dar ou tirar o nível Administrador';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists protege_acesso on public.acessos;
create trigger protege_acesso before insert or update or delete on public.acessos for each row execute function public.protege_acesso();

create or replace function public.fazenda_criada() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.e_dono() then
    perform set_config('bov.nova_fazenda', '1', true);
    insert into public.acessos (usuario, fazenda, nivel) values (auth.uid(), new.id, 'admin')
    on conflict (usuario, fazenda) do update set nivel = 'admin';
    perform set_config('bov.nova_fazenda', '0', true);
  end if;
  return new;
end $$;

-- Lote, pasto e fazenda do animal só mudam com a permissão própria, mesmo para quem edita o cadastro
create or replace function public.protege_movimento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or current_setting('bov.renomeando', true) = '1' then return new; end if;
  if new.fazenda is distinct from old.fazenda and not public.tem_perm(old.fazenda, 'transferir') then
    raise exception 'Sem permissão para transferir animal de fazenda' using errcode = '42501';
  end if;
  if (new.lote is distinct from old.lote or new.pasto is distinct from old.pasto) and not public.tem_perm(old.fazenda, 'mover') then
    raise exception 'Sem permissão para mudar lote ou pasto' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists protege_movimento on public.animais;
create trigger protege_movimento before update on public.animais for each row execute function public.protege_movimento();
revoke execute on function public.protege_acesso(), public.protege_movimento() from public, anon, authenticated;

-- ---------- Funções que já existiam: trocam a checagem de nível pela permissão ----------
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.mover_animal(jsonb)'::regprocedure);
  n := replace(d, 'public.pode_lancar(a.fazenda)', 'public.tem_perm(a.fazenda, ''mover'')');
  n := replace(n, 'public.pode_editar(a.fazenda)', 'public.tem_perm(a.fazenda, ''transferir'')');
  n := replace(n, 'public.pode_lancar(dest)', 'public.tem_perm(dest, ''mover'')');
  n := replace(n, 'Só Administrador ou Gerente pode transferir animal de fazenda', 'Sem permissão para transferir animal de fazenda');
  if n ~ 'pode_(lancar|editar)' then raise exception 'mover_animal: troca incompleta'; end if;
  execute n;
  d := pg_get_functiondef('public.mover_lote(text,text,text)'::regprocedure);
  n := replace(d, 'public.pode_lancar(a.fazenda)', 'public.tem_perm(a.fazenda, ''mover'')');
  if n ~ 'pode_(lancar|editar)' then raise exception 'mover_lote: troca incompleta'; end if;
  execute n;
  d := pg_get_functiondef('public.renomear_lote(uuid,text)'::regprocedure);
  n := replace(d, 'public.pode_editar(l.fazenda)', 'public.tem_perm(l.fazenda, ''lotes'')');
  if n !~ 'bov.renomeando' then
    n := replace(n, '  update public.animais set lote = v,', E'  perform set_config(''bov.renomeando'', ''1'', true);\n  update public.animais set lote = v,');
    n := replace(n, 'and lote = l.nome;', E'and lote = l.nome;\n  perform set_config(''bov.renomeando'', ''0'', true);');
  end if;
  if n ~ 'pode_(lancar|editar)' or n !~ 'bov.renomeando'', ''0' then raise exception 'renomear_lote: troca incompleta'; end if;
  execute n;
  d := pg_get_functiondef('public.excluir_fazenda(uuid)'::regprocedure);
  n := replace(d, 'public.nivel(p_id) is distinct from ''admin''', 'not public.tem_perm(p_id, ''fazendas'')');
  n := replace(n, 'Só o dono do sistema ou o Administrador desta fazenda pode excluí-la', 'Sem permissão para excluir esta fazenda');
  if n !~ 'tem_perm' then raise exception 'excluir_fazenda: troca incompleta'; end if;
  execute n;
end $$;

-- ---------- Avisar os aparelhos na hora ----------
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'config') then
    alter publication supabase_realtime add table public.config; end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'perfis') then
    alter publication supabase_realtime add table public.perfis; end if;
end $$;
