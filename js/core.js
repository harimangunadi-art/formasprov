/* ============================================================
   FORMASPROV — core.js
   Inti SPA: API (fetch text/plain, dedup, batch, timeout),
   cache instan (memori + localStorage, SWR), antrean offline
   IndexedDB, router hash, util UI (toast, modal, ikon).
   ============================================================ */
'use strict';

const APP = { v: '1.5.12', user: null, token: null, boot: null, view: null, timers: [] };
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2));
const fmtJam = (iso) => { if (!iso) return '-'; const d = new Date(iso); return isNaN(d) ? String(iso).slice(11, 16) : d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); };
const fmtTgl = (iso) => { if (!iso) return '-'; const d = new Date(iso); return isNaN(d) ? iso : d.toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); };
const vib = (ms) => { try { navigator.vibrate && navigator.vibrate(ms || 12); } catch (e) { } };

// ---------- Ikon (gaya Lucide, inline — tanpa CDN) ----------
const IC = {
  medal: '<circle cx="12" cy="15" r="6"/><path d="M8.5 10.5 5 3h5l2 4 2-4h5l-3.5 7.5"/><path d="M12 12.5v5"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
  arsip: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  dash: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', checkc: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  userck: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  board: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h4M6 12h12M6 16h8"/>',
  tree: '<rect x="3" y="3" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="9.5" width="6" height="5" rx="1"/><path d="M9 5.5h3v13H9M12 12h3"/>',
  mega: '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  file: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13h8M8 17h5"/>',
  chart: '<path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6"/><rect x="12" y="8" width="3" height="10"/><rect x="17" y="5" width="3" height="13"/>',
  hist: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  tv: '<rect x="2" y="7" width="20" height="13" rx="2"/><polyline points="17 2 12 7 7 2"/>',
  swap: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  cam: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  back: '<path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z"/><line x1="18" y1="9" x2="12" y2="15"/><line x1="12" y1="9" x2="18" y2="15"/>',
  redo: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
  wifioff: '<line x1="2" y1="2" x2="22" y2="22"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><path d="M16.85 11.25a10 10 0 0 1 2.22 1.68"/><path d="M5 13a10 10 0 0 1 5.24-2.76"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', unlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M10 2h4"/>',
  qr: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  dl: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  map: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  ruler: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2M11.5 9.5l2-2M8.5 6.5l2-2M17.5 15.5l2-2"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  chev: '<path d="m9 18 6-6-6-6"/>', chevl: '<path d="m15 18-6-6 6-6"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>',
  shuffle: '<path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/><path d="m18 14 4 4-4 4"/>',
  print: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>'
};
const ic = (n, cls) => `<svg class="i ${cls || ''}" viewBox="0 0 24 24">${IC[n] || ''}</svg>`;

