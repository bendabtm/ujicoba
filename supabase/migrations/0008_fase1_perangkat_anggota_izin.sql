-- Fase 1 (Roadmap_implementasi.md): Toko, Perangkat, Anggota, Izin (M01-M03).
--
-- PENYIMPANGAN PENTING dari Model_data.md §4.2/4.3: dokumen merancang auth berbasis
-- DEVICE (devices.auth_user_id unik — satu akun Supabase Auth per HP kasir; anggota
-- login lewat foto+PIN LOKAL di device itu, tanpa jaringan). Fase 0 sesi sebelumnya
-- sudah menenagakan auth berbasis ANGGOTA (members.auth_user_id, email+password)
-- dan sudah live dipakai pengguna di ribang.pages.dev. Membangun ulang ke device-
-- centric sekarang akan mematahkan akun yang sudah ada tanpa jalur migrasi, jadi:
-- - Tabel devices/device_invites dibangun sesuai skema dokumen, TAPI devices di sini
--   hanya untuk BOOKKEEPING (kode A1.., last_seen_at, revoke) — bukan prinsipal RLS.
--   RLS tetap lewat auth_toko_id() (anggota), bukan device.
-- - "PIN offline" di sini berarti: hash PIN anggota diverifikasi di BROWSER (Web
--   Crypto PBKDF2-SHA256, lihat apps/web/src/pin.js) terhadap salinan member yang
--   sudah termuat, tanpa request verifikasi ke server — tapi anggota tetap berbagi
--   SATU sesi Supabase Auth per device (punya pemilik), bukan device auth_user_id
--   sendiri-sendiri. Jadi "ganti kasir" = ganti member_id yang dipakai untuk atribusi
--   transaksi, bukan ganti identitas RLS.
-- Ini dicatat eksplisit, bukan disembunyikan, supaya rework ke model dokumen di masa
-- depan tahu persis titik potongnya.

alter table members add column if not exists theme text;
alter table members add column if not exists font_scale text check (font_scale in ('normal','besar','sangat_besar'));
alter table toko_settings add column if not exists idle_logout_minutes integer not null default 10;

