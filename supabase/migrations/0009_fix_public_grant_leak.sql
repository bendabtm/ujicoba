-- Bug: "revoke execute ... from anon" di migrasi sebelumnya tidak menghapus grant
-- bawaan Postgres ke PUBLIC (tiap fungsi baru otomatis EXECUTE TO PUBLIC kecuali
-- direvoke eksplisit). Karena anon adalah anggota PUBLIC, revoke-per-role itu tidak
-- pernah benar-benar menutup akses anon. Perbaikan: revoke dari PUBLIC, lalu grant
-- eksplisit ke authenticated untuk fungsi yang memang dipakai aplikasi.

revoke execute on function auth_toko_id() from public;
revoke execute on function set_toko_id() from public;
revoke execute on function bootstrap_toko(text, text) from public;
revoke execute on function pay_kasbon(uuid, bigint, uuid) from public;
revoke execute on function create_sale(uuid, uuid, text, text, jsonb, bigint, jsonb, bigint, bigint, text, uuid) from public;
revoke execute on function device_register(text) from public;
revoke execute on function device_touch(uuid, text) from public;
revoke execute on function device_revoke(uuid) from public;
revoke execute on function device_invite_create(text) from public;
revoke execute on function device_invite_accept(text) from public;
revoke execute on function log_activity(text, text, uuid, jsonb, uuid) from public;
revoke execute on function set_member_pin(uuid, text, text) from public;

grant execute on function bootstrap_toko(text, text) to authenticated;
grant execute on function pay_kasbon(uuid, bigint, uuid) to authenticated;
grant execute on function create_sale(uuid, uuid, text, text, jsonb, bigint, jsonb, bigint, bigint, text, uuid) to authenticated;
grant execute on function device_register(text) to authenticated;
grant execute on function device_touch(uuid, text) to authenticated;
grant execute on function device_revoke(uuid) to authenticated;
grant execute on function device_invite_create(text) to authenticated;
grant execute on function device_invite_accept(text) to authenticated;
grant execute on function log_activity(text, text, uuid, jsonb, uuid) to authenticated;
grant execute on function set_member_pin(uuid, text, text) to authenticated;
-- auth_toko_id/set_toko_id: hanya dipanggil internal oleh fungsi/trigger lain
-- (security definer, jalan sebagai pemilik fungsi) — tidak perlu grant eksternal.

-- health_ping sengaja tetap bisa dipanggil anon (dipakai GitHub Actions tanpa login).
