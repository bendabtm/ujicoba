import { roundDiv } from "./money.ts";

export interface CartLine {
  id: string;
  productId: string | null; // null = item bebas (BR-TRX-09)
  name: string;
  /** Jumlah dalam satuan dasar (gram untuk barang timbang). */
  qty: number;
  unitPrice: number;
  /** Total baris sebelum diskon baris; untuk barang timbang dihitung dari berat. */
  gross: number;
  /** Diskon baris (nominal rupiah). */
  discount: number;
}

export function lineTotal(line: Pick<CartLine, "gross" | "discount">): number {
  return line.gross - line.discount;
}

/** Barang satuan biasa: qty × harga satuan. */
export function grossForUnits(qty: number, unitPrice: number): number {
  return qty * unitPrice;
}

/** Diskon persen per baris (BR-TRX-10), dibulatkan ke rupiah terdekat. bp = basis poin (10% = 1000). */
export function percentDiscount(gross: number, bp: number): number {
  return roundDiv(gross * bp, 10000);
}

export function subtotal(lines: CartLine[]): number {
  return lines.reduce((s, l) => s + lineTotal(l), 0);
}

/**
 * Bagi diskon total ke baris sebanding nilainya; sisa pembulatan dibebankan ke baris terbesar
 * (BR-TRX-10). Hasil: bagian diskon per baris, jumlahnya persis sama dengan totalDiscount.
 */
export function allocateDiscount(lineTotals: number[], totalDiscount: number): number[] {
  const sum = lineTotals.reduce((a, b) => a + b, 0);
  if (totalDiscount < 0 || totalDiscount > sum) throw new RangeError("diskon di luar rentang");
  if (sum === 0 || lineTotals.length === 0) return lineTotals.map(() => 0);
  const shares = lineTotals.map((t) => Math.floor((totalDiscount * t) / sum));
  const remainder = totalDiscount - shares.reduce((a, b) => a + b, 0);
  if (remainder > 0) {
    let big = 0;
    lineTotals.forEach((t, i) => {
      if (t > lineTotals[big]!) big = i;
    });
    shares[big]! += remainder;
  }
  return shares;
}

/** Total tagihan sebelum pembulatan kembalian dan potongan kecil. */
export function amountDue(lines: CartLine[], transactionDiscount: number): number {
  const sub = subtotal(lines);
  if (transactionDiscount < 0 || transactionDiscount > sub) throw new RangeError("diskon transaksi di luar rentang");
  return sub - transactionDiscount;
}
