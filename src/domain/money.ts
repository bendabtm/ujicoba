// Semua uang adalah bilangan bulat rupiah (Model_data). Tidak ada float di jalur uang.

/** Bagi dan bulatkan ke bilangan bulat terdekat; setengah dibulatkan menjauhi nol. */
export function roundDiv(n: number, d: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(d) || d <= 0) {
    throw new RangeError(`roundDiv butuh bilangan bulat dan pembagi > 0 (n=${n}, d=${d})`);
  }
  const sign = n < 0 ? -1 : 1;
  const a = Math.abs(n);
  const q = Math.floor(a / d);
  const r = a - q * d;
  return sign * (r * 2 >= d ? q + 1 : q);
}

export function ceilDiv(n: number, d: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(d) || d <= 0) {
    throw new RangeError(`ceilDiv butuh bilangan bulat dan pembagi > 0 (n=${n}, d=${d})`);
  }
  return Math.ceil(n / d);
}

export function ceilToMultiple(x: number, step: number): number {
  return ceilDiv(x, step) * step;
}

export function floorToMultiple(x: number, step: number): number {
  if (step <= 0) throw new RangeError("step harus > 0");
  return Math.floor(x / step) * step;
}

/** 24500 -> "Rp24.500"; negatif -> "-Rp500". */
export function formatRupiah(n: number): string {
  const s = String(Math.abs(Math.trunc(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${n < 0 ? "-" : ""}Rp${s}`;
}

/** "24.500", "Rp 24.500", "24500" -> 24500; kosong atau tidak valid -> null. */
export function parseRupiah(text: string): number | null {
  const digits = text.replace(/[^\d]/g, "");
  if (digits === "") return null;
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}

/** Pajak yang sudah termasuk di dalam total (BR-TOK-08): total × tarif ÷ (100% + tarif). */
export function taxIncluded(total: number, rateBp: number): number {
  return roundDiv(total * rateBp, 10000 + rateBp);
}
