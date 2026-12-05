import { ceilDiv, ceilToMultiple } from "./money.ts";

export interface PriceTier {
  /** Jumlah minimal (satuan dasar) agar tingkat ini berlaku. */
  minQty: number;
  price: number;
}

/** Harga tingkat: tingkat dengan minQty terbesar yang masih ≤ qty; jika tidak ada, harga dasar. */
export function tierPrice(base: number, tiers: PriceTier[], qty: number): number {
  let best: PriceTier | undefined;
  for (const t of tiers) {
    if (t.minQty <= qty && (!best || t.minQty > best.minQty)) best = t;
  }
  return best ? best.price : base;
}

export interface PriceContext {
  qty: number;
  eceran: { price: number; tiers: PriceTier[] };
  /** Daftar harga tipe pelanggan (Langganan/Reseller), bila pelanggan bertipe itu. */
  typeList?: { price: number; tiers: PriceTier[] };
  /** Harga promo yang sedang aktif. */
  promo?: number;
  /** Harga khusus pelanggan untuk barang ini. */
  customerSpecial?: number;
}

export type PriceSource = "khusus" | "promo" | "tipe" | "eceran";

/** BR-HRG-06: harga khusus pelanggan menang; bila tidak ada, ambil yang terendah. */
export function pickPrice(ctx: PriceContext): { price: number; source: PriceSource } {
  if (ctx.customerSpecial !== undefined) return { price: ctx.customerSpecial, source: "khusus" };
  const candidates: { price: number; source: PriceSource }[] = [
    { price: tierPrice(ctx.eceran.price, ctx.eceran.tiers, ctx.qty), source: "eceran" },
  ];
  if (ctx.typeList) {
    candidates.push({ price: tierPrice(ctx.typeList.price, ctx.typeList.tiers, ctx.qty), source: "tipe" });
  }
  if (ctx.promo !== undefined) candidates.push({ price: ctx.promo, source: "promo" });
  return candidates.reduce((a, b) => (b.price < a.price ? b : a));
}

/** BR-HRG-10: harga = modal ÷ (1 − margin), dibulatkan ke atas ke kelipatan. Modal dalam rupiah bulat. */
export function suggestPrice(cost: number, marginBp: number, step: number): number {
  if (marginBp < 0 || marginBp >= 10000) throw new RangeError("margin harus 0–99,99%");
  const raw = ceilDiv(cost * 10000, 10000 - marginBp);
  return ceilToMultiple(raw, step);
}

/** Margin (bp) = (harga − modal) ÷ harga, dibulatkan ke bp terdekat. */
export function marginBp(price: number, cost: number): number {
  if (price <= 0) return 0;
  return Math.round(((price - cost) * 10000) / price);
}
