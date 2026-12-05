-- Dipanggil berkala (lihat .github/workflows/ping.yml) supaya project Supabase gratis
-- tidak auto-pause karena tak ada aktivitas. Setara "Worker cron ping 2 hari" di
-- Roadmap_implementasi.md Fase 0; dikerjakan lewat GitHub Actions, bukan Cloudflare
-- Worker, karena sesi ini tak bisa men-deploy Worker (lihat README untuk alasan).
create or replace function health_ping() returns timestamptz
language sql security definer set search_path = public as $$
  select now();
$$;
grant execute on function health_ping() to anon;
