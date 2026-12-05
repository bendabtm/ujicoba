import { h, render } from "https://esm.sh/preact@10.23.1";
import { useState, useEffect, useRef } from "https://esm.sh/preact@10.23.1/hooks";
import htm from "https://esm.sh/htm@3.1.1";
import * as api from "./supabase.js";
import * as L from "./lib.js";
import { measureClockOffset, isClockSuspect } from "./offline.js";
import { hashPin, verifyPin } from "./pin.js";

const html = htm.bind(h);

function useHashRoute() {
  const [route, setRoute] = useState(location.hash.slice(1) || "/kasir");
  useEffect(() => {
    const onHash = () => setRoute(location.hash.slice(1) || "/kasir");
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  return route;
}
const go = (r) => (location.hash = r);

const FONT_SIZES = ["biasa", "besar", "sangat_besar"];
function loadPref(key, fallback) {
  return localStorage.getItem(key) || fallback;
}
function applyPrefs() {
  const font = loadPref("kuasir_font", "biasa");
  const theme = loadPref("kuasir_theme", "terang");
  document.documentElement.dataset.font = font === "biasa" ? "" : font;
  document.documentElement.dataset.theme = theme === "terang" ? "" : theme;
}
applyPrefs();

function TopBar({ title, session }) {
  const [font, setFont] = useState(loadPref("kuasir_font", "biasa"));
  const [theme, setTheme] = useState(loadPref("kuasir_theme", "terang"));

  function cycleFont() {
    const next = FONT_SIZES[(FONT_SIZES.indexOf(font) + 1) % FONT_SIZES.length];
    setFont(next);
    localStorage.setItem("kuasir_font", next);
    document.documentElement.dataset.font = next === "biasa" ? "" : next;
  }
  function toggleTheme() {
    const next = theme === "terang" ? "gelap" : "terang";
    setTheme(next);
    localStorage.setItem("kuasir_theme", next);
    document.documentElement.dataset.theme = next === "terang" ? "" : next;
  }

  return html`
    <div class="topbar">
      <img src="./public/logo.png" alt="Kuasir" />
      <strong>${title}</strong>
      <div class="spacer"></div>
      ${session ? html`<span class="pill pill-ok">Laci buka</span>` : html`<span class="pill pill-warn">Laci tutup</span>`}
      <button class="btn" title="Ukuran huruf" onClick=${cycleFont}>Aa</button>
      <button class="btn" title="Tema terang/gelap" onClick=${toggleTheme}>${theme === "terang" ? "🌙" : "☀"}</button>
    </div>
  `;
}

function TabBar({ route, showAnggota }) {
  const tabs = [
    ["/kasir", "Kasir"],
    ["/produk", "Produk"],
    ["/pelanggan", "Kasbon"],
    ["/laci", "Laci"],
    ["/laporan", "Laporan"],
  ];
  if (showAnggota) tabs.push(["/anggota", "Anggota"]);
  return html`
    <div class="tabbar">
      ${tabs.map(
        ([r, label]) => html`<a href="#${r}" class=${route.startsWith(r) ? "active" : ""}>${label}</a>`
      )}
    </div>
  `;
}

// ---------------- Login / Setup ----------------
function LoginScreen({ onLoggedIn }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tokoNama, setTokoNama] = useState("");
  const [nama, setNama] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      if (mode === "login") {
        await api.signIn({ email, password });
      } else {
        await api.signUpOwner({ email, password, tokoNama, nama });
        await api.signIn({ email, password });
      }
      onLoggedIn();
    } catch (ex) {
      setErr(ex.message || String(ex));
    } finally {
      setBusy(false);
    }
  }

  return html`
    <div class="login-wrap">
      <form class="login-card" onSubmit=${submit}>
        <img src="./public/logo.png" alt="Kuasir" />
        <h1 class="center">Kuasir</h1>
        <p class="center muted">Kasir warung yang mudah dipakai</p>
        ${mode === "daftar" &&
        html`
          <div class="field">
            <label>Nama toko</label>
            <input type="text" required value=${tokoNama} onInput=${(e) => setTokoNama(e.target.value)} />
          </div>
          <div class="field">
            <label>Nama Anda (pemilik)</label>
            <input type="text" required value=${nama} onInput=${(e) => setNama(e.target.value)} />
          </div>
        `}
        <div class="field">
          <label>Email</label>
          <input type="text" required value=${email} onInput=${(e) => setEmail(e.target.value)} />
        </div>
        <div class="field">
          <label>Kata sandi</label>
          <input type="password" required value=${password} onInput=${(e) => setPassword(e.target.value)} />
        </div>
        ${err && html`<div class="err">${err}</div>`}
        <button class="btn btn-primary btn-block btn-lg" type="submit" disabled=${busy}>
          ${busy ? "Memproses…" : mode === "login" ? "Masuk" : "Daftar & buat toko"}
        </button>
        <p class="center" style="margin-top:14px">
          ${mode === "login"
            ? html`Belum punya toko? <a href="#" onClick=${(e) => { e.preventDefault(); setMode("daftar"); }}>Daftar</a>`
            : html`Sudah punya akun? <a href="#" onClick=${(e) => { e.preventDefault(); setMode("login"); }}>Masuk</a>`}
        </p>
      </form>
    </div>
  `;
}

