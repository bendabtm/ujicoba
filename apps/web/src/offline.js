// Kerangka Fase 0 (Roadmap_implementasi.md): "skema Dexie, kerangka antrean kirim,
// jam terkoreksi". Ini CUMA skeleton — belum dipakai oleh alur transaksi (lihat
// KasirScreen/createSale di app.js, yang masih langsung panggil Supabase online).
// Sinkron offline sungguhan (sync_push/sync_pull, Web Locks, retry) adalah Fase 3 (M18)
// dan belum dikerjakan. Diekspor di sini supaya skema tabel sudah disepakati lebih awal.
import Dexie from "https://esm.sh/dexie@4.0.10";
import { sb } from "./supabase.js";

export const db = new Dexie("kuasir");
db.version(1).stores({
  // Antrean kirim: kejadian lokal (mis. penjualan) menunggu dikirim ke Supabase.
  // Kolom sesuai pola sync_push di Tech_stack_dan_arsitektur.md — belum ada consumer.
  outbox: "++id, kind, created_at, sent_at",
  // Cache baca lokal, diisi nanti oleh sync_pull (Fase 3). Kosong untuk sekarang.
  products_cache: "id, toko_id, updated_at",
});

/** Antre satu kejadian untuk dikirim nanti. Belum ada proses yang mengirimnya (Fase 3). */
export async function enqueue(kind, payload) {
  return db.outbox.add({ kind, payload, created_at: Date.now(), sent_at: null });
}

// ---------------- Jam terkoreksi ----------------
// Selisih antara jam HP dan jam server, dihitung sekali per sesi lewat RPC health_ping
// (lihat supabase/migrations/0007_health_ping.sql). Dipakai untuk business_date yang
// benar meski jam HP salah — belum dipakai di alur kasir (masih pakai now() server
// lewat default kolom di tabel sales), disiapkan untuk Fase 3 (clock_suspect).
let offsetMs = 0;
let measured = false;

export async function measureClockOffset() {
  const t0 = Date.now();
  const { data, error } = await sb.rpc("health_ping");
  const t1 = Date.now();
  if (error || !data) return;
  const serverNow = new Date(data).getTime();
  const roundTrip = t1 - t0;
  offsetMs = serverNow + roundTrip / 2 - t1;
  measured = true;
}

export function correctedNow() {
  return new Date(Date.now() + offsetMs);
}

export function isClockSuspect(toleranceMs = 5 * 60 * 1000) {
  return measured && Math.abs(offsetMs) > toleranceMs;
}