// ---------- Penyimpanan lokal ----------
const LS = {
  get(k, def) { try { const v = localStorage.getItem('fp_' + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem('fp_' + k, JSON.stringify(v)); } catch (e) { /* kuota penuh: abaikan */ } },
  del(k) { try { localStorage.removeItem('fp_' + k); } catch (e) { } }
};
/**
 * Cache data (SWR). Data publik & tugas scorer (perlu bertahan offline) di localStorage;
 * data petugas lain (peserta ber-no HP, petugas, audit, dll.) hanya di sessionStorage
 * (per tab, hilang saat tab ditutup / logout).
 */
const CS = {
  publik: (k) => /^(boot|arena_all|live_|bagan_|tugas_)/.test(k),
  st: (k) => (CS.publik(k) ? localStorage : sessionStorage),
  get(k) { try { const v = CS.st(k).getItem('fp_c_' + k); return v == null ? null : JSON.parse(v); } catch (e) { return null; } },
  set(k, v) { try { CS.st(k).setItem('fp_c_' + k, JSON.stringify(v)); } catch (e) { } },
  hapusPetugas() {
    try { Object.keys(sessionStorage).filter((k) => k.indexOf('fp_c_') === 0).forEach((k) => sessionStorage.removeItem(k)); } catch (e) { }
    Object.keys(MEM).forEach((k) => { if (!CS.publik(k)) delete MEM[k]; });
  }
};
// Migrasi: data sensitif versi lama yang terlanjur di localStorage dibuang
try { Object.keys(localStorage).forEach((k) => { if (k.indexOf('fp_c_') === 0 && !CS.publik(k.slice(5))) localStorage.removeItem(k); }); } catch (e) { }

// ============================================================
// API — POST text/plain (bebas preflight CORS), dedup baca, timeout
// ============================================================
const _inflight = {};
let _writeEpoch = 0;
const RE_BACA = /^(boot|live|bagan|penempatan|hadir\.cari|hadir\.daftar|.*\.daftar|.*\.lihat|.*\.tabel|.*\.tugas|skor\.tugas|dos\.|dashboard|me|tugas\.saya|audit|ai\.(list|katalog|model)$|ocr\.detail|notif\.(info|antrean)|blast\.hitung|crm\.interaksi|migrasi\.pindai)/;

async function api(action, data, opts) {
  opts = opts || {};
  const baca = RE_BACA.test(action) && !opts.tulis;
  opts._baca = baca;
  if (!baca) { _writeEpoch++; if (!opts.tanpaBasi && action !== 'batch') _tulisTs = Date.now(); }
  const key = _writeEpoch + '|' + action + '|' + JSON.stringify(data || {});
  if (baca && _inflight[key]) return _inflight[key];
  const p = apiRun(action, data, opts);
  if (baca) { _inflight[key] = p; p.then(() => delete _inflight[key], () => delete _inflight[key]); }   // tanpa .finally: galat tidak jadi "unhandled rejection"
  return p;
}

const jeda = (ms) => new Promise((r) => setTimeout(r, ms));
let _navSeq = 0;           // naik setiap pindah halaman: pekerjaan halaman lama tidak menyentuh halaman baru
let _tulisTs = 0;          // waktu tulis terakhir: cache yang lebih tua wajib diambil ulang
/**
 * opts.sesudah = [{ key, action, data }] → aksi BACA yang dijalankan server di eksekusi yang
 * sama setelah aksi utama berhasil; hasilnya langsung mengisi cache SWR (0 panggilan tambahan).
 */
async function apiRun(action, data, opts) {
  if (!window.FP_CONFIG || !FP_CONFIG.GAS_URL || FP_CONFIG.GAS_URL.indexOf('XXXX') > -1) throw new Error('GAS_URL belum diisi di js/config.js');
  const kirimData = Object.assign({}, data || {});
  if (opts.sesudah) kirimData._sesudah = opts.sesudah.map((s) => [s.action, s.data || {}]);
  const body = JSON.stringify({ action, data: kirimData, token: APP.token || undefined });
  let j;
  for (let coba = 0; ; coba++) {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), opts.timeout || 45000);
    try {
      const res = await fetch(FP_CONFIG.GAS_URL, {
        method: 'POST', redirect: 'follow', signal: ctrl.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body
      });
      clearTimeout(to);
      try { j = await res.json(); } catch (e) { throw Object.assign(new Error('Respons server tidak valid.'), { jaringan: true }); }
    } catch (e) {
      clearTimeout(to);
      // Hanya BACA yang diulang saat jaringan bermasalah; TULIS tidak pernah diulang diam-diam
      if (opts._baca && coba < 2) { await jeda(600 * (coba + 1)); continue; }
      const err = new Error(e.name === 'AbortError' ? 'Server tidak merespons (batas waktu). Coba lagi.' : e.jaringan ? e.message : 'Tidak ada koneksi ke server.');
      err.offline = true; throw err;
    }
    // Server sibuk (kunci tulis penuh): aman diulang karena belum ada yang tertulis
    if (!j.ok && j.kode === 'SERVER_BUSY' && coba < 2) { await jeda(700 * (coba + 1)); continue; }
    break;
  }
  if (!j.ok) {
    if (j.kode === 401 && APP.token) { logout(true); }
    const err = new Error(j.pesan || 'Gagal.'); err.kode = j.kode; throw err;
  }
  if (opts.sesudah) {
    (j.sesudah || []).forEach((r, i) => {
      const s = opts.sesudah[i];
      if (r && r.ok && s && s.key) isiCache(s.key, r.data);
    });
    opts.sesudahOk = !!j.sesudah;
  }
  return j.data;
}
/** Isi cache SWR dari hasil server (mis. _sesudah) */
function isiCache(key, d) {
  const e = { t: Date.now(), d };
  MEM[key] = e; CS.set(key, e);
  if (key === 'boot') APP.boot = d;
}
/** Tulis lalu muat boot terbaru dalam 1 panggilan (cadangan: server lama tanpa _sesudah) */
async function apiTulisBoot(action, data, opts) {
  opts = Object.assign({}, opts || {}, { sesudah: [{ key: 'boot', action: 'boot' }].concat((opts && opts.sesudah) || []) });
  const r = await api(action, data, opts);
  if (!opts.sesudahOk) await muatBoot(true);
  return r;
}