// ---------------- Laci ----------------
function LaciScreen({ me, session, drawer, onSessionChange }) {
  const [opening, setOpening] = useState("0");
  const [counted, setCounted] = useState("");
  const [expected, setExpected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function buka() {
    setBusy(true);
    try {
      const amt = L.parseRupiah(opening) ?? 0;
      const s = await api.openSession(drawer.id, me.id, amt);
      onSessionChange(s);
      setMsg("Laci dibuka.");
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function hitungPerkiraan() {
    const exp = await api.expectedCashForSession(session.id, session.opening_cash);
    setExpected(exp);
  }

  async function tutup() {
    setBusy(true);
    try {
      const cc = L.parseRupiah(counted) ?? 0;
      await api.closeSession(session.id, cc, expected, me.id);
      onSessionChange(null);
      setMsg("Laci ditutup.");
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!session) {
    return html`
      <div class="card stack">
        <h2>Buka laci — ${drawer?.nama}</h2>
        <div class="field">
          <label>Uang awal laci</label>
          <input type="text" inputmode="numeric" value=${opening} onInput=${(e) => setOpening(e.target.value)} />
        </div>
        ${msg && html`<div class="ok">${msg}</div>`}
        <button class="btn btn-primary btn-lg" onClick=${buka} disabled=${busy}>Buka laci</button>
      </div>
    `;
  }

  return html`
    <div class="card stack">
      <h2>Laci terbuka — ${drawer?.nama}</h2>
      <p>Uang awal: <strong>${L.formatRupiah(session.opening_cash)}</strong></p>
      <p>Dibuka: ${new Date(session.occurred_at).toLocaleString("id-ID")}</p>
      <button class="btn" onClick=${hitungPerkiraan}>Hitung uang seharusnya</button>
      ${expected > 0 && html`<p>Uang seharusnya: <strong>${L.formatRupiah(expected)}</strong></p>`}
      <div class="field">
        <label>Uang dihitung saat tutup</label>
        <input type="text" inputmode="numeric" value=${counted} onInput=${(e) => setCounted(e.target.value)} />
      </div>
      ${msg && html`<div class="ok">${msg}</div>`}
      <button class="btn btn-danger btn-lg" onClick=${tutup} disabled=${busy || expected === 0}>Tutup laci</button>
      ${expected === 0 && html`<p class="muted">Tekan "Hitung uang seharusnya" dulu.</p>`}
    </div>
  `;
}

// ---------------- Produk ----------------
function ProdukScreen() {
  const [products, setProducts] = useState([]);
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState("");

  async function load() {
    setProducts(await api.listProducts());
  }
  useEffect(() => {
    load();
  }, []);

  function blank() {
    return { product: { nama: "", kode_singkat: "", base_unit: "pcs", stock_qty: 0, current_cost_c100: 0 }, units: [{ nama: "pcs", factor: 1, price: 0, is_default: true }] };
  }

  async function save() {
    const { product, units } = editing;
    await api.upsertProduct(product, units);
    setEditing(null);
    load();
  }

  const filtered = products.filter((p) => p.nama.toLowerCase().includes(q.toLowerCase()));

  if (editing) {
    const u = editing.units[0];
    return html`
      <div class="card stack">
        <h2>${editing.product.id ? "Ubah" : "Tambah"} produk</h2>
        <div class="field">
          <label>Nama barang</label>
          <input type="text" value=${editing.product.nama} onInput=${(e) => setEditing({ ...editing, product: { ...editing.product, nama: e.target.value } })} />
        </div>
        <div class="field">
          <label>Kode singkat (opsional)</label>
          <input type="text" value=${editing.product.kode_singkat || ""} onInput=${(e) => setEditing({ ...editing, product: { ...editing.product, kode_singkat: e.target.value || null } })} />
        </div>
        <div class="row">
          <div class="field" style="flex:1">
            <label>Harga jual (Rp)</label>
            <input type="text" inputmode="numeric" value=${u.price} onInput=${(e) => setEditing({ ...editing, units: [{ ...u, price: L.parseRupiah(e.target.value) ?? 0 }] })} />
          </div>
          <div class="field" style="flex:1">
            <label>Stok awal</label>
            <input type="text" inputmode="numeric" value=${editing.product.stock_qty} onInput=${(e) => setEditing({ ...editing, product: { ...editing.product, stock_qty: Number(e.target.value) || 0 } })} />
          </div>
        </div>
        <div class="row">
          <button class="btn btn-ghost" onClick=${() => setEditing(null)}>Batal</button>
          <button class="btn btn-primary" onClick=${save}>Simpan</button>
        </div>
      </div>
    `;
  }

  return html`
    <div class="stack">
      <div class="row">
        <input type="text" placeholder="Cari produk…" value=${q} onInput=${(e) => setQ(e.target.value)} />
        <button class="btn btn-primary" onClick=${() => setEditing(blank())}>+ Produk</button>
      </div>
      ${filtered.map(
        (p) => html`
          <div class="card row between" key=${p.id}>
            <div>
              <strong>${p.nama}</strong><br/>
              <span class="muted">${L.formatRupiah(p.product_units?.[0]?.price || 0)} · stok ${p.stock_qty}</span>
            </div>
            <div class="row">
              <button class="btn" onClick=${() => setEditing({ product: p, units: p.product_units?.length ? p.product_units : [{ nama: "pcs", factor: 1, price: 0, is_default: true }] })}>Ubah</button>
              <button class="btn btn-danger" onClick=${async () => { await api.archiveProduct(p.id); load(); }}>Arsip</button>
            </div>
          </div>
        `
      )}
      ${!filtered.length && html`<p class="muted center">Belum ada produk. Tambahkan dulu.</p>`}
    </div>
  `;
}

// ---------------- Kasir ----------------
function KasirScreen({ me, session, actingMemberId, onNeedSession }) {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [q, setQ] = useState("");
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    api.listProducts().then(setProducts);
  }, []);

  function add(p) {
    const unit = p.product_units?.find((u) => u.is_default) || p.product_units?.[0];
    if (!unit) return;
    setCart((c) => {
      const i = c.findIndex((l) => l.productId === p.id);
      if (i >= 0) {
        const copy = [...c];
        copy[i] = { ...copy[i], qty: copy[i].qty + 1, gross: (copy[i].qty + 1) * copy[i].unitPrice };
        return copy;
      }
      return [...c, { id: L.uid(), productId: p.id, unitId: unit.id, name: p.nama, qty: 1, unitPrice: unit.price, gross: unit.price, discount: 0 }];
    });
  }

  function setQty(id, qty) {
    setCart((c) => c.map((l) => (l.id === id ? { ...l, qty: Math.max(0, qty), gross: Math.max(0, qty) * l.unitPrice } : l)).filter((l) => l.qty > 0));
  }

  const total = L.subtotal(cart);
  const filtered = products.filter((p) => p.nama.toLowerCase().includes(q.toLowerCase()) || (p.kode_singkat || "").toLowerCase().includes(q.toLowerCase()));

  if (!session) {
    return html`
      <div class="card center stack">
        <h2>Laci belum dibuka</h2>
        <p class="muted">Buka laci dulu sebelum mulai berjualan.</p>
        <button class="btn btn-primary btn-lg" onClick=${onNeedSession}>Buka laci</button>
      </div>
    `;
  }

  if (paying) {
    return html`<${BayarScreen}
      me=${me}
      session=${session}
      actingMemberId=${actingMemberId}
      cart=${cart}
      total=${total}
      onDone=${() => { setCart([]); setPaying(false); }}
      onCancel=${() => setPaying(false)}
    />`;
  }

  return html`
    <div class="stack">
      <input type="text" placeholder="Cari barang…" value=${q} onInput=${(e) => setQ(e.target.value)} />
      <div class="grid grid-produk">
        ${filtered.map(
          (p) => html`
            <button class="produk-tile" key=${p.id} onClick=${() => add(p)}>
              <span class="nama">${p.nama}</span>
              <span class="harga">${L.formatRupiah(p.product_units?.find((u) => u.is_default)?.price || p.product_units?.[0]?.price || 0)}</span>
              ${p.stock_qty <= 0 && html`<span class="stok-habis">Stok habis</span>`}
            </button>
          `
        )}
      </div>
      ${!!cart.length &&
      html`
        <div class="card">
          <h2>Keranjang</h2>
          ${cart.map(
            (l) => html`
              <div class="cart-line" key=${l.id}>
                <span class="nama">${l.name}</span>
                <div class="qty-stepper">
                  <button onClick=${() => setQty(l.id, l.qty - 1)}>−</button>
                  <span>${l.qty}</span>
                  <button onClick=${() => setQty(l.id, l.qty + 1)}>+</button>
                </div>
                <strong>${L.formatRupiah(l.gross - l.discount)}</strong>
              </div>
            `
          )}
          <div class="total-bar" style="margin-top:14px">
            <span>Total</span>
            <span>${L.formatRupiah(total)}</span>
          </div>
          <button class="btn btn-ok btn-block btn-lg" style="margin-top:14px" onClick=${() => setPaying(true)}>Bayar</button>
        </div>
      `}
    </div>
  `;
}

function BayarScreen({ me, session, actingMemberId, cart, total, onDone, onCancel }) {
  const [method, setMethod] = useState("tunai");
  const [cash, setCash] = useState(String(total));
  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.listCustomers().then(setCustomers);
  }, []);

  const received = L.parseRupiah(cash) ?? 0;
  const change = method === "tunai" ? Math.max(0, received - total) : 0;
  const buttons = L.cashButtons(total);

  async function bayar() {
    setErr("");
    if (method === "tunai" && received < total) {
      setErr("Uang diterima kurang dari total.");
      return;
    }
    if (method === "kasbon" && !customerId) {
      setErr("Pilih pelanggan untuk kasbon.");
      return;
    }
    setBusy(true);
    try {
      await api.createSale({
        sessionId: session.id,
        customerId,
        items: cart.map((l) => ({
          product_id: l.productId,
          unit_id: l.unitId,
          free_name: l.productId ? null : l.name,
          qty: l.qty,
          qty_base: l.qty,
          unit_price: l.unitPrice,
          discount: l.discount,
        })),
        payments: [
          method === "tunai"
            ? { method: "tunai", amount: total, reference: null }
            : { method, amount: total, reference: null },
        ],
        cashReceived: method === "tunai" ? received : 0,
        changeGiven: change,
        actingMemberId,
      });
      onDone();
    } catch (e) {
      setErr(e.message || String(e));
    } finally {
      setBusy(false);
    }
  }

  return html`
    <div class="card stack">
      <h2>Bayar</h2>
      <div class="total-bar"><span>Total</span><span>${L.formatRupiah(total)}</span></div>
      <div class="row">
        ${["tunai", "qris", "transfer", "kasbon", "saldo"].map(
          (m) => html`<button class=${"btn " + (method === m ? "btn-primary" : "")} onClick=${() => setMethod(m)}>${m}</button>`
        )}
      </div>
      ${method === "tunai" &&
      html`
        <div class="field">
          <label>Uang diterima</label>
          <input type="text" inputmode="numeric" value=${cash} onInput=${(e) => setCash(e.target.value)} />
        </div>
        <div class="row">
          ${buttons.map((b) => html`<button class="btn" onClick=${() => setCash(String(b))}>${L.formatRupiah(b)}</button>`)}
        </div>
        <p>Kembalian: <strong>${L.formatRupiah(change)}</strong></p>
      `}
      ${(method === "kasbon" || method === "saldo") &&
      html`
        <div class="field">
          <label>Pelanggan</label>
          <select onChange=${(e) => setCustomerId(e.target.value || null)}>
            <option value="">Pilih pelanggan…</option>
            ${customers.map((c) => html`<option value=${c.id}>${c.nama}${method === "kasbon" ? ` (kasbon ${L.formatRupiah(c.kasbon_balance)})` : ""}</option>`)}
          </select>
        </div>
      `}
      ${err && html`<div class="err">${err}</div>`}
      <div class="row">
        <button class="btn btn-ghost" onClick=${onCancel} disabled=${busy}>Batal</button>
        <button class="btn btn-ok btn-block btn-lg" onClick=${bayar} disabled=${busy}>${busy ? "Memproses…" : "Selesaikan"}</button>
      </div>
    </div>
  `;
}

