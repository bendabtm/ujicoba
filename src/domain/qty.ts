import { roundDiv } from "./money.ts";

/** Total baris barang timbang (BR-SAT-04): gram × harga per kg ÷ 1.000, dibulatkan sekali per baris. */
export function weighedLineTotal(grams: number, pricePerKg: number): number {
  return roundDiv(grams * pricePerKg, 1000);
}

/** Kasir mengetik nominal: total = nominal, berat dihitung balik ke gram terdekat. */
export function weighedFromAmount(amount: number, pricePerKg: number): { grams: number; total: number } {
  if (pricePerKg <= 0) throw new RangeError("harga per kg harus > 0");
  return { grams: roundDiv(amount * 1000, pricePerKg), total: amount };
}

/** Tampilan berat: 714 -> "714 g", 2500 -> "2,5 kg". */
export function formatWeight(grams: number): string {
  if (grams < 1000) return `${grams} g`;
  const kg = grams / 1000;
  return `${String(kg).replace(".", ",")} kg`;
}

export interface UnitLevel {
  name: string;
  /** Berapa satuan dasar dalam satu satuan ini (dasar = 1). */
  factor: number;
}

/** Pecah stok satuan dasar menjadi satuan nyaman: 1205 batang -> "10 slop 5 batang" (BR-SAT-02). */
export function formatStock(base: number, levels: UnitLevel[]): string {
  const sorted = [...levels].sort((a, b) => b.factor - a.factor);
  let rest = base;
  const parts: string[] = [];
  for (const u of sorted) {
    const n = Math.floor(rest / u.factor);
    if (n > 0) {
      parts.push(`${n} ${u.name}`);
      rest -= n * u.factor;
    }
  }
  return parts.length ? parts.join(" ") : `0 ${sorted[sorted.length - 1]?.name ?? ""}`.trim();
}