/** GET untuk data publik (lebih ringan, bisa dibaca banyak penonton) */
async function apiGet(action, params) {
  const q = new URLSearchParams(Object.assign({ action }, params || {})).toString();
  const key = 'GET|' + q;
  if (_inflight[key]) return _inflight[key];
  const p = (async () => {
    let j;
    for (let coba = 0; ; coba++) {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 45000);
      try {
        const res = await fetch(FP_CONFIG.GAS_URL + '?' + q, { redirect: 'follow', signal: ctrl.signal });
        j = await res.json(); clearTimeout(to); break;
      } catch (e) {
        clearTimeout(to);
        if (coba < 2) { await jeda(600 * (coba + 1)); continue; }
        const err = new Error(e.name === 'AbortError' ? 'Server tidak merespons (batas waktu).' : 'Tidak ada koneksi.'); err.offline = true; throw err;
      }
    }
    if (!j.ok) throw new Error(j.pesan || 'Gagal');
    return j.data;
  })();
  _inflight[key] = p; p.then(() => delete _inflight[key], () => delete _inflight[key]);   // tanpa rantai .finally: galat tidak jadi "unhandled rejection"
  return p;
}

// ---------- Batcher: gabungkan panggilan baca dalam 1 tick ----------
let _batchQ = [], _batchT = null;
function apiB(action, data) {
  return new Promise((resolve, reject) => {
    _batchQ.push({ action, data, resolve, reject });
    if (!_batchT) _batchT = setTimeout(flushBatch, 0);
  });
}
async function flushBatch() {
  const q = _batchQ; _batchQ = []; _batchT = null;
  if (q.length === 1) { api(q[0].action, q[0].data).then(q[0].resolve, q[0].reject); return; }
  try {
    const out = await api('batch', { calls: q.map((x) => ({ action: x.action, data: x.data })) }, { tulis: false });
    out.forEach((r, i) => r.ok ? q[i].resolve(r.data) : q[i].reject(Object.assign(new Error(r.pesan), { kode: r.kode })));
  } catch (e) { q.forEach((x) => x.reject(e)); }
}

// ============================================================
// CACHE INSTAN (stale-while-revalidate) — data tampil seketika
// ============================================================
const MEM = {};
const _pf = {};   // prefetch yang sedang berjalan (swr menumpang, tidak memanggil ulang)
/**
 * swr(key, loader, onData, {ttl}) — panggil onData dengan cache (jika ada) lalu
 * dengan data segar. Mengembalikan promise data segar.
 */
async function swr(key, loader, onData, opt) {
  opt = opt || {};
  const ttl = opt.ttl == null ? 15000 : opt.ttl;
  const c = MEM[key] || CS.get(key);
  // Halaman yang sudah ditinggalkan tidak boleh lagi menggambar ke layar (data tetap masuk cache).
  // opt.global = data bersama (boot) yang selalu diterapkan.
  const nav = _navSeq, masihDiSini = () => opt.global || nav === _navSeq;
  const beri = (d, dariCache) => { if (onData && masihDiSini()) onData(d, dariCache); };
  // Setelah user MENULIS, cache yang lebih tua tidak ditampilkan (wajib data baru),
  // kecuali jaringan gagal — barulah cache lama dipakai sebagai cadangan.
  const basiTulis = c && c.t < _tulisTs;
  if (c) { MEM[key] = c; if (!basiTulis) beri(c.d, true); }
  if (c && !basiTulis && Date.now() - c.t < ttl && !opt.force) return c.d;
  try {
    const d = await (_pf[key] && !opt.force ? _pf[key] : loader());
    const e = { t: Date.now(), d };
    MEM[key] = e;
    if (opt.persist !== false) CS.set(key, e);
    if (!c || basiTulis || JSON.stringify(c.d) !== JSON.stringify(d)) beri(d, false);
    return d;
  } catch (err) {
    if (!c) throw err;
    if (basiTulis) beri(c.d, true);
    if (!err.offline && masihDiSini()) toast(err.message, 'err');
    return c.d;
  }
}
function swrDrop(prefix) {
  Object.keys(MEM).forEach((k) => { if (k.indexOf(prefix) === 0) delete MEM[k]; });
  [localStorage, sessionStorage].forEach((st) => { try { Object.keys(st).forEach((k) => { if (k.indexOf('fp_c_' + prefix) === 0) st.removeItem(k); }); } catch (e) { } });
}

