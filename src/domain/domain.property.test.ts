// Uji properti untuk money.ts/qty.ts/payment.ts (Fase 0, bullet 3: "+ uji properti").
// Tanpa dependensi luar (fast-check dkk tidak terpasang di lingkungan ini): PRNG
// berbibit tetap (mulberry32) supaya kegagalan bisa direproduksi dari seed yang dicetak.
import { test } from "node:test";
import assert from "node:assert/strict";
import { roundDiv, formatRupiah, parseRupiah, ceilToMultiple, floorToMultiple } from "./money.ts";
import { weighedLineTotal } from "./qty.ts";
import { changeOptions, settleCash } from "./payment.ts";

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEED = 20261205;
const TRIALS = 300;
function forAll(seed: number, gen: (rand: () => number) => void) {
  const rand = mulberry32(seed);
  for (let i = 0; i < TRIALS; i++) {
    try {
      gen(rand);
    } catch (e) {
      throw new Error(`gagal pada percobaan ke-${i} (seed=${seed}): ${(e as Error).message}`);
    }
  }
}
const int = (rand: () => number, max: number) => Math.floor(rand() * max);

test("property: roundDiv hasil selalu dalam setengah jarak d dari n/d", () => {
  forAll(SEED, (rand) => {
    const n = int(rand, 2_000_000) - 1_000_000;
    const d = int(rand, 100_000) + 1;
    const q = roundDiv(n, d);
    assert.ok(Math.abs(n - q * d) <= d / 2 + 0.5, `n=${n} d=${d} q=${q}`);
  });
});

test("property: formatRupiah/parseRupiah round-trip untuk nonnegatif", () => {
  forAll(SEED + 1, (rand) => {
    const n = int(rand, 500_000_000);
    assert.equal(parseRupiah(formatRupiah(n)), n);
  });
});

test("property: ceilToMultiple >= x dan floorToMultiple <= x, keduanya kelipatan step", () => {
  forAll(SEED + 2, (rand) => {
    const x = int(rand, 1_000_000);
    const step = int(rand, 1000) + 1;
    const up = ceilToMultiple(x, step);
    const down = floorToMultiple(x, step);
    assert.ok(up >= x && up % step === 0, `ceil x=${x} step=${step} up=${up}`);
    assert.ok(down <= x && down % step === 0, `floor x=${x} step=${step} down=${down}`);
    assert.ok(up - down <= step);
  });
});

test("property: changeOptions — change = rounded + receh, 0<=receh<step", () => {
  forAll(SEED + 3, (rand) => {
    const change = int(rand, 1_000_000);
    const step = int(rand, 1000) + 1;
    const o = changeOptions(change, step, rand() > 0.5);
    assert.equal(o.rounded + o.receh, change);
    assert.ok(o.receh >= 0 && o.receh < step);
  });
});

test("property: settleCash kekal uang (paid = total + change) saat cukup bayar", () => {
  forAll(SEED + 4, (rand) => {
    const due = int(rand, 500_000) + 1;
    const extra = int(rand, 50_000);
    const paid = due + extra;
    const step = [100, 500, 1000][int(rand, 3)];
    const choice = (["pas", "bulat", "saldo"] as const)[int(rand, 3)];
    const r = settleCash({ due, paid, step, choice });
    assert.ok(r.ok, `due=${due} paid=${paid} choice=${choice}`);
    // "saldo": receh tidak dikembalikan tunai, masuk saldo pelanggan (keSaldo) — tetap harus kekal.
    assert.equal(
      r.total + r.change + r.keSaldo,
      paid,
      `due=${due} paid=${paid} choice=${choice} total=${r.total} change=${r.change} keSaldo=${r.keSaldo}`
    );
  });
});

test("property: weighedLineTotal monoton naik terhadap gram", () => {
  forAll(SEED + 5, (rand) => {
    const pricePerKg = int(rand, 200_000) + 1;
    const g1 = int(rand, 5000);
    const g2 = g1 + int(rand, 2000) + 1;
    assert.ok(weighedLineTotal(g2, pricePerKg) >= weighedLineTotal(g1, pricePerKg));
  });
});
