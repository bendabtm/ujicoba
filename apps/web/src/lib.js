// Port dari src/domain/{money,qty,cart}.ts — tetap bilangan bulat, tanpa float untuk uang/stok.
// Jadi satu-satunya tempat hitung uang/stok di aplikasi web (sinkron dengan domain/ di repo).

export function roundDiv(n, d) {
  if (!Number.isInteger(n) || !Number.isInteger(d) || d <= 0) throw new RangeError("roundDiv invalid");
  const sign = n < 0 ? -1 : 1;
  const a = Math.abs(n);
  const q = Math.floor(a / d);
  const r = a - q * d;
  return sign * (r * 2 >= d ? q + 1 : q);
}

export function ceilToMultiple(x, step) {
  return Math.ceil(x / step) * step;
}

export function formatRupiah(n) {
  const s = String(Math.abs(Math.trunc(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 ? "-" : ""}Rp${s}`;
}

export function parseRupiah(text) {
  const digits = String(text).replace(/[^\d]/g, "");
  if (digits === "") return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}

export function weighedLineTotal(grams, pricePerKg) {
  return roundDiv(grams * pricePerKg, 1000);
}

export function formatWeight(grams) {
  if (grams < 1000) return `${grams} g`;
  const kg = grams / 1000;
  return `${String(kg).replace(".", ",")} kg`;
}

export function lineTotal(line) {
  return line.gross - line.discount;
}

export function subtotal(lines) {
  return lines.reduce((s, l) => s + lineTotal(l), 0);
}

/** Tombol kembalian cepat: kelipatan terdekat di atas total (2rb..100rb lazim di warung). */
export function cashButtons(total) {
  const denoms = [2000, 5000, 10000, 20000, 50000, 100000];
  const opts = new Set();
  opts.add(ceilToMultiple(total, 1000));
  for (const d of denoms) if (d >= total) opts.add(d);
  let next = ceilToMultiple(total, 10000);
  for (let i = 0; i < 3 && opts.size < 6; i++) {
    opts.add(next);
    next += 10000;
  }
  return [...opts].sort((a, b) => a - b).slice(0, 6);
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
