-- Bov Control — 03: Administrador também gerencia fazendas (16/12/2026)
-- Quem é Administrador em pelo menos uma fazenda pode criar fazendas novas
-- e vira Administrador da fazenda que criou. Editar e excluir: o dono do
-- sistema ou o Administrador daquela fazenda. Excluir continua bloqueado
-- quando a fazenda tem animais ou lançamentos.

create or replace function public.e_admin_algum()
returns boolean language sql stable security definer set search_path = public as $$
  select public.e_dono() or exists (select 1 from public.acessos where usuario = auth.uid() and nivel = 'admin')
$$;

drop policy if exists faz_ins on public.fazendas;
create policy faz_ins on public.fazendas for insert to authenticated with check (public.e_admin_algum());
drop policy if exists faz_upd on public.fazendas;
create policy faz_upd on public.fazendas for update to authenticated
  using (public.nivel(id) = 'admin') with check (public.nivel(id) = 'admin');

-- quem cria a fazenda (e não é o dono) vira Administrador dela
create or replace function public.fazenda_criada()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.e_dono() then
    insert into public.acessos (usuario, fazenda, nivel) values (auth.uid(), new.id, 'admin')
    on conflict (usuario, fazenda) do update set nivel = 'admin';
  end if;
  return new;
end $$;
drop trigger if exists depois_criar on public.fazendas;
create trigger depois_criar after insert on public.fazendas for each row execute function public.fazenda_criada();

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
       + (select count(*) from public.pasto_movs where fazenda = p_id)
    into n_lc;
  if n_an > 0 or n_lc > 0 then
    raise exception 'A fazenda tem % animais e % lançamentos. Transfira ou apague antes de excluir.', n_an, n_lc;
  end if;
  perform set_config('bov.apagando_fazenda', '1', true);
  delete from public.fazendas where id = p_id;
end $$;

revoke execute on function public.e_admin_algum() from anon;
revoke execute on function public.fazenda_criada() from anon, authenticated;
