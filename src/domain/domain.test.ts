import { test } from "node:test";
import assert from "node:assert/strict";
import { roundDiv, formatRupiah, parseRupiah, taxIncluded, ceilToMultiple } from "./money.ts";
import { weighedLineTotal, weighedFromAmount, formatWeight, formatStock } from "./qty.ts";
import { pickPrice, suggestPrice, marginBp, tierPrice } from "./pricing.ts";
import { allocateDiscount, percentDiscount, subtotal, amountDue, grossForUnits } from "./cart.ts";
import type { CartLine } from "./cart.ts";
import { changeOptions, settleCash } from "./payment.ts";

test("roundDiv: setengah naik, bilangan negatif simetris", () => {
  assert.equal(roundDiv(5, 2), 3);
  assert.equal(roundDiv(4, 3), 1);
  assert.equal(roundDiv(-5, 2), -3);
  assert.throws(() => roundDiv(1.5, 2));
  assert.throws(() => roundDiv(1, 0));
});

test("formatRupiah dan parseRupiah", () => {
  assert.equal(formatRupiah(24500), "Rp24.500");
  assert.equal(formatRupiah(0), "Rp0");
  assert.equal(formatRupiah(-500), "-Rp500");
  assert.equal(formatRupiah(1234567), "Rp1.234.567");
  assert.equal(parseRupiah("Rp 24.500"), 24500);
  assert.equal(parseRupiah(""), null);
});

test("pajak termasuk harga: Rp11.100 pada 11% = Rp1.100 (FR-KSR-08 AC4)", () => {
  assert.equal(taxIncluded(11100, 1100), 1100);
});

test("timbang: 714 g dari Rp10.000 pada Rp14.000/kg (BR-SAT-04)", () => {
  assert.deepEqual(weighedFromAmount(10000, 14000), { grams: 714, total: 10000 });
  assert.equal(weighedLineTotal(500, 14000), 7000);
  assert.equal(weighedLineTotal(333, 14000), 4662);
  assert.equal(formatWeight(714), "714 g");
  assert.equal(formatWeight(2500), "2,5 kg");
});

test("satuan: 1 slop = 10 bungkus = 120 batang (BR-SAT-01)", () => {
  const levels = [
    { name: "batang", factor: 1 },
    { name: "bungkus", factor: 12 },
    { name: "slop", factor: 120 },
  ];
  assert.equal(formatStock(245, levels), "2 slop 5 batang");
  assert.equal(formatStock(0, levels), "0 batang");
});

test("harga: khusus pelanggan menang walau grosir lebih murah (BR-HRG-06, TS-HRG-03)", () => {
  const eceran = { price: 3000, tiers: [{ minQty: 10, price: 2500 }] };
  assert.deepEqual(pickPrice({ qty: 10, eceran, customerSpecial: 2800 }), { price: 2800, source: "khusus" });
  assert.deepEqual(pickPrice({ qty: 10, eceran }), { price: 2500, source: "eceran" });
  assert.deepEqual(pickPrice({ qty: 1, eceran, promo: 2700 }), { price: 2700, source: "promo" });
  assert.equal(tierPrice(3000, eceran.tiers, 9), 3000);
});

test("rekomendasi harga: modal 2.000, margin 15% -> 2.400 (BR-HRG-10)", () => {
  assert.equal(suggestPrice(2000, 1500, 100), 2400);
  assert.equal(marginBp(2400, 2000), 1667);
  assert.equal(ceilToMultiple(2353, 100), 2400);
});

test("diskon persen dan pembagian diskon total (BR-TRX-10)", () => {
  assert.equal(percentDiscount(24500, 1000), 2450);
  assert.equal(percentDiscount(333, 1000), 33);
  const parts = allocateDiscount([10000, 20000, 30000], 1000);
  assert.equal(parts.reduce((a, b) => a + b, 0), 1000);
  assert.deepEqual(allocateDiscount([100, 100, 100], 100), [34, 33, 33]);
  assert.throws(() => allocateDiscount([100], 101));
});

