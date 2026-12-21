-- Bov Control — categoria das despesas (21/12/2026). Aplicado em 21/12/2026.
-- A lista inicial fica no app (CATD, em app.js); categorias novas nascem ao lançar.
alter table public.despesas add column if not exists categoria text;