// ---------------- Pelanggan / Kasbon ----------------
function PelangganScreen({ me, session }) {
  const [customers, setCustomers] = useState([]);
  const [nama, setNama] = useState("");
  const [paying, setPaying] = useState(null);
  const [amount, setAmount] = useState("");

  async function load() {
    setCustomers(await api.listCustomers());
  }
  useEffect(() => {
    load();
  }, []);

  async function add() {
    if (!nama.trim()) return;
    await api.addCustomer({ nama });
    setNama("");
    load();
  }

  async function bayar() {
    const amt = L.parseRupiah(amount) ?? 0;
    if (amt <= 0 || !session) return;
    await api.payKasbon(paying.id, amt, session.id);
    setPaying(null);
    setAmount("");
    load();
  }

  return html`
    <div class="stack">
      <div class="card row">
        <input type="text" placeholder="Nama pelanggan baru" value=${nama} onInput=${(e) => setNama(e.target.value)} />
        <button class="btn btn-primary" onClick=${add}>+ Tambah</button>
      </div>
      ${customers.map(
        (c) => html`
          <div class="card" key=${c.id}>
            <div class="row between">
              <strong>${c.nama}</strong>
              <span class=${"pill " + (c.kasbon_balance > 0 ? "pill-warn" : "pill-ok")}>Kasbon ${L.formatRupiah(c.kasbon_balance)}</span>
            </div>
            ${c.kasbon_balance > 0 &&
            (paying?.id === c.id
              ? html`
                  <div class="row" style="margin-top:10px">
                    <input type="text" inputmode="numeric" placeholder="Jumlah bayar" value=${amount} onInput=${(e) => setAmount(e.target.value)} />
                    <button class="btn btn-ok" onClick=${bayar} disabled=${!session}>Bayar</button>
                    <button class="btn btn-ghost" onClick=${() => setPaying(null)}>Batal</button>
                  </div>
                `
              : html`<button class="btn" style="margin-top:10px" onClick=${() => setPaying(c)}>Bayar kasbon</button>`)}
          </div>
        `
      )}
      ${!session && html`<p class="muted">Buka laci untuk bisa mencatat pembayaran kasbon.</p>`}
    </div>
  `;
}