// ============================================================
// ANTREAN OFFLINE (IndexedDB) — skor tidak pernah hilang
// ============================================================
const QDB = {
  db: null,
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('formasprov', 1);
      r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains('antre')) db.createObjectStore('antre', { keyPath: 'client_uuid' }); };
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('antre', mode), st = t.objectStore('antre');
      const out = fn(st);
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
      t.onerror = () => rej(t.error);
    });
  },
  put(item) { return this.tx('readwrite', (s) => s.put(item)); },
  del(id) { return this.tx('readwrite', (s) => s.delete(id)); },
  all() { return this.tx('readonly', (s) => s.getAll()); }
};

const SYNC = {
  busy: false, listeners: [], status: 'online', jumlah: 0, gagal: 0,
  on(fn) { this.listeners.push(fn); },
  emit() { this.listeners.forEach((f) => { try { f(this); } catch (e) { } }); },
  async refreshCount() {
    const all = await QDB.all();
    this.jumlah = all.filter((x) => x.status !== 'gagal').length;
    this.gagal = all.filter((x) => x.status === 'gagal').length;
    if (!navigator.onLine) this.status = 'offline';
    this.emit();
    return all;
  },
  /** Tambah 1 paket seri (beberapa pegiat) ke antrean lalu coba kirim */
  async enqueue(items) {
    for (const it of items) await QDB.put(Object.assign({ status: 'antre', ts: Date.now() }, it));
    await this.refreshCount();
    this.run();
  },
  async run() {
    if (this.busy) return;
    this.busy = true;
    const mulai = Date.now(); let putus = false;
    try {
      let all = (await QDB.all()).filter((x) => x.status === 'antre').sort((a, b) => a.ts - b.ts);
      while (all.length) {
        const paket = all.splice(0, 40);
        const items = paket.map((x) => { const c = Object.assign({}, x); delete c.status; delete c.ts; delete c.pesan; delete c.meta; return c; });
        let res;
        try { res = await api('skor.kirim', { items }, { tulis: true, tanpaBasi: true, timeout: 20000 }); }
        catch (e) {
          putus = true;
          if (e.offline) { this.status = 'offline'; this.emit(); break; }
          if (e.kode === 401) { this.status = 'error'; this.emit(); break; }
          this.status = 'error'; this.emit(); break;
        }
        for (const r of res.hasil) {
          const src = paket.find((p) => p.client_uuid === r.client_uuid);
          if (!src) continue;
          if (r.status === 'ditolak') { src.status = 'gagal'; src.pesan = r.pesan; await QDB.put(src); }
          else { await QDB.del(r.client_uuid); TERKIRIM.tandai(src, r); }
        }
        this.status = 'online';
      }
    } finally {
      this.busy = false;
      const sisa = await this.refreshCount();
      // Seri yang masuk selagi pengiriman sebelumnya berjalan langsung dikirim (tidak menunggu putaran 10 detik)
      if (!putus && sisa.some((x) => x.status === 'antre' && x.ts >= mulai)) setTimeout(() => this.run(), 50);
    }
  },
  async hapusGagal(id) { await QDB.del(id); await this.refreshCount(); },
  async ulangGagal() {
    const all = await QDB.all();
    for (const x of all.filter((y) => y.status === 'gagal')) { x.status = 'antre'; delete x.pesan; await QDB.put(x); }
    await this.refreshCount(); this.run();
  }
};
// Catatan seri yang sudah terkirim (untuk status ✓ di layar scorer saat offline)
const TERKIRIM = {
  key: (k, b, p, s) => [k, b, p, s].join('|'),
  tandai(src, r) {
    const m = LS.get('terkirim', {});
    m[this.key(src.kode_nomor, src.babak, src.id_peserta, src.seri_ke)] = { panah: src.panah, total: r.total, t: Date.now() };
    LS.set('terkirim', m);
  },
  get(k, b, p, s) { return (LS.get('terkirim', {}))[this.key(k, b, p, s)]; }
};
window.addEventListener('online', () => { SYNC.status = 'online'; SYNC.emit(); SYNC.run(); });
window.addEventListener('offline', () => { SYNC.status = 'offline'; SYNC.emit(); });
setInterval(() => { if (SYNC.jumlah && navigator.onLine) SYNC.run(); }, 10000);

