-- Romance de Cavalaria · perfil da conta (perfil.html) e foto (Supabase Storage, balde "avatares")
-- Rode uma vez no Supabase: SQL Editor → New query → cole tudo → Run. Pode rodar de novo: nada é apagado.
-- Cada conta lê e muda só o próprio perfil. Cartões NUNCA ficam aqui: quem guarda cartão é o gateway de pagamento.

create table if not exists public.perfis (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  nome text check (nome is null or char_length(btrim(nome)) between 1 and 40),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 400),
  contato_email text check (contato_email is null or (char_length(contato_email) <= 200 and contato_email ~ '^[^@\s]+@[^@\s]+$')),
  telefone text check (telefone is null or char_length(telefone) <= 30),
  discord text check (discord is null or char_length(discord) <= 40),
  aceita_contato boolean not null default false,       -- a pessoa permite que o estúdio entre em contato
  config jsonb not null default '{}'::jsonb check (pg_column_size(config) <= 8000),   -- configurações (a definir)
  atualizado_em timestamptz not null default now()
);
alter table public.perfis enable row level security;
revoke all on public.perfis from anon, authenticated;
grant select, insert, update on public.perfis to authenticated;
drop policy if exists "dono lê" on public.perfis;
drop policy if exists "dono cria" on public.perfis;
drop policy if exists "dono muda" on public.perfis;
create policy "dono lê" on public.perfis for select to authenticated using (user_id = (select auth.uid()) or (select public.eh_admin()));
create policy "dono cria" on public.perfis for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono muda" on public.perfis for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- foto: balde público para leitura; cada conta grava só na própria pasta (<user_id>/...), até 1 MB, só imagem
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "avatar: dono lê" on storage.objects;
drop policy if exists "avatar: dono grava" on storage.objects;
drop policy if exists "avatar: dono muda" on storage.objects;
drop policy if exists "avatar: dono apaga" on storage.objects;
create policy "avatar: dono lê" on storage.objects for select to authenticated using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar: dono grava" on storage.objects for insert to authenticated with check (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar: dono muda" on storage.objects for update to authenticated using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar: dono apaga" on storage.objects for delete to authenticated using (bucket_id = 'avatares' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- pedidos (supabase/admin.sql) passam a ter o tipo: compra de item ou doação
alter table public.pedidos add column if not exists tipo text not null default 'compra';
alter table public.pedidos drop constraint if exists pedidos_tipo_check;
alter table public.pedidos add constraint pedidos_tipo_check check (tipo in ('compra', 'doacao'));