test("keranjang: total tagihan", () => {
  const lines: CartLine[] = [
    { id: "1", productId: "a", name: "Indomie", qty: 5, unitPrice: 3500, gross: grossForUnits(5, 3500), discount: 0 },
    { id: "2", productId: "b", name: "Teh", qty: 1, unitPrice: 7000, gross: 7000, discount: 0 },
  ];
  assert.equal(subtotal(lines), 24500);
  assert.equal(amountDue(lines, 500), 24000);
  assert.throws(() => amountDue(lines, 99999));
});

test("tunai: tombol cepat dan kembalian (FR-BYR-01 AC1)", () => {
  const r = settleCash({ due: 24500, paid: 50000, step: 1000, choice: "pas" });
  assert.equal(r.change, 25500);
  assert.equal(r.ok, true);
});

test("tunai: uang kurang menonaktifkan selesai (FR-BYR-01 AC3)", () => {
  const r = settleCash({ due: 24500, paid: 20000, step: 1000, choice: "pas" });
  assert.equal(r.ok, false);
  assert.equal(r.error, "uang_kurang");
  assert.equal(r.shortfall, 4500);
});

test("receh: pilihan muncul hanya bila ada receh (BR-KMB-01)", () => {
  assert.deepEqual(changeOptions(5500, 1000, true).choices, ["pas", "bulat", "barang", "saldo"]);
  assert.deepEqual(changeOptions(5500, 1000, false).choices, ["pas", "bulat", "barang"]);
  assert.deepEqual(changeOptions(5500, 500, true).choices, ["pas"]);
  assert.deepEqual(changeOptions(5000, 1000, true).choices, ["pas"]);
});

test("receh: dibulatkan -> kembalian 5.000, pembulatan 500, uang seharusnya +25.000 (FR-BYR-02 AC2)", () => {
  const r = settleCash({ due: 24500, paid: 30000, step: 1000, choice: "bulat" });
  assert.equal(r.change, 5000);
  assert.equal(r.pembulatan, 500);
  assert.equal(r.total, 25000);
  assert.equal(30000 - r.change, 25000);
});

test("receh: permen Rp500 pengganti (AC3) dan kerupuk Rp1.000 (AC4)", () => {
  const a = settleCash({ due: 24500, paid: 30000, step: 1000, choice: "barang", replacementPrice: 500 });
  assert.equal(a.change, 5000);
  assert.equal(a.penggantiKurang, 0);
  const b = settleCash({ due: 24500, paid: 30000, step: 1000, choice: "barang", replacementPrice: 1000 });
  assert.equal(b.change, 4500);
  assert.equal(b.penggantiKurang, 500);
});

test("receh: simpan sebagai saldo (AC6)", () => {
  const r = settleCash({ due: 24500, paid: 30000, step: 1000, choice: "saldo" });
  assert.equal(r.keSaldo, 500);
  assert.equal(r.change, 5000);
  assert.equal(r.total, 24500);
});

test("potongan kecil: Rp500 diikhlaskan, di atas Rp1.000 ditolak (FR-BYR-03)", () => {
  const ok = settleCash({ due: 24500, paid: 24000, step: 1000, choice: "pas", forgiveShortfall: true });
  assert.equal(ok.ok, true);
  assert.equal(ok.potongan, 500);
  assert.equal(ok.total, 24000);
  const no = settleCash({ due: 24500, paid: 23000, step: 1000, choice: "pas", forgiveShortfall: true });
  assert.equal(no.ok, false);
  assert.equal(no.error, "potongan_di_atas_batas");
});

test("invarian: uang masuk laci = bayar − kembalian untuk setiap pilihan", () => {
  for (const choice of ["pas", "bulat", "saldo"] as const) {
    const r = settleCash({ due: 24500, paid: 30000, step: 1000, choice });
    assert.equal(30000 - r.change, r.total + r.keSaldo, choice);
  }
});