// ---------------- Anggota (pemilik only) ----------------
function AnggotaScreen({ me }) {
  const [members, setMembers] = useState([]);
  const [editing, setEditing] = useState(null);
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    setMembers(await api.listMembers());
  }
  useEffect(() => {
    load();
  }, []);

  function blank() {
    return { nama: "", role: "pegawai", active: true };
  }

  async function save() {
    const id = await api.upsertMember(editing);
    await api.logActivity(editing.id ? "update_member" : "create_member", "members", id, { nama: editing.nama, role: editing.role });
    setEditing(null);
    load();
  }

  async function simpanPin(memberId) {
    if (!/^\d{4,6}$/.test(pin)) {
      setMsg("PIN harus 4-6 angka.");
      return;
    }
    const { pinHash, pinSalt } = await hashPin(pin);
    await api.setMemberPin(memberId, pinHash, pinSalt);
    await api.logActivity("set_pin", "members", memberId, null);
    setPin("");
    setMsg("PIN disimpan.");
  }

  async function nonaktifkan(id) {
    await api.deactivateMember(id);
    await api.logActivity("deactivate_member", "members", id, null);
    load();
  }

  if (editing) {
    return html`
      <div class="card stack">
        <h2>${editing.id ? "Ubah" : "Tambah"} anggota</h2>
        <div class="field">
          <label>Nama</label>
          <input type="text" value=${editing.nama} onInput=${(e) => setEditing({ ...editing, nama: e.target.value })} />
        </div>
        <div class="field">
          <label>Peran</label>
          <select value=${editing.role} onChange=${(e) => setEditing({ ...editing, role: e.target.value })}>
            ${Object.entries(api.ROLE_PRESETS).map(([k, v]) => html`<option value=${k}>${v.label}</option>`)}
          </select>
        </div>
        <div class="row">
          <button class="btn btn-ghost" onClick=${() => setEditing(null)}>Batal</button>
          <button class="btn btn-primary" onClick=${save}>Simpan</button>
        </div>
        ${editing.id &&
        html`
          <hr />
          <div class="field">
            <label>Atur PIN (4-6 angka)</label>
            <input type="password" inputmode="numeric" value=${pin} onInput=${(e) => setPin(e.target.value)} />
          </div>
          <button class="btn" onClick=${() => simpanPin(editing.id)}>Simpan PIN</button>
        `}
        ${msg && html`<p class="ok">${msg}</p>`}
      </div>
    `;
  }

  return html`
    <div class="stack">
      <div class="row">
        <h2>Anggota</h2>
        <div class="spacer"></div>
        <button class="btn btn-primary" onClick=${() => setEditing(blank())}>+ Anggota</button>
      </div>
      ${members.map(
        (m) => html`
          <div class="card row between" key=${m.id}>
            <div>
              <strong>${m.nama}</strong> ${!m.active && html`<span class="pill pill-warn">nonaktif</span>`}<br/>
              <span class="muted">${api.ROLE_PRESETS[m.role]?.label || m.role}${m.pin_hash ? " · PIN sudah diatur" : " · belum ada PIN"}</span>
            </div>
            <div class="row">
              <button class="btn" onClick=${() => setEditing(m)}>Ubah</button>
              ${m.active && m.id !== me.id && html`<button class="btn btn-danger" onClick=${() => nonaktifkan(m.id)}>Nonaktifkan</button>`}
            </div>
          </div>
        `
      )}
    </div>
  `;
}