// ============================================================
// UI HELPER
// ============================================================
function toast(msg, type, ms) {
  let w = $('#toast'); if (!w) { w = document.createElement('div'); w.id = 'toast'; document.body.appendChild(w); }
  const t = document.createElement('div'); t.className = 'toast ' + (type || ''); t.textContent = msg; w.appendChild(t);
  setTimeout(() => t.remove(), ms || 3200);
}

/** Modal sederhana. Mengembalikan {el, close}. tombol: [{label, cls, onClick(el) -> false untuk tetap terbuka}] */
function modal(judul, isi, tombol, opt) {
  opt = opt || {};
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${opt.wide ? 'wide' : ''}"><div class="modal-h"><h3>${esc(judul)}</h3><button class="btn ghost sm" data-x>${ic('x')}</button></div>
    <div class="modal-b">${isi}</div>${tombol && tombol.length ? '<div class="modal-f"></div>' : ''}</div>`;
  document.body.appendChild(bg);
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  $('[data-x]', bg).onclick = close;
  bg.addEventListener('mousedown', (e) => { if (e.target === bg && !opt.sticky) close(); });
  (tombol || []).forEach((t) => {
    const b = document.createElement('button'); b.className = 'btn ' + (t.cls || ''); b.innerHTML = t.label;
    b.onclick = async () => {
      if (!t.onClick) return close();
      b.disabled = true;
      try { const r = await t.onClick(bg); if (r !== false) close(); }
      catch (e) { toast(e.message, 'err'); }
      finally { b.disabled = false; }
    };
    $('.modal-f', bg).appendChild(b);
  });
  const f = $('input,select,textarea', bg); if (f && !opt.noFocus) setTimeout(() => f.focus(), 30);
  return { el: bg, close };
}
function konfirmasi(judul, pesan, label, cls) {
  return new Promise((res) => {
    const m = modal(judul, `<p style="margin:0">${pesan}</p>`, [
      { label: 'Batal', cls: 'sec', onClick: () => { res(false); } },
      { label: label || 'Ya, lanjutkan', cls: cls || '', onClick: () => { res(true); } }
    ]);
    $('[data-x]', m.el).addEventListener('click', () => res(false));
  });
}
function tanya(judul, label, opt) {
  opt = opt || {};
  return new Promise((res) => {
    const m = modal(judul, `${opt.info ? `<p class="muted" style="margin-top:0">${opt.info}</p>` : ''}<label class="f">${esc(label)}</label>
      ${opt.area ? '<textarea class="in" id="tq"></textarea>' : `<input class="in" id="tq" value="${esc(opt.nilai || '')}">`}`, [
      { label: 'Batal', cls: 'sec', onClick: () => res(null) },
      { label: opt.ok || 'Simpan', cls: opt.cls || '', onClick: (el) => { const v = $('#tq', el).value.trim(); if (opt.wajib !== false && !v) { toast('Wajib diisi', 'err'); return false; } res(v); } }
    ]);
    $('[data-x]', m.el).addEventListener('click', () => res(null));
  });
}
/** Jalankan aksi tulis dengan indikator di tombol */
async function aksi(btn, fn, okMsg) {
  const old = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.innerHTML = '<span class="skel" style="width:60px;display:inline-block"></span>'; }
  try { const r = await fn(); if (okMsg) toast(okMsg, 'ok'); return r; }
  catch (e) { toast(e.message, 'err', 5000); throw e; }
  finally { if (btn) { btn.disabled = false; btn.innerHTML = old; } }
}

function muatScript(src) {
  return new Promise((res, rej) => {
    if ($(`script[src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Gagal memuat pustaka ' + src));
    document.head.appendChild(s);
  });
}

