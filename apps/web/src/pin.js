// PIN anggota: dihitung di browser dengan Web Crypto (PBKDF2-SHA256, 210.000 iterasi —
// sesuai Model_data.md §4.1). Server (set_member_pin RPC) hanya menyimpan hash+salt,
// tidak pernah menerima PIN mentah. Verifikasi saat "ganti kasir" juga di browser,
// terhadap salinan member yang sudah termuat di sesi ini (lihat catatan penyimpangan
// auth di supabase/migrations/0008_fase1_perangkat_anggota_izin.sql).
const ITERATIONS = 210_000;

function toHex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function fromHex(hex) {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < arr.length; i++) arr[i] = parseInt(hex.substr(i * 2, 2), 16);
  return arr;
}

async function derive(pin, saltBytes) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: saltBytes, iterations: ITERATIONS, hash: "SHA-256" },
    keyMaterial,
    256
  );
  return toHex(bits);
}

export async function hashPin(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(pin, salt);
  return { pinHash: hash, pinSalt: toHex(salt) };
}

export async function verifyPin(pin, pinHash, pinSalt) {
  if (!pinHash || !pinSalt) return false;
  const hash = await derive(pin, fromHex(pinSalt));
  // Perbandingan bukan constant-time — cukup untuk PIN 4-6 digit offline di device
  // tepercaya milik toko sendiri, bukan verifikasi lintas-jaringan yang butuh sidechannel-hardening.
  return hash === pinHash;
}