// ---------------- Ganti kasir (PIN) ----------------
function lockKey(memberId) {
  return `kuasir_pin_lock_${memberId}`;
}
function getLock(memberId) {
  try {
    return JSON.parse(localStorage.getItem(lockKey(memberId)) || "null");
  } catch {
    return null;
  }
}
function setLock(memberId, fails, until) {
  localStorage.setItem(lockKey(memberId), JSON.stringify({ fails, until }));
}

function GantiKasirScreen({ members, onPilih }) {
  const [target, setTarget] = useState(null);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState("");

  async function cobaPin() {
    const lock = getLock(target.id);
    if (lock?.until && Date.now() < lock.until) {
      setErr(`Terkunci. Coba lagi dalam ${Math.ceil((lock.until - Date.now()) / 1000)} detik.`);
      return;
    }
    const ok = await verifyPin(pin, target.pin_hash, target.pin_salt);
    if (ok) {
      setLock(target.id, 0, 0);
      onPilih(target);
      return;
    }
    const fails = (lock?.fails || 0) + 1;
    if (fails >= 5) {
      setLock(target.id, fails, Date.now() + 60_000);
      setErr("PIN salah 5 kali. Terkunci 60 detik.");
    } else {
      setLock(target.id, fails, 0);
      setErr(`PIN salah. (${fails}/5)`);
    }
    setPin("");
  }

  if (!target) {
    return html`
      <div class="login-wrap">
        <div class="login-card stack">
          <h1 class="center">Pilih kasir</h1>
          ${members.map(
            (m) => html`
              <button class="btn btn-block btn-lg" key=${m.id} onClick=${() => (m.pin_hash ? setTarget(m) : onPilih(m))}>
                ${m.nama} <span class="muted">(${api.ROLE_PRESETS[m.role]?.label || m.role})</span>
              </button>
            `
          )}
        </div>
      </div>
    `;
  }

  return html`
    <div class="login-wrap">
      <div class="login-card stack">
        <h1 class="center">${target.nama}</h1>
        <div class="field">
          <label>Masukkan PIN</label>
          <input type="password" inputmode="numeric" autofocus value=${pin} onInput=${(e) => setPin(e.target.value)} />
        </div>
        ${err && html`<div class="err">${err}</div>`}
        <div class="row">
          <button class="btn btn-ghost" onClick=${() => { setTarget(null); setErr(""); setPin(""); }}>Kembali</button>
          <button class="btn btn-primary btn-block" onClick=${cobaPin}>Masuk</button>
        </div>
      </div>
    </div>
  `;
}

