-- Kuasir — skema inti MVP (Fase 0-2 + sebagian laci/kasbon/kas).
-- Subset dari Model_data.md v2.1; kolom ikut konvensi dokumen (uang bigint rupiah,
-- stok bigint satuan terkecil, modal dalam 1/100 rupiah). Modul lanjutan (kulakan,
-- titipan, PPOB, sinkron offline penuh, device-PIN) belum diimplementasikan di sini.

create extension if not exists pgcrypto;

-- ===================== 1. Toko =====================
create table tokos (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  alamat text,
  telepon text,
  logo_key text,
  timezone text not null default 'Asia/Jakarta',
  day_start_hour smallint not null default 4,
  plan text not null default 'gratis' check (plan in ('gratis','langganan','manual')),
  active_until timestamptz,
  status text not null default 'aktif' check (status in ('aktif','tenggang','terkunci')),
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table toko_settings (
  toko_id uuid primary key references tokos(id) on delete cascade,
  tax_enabled boolean not null default false,
  tax_rate_bp integer not null default 1100,
  default_kasbon_limit bigint not null default 200000,
  allow_negative_stock boolean not null default true,
  change_rounding_enabled boolean not null default true,
  change_rounding_step integer not null default 1000,
  small_discount_max integer not null default 1000,
  price_rounding integer not null default 100,
  store_barcode_prefix text not null default '2001',
  store_barcode_seq bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- ===================== 2. Anggota =====================
create table members (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  nama text not null,
  role text not null check (role in ('pemilik','kerabat','pegawai','pembantu')),
  permissions jsonb not null default '{}'::jsonb,
  drawer_mode text not null default 'bersama' check (drawer_mode in ('bersama','pribadi')),
  default_drawer_id uuid,
  view_mode text not null default 'lengkap' check (view_mode in ('sederhana','lengkap')),
  photo_key text,
  pin_hash text,
  pin_salt text,
  auth_user_id uuid references auth.users(id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index members_auth_user_id_idx on members(auth_user_id) where auth_user_id is not null;

-- ===================== 3. Laci =====================
create table drawers (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  type text not null check (type in ('bersama','pribadi')),
  member_id uuid references members(id),
  nama text not null,
  active boolean not null default true
);

create table drawer_sessions (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  drawer_id uuid not null references drawers(id),
  opened_by uuid not null references members(id),
  occurred_at timestamptz not null default now(),
  opening_cash bigint not null default 0,
  closed_by uuid references members(id),
  closed_at timestamptz,
  counted_cash bigint,
  expected_cash bigint,
  selisih bigint,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now()
);
create unique index drawer_sessions_one_open_idx on drawer_sessions(drawer_id) where status = 'open';

-- ===================== 4. Produk =====================
create table categories (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  parent_id uuid references categories(id),
  nama text not null,
  sort_order integer not null default 0,
  color text
);

create table products (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  category_id uuid references categories(id),
  kind text not null default 'stok' check (kind in ('stok','jasa')),
  nama text not null,
  kode_singkat text,
  merek text,
  deskripsi text,
  base_unit text not null default 'pcs',
  is_weighed boolean not null default false,
  weigh_step bigint not null default 1,
  min_stock bigint,
  is_favorite boolean not null default false,
  photo_key text,
  current_cost_c100 bigint not null default 0,
  stock_qty bigint not null default 0,
  needs_check boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index products_kode_singkat_idx on products(toko_id, kode_singkat) where kode_singkat is not null;

create table product_units (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references products(id) on delete cascade,
  nama text not null,
  factor bigint not null default 1,
  price bigint not null default 0,
  cost_price_c100 bigint,
  is_default boolean not null default false,
  is_purchase_unit boolean not null default false
);

create table product_barcodes (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  unit_id uuid not null references product_units(id) on delete cascade,
  barcode text not null,
  is_store_generated boolean not null default false,
  unique (toko_id, barcode)
);

-- ===================== 5. Pelanggan / kasbon =====================
create table customers (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  nama text not null,
  phone_e164 text,
  alamat text,
  catatan text,
  kasbon_limit bigint,
  kasbon_balance bigint not null default 0,
  saldo_balance bigint not null default 0,
  anonymized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table customer_ledger (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  account text not null check (account in ('kasbon','saldo')),
  type text not null,
  amount bigint not null,
  sale_id uuid,
  member_id uuid not null references members(id),
  over_limit boolean not null default false,
  occurred_at timestamptz not null default now()
);

-- ===================== 6. Penjualan =====================
create table sales (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  session_id uuid not null references drawer_sessions(id),
  member_id uuid not null references members(id),
  receipt_no text not null,
  customer_id uuid references customers(id),
  buyer_name text,
  note text,
  subtotal bigint not null default 0,
  discount_total bigint not null default 0,
  adjustments_total bigint not null default 0,
  tax_amount bigint not null default 0,
  total bigint not null default 0,
  cash_received bigint not null default 0,
  change_given bigint not null default 0,
  status text not null default 'completed' check (status in ('completed','voided')),
  occurred_at timestamptz not null default now(),
  business_date date not null default current_date,
  created_at timestamptz not null default now()
);
create unique index sales_receipt_no_idx on sales(toko_id, receipt_no);

create table sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references sales(id) on delete cascade,
  product_id uuid references products(id),
  unit_id uuid references product_units(id),
  free_name text,
  qty bigint not null,
  qty_base bigint not null,
  unit_price bigint not null,
  discount bigint not null default 0,
  line_total bigint not null,
  cost_c100 bigint not null default 0
);

create table sale_payments (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references sales(id) on delete cascade,
  method text not null check (method in ('tunai','qris','transfer','kasbon','saldo')),
  amount bigint not null,
  reference text
);

create table stock_movements (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  product_id uuid not null references products(id),
  qty_base bigint not null,
  type text not null,
  ref_id uuid,
  reason text,
  member_id uuid not null references members(id),
  occurred_at timestamptz not null default now()
);

-- ===================== 7. Buku kas =====================
create table cash_entries (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  session_id uuid references drawer_sessions(id),
  direction smallint not null check (direction in (-1,1)),
  category text not null,
  amount bigint not null,
  description text,
  member_id uuid not null references members(id),
  occurred_at timestamptz not null default now()
);

-- ===================== RLS =====================
create or replace function auth_toko_id() returns uuid
language sql stable security definer set search_path = public as $$
  select toko_id from members where auth_user_id = auth.uid() and active limit 1;
$$;

alter table tokos enable row level security;
alter table toko_settings enable row level security;
alter table members enable row level security;
alter table drawers enable row level security;
alter table drawer_sessions enable row level security;
alter table categories enable row level security;
alter table products enable row level security;
alter table product_units enable row level security;
alter table product_barcodes enable row level security;
alter table customers enable row level security;
alter table customer_ledger enable row level security;
alter table sales enable row level security;
alter table sale_items enable row level security;
alter table sale_payments enable row level security;
alter table stock_movements enable row level security;
alter table cash_entries enable row level security;

create policy tokos_rw on tokos for all using (id = auth_toko_id()) with check (id = auth_toko_id());
create policy toko_settings_rw on toko_settings for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
create policy members_rw on members for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
create policy drawers_rw on drawers for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
create policy drawer_sessions_rw on drawer_sessions for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
create policy categories_rw on categories for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
create policy products_rw on products for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
create policy product_units_rw on product_units for all using (exists (select 1 from products p where p.id = product_id and p.toko_id = auth_toko_id())) with check (exists (select 1 from products p where p.id = product_id and p.toko_id = auth_toko_id()));
create policy product_barcodes_rw on product_barcodes for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
create policy customers_rw on customers for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
create policy customer_ledger_rw on customer_ledger for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
create policy sales_rw on sales for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
create policy sale_items_rw on sale_items for all using (exists (select 1 from sales s where s.id = sale_id and s.toko_id = auth_toko_id())) with check (exists (select 1 from sales s where s.id = sale_id and s.toko_id = auth_toko_id()));
create policy sale_payments_rw on sale_payments for all using (exists (select 1 from sales s where s.id = sale_id and s.toko_id = auth_toko_id())) with check (exists (select 1 from sales s where s.id = sale_id and s.toko_id = auth_toko_id()));
create policy stock_movements_rw on stock_movements for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
create policy cash_entries_rw on cash_entries for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());

-- ===================== RPC: buat penjualan (atomik) =====================
create type sale_item_input as (
  product_id uuid,
  unit_id uuid,
  free_name text,
  qty bigint,
  qty_base bigint,
  unit_price bigint,
  discount bigint
);

create type sale_payment_input as (
  method text,
  amount bigint,
  reference text
);

create or replace function create_sale(
  p_session_id uuid,
  p_customer_id uuid,
  p_buyer_name text,
  p_note text,
  p_items sale_item_input[],
  p_discount_total bigint,
  p_payments sale_payment_input[],
  p_cash_received bigint,
  p_change_given bigint,
  p_device_code text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_toko_id uuid := auth_toko_id();
  v_member_id uuid;
  v_sale_id uuid := gen_random_uuid();
  v_subtotal bigint := 0;
  v_total bigint;
  v_receipt_no text;
  v_seq bigint;
  item sale_item_input;
  pay sale_payment_input;
  v_cost_c100 bigint;
  v_kasbon_amount bigint := 0;
begin
  if v_toko_id is null then raise exception 'tidak ada toko untuk pengguna ini'; end if;
  select id into v_member_id from members where auth_user_id = auth.uid() and toko_id = v_toko_id limit 1;

  select coalesce(max(substring(receipt_no from '\d+$')::bigint), 0) + 1 into v_seq
    from sales where toko_id = v_toko_id and receipt_no like p_device_code || '-%';
  v_receipt_no := p_device_code || '-' || lpad(v_seq::text, 6, '0');

  foreach item in array p_items loop
    v_subtotal := v_subtotal + (item.qty * item.unit_price - item.discount);
  end loop;
  v_total := v_subtotal - coalesce(p_discount_total, 0);

  insert into sales (id, toko_id, session_id, member_id, receipt_no, customer_id, buyer_name, note,
    subtotal, discount_total, total, cash_received, change_given, occurred_at, business_date)
  values (v_sale_id, v_toko_id, p_session_id, v_member_id, v_receipt_no, p_customer_id, p_buyer_name, p_note,
    v_subtotal, coalesce(p_discount_total,0), v_total, coalesce(p_cash_received,0), coalesce(p_change_given,0), now(), current_date);

  foreach item in array p_items loop
    v_cost_c100 := 0;
    if item.product_id is not null then
      select current_cost_c100 into v_cost_c100 from products where id = item.product_id;
    end if;
    insert into sale_items (sale_id, product_id, unit_id, free_name, qty, qty_base, unit_price, discount, line_total, cost_c100)
    values (v_sale_id, item.product_id, item.unit_id, item.free_name, item.qty, item.qty_base, item.unit_price, item.discount,
      item.qty * item.unit_price - item.discount, v_cost_c100);

    if item.product_id is not null then
      update products set stock_qty = stock_qty - item.qty_base, updated_at = now() where id = item.product_id;
      insert into stock_movements (toko_id, product_id, qty_base, type, ref_id, member_id)
      values (v_toko_id, item.product_id, -item.qty_base, 'sale', v_sale_id, v_member_id);
    end if;
  end loop;

  foreach pay in array p_payments loop
    insert into sale_payments (sale_id, method, amount, reference) values (v_sale_id, pay.method, pay.amount, pay.reference);
    if pay.method = 'kasbon' then
      v_kasbon_amount := pay.amount;
      insert into customer_ledger (toko_id, customer_id, account, type, amount, sale_id, member_id)
      values (v_toko_id, p_customer_id, 'kasbon', 'utang', pay.amount, v_sale_id, v_member_id);
      update customers set kasbon_balance = kasbon_balance + pay.amount, updated_at = now() where id = p_customer_id;
    elsif pay.method = 'saldo' then
      insert into customer_ledger (toko_id, customer_id, account, type, amount, sale_id, member_id)
      values (v_toko_id, p_customer_id, 'saldo', 'pakai', pay.amount, v_sale_id, v_member_id);
      update customers set saldo_balance = saldo_balance - pay.amount, updated_at = now() where id = p_customer_id;
    end if;
  end loop;

  return v_sale_id;
end;
$$;

-- ===================== RPC: bayar kasbon =====================
create or replace function pay_kasbon(p_customer_id uuid, p_amount bigint, p_session_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_toko_id uuid := auth_toko_id();
  v_member_id uuid;
begin
  if v_toko_id is null then raise exception 'tidak ada toko untuk pengguna ini'; end if;
  select id into v_member_id from members where auth_user_id = auth.uid() and toko_id = v_toko_id limit 1;
  insert into customer_ledger (toko_id, customer_id, account, type, amount, member_id)
  values (v_toko_id, p_customer_id, 'kasbon', 'bayar', p_amount, v_member_id);
  update customers set kasbon_balance = kasbon_balance - p_amount, updated_at = now() where id = p_customer_id;
  insert into cash_entries (toko_id, session_id, direction, category, amount, description, member_id)
  values (v_toko_id, p_session_id, 1, 'bayar_kasbon', p_amount, 'Pembayaran kasbon', v_member_id);
end;
$$;
