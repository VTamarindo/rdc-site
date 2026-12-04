-- Romance de Cavalaria · painel do dono (admin.html): postagens, loja e pedidos (Supabase)
-- Rode uma vez no Supabase: SQL Editor → New query → cole tudo → Run.
-- Quem pode mexer: só quem estiver na tabela public.admins. Ninguém entra nela pelo site: só pelo SQL Editor (passo 2, no fim).
-- Postagens publicadas e itens à venda são públicos para leitura; rascunhos e pedidos só o dono vê.

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;
drop policy if exists "vê a si mesmo" on public.admins;
create policy "vê a si mesmo" on public.admins for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()))
$$;
revoke all on function public.eh_admin() from public;
grant execute on function public.eh_admin() to anon, authenticated;

-- ===== Postagens (novidades do site) =====
create table if not exists public.postagens (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,80}$'),
  titulo text not null check (char_length(btrim(titulo)) between 1 and 160),
  resumo text not null check (char_length(resumo) <= 400),
  corpo text not null default '' check (char_length(corpo) <= 60000),
  jogo text not null check (jogo in ('Netzach', 'Echad', 'O site', 'Outro')),
  tom text not null default 'ouro' check (tom in ('ouro', 'ferro', 'mata', 'ceu', 'sangue', 'vinho')),
  simbolo text not null default '⚔' check (char_length(simbolo) between 1 and 4),
  data date not null default current_date,
  publicada boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.postagens enable row level security;
revoke all on public.postagens from anon, authenticated;
grant select on public.postagens to anon, authenticated;
grant insert, update, delete on public.postagens to authenticated;
drop policy if exists "lê publicadas" on public.postagens;
drop policy if exists "dono cria" on public.postagens;
drop policy if exists "dono muda" on public.postagens;
drop policy if exists "dono apaga" on public.postagens;
create policy "lê publicadas" on public.postagens for select to anon, authenticated using (publicada or (select public.eh_admin()));
create policy "dono cria" on public.postagens for insert to authenticated with check ((select public.eh_admin()));
create policy "dono muda" on public.postagens for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));
create policy "dono apaga" on public.postagens for delete to authenticated using ((select public.eh_admin()));

-- ===== Loja: itens (cosméticos e licenciados) =====
create table if not exists public.loja_itens (
  id text primary key check (id ~ '^[a-z0-9_-]{1,40}$'),
  categoria text not null check (categoria in ('cosmeticos', 'licenciados')),
  nome text not null check (char_length(btrim(nome)) between 1 and 120),
  texto text not null default '' check (char_length(texto) <= 600),
  preco integer not null default 0 check (preco >= 0),          -- em centavos
  imagem text check (imagem is null or char_length(imagem) <= 300),
  estado text not null default 'breve' check (estado in ('oculto', 'breve', 'venda', 'esgotado')),
  ordem integer not null default 0,
  criado_em timestamptz not null default now()
);
alter table public.loja_itens enable row level security;
revoke all on public.loja_itens from anon, authenticated;
grant select on public.loja_itens to anon, authenticated;
grant insert, update, delete on public.loja_itens to authenticated;
drop policy if exists "lê visíveis" on public.loja_itens;
drop policy if exists "dono cria" on public.loja_itens;
drop policy if exists "dono muda" on public.loja_itens;
drop policy if exists "dono apaga" on public.loja_itens;
create policy "lê visíveis" on public.loja_itens for select to anon, authenticated using (estado <> 'oculto' or (select public.eh_admin()));
create policy "dono cria" on public.loja_itens for insert to authenticated with check ((select public.eh_admin()));
create policy "dono muda" on public.loja_itens for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));
create policy "dono apaga" on public.loja_itens for delete to authenticated using ((select public.eh_admin()));

-- ===== Pedidos: o encaixe do pagamento =====
-- O site NUNCA grava aqui. Quando o gateway for escolhido, uma Edge Function (com a chave secreta, no servidor) cria o
-- pedido e confirma o pagamento pelo aviso (webhook) do gateway. O comprador vê só os seus; o dono vê todos.
create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  item_id text references public.loja_itens (id) on delete set null,
  valor integer not null check (valor >= 0),                    -- em centavos
  moeda text not null default 'BRL',
  status text not null default 'pendente' check (status in ('pendente', 'pago', 'cancelado', 'reembolsado')),
  gateway text,                                                  -- 'mercadopago', 'stripe'...
  gateway_ref text,                                              -- id do pagamento no gateway
  criado_em timestamptz not null default now(),
  pago_em timestamptz,
  unique (gateway, gateway_ref)
);
alter table public.pedidos enable row level security;
revoke all on public.pedidos from anon, authenticated;
grant select on public.pedidos to authenticated;
drop policy if exists "comprador ou dono lê" on public.pedidos;
create policy "comprador ou dono lê" on public.pedidos for select to authenticated using (user_id = (select auth.uid()) or (select public.eh_admin()));

-- ===== Passo 2 (só você, uma vez, depois de criar a sua conta no site): troque o e-mail e rode =====
-- insert into public.admins (user_id) select id from auth.users where email = 'SEU-EMAIL-AQUI' on conflict do nothing;

-- ===== Postagens: página fixa, abertura, figuras e imagens (rode de novo sem medo) =====
-- fixa = true: o texto fica na página noticias/<slug>.html (feita por netzach/tools/montar_noticias.mjs), porque tem
-- tabela ou forja; no painel só mudam título, resumo, data, cor e publicação. As outras são escritas só no painel.
alter table public.postagens add column if not exists fixa boolean not null default false;
alter table public.postagens add column if not exists abre text not null default '' check (char_length(abre) <= 400);
alter table public.postagens add column if not exists cena text[] not null default '{}' check (cardinality(cena) <= 6);
alter table public.postagens add column if not exists imagem text check (imagem is null or char_length(imagem) <= 400);

-- imagens das postagens: leitura pública, só o dono envia, troca ou apaga
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('postagens', 'postagens', true, 3145728, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "postagens: dono lê" on storage.objects;
drop policy if exists "postagens: dono grava" on storage.objects;
drop policy if exists "postagens: dono muda" on storage.objects;
drop policy if exists "postagens: dono apaga" on storage.objects;
create policy "postagens: dono lê" on storage.objects for select to authenticated using (bucket_id = 'postagens' and (select public.eh_admin()));
create policy "postagens: dono grava" on storage.objects for insert to authenticated with check (bucket_id = 'postagens' and (select public.eh_admin()));
create policy "postagens: dono muda" on storage.objects for update to authenticated using (bucket_id = 'postagens' and (select public.eh_admin()));
create policy "postagens: dono apaga" on storage.objects for delete to authenticated using (bucket_id = 'postagens' and (select public.eh_admin()));
