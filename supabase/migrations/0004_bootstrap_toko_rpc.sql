-- Pendaftaran toko+pemilik pertama kali tidak bisa lewat INSERT langsung (RLS butuh
-- keanggotaan yang belum ada). RPC ini menggantikan Edge Function admin-create-toko
-- yang disebut di Tech_stack_dan_arsitektur.md untuk versi MVP ini.
create or replace function bootstrap_toko(p_toko_nama text, p_owner_nama text)
returns table (toko_id uuid, member_id uuid, drawer_id uuid)
language plpgsql security definer set search_path = public as $$
declare
  v_toko_id uuid;
  v_member_id uuid;
  v_drawer_id uuid;
begin
  if auth.uid() is null then raise exception 'perlu masuk (login) dulu'; end if;
  if exists (select 1 from members where auth_user_id = auth.uid()) then
    raise exception 'akun ini sudah terdaftar pada sebuah toko';
  end if;

  insert into tokos (nama) values (p_toko_nama) returning id into v_toko_id;
  insert into toko_settings (toko_id) values (v_toko_id);
  insert into members (toko_id, nama, role, permissions, auth_user_id)
    values (v_toko_id, p_owner_nama, 'pemilik', '{"all": true}'::jsonb, auth.uid())
    returning id into v_member_id;
  insert into drawers (toko_id, type, nama) values (v_toko_id, 'bersama', 'Laci Utama') returning id into v_drawer_id;

  return query select v_toko_id, v_member_id, v_drawer_id;
end;
$$;

revoke execute on function bootstrap_toko(text, text) from anon;