// ============================================================
// SESI
// ============================================================
function muatSesi() {
  const s = LS.get('sesi');
  if (s && s.exp > Date.now()) { APP.token = s.token; APP.user = s.user; }
}
function simpanSesi(token, user) {
  APP.token = token; APP.user = user;
  LS.set('sesi', { token, user, exp: Date.now() + 23 * 3600e3 });
}
function logout(expired) {
  if (APP.token && !expired) api('logout').catch(() => { });
  APP.token = null; APP.user = null; LS.del('sesi'); CS.hapusPetugas();
  if (expired) toast('Sesi berakhir, silakan login ulang.', 'err');
  location.hash = '#/login';
}
const LABEL_PERAN = { admin: 'Admin / TD', dos: 'DOS', judge: 'Judge Entry', scorer: 'Scorer', linejudge: 'Line Judge' };
function berandaPeran(p) {
  return { admin: '#/admin', dos: '#/admin/dos', judge: '#/admin/skor', scorer: '#/scorer', linejudge: '#/linejudge' }[p] || '#/';
}

// ============================================================
// DATA REFERENSI (boot) — sekali muat, cache lokal, segarkan diam-diam
// ============================================================
async function muatBoot(force) {
  return swr('boot', () => api('boot'), (d) => { APP.boot = d; }, { ttl: force ? 0 : 60000, force, global: true });
}
/** Arena terpilih: nilai tersimpan bila masih ada, selain itu arena pertama (tanpa nama arena tertanam) */
function arenaPilih(lsKey) {
  const ids = ((APP.boot && APP.boot.arena) || []).map((a) => a.id_arena);
  const v = LS.get(lsKey, '');
  return ids.indexOf(v) > -1 ? v : (ids[0] || '');
}
const NAMA_ARENA = (id) => (((APP.boot && APP.boot.arena) || []).find((a) => a.id_arena === id) || {}).nama || id || '—';
const NOMOR = (kode) => ((APP.boot && APP.boot.nomor) || []).find((n) => n.kode === kode) || { kode, nama: kode };
const FORMATS = (kode) => ((APP.boot && APP.boot.format) || []).filter((f) => f.kode_nomor === kode).sort((a, b) => a.urutan - b.urutan);
const STATUS = (kode, babak) => (((APP.boot && APP.boot.status) || []).find((s) => s.kode_nomor === kode && s.babak === babak) || {}).status || 'belum';
const NAMA_BABAK = (kode, babak) => (FORMATS(kode).find((f) => f.babak === babak) || {}).nama_babak || babak;
const LABEL_STATUS = { belum: ['Belum', ''], draft: ['Draft', 'b-warn'], berjalan: ['Berjalan', 'b-or'], dikunci: ['Dikunci', 'b-ok'] };
const badgeStatus = (s) => { const l = LABEL_STATUS[s] || [s, '']; return `<span class="badge ${l[1]}">${esc(l[0])}</span>`; };

// ============================================================
// ROUTER (hash) — tiap rute = fungsi render(params, el)
// ============================================================
const ROUTES = [];
function route(pattern, fn, opt) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  ROUTES.push({ re, keys, fn, opt: opt || {} });
}
function bersihkanView() {
  APP.timers.forEach((t) => { clearInterval(t); clearTimeout(t); });
  APP.timers = [];
  if (APP.view && APP.view.destroy) { try { APP.view.destroy(); } catch (e) { } }
  APP.view = null;
}
async function navigasi() {
  const seq = ++_navSeq;
  const h = decodeURIComponent((location.hash || '#/').slice(1).split('?')[0]) || '/';
  for (const r of ROUTES) {
    const m = h.match(r.re);
    if (!m) continue;
    const params = {}; r.keys.forEach((k, i) => params[k] = m[i + 1]);
    if (r.opt.peran) {
      if (!APP.user) { location.hash = '#/login?ke=' + encodeURIComponent(h); return; }
      if (r.opt.peran.indexOf(APP.user.peran) < 0) { toast('Peran Anda tidak memiliki akses ke halaman ini.', 'err'); location.hash = berandaPeran(APP.user.peran); return; }
    }
    bersihkanView();
    const app = $('#app');
    try {
      const v = (await r.fn(params, app)) || null;
      // Pengguna sudah pindah halaman sebelum halaman ini selesai dimuat: bereskan, jangan dipasang
      if (seq === _navSeq) APP.view = v;
      else if (v && v.destroy) { try { v.destroy(); } catch (x) { } }
    } catch (e) {
      console.error(e);
      // Galat dari halaman yang sudah ditinggalkan tidak boleh menimpa halaman yang sedang dibuka
      if (seq === _navSeq) app.innerHTML = `<div class="empty">${ic('alert')}<p>${esc(e.message)}</p><a class="btn sec" href="#/">Ke beranda</a></div>`;
    }
    if (seq === _navSeq) window.scrollTo(0, 0);
    return;
  }
  location.hash = '#/';
}
function qparam(k) { const q = (location.hash.split('?')[1] || ''); return new URLSearchParams(q).get(k); }

