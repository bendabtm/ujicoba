import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

export function deviceCode() {
  let c = localStorage.getItem("kuasir_device_code");
  if (!c) {
    c = "A" + (1 + Math.floor(Math.random() * 9));
    localStorage.setItem("kuasir_device_code", c);
  }
  return c;
}

export async function signUpOwner({ email, password, tokoNama, nama }) {
  const { data: auth, error: e1 } = await sb.auth.signUp({ email, password });
  if (e1) throw e1;
  if (!auth.session) {
    // Proyek dengan konfirmasi email aktif: sb.auth.signUp tidak memberi sesi.
    // Harus login (akan gagal sampai email dikonfirmasi) sebelum RPC bisa jalan.
    await sb.auth.signInWithPassword({ email, password });
  }
  const { data, error: e2 } = await sb.rpc("bootstrap_toko", { p_toko_nama: tokoNama, p_owner_nama: nama });
  if (e2) throw e2;
  return data?.[0];
}

export async function signIn({ email, password }) {
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signOut() {
  await sb.auth.signOut();
}

export async function getSession() {
  const { data } = await sb.auth.getSession();
  return data.session;
}

export async function getMe() {
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data, error } = await sb.from("members").select("*, tokos(*)").eq("auth_user_id", auth.user.id).maybeSingle();
  if (error) return null;
  return data;
}

// ---------- Produk ----------
export async function listProducts() {
  const { data, error } = await sb
    .from("products")
    .select("*, product_units(*)")
    .is("archived_at", null)
    .order("nama");
  if (error) throw error;
  return data;
}

export async function upsertProduct(product, units) {
  if (product.id) {
    const { error } = await sb.from("products").update(product).eq("id", product.id);
    if (error) throw error;
    for (const u of units) {
      if (u.id) await sb.from("product_units").update(u).eq("id", u.id);
      else await sb.from("product_units").insert({ ...u, product_id: product.id });
    }
    return product.id;
  }
  const { data, error } = await sb.from("products").insert(product).select().single();
  if (error) throw error;
  for (const u of units) await sb.from("product_units").insert({ ...u, product_id: data.id });
  return data.id;
}

export async function archiveProduct(id) {
  const { error } = await sb.from("products").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

export async function listCategories() {
  const { data, error } = await sb.from("categories").select("*").order("sort_order");
  if (error) throw error;
  return data;
}

export async function addCategory(nama) {
  const { data, error } = await sb.from("categories").insert({ nama }).select().single();
  if (error) throw error;
  return data;
}

// ---------- Pelanggan ----------
export async function listCustomers() {
  const { data, error } = await sb.from("customers").select("*").is("anonymized_at", null).order("nama");
  if (error) throw error;
  return data;
}

export async function addCustomer(c) {
  const { data, error } = await sb.from("customers").insert(c).select().single();
  if (error) throw error;
  return data;
}

export async function payKasbon(customerId, amount, sessionId) {
  const { error } = await sb.rpc("pay_kasbon", { p_customer_id: customerId, p_amount: amount, p_session_id: sessionId });
  if (error) throw error;
}

// ---------- Laci ----------
export async function listDrawers() {
  const { data, error } = await sb.from("drawers").select("*").eq("active", true);
  if (error) throw error;
  return data;
}

export async function getOpenSession(drawerId) {
  const { data, error } = await sb.from("drawer_sessions").select("*").eq("drawer_id", drawerId).eq("status", "open").maybeSingle();
  if (error) throw error;
  return data;
}

export async function openSession(drawerId, openedBy, openingCash) {
  const { data, error } = await sb
    .from("drawer_sessions")
    .insert({ drawer_id: drawerId, opened_by: openedBy, opening_cash: openingCash })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function closeSession(sessionId, countedCash, expectedCash, closedBy) {
  const { error } = await sb
    .from("drawer_sessions")
    .update({
      status: "closed",
      counted_cash: countedCash,
      expected_cash: expectedCash,
      selisih: countedCash - expectedCash,
      closed_by: closedBy,
      closed_at: new Date().toISOString(),
    })
    .eq("id", sessionId);
  if (error) throw error;
}

export async function expectedCashForSession(sessionId, openingCash) {
  const { data: sales } = await sb.from("sales").select("cash_received, change_given").eq("session_id", sessionId).eq("status", "completed");
  const { data: cash } = await sb.from("cash_entries").select("amount, direction").eq("session_id", sessionId);
  let total = openingCash;
  for (const s of sales || []) total += (s.cash_received || 0) - (s.change_given || 0);
  for (const c of cash || []) total += c.amount * c.direction;
  return total;
}

// ---------- Penjualan ----------
export async function createSale(args) {
  const { data, error } = await sb.rpc("create_sale", {
    p_session_id: args.sessionId,
    p_customer_id: args.customerId ?? null,
    p_buyer_name: args.buyerName ?? null,
    p_note: args.note ?? null,
    p_items: args.items,
    p_discount_total: args.discountTotal ?? 0,
    p_payments: args.payments,
    p_cash_received: args.cashReceived ?? 0,
    p_change_given: args.changeGiven ?? 0,
    p_device_code: deviceCode(),
  });
  if (error) throw error;
  return data;
}

export async function addCashEntry(entry) {
  const { error } = await sb.from("cash_entries").insert(entry);
  if (error) throw error;
}

// ---------- Laporan ----------
export async function todaySummary(businessDate) {
  const { data: sales, error } = await sb
    .from("sales")
    .select("*, sale_items(*), sale_payments(*)")
    .eq("business_date", businessDate)
    .eq("status", "completed")
    .order("occurred_at", { ascending: false });
  if (error) throw error;
  const omzet = sales.reduce((s, sale) => s + sale.total, 0);
  const laba = sales.reduce(
    (s, sale) => s + sale.sale_items.reduce((ss, it) => ss + (it.line_total - (it.qty_base * it.cost_c100) / 100), 0),
    0
  );
  const metode = {};
  for (const s of sales) for (const p of s.sale_payments) metode[p.method] = (metode[p.method] || 0) + p.amount;
  return { sales, omzet, laba: Math.round(laba), metode, jumlahTransaksi: sales.length };
}