// ---------------- Laporan ----------------
function LaporanScreen() {
  const [data, setData] = useState(null);
  useEffect(() => {
    const d = new Date().toISOString().slice(0, 10);
    api.todaySummary(d).then(setData);
  }, []);
  if (!data) return html`<p class="muted">Memuat…</p>`;
  return html`
    <div class="stack">
      <div class="card">
        <h2>Hari ini</h2>
        <p>Omzet: <strong>${L.formatRupiah(data.omzet)}</strong></p>
        <p>Laba kotor: <strong>${L.formatRupiah(data.laba)}</strong></p>
        <p>Transaksi: <strong>${data.jumlahTransaksi}</strong></p>
      </div>
      <div class="card">
        <h2>Per metode bayar</h2>
        ${Object.entries(data.metode).map(([m, v]) => html`<p class="row between">${m} <strong>${L.formatRupiah(v)}</strong></p>`)}
        ${!Object.keys(data.metode).length && html`<p class="muted">Belum ada transaksi.</p>`}
      </div>
      <div class="card">
        <h2>Daftar transaksi</h2>
        <table>
          <tbody>
            ${data.sales.map(
              (s) => html`<tr key=${s.id}><td>${s.receipt_no}</td><td>${new Date(s.occurred_at).toLocaleTimeString("id-ID")}</td><td style="text-align:right">${L.formatRupiah(s.total)}</td></tr>`
            )}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ---------------- Root ----------------
function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
}

const ACTING_KEY = "kuasir_acting_member_id";

function Root() {
  const [me, setMe] = useState(undefined); // undefined = loading, null = logged out
  const [drawer, setDrawer] = useState(null);
  const [session, setSession] = useState(null);
  const [offline, setOffline] = useState(false);
  const [members, setMembers] = useState([]);
  const [actingMemberId, setActingMemberId] = useState(() => sessionStorage.getItem(ACTING_KEY) || null);
  const [idleMinutes, setIdleMinutes] = useState(10);
  const route = useHashRoute();

  function pilihKasir(m) {
    setActingMemberId(m.id);
    sessionStorage.setItem(ACTING_KEY, m.id);
    api.logActivity("switch_member", "members", m.id, null).catch(() => {});
  }

  // Auto-logout kasir setelah idle (bukan logout akun Supabase — hanya lepas "siapa yang sedang pegang").
  useEffect(() => {
    if (!actingMemberId) return;
    let t;
    const reset = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        setActingMemberId(null);
        sessionStorage.removeItem(ACTING_KEY);
      }, idleMinutes * 60_000);
    };
    ["pointerdown", "keydown"].forEach((ev) => addEventListener(ev, reset));
    reset();
    return () => {
      clearTimeout(t);
      ["pointerdown", "keydown"].forEach((ev) => removeEventListener(ev, reset));
    };
  }, [actingMemberId, idleMinutes]);

  async function bootstrap() {
    setOffline(false);
    try {
      const s = await Promise.race([api.getSession(), timeout(8000)]);
      if (!s) {
        setMe(null);
        return;
      }
      const m = await Promise.race([api.getMe(), timeout(8000)]);
      setMe(m);
      measureClockOffset().catch(() => {});
      if (m) {
        api.ensureDeviceRegistered().catch(() => {});
        api
          .getToko()
          .then((t) => t?.toko_settings?.idle_logout_minutes && setIdleMinutes(t.toko_settings.idle_logout_minutes))
          .catch(() => {});
        api.listMembers().then(setMembers).catch(() => {});
        const drawers = await api.listDrawers();
        const d = drawers[0] || null;
        setDrawer(d);
        if (d) setSession(await api.getOpenSession(d.id));
      }
    } catch (e) {
      // Fase 0: PWA kosong harus tetap terbuka saat offline, bukan macet di "Memuat…".
      // Transaksi offline sungguhan (antrean kirim, Dexie) belum ada — itu Fase 3 (M18).
      setOffline(true);
      if (me === undefined) setMe(null);
    }
  }

  useEffect(() => {
    bootstrap();
    const { data: sub } = api.sb.auth.onAuthStateChange(() => bootstrap());
    const onOnline = () => bootstrap();
    addEventListener("online", onOnline);
    return () => {
      sub.subscription.unsubscribe();
      removeEventListener("online", onOnline);
    };
  }, []);

  if (me === undefined) return html`<div class="center" style="padding:40px"><p>Memuat Kuasir…</p></div>`;

  if (offline && !me) {
    return html`
      <div class="login-wrap">
        <div class="login-card center">
          <img src="./public/logo.png" alt="Kuasir" />
          <h1>Tidak ada koneksi</h1>
          <p class="muted">Kuasir butuh internet untuk masuk pertama kali. Sambungkan internet lalu coba lagi.</p>
          <button class="btn btn-primary btn-lg btn-block" style="margin-top:14px" onClick=${bootstrap}>Coba lagi</button>
        </div>
      </div>
    `;
  }
  if (!me) return html`<${LoginScreen} onLoggedIn=${bootstrap} />`;

  // Lewati layar PIN kalau cuma 1 anggota, atau anggota itu belum pasang PIN
  // (supaya pemilik tunggal tidak terkunci dari toko kosong sendiri).
  const needPinScreen =
    members.length > 1 &&
    !actingMemberId &&
    members.some((m) => m.active && m.pin_hash);
  if (needPinScreen) {
    return html`<${GantiKasirScreen} members=${members.filter((m) => m.active)} onPilih=${pilihKasir} />`;
  }

  const isPemilik = me.role === "pemilik";
  let screen;
  if (route.startsWith("/anggota") && isPemilik) screen = html`<${AnggotaScreen} me=${me} />`;
  else if (route.startsWith("/produk")) screen = html`<${ProdukScreen} />`;
  else if (route.startsWith("/pelanggan")) screen = html`<${PelangganScreen} me=${me} session=${session} />`;
  else if (route.startsWith("/laci")) screen = html`<${LaciScreen} me=${me} session=${session} drawer=${drawer} onSessionChange=${setSession} />`;
  else if (route.startsWith("/laporan")) screen = html`<${LaporanScreen} />`;
  else screen = html`<${KasirScreen} me=${me} session=${session} actingMemberId=${actingMemberId} onNeedSession=${() => go("/laci")} />`;

  return html`
    <${TopBar} title=${me.tokos?.nama || "Kuasir"} me=${me} session=${session} />
    <main>${screen}</main>
    <${TabBar} route=${route} showAnggota=${isPemilik} />
  `;
}

render(html`<${Root} />`, document.getElementById("app"));