create table devices (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  nama text not null,
  code text not null,
  last_seen_at timestamptz,
  clock_offset_ms integer,
  app_version text,
  locked_mode text not null default 'none' check (locked_mode in ('none','cek_harga')),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index devices_toko_code_idx on devices(toko_id, code);

create table device_invites (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  code text not null,
  token uuid not null default gen_random_uuid(),
  expires_at timestamptz not null,
  requested_device_name text,
  status text not null default 'open' check (status in ('open','requested','approved','expired')),
  created_by uuid not null references members(id),
  created_at timestamptz not null default now()
);
create unique index device_invites_open_code_idx on device_invites(toko_id, code) where status in ('open','requested');

create table audit_log (
  id uuid primary key default gen_random_uuid(),
  toko_id uuid not null references tokos(id) on delete cascade,
  member_id uuid references members(id),
  device_id uuid references devices(id),
  action text not null,
  entity text not null,
  entity_id uuid,
  data jsonb,
  occurred_at timestamptz not null default now()
);

alter table devices enable row level security;
alter table device_invites enable row level security;
alter table audit_log enable row level security;

create trigger trg_devices_toko_id before insert on devices
  for each row execute function set_toko_id();
create trigger trg_device_invites_toko_id before insert on device_invites
  for each row execute function set_toko_id();
create trigger trg_audit_log_toko_id before insert on audit_log
  for each row execute function set_toko_id();

create policy devices_rw on devices for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
create policy device_invites_rw on device_invites for all using (toko_id = auth_toko_id()) with check (toko_id = auth_toko_id());
-- audit_log: boleh dibaca semua anggota toko (disaring izin see_activity_log di
-- aplikasi), tapi hanya boleh ditulis lewat RPC log_activity (SECURITY DEFINER),
-- tidak lewat insert langsung dari klien.
create policy audit_log_select on audit_log for select using (toko_id = auth_toko_id());

-- ===================== RPC perangkat =====================
create or replace function device_register(p_nama text) returns devices
language plpgsql security definer set search_path = public as $$
declare
  v_toko_id uuid := auth_toko_id();
  v_seq int;
  v_code text;
  v_row devices;
begin
  if v_toko_id is null then raise exception 'tidak ada toko untuk pengguna ini'; end if;
  select count(*) + 1 into v_seq from devices where toko_id = v_toko_id;
  v_code := 'A' || v_seq;
  insert into devices (toko_id, nama, code, last_seen_at) values (v_toko_id, p_nama, v_code, now())
    returning * into v_row;
  return v_row;
end;
$$;
revoke execute on function device_register(text) from anon;

create or replace function device_touch(p_device_id uuid, p_app_version text) returns void
language sql security definer set search_path = public as $$
  update devices set last_seen_at = now(), app_version = p_app_version
  where id = p_device_id and toko_id = auth_toko_id();
$$;
revoke execute on function device_touch(uuid, text) from anon;

create or replace function device_revoke(p_device_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_toko_id uuid := auth_toko_id();
begin
  update devices set revoked_at = now() where id = p_device_id and toko_id = v_toko_id;
end;
$$;
revoke execute on function device_revoke(uuid) from anon;

-- device_invite_create / device_invite_accept: disediakan sesuai skema dokumen untuk
-- kelengkapan data model, tapi BELUM dipakai sebagai gerbang akses nyata (lihat
-- catatan penyimpangan di atas) — "accept" di sini cuma menandai undangan selesai
-- dan mencatat devices baru, bukan memberi device auth_user_id sendiri.
create or replace function device_invite_create(p_requested_device_name text) returns device_invites
language plpgsql security definer set search_path = public as $$
declare
  v_toko_id uuid := auth_toko_id();
  v_member_id uuid;
  v_code text;
  v_row device_invites;
begin
  if v_toko_id is null then raise exception 'tidak ada toko untuk pengguna ini'; end if;
  select id into v_member_id from members where auth_user_id = auth.uid() and toko_id = v_toko_id limit 1;
  v_code := lpad((floor(random() * 1000000))::text, 6, '0');
  insert into device_invites (toko_id, code, expires_at, requested_device_name, created_by)
  values (v_toko_id, v_code, now() + interval '15 minutes', p_requested_device_name, v_member_id)
  returning * into v_row;
  return v_row;
end;
$$;
revoke execute on function device_invite_create(text) from anon;

create or replace function device_invite_accept(p_code text) returns devices
language plpgsql security definer set search_path = public as $$
declare
  v_toko_id uuid := auth_toko_id();
  v_invite device_invites;
  v_row devices;
begin
  if v_toko_id is null then raise exception 'tidak ada toko untuk pengguna ini'; end if;
  select * into v_invite from device_invites
    where toko_id = v_toko_id and code = p_code and status in ('open','requested') and expires_at > now()
    for update;
  if not found then raise exception 'kode undangan tidak valid atau kedaluwarsa'; end if;
  update device_invites set status = 'approved' where id = v_invite.id;
  v_row := device_register(coalesce(v_invite.requested_device_name, 'Perangkat baru'));
  return v_row;
end;
$$;
revoke execute on function device_invite_accept(text) from anon;

-- ===================== RPC log aktivitas =====================
create or replace function log_activity(p_action text, p_entity text, p_entity_id uuid, p_data jsonb, p_device_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_toko_id uuid := auth_toko_id();
  v_member_id uuid;
begin
  if v_toko_id is null then return; end if;
  select id into v_member_id from members where auth_user_id = auth.uid() and toko_id = v_toko_id limit 1;
  insert into audit_log (toko_id, member_id, device_id, action, entity, entity_id, data)
  values (v_toko_id, v_member_id, p_device_id, p_action, p_entity, p_entity_id, p_data);
end;
$$;
revoke execute on function log_activity(text, text, uuid, jsonb, uuid) from anon;

-- ===================== Izin: anggota lain (kelola anggota, pemilik only) =====================
-- Set/ubah PIN anggota lain — PBKDF2 dihitung di browser (lihat apps/web/src/pin.js);
-- RPC ini hanya menyimpan hash+salt yang sudah dihitung klien (server tidak pernah
-- melihat PIN mentah).
create or replace function set_member_pin(p_member_id uuid, p_pin_hash text, p_pin_salt text) returns void
language plpgsql security definer set search_path = public as $$
declare v_toko_id uuid := auth_toko_id();
begin
  if v_toko_id is null then raise exception 'tidak ada toko untuk pengguna ini'; end if;
  update members set pin_hash = p_pin_hash, pin_salt = p_pin_salt, updated_at = now()
  where id = p_member_id and toko_id = v_toko_id;
end;
$$;
revoke execute on function set_member_pin(uuid, text, text) from anon;

-- create_sale: tambah parameter anggota yang sedang bertugas (hasil "ganti kasir"),
-- opsional — kalau tidak diisi, jatuh balik ke anggota pemilik sesi auth (perilaku
-- Fase 0 lama, tetap jalan untuk toko yang belum pakai ganti kasir).
alter table sales add column if not exists acting_member_id uuid references members(id);

-- Hapus versi 10-parameter (migrasi 0005) dulu: parameter terakhir baru punya
-- default, jadi tanpa drop ini PostgREST bisa melihat dua fungsi create_sale yang
-- sama-sama cocok dipanggil dengan 10 argumen (ambigu).
drop function if exists create_sale(uuid, uuid, text, text, jsonb, bigint, jsonb, bigint, bigint, text);

create or replace function create_sale(
  p_session_id uuid,
  p_customer_id uuid,
  p_buyer_name text,
  p_note text,
  p_items jsonb,
  p_discount_total bigint,
  p_payments jsonb,
  p_cash_received bigint,
  p_change_given bigint,
  p_device_code text,
  p_acting_member_id uuid default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_toko_id uuid := auth_toko_id();
  v_member_id uuid;
  v_acting_member_id uuid;
  v_sale_id uuid := gen_random_uuid();
  v_subtotal bigint := 0;
  v_total bigint;
  v_receipt_no text;
  v_seq bigint;
  item record;
  pay record;
  v_cost_c100 bigint;
begin
  if v_toko_id is null then raise exception 'tidak ada toko untuk pengguna ini'; end if;
  select id into v_member_id from members where auth_user_id = auth.uid() and toko_id = v_toko_id limit 1;
  if v_member_id is null then raise exception 'anggota tidak ditemukan untuk toko ini'; end if;

  v_acting_member_id := v_member_id;
  if p_acting_member_id is not null then
    if not exists (select 1 from members where id = p_acting_member_id and toko_id = v_toko_id and active) then
      raise exception 'anggota yang bertugas tidak valid';
    end if;
    v_acting_member_id := p_acting_member_id;
  end if;

  select coalesce(max(substring(receipt_no from '\d+$')::bigint), 0) + 1 into v_seq
    from sales where toko_id = v_toko_id and receipt_no like p_device_code || '-%';
  v_receipt_no := p_device_code || '-' || lpad(v_seq::text, 6, '0');

  for item in select * from jsonb_to_recordset(p_items) as x(
    product_id uuid, unit_id uuid, free_name text, qty bigint, qty_base bigint, unit_price bigint, discount bigint
  ) loop
    v_subtotal := v_subtotal + (item.qty * item.unit_price - coalesce(item.discount,0));
  end loop;
  v_total := v_subtotal - coalesce(p_discount_total, 0);

  insert into sales (id, toko_id, session_id, member_id, acting_member_id, receipt_no, customer_id, buyer_name, note,
    subtotal, discount_total, total, cash_received, change_given, occurred_at, business_date)
  values (v_sale_id, v_toko_id, p_session_id, v_member_id, v_acting_member_id, v_receipt_no, p_customer_id, p_buyer_name, p_note,
    v_subtotal, coalesce(p_discount_total,0), v_total, coalesce(p_cash_received,0), coalesce(p_change_given,0), now(), current_date);

  for item in select * from jsonb_to_recordset(p_items) as x(
    product_id uuid, unit_id uuid, free_name text, qty bigint, qty_base bigint, unit_price bigint, discount bigint
  ) loop
    v_cost_c100 := 0;
    if item.product_id is not null then
      select current_cost_c100 into v_cost_c100 from products where id = item.product_id and toko_id = v_toko_id;
    end if;
    insert into sale_items (sale_id, product_id, unit_id, free_name, qty, qty_base, unit_price, discount, line_total, cost_c100)
    values (v_sale_id, item.product_id, item.unit_id, item.free_name, item.qty, item.qty_base, item.unit_price, coalesce(item.discount,0),
      item.qty * item.unit_price - coalesce(item.discount,0), v_cost_c100);

    if item.product_id is not null then
      update products set stock_qty = stock_qty - item.qty_base, updated_at = now() where id = item.product_id and toko_id = v_toko_id;
      insert into stock_movements (toko_id, product_id, qty_base, type, ref_id, member_id)
      values (v_toko_id, item.product_id, -item.qty_base, 'sale', v_sale_id, v_acting_member_id);
    end if;
  end loop;

  for pay in select * from jsonb_to_recordset(p_payments) as x(method text, amount bigint, reference text) loop
    insert into sale_payments (sale_id, method, amount, reference) values (v_sale_id, pay.method, pay.amount, pay.reference);
    if pay.method = 'kasbon' then
      if p_customer_id is null then raise exception 'pelanggan wajib untuk kasbon'; end if;
      insert into customer_ledger (toko_id, customer_id, account, type, amount, sale_id, member_id)
      values (v_toko_id, p_customer_id, 'kasbon', 'utang', pay.amount, v_sale_id, v_acting_member_id);
      update customers set kasbon_balance = kasbon_balance + pay.amount, updated_at = now() where id = p_customer_id and toko_id = v_toko_id;
    elsif pay.method = 'saldo' then
      if p_customer_id is null then raise exception 'pelanggan wajib untuk pakai saldo'; end if;
      insert into customer_ledger (toko_id, customer_id, account, type, amount, sale_id, member_id)
      values (v_toko_id, p_customer_id, 'saldo', 'pakai', pay.amount, v_sale_id, v_acting_member_id);
      update customers set saldo_balance = saldo_balance - pay.amount, updated_at = now() where id = p_customer_id and toko_id = v_toko_id;
    end if;
  end loop;

  insert into audit_log (toko_id, member_id, action, entity, entity_id, data)
  values (v_toko_id, v_acting_member_id, 'create', 'sales', v_sale_id, jsonb_build_object('receipt_no', v_receipt_no, 'total', v_total));

  return v_sale_id;
end;
$$;
revoke execute on function create_sale(uuid, uuid, text, text, jsonb, bigint, jsonb, bigint, bigint, text, uuid) from anon;
