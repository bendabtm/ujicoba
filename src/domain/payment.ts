import { floorToMultiple } from "./money.ts";

/** BR-TRX-03: tombol cepat tunai selain "Uang Pas". */
export const QUICK_CASH = [2000, 5000, 10000, 20000, 50000, 100000] as const;

export type ChangeChoice = "pas" | "bulat" | "barang" | "saldo";

export interface ChangeOptions {
  change: number;
  /** Bagian kembalian di bawah kelipatan pembulatan. 0 = tidak ada pilihan receh. */
  receh: number;
  /** Kembalian setelah dibulatkan ke bawah. */
  rounded: number;
  choices: ChangeChoice[];
}

/** BR-KMB-01: pilihan hanya muncul bila kembalian mengandung receh. */
export function changeOptions(change: number, step: number, hasCustomer: boolean): ChangeOptions {
  if (change < 0) throw new RangeError("kembalian negatif");
  const rounded = floorToMultiple(change, step);
  const receh = change - rounded;
  if (receh === 0) return { change, receh, rounded, choices: ["pas"] };
  const choices: ChangeChoice[] = ["pas", "bulat", "barang"];
  if (hasCustomer) choices.push("saldo");
  return { change, receh, rounded, choices };
}

export interface CashInput {
  /** Tagihan setelah diskon (belum ada pembulatan atau potongan). */
  due: number;
  paid: number;
  step: number;
  choice: ChangeChoice;
  /** Harga barang pengganti bila choice = "barang". */
  replacementPrice?: number;
  /** Kasir mengikhlaskan kekurangan (BR-KMB-05). */
  forgiveShortfall?: boolean;
  /** Batas potongan kecil, bawaan Rp1.000. */
  forgiveLimit?: number;
}

export interface CashResult {
  ok: boolean;
  /** Alasan bila ok = false. */
  error?: "uang_kurang" | "potongan_di_atas_batas" | "pengganti_tidak_ada";
  shortfall: number;
  /** Total yang menjadi omzet transaksi: due + pembulatan + barang pengganti − potongan. */
  total: number;
  change: number;
  pembulatan: number;
  potongan: number;
  keSaldo: number;
  /** Kekurangan nilai barang pengganti dibanding receh (FR-BYR-02 AC4). */
  penggantiKurang: number;
}

const empty = (due: number): CashResult => ({
  ok: false, shortfall: 0, total: due, change: 0, pembulatan: 0, potongan: 0, keSaldo: 0, penggantiKurang: 0,
});

/** Hitung penyelesaian pembayaran tunai. Tidak mengubah apa pun; hanya hitung. */
export function settleCash(i: CashInput): CashResult {
  const { due, paid, step } = i;
  if (paid < due) {
    const shortfall = due - paid;
    if (!i.forgiveShortfall) return { ...empty(due), error: "uang_kurang", shortfall };
    if (shortfall > (i.forgiveLimit ?? 1000)) return { ...empty(due), error: "potongan_di_atas_batas", shortfall };
    return { ok: true, shortfall: 0, total: paid, change: 0, pembulatan: 0, potongan: shortfall, keSaldo: 0, penggantiKurang: 0 };
  }
  const change = paid - due;
  const { receh, rounded } = changeOptions(change, step, true);
  const base = { ok: true, shortfall: 0, potongan: 0, penggantiKurang: 0 } as const;
  switch (i.choice) {
    case "pas":
      return { ...base, total: due, change, pembulatan: 0, keSaldo: 0 };
    case "bulat":
      return { ...base, total: due + receh, change: rounded, pembulatan: receh, keSaldo: 0 };
    case "saldo":
      return { ...base, total: due, change: rounded, pembulatan: 0, keSaldo: receh };
    case "barang": {
      const p = i.replacementPrice;
      if (p === undefined) return { ...empty(due), error: "pengganti_tidak_ada" };
      if (p > change) return { ...empty(due), error: "uang_kurang", shortfall: p - change };
      return {
        ...base,
        total: due + p,
        change: change - p,
        pembulatan: 0,
        keSaldo: 0,
        penggantiKurang: Math.max(0, p - receh),
      };
    }
  }
}