/** Polling adaptif: berhenti saat tab tersembunyi, melambat saat diam */
function poll(fn, ms) {
  let last = Date.now();
  const nav = _navSeq;   // polling milik halaman ini berhenti sendiri saat halaman ditinggalkan
  const act = () => { last = Date.now(); };
  ['pointerdown', 'keydown', 'scroll'].forEach((e) => window.addEventListener(e, act, { passive: true }));
  const tick = async () => {
    if (nav !== _navSeq) return;
    if (document.visibilityState === 'visible' && navigator.onLine) {
      try { await fn(); } catch (e) { }
    }
    if (nav !== _navSeq) return;
    const idle = Date.now() - last > 120000;
    const jitter = Math.random() * 2000;
    const t = setTimeout(tick, (idle ? ms * 3 : ms) + jitter);
    APP.timers.push(t);
  };
  const t = setTimeout(tick, ms);
  APP.timers.push(t);
  const onVis = () => { if (nav !== _navSeq) return document.removeEventListener('visibilitychange', onVis); if (document.visibilityState === 'visible') fn().catch(() => { }); };
  document.addEventListener('visibilitychange', onVis);
  return () => document.removeEventListener('visibilitychange', onVis);
}

// Prefetch data rute saat kursor/jari menyentuh tautan (klik terasa instan)
const PREFETCH = {};
const _niat = {};
['pointerover', 'touchstart', 'focusin', 'pointerdown'].forEach((ev) => document.addEventListener(ev, (e) => {
  const a = e.target.closest && e.target.closest('a[href^="#/"]');
  if (!a) return;
  const h = a.getAttribute('href').slice(1);
  if (ev !== 'pointerdown' && Date.now() - (_niat[h] || 0) < 30000) return;   // maks. 1x / 30 dtk per tautan
  _niat[h] = Date.now();
  // Cocokkan prefix terpanjang saja (mis. /admin/peserta, bukan /admin)
  const cocok = Object.keys(PREFETCH).filter((p) => h === p || h.indexOf(p + '/') === 0 || h.indexOf(p + '?') === 0 || (p.slice(-1) === '/' && h.indexOf(p) === 0))
    .sort((x, y) => y.length - x.length)[0];
  if (cocok) { try { PREFETCH[cocok](h); } catch (x) { } }
}, { passive: true }));
/** Prefetch cache SWR: isi MEM bila belum ada / sudah basi */
function prefetchSWR(key, loader, ttl) {
  const c = MEM[key] || CS.get(key);
  if (c && c.t >= _tulisTs && Date.now() - c.t < (ttl || 15000)) return;
  if (_pf[key]) return;
  const ep = _tulisTs;
  _pf[key] = loader().then((d) => { if (ep === _tulisTs) isiCache(key, d); return d; }).finally(() => { delete _pf[key]; });
  _pf[key].catch(() => { });
}

// ---------- Mulai ----------
async function mulai() {
  muatSesi();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => { });
  }
  window.addEventListener('hashchange', navigasi);
  const b = CS.get('boot');
  if (b) APP.boot = b.d;
  const p = muatBoot().catch((e) => { if (!APP.boot) throw e; });
  if (!APP.boot) {
    $('#app').innerHTML = `<div class="login-wrap"><div style="color:#fff;text-align:center"><div class="logo" style="margin:0 auto 12px;width:56px;height:56px">${ic('target')}</div><b>Memuat FORMASPROV…</b></div></div>`;
    try { await p; } catch (e) {
      $('#app').innerHTML = `<div class="login-wrap"><div class="login"><h3>Tidak bisa terhubung</h3><p class="muted">${esc(e.message)}</p><button class="btn block" onclick="location.reload()">Coba lagi</button></div></div>`;
      return;
    }
  }
  SYNC.refreshCount();
  navigasi();
}
document.addEventListener('DOMContentLoaded', mulai);
