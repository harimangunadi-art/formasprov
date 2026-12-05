/* ============================================================
   FORMASPROV — tahap2.js (Tahap 2 · Paket B, C, D + migrasi)
   - Paket C: foto lembar skor → AI membaca → verifikasi manusia
   - Paket B: laporan & grafik (SVG buatan sendiri, tanpa pustaka)
   - Paket D: WhatsApp (Fonnte) — saklar, template, antrean, blast, CRM kontak
   - Pengaturan: Penyedia AI (ai-setup.js) + migrasi database
   ============================================================ */
'use strict';

MENU.splice(MENU.findIndex((m) => m[0] === 'audit'), 0,
  ['laporan', 'Laporan & Grafik', 'chart', ['admin', 'dos', 'judge']],
  ['ocr', 'Verifikasi Foto Skor', 'cam', ['admin', 'dos', 'judge']],
  ['wa', 'WhatsApp & Kontak', 'send', ['admin']]);

PREFETCH['/admin/ocr'] = () => { if (bolehPanel()) prefetchSWR('ocr', () => apiB('ocr.daftar', {}), 8000); };
PREFETCH['/admin/laporan'] = () => { if (bolehPanel()) { prefetchSWR('lap_arena', () => apiB('live.arena', {}), 15000); prefetchSWR('juara', () => apiB('juara.daftar', {}), 15000); } };
PREFETCH['/admin/wa'] = () => { if (isAdmin()) prefetchSWR('wa_info', () => apiB('notif.info', {}), 10000); };

/** aksi() + tangkap galat (pesan sudah tampil sebagai toast) agar tidak jadi 'unhandled rejection'. */
const aksiT = (btn, fn, ok) => aksi(btn, fn, ok).catch(() => null);
const fmtAngka = (n) => Number(n || 0).toLocaleString('id-ID');
const tglJam = (s) => (s ? String(s).replace('T', ' ').slice(0, 16) : '-');

// ============================================================
// FOTO: kompres di HP + baca QR lembar (bila peramban mendukung)
// ============================================================
async function kompresFoto(file, maks, mutu) {
  maks = maks || 1600; mutu = mutu || 0.72;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Foto tidak bisa dibaca. Coba ambil ulang.')); i.src = url; });
    const s = Math.min(1, maks / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    let d = c.toDataURL('image/jpeg', mutu);
    if (d.length > 1400000) d = c.toDataURL('image/jpeg', 0.55);
    return { dataUrl: d, canvas: c, kb: Math.round(d.length * 0.75 / 1024) };
  } finally { URL.revokeObjectURL(url); }
}
async function bacaQrLembar(canvas) {
  try {
    if (!('BarcodeDetector' in window)) return '';
    const r = await new BarcodeDetector({ formats: ['qr_code'] }).detect(canvas);
    const q = r.find((x) => /^FPSS\|/.test(x.rawValue));
    return q ? q.rawValue : '';
  } catch (e) { return ''; }
}

// ============================================================
// ANTREAN FOTO OFFLINE (F-55) — foto disimpan di HP, dikirim otomatis saat online
// ============================================================
const FOTOQ = {
  db: null, busy: false, jumlah: 0, gagal: 0, listeners: [],
  open() {
    if (this.db) return Promise.resolve(this.db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('formasprov_foto', 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('foto')) r.result.createObjectStore('foto', { keyPath: 'id' }); };
      r.onsuccess = () => { this.db = r.result; res(this.db); };
      r.onerror = () => rej(r.error);
    });
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('foto', mode), out = fn(t.objectStore('foto'));
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
      t.onerror = () => rej(t.error);
    });
  },
  put(x) { return this.tx('readwrite', (st) => st.put(x)); },
  del(id) { return this.tx('readwrite', (st) => st.delete(id)); },
  async all() { try { return (await this.tx('readonly', (st) => st.getAll())) || []; } catch (e) { return []; } },
  on(fn) { this.listeners.push(fn); },
  emit() { this.listeners = this.listeners.filter((f) => { try { return f(this) !== false; } catch (e) { return false; } }); },
  async refresh() {
    const all = await this.all();
    this.jumlah = all.filter((x) => x.status === 'antre').length;
    this.gagal = all.filter((x) => x.status === 'gagal').length;
    this.emit();
    return all;
  },
  async tambah(it) {
    await this.put(Object.assign({ id: uuid(), ts: Date.now(), status: 'antre', user: APP.user && APP.user.id }, it));
    await this.refresh();
    this.run();
  },
  /** Kirim satu per satu (AI membaca ±10–40 dtk per foto). Galat jaringan → berhenti & coba lagi nanti. */
  async run() {
    if (this.busy || !navigator.onLine || !APP.token) return;
    this.busy = true;
    let terkirim = 0;
    try {
      const list = (await this.all()).filter((x) => x.status === 'antre' && (!x.user || !APP.user || x.user === APP.user.id)).sort((a, b) => a.ts - b.ts);
      for (const it of list) {
        try {
          await api('ocr.baca', { foto: it.foto, qr: it.qr, kode: it.kode, babak: it.babak, no_stand: it.no_stand, client_id: it.id }, { timeout: 150000 });
          await this.del(it.id); terkirim++;
        } catch (e) {
          if (e.offline || e.kode === 401 || e.kode === 'SERVER_BUSY') break;
          it.status = 'gagal'; it.pesan = e.message; await this.put(it);
        }
      }
    } finally { this.busy = false; await this.refresh(); }
    if (terkirim) toast(`${terkirim} foto lembar dari antrean sudah dibaca AI. Buka Foto Lembar untuk memeriksa.`, 'ok', 6000);
  },
  async ulang() { for (const x of (await this.all()).filter((y) => y.status === 'gagal')) { x.status = 'antre'; delete x.pesan; await this.put(x); } await this.refresh(); this.run(); }
};
window.addEventListener('online', () => setTimeout(() => FOTOQ.run(), 1500));
setInterval(() => { if (FOTOQ.jumlah) FOTOQ.run(); }, 60000);
setTimeout(() => FOTOQ.refresh().then(() => FOTOQ.run()), 3000);

/** Simpan foto ke antrean HP (offline / jaringan putus saat kirim) */
async function antreFoto(k, ft, qr) {
  await FOTOQ.tambah({ foto: ft.dataUrl, qr, kode: k.kode_nomor, babak: k.babak, no_stand: k.no_stand, kb: ft.kb });
  toast(`Foto stand ${k.no_stand} disimpan di HP. Terkirim otomatis saat online.`, 'ok', 5000);
}

/** Daftar foto yang belum terkirim (scorer) */
async function lihatAntreFoto() {
  const all = await FOTOQ.all();
  const m = modal('Foto lembar belum terkirim', all.length ? all.sort((a, b) => a.ts - b.ts).map((x) => `<div class="lead" data-fq="${esc(x.id)}"><img src="${x.foto}" alt="" style="width:56px;height:56px;object-fit:cover;border-radius:8px;background:#111"><div class="grow"><b>Stand ${esc(x.no_stand)}</b> · ${esc(x.kode)} ${esc(x.babak)}
      <div class="small muted">${new Date(x.ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} · ${esc(x.kb || '')} KB</div>${x.pesan ? `<div class="small" style="color:var(--danger)">${esc(x.pesan)}</div>` : ''}</div>
      ${x.status === 'gagal' ? '<span class="badge b-err">Ditolak</span>' : '<span class="badge b-warn">Antre</span>'}<button class="btn sm sec" data-fqdel="${esc(x.id)}">Buang</button></div>`).join('') : '<p>Semua foto sudah terkirim.</p>', [
    { label: 'Tutup', cls: 'sec' },
    { label: `${ic('send')} Kirim sekarang`, onClick: async () => { if (!navigator.onLine) { toast('Masih offline.', 'err'); return false; } await FOTOQ.ulang(); } }
  ]);
  m.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-fqdel]'); if (!b) return;
    if (!(await konfirmasi('Buang foto', 'Foto ini akan dihapus dari HP dan tidak dikirim. Lanjutkan?', 'Buang', 'danger'))) return;
    await FOTOQ.del(b.dataset.fqdel); await FOTOQ.refresh(); const row = b.closest('[data-fq]'); if (row) row.remove();
  });
}

// ============================================================
// PAKET C — kirim foto lembar (Scorer dari HP; Judge/Admin dari panel)
// ============================================================
/** Dipanggil tombol "Foto Lembar" di layar scorer. k = kartu stand aktif. */
function fotoLembar(k, selesai) {
  const off = !navigator.onLine;
  const m = modal('Foto lembar skor', `<p class="small" style="margin-top:0"><b>Stand ${esc(k.no_stand)}</b> · ${esc(k.kode_nomor)} · ${esc(k.nama_babak || k.babak)}</p>
    ${off ? `<div class="note warn small" style="margin-bottom:10px">${ic('wifioff')} Sedang offline. Foto disimpan di HP dan dikirim otomatis begitu ada sinyal. Hasil bacaan AI muncul di daftar <b>Menunggu konfirmasi</b>.</div>` : ''}
    <ul class="small muted" style="margin:0 0 12px;padding-left:18px"><li>Letakkan lembar di permukaan datar, tanpa bayangan.</li><li>Seluruh tabel skor dan QR di pojok lembar harus terlihat.</li><li>AI hanya membantu membaca. Anda tetap memeriksa sebelum disimpan.</li></ul>
    <label class="btn lg block" style="justify-content:center">${ic('cam')} Ambil foto lembar<input type="file" accept="image/*" capture="environment" id="ocF" hidden></label>
    <div id="ocP" style="margin-top:12px"></div><div id="ocL" style="margin-top:12px"></div>`, [], { sticky: true });
  const daftarTunggu = () => (off ? Promise.resolve() : api('ocr.daftar', {})).then((list) => {
    if (!list) return;
    const t = list.filter((j) => ['terbaca', 'manual', 'sebagian'].includes(j.status));
    const el = $('#ocL', m.el); if (!el) return;
    el.innerHTML = t.length ? `<div class="small muted" style="margin-bottom:6px">Menunggu konfirmasi Anda</div>` + t.map((j) => `<div class="lead"><div class="grow"><b>Stand ${j.no_stand}</b> · ${esc(j.kode_nomor)} ${esc(j.babak)} <span class="muted small">${tglJam(j.waktu).slice(11)}</span></div>${badgeOcr(j.status)}<button class="btn sm sec" data-oc="${esc(j.id)}">Periksa</button></div>`).join('') : '';
  }).catch(() => { });
  daftarTunggu();
  m.el.addEventListener('click', (e) => { const b = e.target.closest('[data-oc]'); if (b) { m.close(); bukaOcr(b.dataset.oc, selesai); } });
  $('#ocF', m.el).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const P = $('#ocP', m.el);
    try {
      P.innerHTML = '<div class="skel" style="height:120px"></div>';
      const ft = await kompresFoto(f);
      const qr = await bacaQrLembar(ft.canvas);
      if (qr && qr.split('|')[3] && Number(qr.split('|')[3]) !== Number(k.no_stand)) {
        P.innerHTML = `<p style="color:var(--danger)">${ic('alert')} QR di foto adalah lembar <b>stand ${esc(qr.split('|')[3])}</b>, bukan stand ${esc(k.no_stand)}. Ambil foto lembar yang benar.</p>`;
        return;
      }
      if (!navigator.onLine) { await antreFoto(k, ft, qr); m.close(); return; }
      P.innerHTML = `<img src="${ft.dataUrl}" alt="" style="width:100%;max-height:200px;object-fit:contain;border-radius:8px;background:#111">
        <p class="small" style="margin:8px 0 0">${ic('timer')} AI sedang membaca angka di lembar (10–40 detik)… ${qr ? '· QR terbaca' : ''} · ${ft.kb} KB</p>`;
      const cid = uuid();
      let r;
      try { r = await api('ocr.baca', { foto: ft.dataUrl, qr, kode: k.kode_nomor, babak: k.babak, no_stand: k.no_stand, client_id: cid }, { timeout: 150000 }); }
      catch (err) {
        if (!err.offline) throw err;
        // Jaringan putus di tengah kirim: simpan ke antrean (id sama → server tidak membuat lembar ganda)
        await FOTOQ.tambah({ id: cid, foto: ft.dataUrl, qr, kode: k.kode_nomor, babak: k.babak, no_stand: k.no_stand, kb: ft.kb });
        toast('Sinyal putus. Foto disimpan di HP dan dikirim ulang otomatis.', 'ok', 5000);
        m.close(); return;
      }
      m.close();
      editorOcr(Object.assign({}, r, { foto: ft.dataUrl }), selesai);
    } catch (err) { P.innerHTML = `<p style="color:var(--danger)">${esc(err.message)}</p>`; }
  };
}
const badgeOcr = (s) => ({ terbaca: '<span class="badge b-info">Perlu dicek</span>', manual: '<span class="badge b-warn">Ketik manual</span>', sebagian: '<span class="badge b-or">Sebagian</span>', selesai: '<span class="badge b-ok">Tersimpan</span>', batal: '<span class="badge">Batal</span>' })[s] || `<span class="badge">${esc(s)}</span>`;

async function bukaOcr(id, selesai) {
  try { const d = await api('ocr.detail', { id }, { timeout: 60000 }); editorOcr(d, selesai); }
  catch (e) { toast(e.message, 'err', 5000); }
}

/** Layar verifikasi: foto di samping tabel isian. Sel ragu ditandai oranye. */
function editorOcr(d, selesai) {
  const L = d.lembar, z = L.keypad.indexOf('HIT') > -1, sah = L.keypad.map(String);
  const ragu = {}; ((d.hasil && d.hasil.ragu) || []).forEach((x) => { ragu[x.posisi + '|' + x.seri + '|' + x.panah] = 1; });
  const tutup = d.status === 'selesai' || d.status === 'batal';
  const nilai = (v) => { v = String(v || '').toUpperCase(); if (!v || v === 'M' || v === 'MISS') return 0; if (v === 'HIT') return 1; return Number(v) || 0; };
  /** Nilai input manual yang sudah tercatat (scorer/judge, bukan dari foto) → dasar penanda selisih (F-62) */
  const manual = (r, s, a) => { const x = r.seri[s]; return x && x.sumber !== 'OCR' && x.panah[a] != null ? String(x.panah[a]).toUpperCase() : ''; };
  const awal = (r, s) => {
    const h = d.hasil && d.hasil.posisi && d.hasil.posisi[r.posisi];
    if (h && h[s]) return h[s].map((v) => (v == null ? '' : String(v)));
    const ada = r.seri[s];
    return ada ? ada.panah.map(String) : Array.from({ length: L.jml_panah }, () => '');
  };
  const info = d.status === 'manual'
    ? `<div class="note warn small">${ic('alert')} AI belum bisa membaca foto ini${d.pesan ? ` (${esc(d.pesan)})` : ''}. Ketik nilai dari foto, atau tekan <b>Baca ulang AI</b> setelah kunci AI diisi.</div>`
    : d.status === 'terbaca' || d.status === 'sebagian'
      ? `<div class="note small">${ic('checkc')} Dibaca oleh <b>${esc(d.penyedia || 'AI')}</b>${d.model ? ' · ' + esc(d.model) : ''}. ${d.hasil && (d.hasil.ragu || []).length ? `<b>${d.hasil.ragu.length} sel ragu</b> ditandai oranye.` : 'Tidak ada sel ragu.'} Periksa semua angka dengan foto.</div>`
      : `<div class="note small">Lembar ini sudah ${d.status === 'selesai' ? 'tersimpan' : 'dibatalkan'}.</div>`;
  const tabel = L.rows.map((r, ri) => {
    const mati = r.status && r.status !== 'aktif';
    return `<div class="oc-pos"><div class="row between" style="margin:10px 0 4px"><div class="truncate"><span class="pos pos-${esc(r.posisi)}">${esc(r.posisi)}</span> <b>${esc(r.nama || '(kosong)')}</b> <span class="muted small">${esc(r.kontingen || '')}</span></div>${mati ? `<span class="badge b-err">${esc(r.status)}</span>` : ''}</div>
      <div class="oc-scroll"><table class="oc-tb"><thead><tr><th>Seri</th>${rentang(L.jml_panah).map((a) => `<th>${a + 1}</th>`).join('')}<th>Total</th><th title="Skor yang sudah tercatat di server">Tercatat</th></tr></thead><tbody>
      ${rentang(L.jml_seri).map((s) => { const v = awal(r, s), ada = r.seri[s];
        return `<tr data-r="${ri}" data-s="${s}"><td class="muted">${s + 1}</td>${v.map((x, a) => `<td><input class="oc-c ${ragu[r.posisi + '|' + (s + 1) + '|' + (a + 1)] ? 'ragu' : ''}" data-r="${ri}" data-s="${s}" data-a="${a}" data-m="${esc(manual(r, s, a))}" value="${esc(x)}" maxlength="4" autocapitalize="characters" autocomplete="off" ${mati || tutup ? 'disabled' : ''} aria-label="${esc(r.posisi)} seri ${s + 1} panah ${a + 1}"></td>`).join('')}
          <td><b class="oc-t num">0</b></td><td class="muted small" title="${ada ? 'Sumber: ' + esc(ada.sumber || '-') + ' · ' + esc(ada.panah.join(' ')) : ''}">${ada ? ada.total : '–'}</td></tr>`; }).join('')}</tbody></table></div></div>`;
  }).join('');
  const btn = [];
  if (!tutup) {
    btn.push({ label: 'Batalkan lembar', cls: 'sec', onClick: async () => { const a = await tanya('Batalkan lembar', 'Alasan', { nilai: 'Foto buram / salah lembar', ok: 'Batalkan', cls: 'danger' }); if (!a) return false; await api('ocr.batal', { id: d.id, alasan: a }); toast('Lembar dibatalkan', 'ok'); selesai && selesai(); } });
    if (d.status === 'manual') btn.push({ label: `${ic('refresh')} Baca ulang AI`, cls: 'sec', onClick: async () => { const r = await api('ocr.ulang', { id: d.id }, { timeout: 150000 }); editorOcr(Object.assign({}, d, r, { status: 'terbaca' }), selesai); } });
    btn.push({ label: `${ic('check')} Simpan ke skor resmi`, cls: 'ok', onClick: (el) => simpan(el) });
  }
  const m = modal(`Periksa lembar · Stand ${L.no_stand} · ${L.kode} ${L.nama_babak || L.babak}`, `${info}
    <div id="ocSel"></div>
    <div class="oc-wrap"><div class="oc-foto" id="ocFoto" title="Ketuk untuk memperbesar">${d.foto ? `<img src="${d.foto}" alt="Foto lembar skor">` : d.url_foto ? `<p class="small" style="color:#fff;padding:12px">Foto tidak bisa ditampilkan di sini. <a href="${esc(d.url_foto)}" target="_blank" rel="noopener" style="color:#fff">Buka di Drive</a></p>` : ''}</div>
      <div><p class="small muted" style="margin:0 0 4px">Nilai sah: <b>${esc(sah.join(' · '))}</b>${z ? '' : ' (0 atau - dibaca M)'}. Baris kosong tidak disimpan.</p>${tabel}</div></div>`, btn, { wide: true, sticky: true, noFocus: true });
  m.el.querySelector('.modal').classList.add('oc-modal');
  const norm = (v) => {
    let t = String(v || '').trim().toUpperCase();
    if (z) { if (t === 'H' || t === '1') t = 'HIT'; if (t === '0' || t === '-' || t === 'M' || t === 'X') t = 'MISS'; }
    else if (t === '0' || t === '-' || t === 'X' || t === 'MISS') t = 'M';
    return t;
  };
  const hitung = (tr) => {
    const ins = $$('.oc-c', tr); let tot = 0;
    ins.forEach((i) => {
      const v = norm(i.value);
      i.classList.toggle('bad', !!v && sah.indexOf(v) < 0); tot += nilai(v);
      const beda = !!v && !!i.dataset.m && i.dataset.m !== v;
      i.classList.toggle('selisih', beda);
      i.title = beda ? 'Input manual: ' + i.dataset.m + ' · foto: ' + v : '';
    });
    $('.oc-t', tr).textContent = tot;
  };
  const ringkasSelisih = () => {
    const el = $('#ocSel', m.el); if (!el) return;
    const n = $$('.oc-c.selisih', m.el).length, seri = new Set($$('.oc-c.selisih', m.el).map((i) => i.dataset.r + '|' + i.dataset.s)).size;
    el.innerHTML = n && !tutup ? `<div class="note warn small" style="margin-bottom:8px">${ic('alert')} <b>${n} sel di ${seri} seri berbeda dengan input manual scorer</b> (bingkai oranye tua). Cocokkan dengan foto: bila disimpan, skor manual diganti nilai di tabel ini dan tercatat sebagai koreksi dari foto.</div>` : '';
  };
  $$('tr[data-r]', m.el).forEach(hitung);
  ringkasSelisih();
  m.el.addEventListener('input', (e) => { const i = e.target.closest('.oc-c'); if (!i) return; i.classList.remove('ragu'); hitung(i.closest('tr')); ringkasSelisih(); });
  m.el.addEventListener('change', (e) => { const i = e.target.closest('.oc-c'); if (!i) return; i.value = norm(i.value); hitung(i.closest('tr')); ringkasSelisih(); });
  m.el.addEventListener('keydown', (e) => {
    const i = e.target.closest('.oc-c'); if (!i || e.key !== 'Enter') return;
    e.preventDefault(); const all = $$('.oc-c:not([disabled])', m.el); const n = all[all.indexOf(i) + 1]; if (n) { n.focus(); n.select(); }
  });
  const foto = $('#ocFoto', m.el); if (foto) foto.onclick = () => foto.classList.toggle('zoom');
  async function simpan(el) {
    const items = [], kurang = [];
    $$('tr[data-r]', el).forEach((tr) => {
      const ins = $$('.oc-c', tr); if (ins.some((i) => i.disabled)) return;
      const v = ins.map((i) => norm(i.value)), terisi = v.filter(Boolean).length;
      tr.classList.remove('oc-kurang');
      if (!terisi) return;
      if (terisi < v.length || v.some((x) => sah.indexOf(x) < 0)) { kurang.push(tr); tr.classList.add('oc-kurang'); return; }
      const r = L.rows[Number(tr.dataset.r)];
      items.push({ id_peserta: r.id_peserta, seri_ke: Number(tr.dataset.s) + 1, panah: v });
    });
    if (kurang.length) { toast(kurang.length + ' baris belum lengkap / ada nilai tidak sah (ditandai merah).', 'err', 5000); kurang[0].scrollIntoView({ block: 'center' }); return false; }
    if (!items.length) { toast('Belum ada seri yang terisi.', 'err'); return false; }
    const r = await api('ocr.konfirmasi', { id: d.id, items }, { timeout: 90000 });
    const sel = (r.selisih || []).length;
    if (r.ditolak.length) {
      modal('Sebagian seri ditolak', `<p style="margin-top:0">${r.disimpan} seri tersimpan, ${r.ditolak.length} ditolak:</p>` + r.ditolak.map((x) => `<div class="small" style="padding:4px 0;border-top:1px solid var(--line)">${esc(x.pesan || '')}</div>`).join(''), [{ label: 'Tutup' }]);
    } else toast(r.disimpan + ' seri tersimpan sebagai skor resmi' + (sel ? ` · ${sel} seri manual dikoreksi dari foto (ditandai untuk Judge)` : ''), 'ok', sel ? 6000 : 4000);
    selesai && selesai();
  }
  return m;
}

/** Judge/Admin: kirim foto lembar untuk stand mana pun (Judge Entry dari foto). */
function kirimFotoPanel(selesai) {
  const aktif = (APP.boot.status || []).filter((s) => s.status === 'berjalan');
  if (!aktif.length) { toast('Belum ada babak berjalan.', 'err'); return; }
  const m = modal('Kirim foto lembar skor', `<div class="grid g2"><div><label class="f">Nomor lomba & babak</label><select class="in" id="kfN">${aktif.map((s) => `<option value="${esc(s.kode_nomor + '|' + s.babak)}">${esc(s.kode_nomor)} · ${esc(NAMA_BABAK(s.kode_nomor, s.babak))}</option>`).join('')}</select></div>
    <div><label class="f">Nomor stand</label><input class="in" type="number" min="1" id="kfS" placeholder="QR lembar dibaca otomatis bila bisa"></div></div>
    <label class="btn block" style="justify-content:center;margin-top:12px">${ic('upload')} Pilih / ambil foto<input type="file" accept="image/*" id="kfF" hidden></label><div id="kfP" style="margin-top:10px"></div>`, [], { sticky: true });
  $('#kfF', m.el).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const P = $('#kfP', m.el);
    try {
      P.innerHTML = '<div class="skel" style="height:80px"></div>';
      const ft = await kompresFoto(f), qr = await bacaQrLembar(ft.canvas);
      const [kode, babak] = $("#kfN", m.el).value.split('|');
      const q = qr ? qr.split('|') : null;
      const stand = Number($('#kfS', m.el).value) || (q ? Number(q[3]) : 0);
      if (!stand && !q) { P.innerHTML = '<p style="color:var(--danger)">QR lembar tidak terbaca. Isi nomor stand dulu, lalu pilih foto lagi.</p>'; e.target.value = ''; return; }
      P.innerHTML = `<p class="small">${ic('timer')} AI sedang membaca lembar${q ? ` (QR: ${esc(q[1])} ${esc(q[2])} stand ${esc(q[3])})` : ''}…</p>`;
      const r = await api('ocr.baca', q && !$('#kfS', m.el).value ? { foto: ft.dataUrl, qr } : { foto: ft.dataUrl, qr, kode, babak, no_stand: stand }, { timeout: 150000 });
      m.close(); editorOcr(Object.assign({}, r, { foto: ft.dataUrl }), selesai);
    } catch (err) { P.innerHTML = `<p style="color:var(--danger)">${esc(err.message)}</p>`; e.target.value = ''; }
  };
}

route('/admin/ocr', async (p, app) => {
  const boleh = ['admin', 'judge'].includes(APP.user.peran);
  const mb = adminShell(app, 'ocr', 'Verifikasi Foto Skor', boleh ? `<button class="btn sm" id="kfB">${ic('cam')} <span class="hide-m">Kirim foto lembar</span></button>` : '');
  let filter = qparam('status') || 'perlu';
  mb.innerHTML = `<div class="row wrap" style="margin-bottom:14px"><div class="seg" id="ocS">${[['perlu', 'Perlu dicek'], ['selesai', 'Tersimpan'], ['batal', 'Batal'], ['', 'Semua']].map(([k, l]) => `<button data-f="${k}" class="${k === filter ? 'on' : ''}">${l}</button>`).join('')}</div>
    <span class="muted small">Foto dari scorer dibaca AI, lalu diperiksa manusia sebelum menjadi skor resmi. Bila AI tidak tersedia, Judge mengetik nilai dari foto.</span></div>
    <div class="card pad0"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Waktu</th><th>Nomor · Babak</th><th>Stand</th><th>Status</th><th class="hide-m">Dibaca oleh</th><th class="hide-m">Pengirim</th><th></th></tr></thead><tbody id="ocT"><tr><td colspan="7"><div class="skel" style="height:60px"></div></td></tr></tbody></table></div></div>`;
  const render = (list) => {
    const t = list.filter((j) => (filter === 'perlu' ? ['terbaca', 'manual', 'sebagian'].includes(j.status) : !filter || j.status === filter));
    $('#ocT').innerHTML = t.map((j) => `<tr><td class="small">${tglJam(j.waktu)}</td><td><b>${esc(j.kode_nomor)}</b> <span class="muted small">${esc(j.babak)}</span></td><td class="num" style="font-size:18px">${j.no_stand}</td>
      <td>${badgeOcr(j.status)}${j.ragu ? ` <span class="small muted">${j.ragu} ragu</span>` : ''}${j.selisih ? ` <span class="badge b-or" title="Seri input manual yang diubah dari foto">${j.selisih} seri manual diubah</span>` : ''}</td><td class="small hide-m">${esc(j.penyedia ? j.penyedia + ' · ' + j.model : j.pesan ? 'AI gagal' : '-')}</td>
      <td class="small hide-m">${esc(j.dikirim_oleh)}${j.diverifikasi_oleh ? `<div class="muted">dicek: ${esc(j.diverifikasi_oleh)}</div>` : ''}</td>
      <td style="text-align:right">${boleh || j.status === 'selesai' ? `<button class="btn sm ${['terbaca', 'manual', 'sebagian'].includes(j.status) ? '' : 'sec'}" data-oc="${esc(j.id)}">${['terbaca', 'manual', 'sebagian'].includes(j.status) && boleh ? 'Periksa' : 'Lihat'}</button>` : ''}</td></tr>`).join('')
      || `<tr><td colspan="7"><div class="empty">${ic('cam')}<p>${filter === 'perlu' ? 'Tidak ada lembar yang menunggu pemeriksaan.' : 'Belum ada data.'}</p></div></td></tr>`;
  };
  let data = [];
  const muat = (force) => swr('ocr', () => api('ocr.daftar', {}), (d) => { data = d; render(d); }, { ttl: 8000, force });
  $('#ocS').onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; filter = b.dataset.f; $$('#ocS button').forEach((x) => x.classList.toggle('on', x === b)); render(data); };
  mb.addEventListener('click', (e) => { const b = e.target.closest('[data-oc]'); if (b) bukaOcr(b.dataset.oc, () => muat(true)); });
  const kb = $('#kfB'); if (kb) kb.onclick = () => kirimFotoPanel(() => muat(true));
  await muat();
  poll(() => muat(true), 20000);
}, { peran: PERAN_PANEL });

// ============================================================
// PAKET B — LAPORAN & GRAFIK (SVG buatan sendiri)
// Warna mengikuti palet tervalidasi (skill dataviz): satu rona untuk besaran,
// urutan kategori tetap untuk garis pegiat. Teks selalu memakai warna teks.
// ============================================================
const VZ = { s1: '#257de0', seri: ['#257de0', '#f47230', '#00b894', '#f2a600'], grid: '#E6E9EE', track: '#EEF1F4' };
function niceStep(v) { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
function skala(max, n) { const st = niceStep((max || 1) / (n || 4)); const top = Math.max(st, Math.ceil((max || 1) / st) * st); const t = []; for (let v = 0; v <= top + 1e-9; v += st) t.push(+v.toFixed(6)); return { top, t }; }
function pathKolom(x, y, w, h, r) { r = Math.min(r, h, w / 2); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; }
function pathBatang(x, y, w, h, r) { r = Math.min(r, w, h / 2); return `M${x},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h - r}Q${x + w},${y + h} ${x + w - r},${y + h}H${x}Z`; }
/** Tooltip tunggal; isi lewat textContent (nama dari data = tidak dipercaya). */
function vzTip() {
  let t = $('#vzTip'); if (!t) { t = document.createElement('div'); t.id = 'vzTip'; t.setAttribute('role', 'tooltip'); document.body.appendChild(t); }
  return {
    tampil(x, y, baris) {
      t.textContent = '';
      baris.forEach((b) => {
        const r = document.createElement('div'); r.className = 'vz-r';
        if (b.warna) { const k = document.createElement('i'); k.style.background = b.warna; r.appendChild(k); }
        const v = document.createElement('b'); v.textContent = b.v; r.appendChild(v);
        if (b.l) { const l = document.createElement('span'); l.textContent = b.l; r.appendChild(l); }
        t.appendChild(r);
      });
      t.style.display = 'block';
      const w = t.offsetWidth, h = t.offsetHeight;
      t.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x + 14)) + 'px';
      t.style.top = Math.max(8, y - h - 12) + 'px';
    },
    sembunyi() { t.style.display = 'none'; }
  };
}
function pasangTipMark(svg) {
  const tip = vzTip();
  const show = (e, el) => { const r = el.getBoundingClientRect(); const x = e && e.clientX != null ? e.clientX : r.left + r.width / 2, y = e && e.clientY != null ? e.clientY : r.top; tip.tampil(x, y, [{ v: el.dataset.tv, l: el.dataset.tl }]); el.closest('g') && el.closest('g').classList.add('vz-on'); };
  const hide = (el) => { tip.sembunyi(); if (el && el.closest('g')) el.closest('g').classList.remove('vz-on'); };
  svg.addEventListener('pointermove', (e) => { const el = e.target.closest('[data-tv]'); if (el) show(e, el); else hide(); });
  svg.addEventListener('pointerleave', () => { hide(); $$('.vz-on', svg).forEach((g) => g.classList.remove('vz-on')); });
  svg.addEventListener('focusin', (e) => { const el = e.target.closest('[data-tv]'); if (el) show(null, el); });
  svg.addEventListener('focusout', (e) => hide(e.target));
}

/** Histogram sebaran total skor (satu seri → tanpa legenda). */
function grafikSebaran(el, totals, opt) {
  const W = Math.max(300, el.clientWidth || 600), H = 230, pl = 40, pr = 12, pt = 18, pb = 36;
  if (!totals.length) { el.innerHTML = '<div class="empty small">Belum ada skor.</div>'; return; }
  const mn = Math.min(...totals), mx = Math.max(...totals);
  let lebar = niceStep(Math.max(1, (mx - mn) / 10)); const awal = Math.floor(mn / lebar) * lebar;
  const nBin = Math.max(1, Math.floor((mx - awal) / lebar) + 1);
  const bins = Array.from({ length: nBin }, (_, i) => ({ a: awal + i * lebar, b: awal + (i + 1) * lebar - (Number.isInteger(lebar) ? 1 : 0), n: 0 }));
  totals.forEach((v) => { bins[Math.min(nBin - 1, Math.floor((v - awal) / lebar))].n++; });
  const sk = skala(Math.max(...bins.map((b) => b.n)), 4), iw = W - pl - pr, ih = H - pt - pb, slot = iw / nBin, bw = Math.min(24, slot - 2);
  const y = (v) => pt + ih - (v / sk.top) * ih;
  const maxB = bins.reduce((a, b) => (b.n > a.n ? b : a), bins[0]);
  const labelBin = (b) => (lebar === 1 ? String(b.a) : b.a + '–' + b.b);
  el.innerHTML = `<svg class="vz" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Histogram sebaran total skor">
    ${sk.t.map((t) => `<line x1="${pl}" x2="${W - pr}" y1="${y(t)}" y2="${y(t)}" stroke="${VZ.grid}" stroke-width="1"/><text x="${pl - 6}" y="${y(t) + 4}" text-anchor="end" class="vz-ax">${fmtAngka(t)}</text>`).join('')}
    ${bins.map((b, i) => { const x = pl + i * slot + (slot - bw) / 2, h = (b.n / sk.top) * ih;
      return `<g>${b.n ? `<path d="${pathKolom(x, y(b.n), bw, h, 4)}" fill="${VZ.s1}"/>` : ''}
        <rect x="${pl + i * slot}" y="${pt}" width="${slot}" height="${ih}" fill="transparent" tabindex="0" data-tv="${b.n} pegiat" data-tl="Total ${labelBin(b)}"/>
        ${b === maxB && b.n ? `<text x="${x + bw / 2}" y="${y(b.n) - 6}" text-anchor="middle" class="vz-lbl">${b.n}</text>` : ''}
        ${nBin <= 12 || i % Math.ceil(nBin / 10) === 0 ? `<text x="${pl + i * slot + slot / 2}" y="${H - pb + 16}" text-anchor="middle" class="vz-ax">${b.a}</text>` : ''}</g>`; }).join('')}
    <line x1="${pl}" x2="${W - pr}" y1="${pt + ih}" y2="${pt + ih}" stroke="#C9CFD8" stroke-width="1"/>
    <text x="${pl + iw / 2}" y="${H - 4}" text-anchor="middle" class="vz-ax">${esc(opt && opt.xLabel || 'Total skor')}</text></svg>`;
  pasangTipMark($('svg', el));
}

/** Garis skor per seri untuk ≤4 pegiat: legenda + label ujung (bila tidak bertabrakan) + crosshair. */
function grafikTren(el, seriList, jmlSeri, maks, opsi) {
  const W = Math.max(300, el.clientWidth || 600), H = 250, pl = 36, pt = 16, pb = 30;
  const kanan = W >= 520 ? 110 : 14, pr = kanan, iw = W - pl - pr, ih = H - pt - pb;
  if (!seriList.length) { el.innerHTML = '<div class="empty small">Pilih pegiat untuk melihat tren.</div>'; return; }
  const sk = skala(maks || Math.max(1, ...seriList.flatMap((s) => s.nilai.filter((v) => v != null))), 4);
  const x = (i) => pl + (jmlSeri <= 1 ? iw / 2 : (i / (jmlSeri - 1)) * iw), y = (v) => pt + ih - (v / sk.top) * ih;
  const garis = seriList.map((s, si) => {
    const pts = s.nilai.map((v, i) => (v == null ? null : [x(i), y(v)]));
    let d = '', on = false; pts.forEach((p) => { if (!p) { on = false; return; } d += (on ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1); on = true; });
    return { s, si, pts, d, last: pts.map((p, i) => [p, i]).filter((q) => q[0]).pop() };
  });
  // Label ujung hanya bila semua terpisah ≥14px (bila tidak: legenda + tooltip)
  const ujung = garis.filter((g) => g.last).map((g) => g.last[0][1]).sort((a, b) => a - b);
  const pisah = kanan > 20 && ujung.every((v, i) => !i || v - ujung[i - 1] >= 14);
  const nm = (s) => (s.length > 14 ? s.slice(0, 13) + '…' : s);
  // Legenda = chip pegiat di atas grafik (kunci garis + nama); legenda terpisah hanya bila chip tidak dipakai
  el.innerHTML = `${opsi && opsi.tanpaLegenda ? '' : `<div class="vz-leg">${seriList.map((s, i) => `<span><i style="background:${VZ.seri[i]}"></i>${esc(s.nama)}</span>`).join('')}</div>`}
    <svg class="vz" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Skor per seri">
    ${sk.t.map((t) => `<line x1="${pl}" x2="${W - pr}" y1="${y(t)}" y2="${y(t)}" stroke="${VZ.grid}"/><text x="${pl - 6}" y="${y(t) + 4}" text-anchor="end" class="vz-ax">${t}</text>`).join('')}
    ${rentang(jmlSeri).map((i) => `<text x="${x(i)}" y="${H - pb + 18}" text-anchor="middle" class="vz-ax">S${i + 1}</text>`).join('')}
    <line id="vzX" x1="0" x2="0" y1="${pt}" y2="${pt + ih}" stroke="#9AA4B2" stroke-width="1" style="display:none"/>
    ${garis.map((g) => `<path d="${g.d}" fill="none" stroke="${VZ.seri[g.si]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
      ${g.pts.map((p) => (p ? `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="${VZ.seri[g.si]}" stroke="#fff" stroke-width="2"/>` : '')).join('')}
      ${pisah && g.last ? `<text x="${g.last[0][0] + 10}" y="${g.last[0][1] + 4}" class="vz-lbl">${esc(nm(g.s.nama))}</text>` : ''}`).join('')}
    <rect x="${pl - 10}" y="${pt}" width="${iw + 20}" height="${ih}" fill="transparent" id="vzHit" tabindex="0" aria-label="Geser untuk melihat nilai tiap seri"/></svg>`;
  const svg = $('svg', el), hit = $('#vzHit', el), xl = $('#vzX', el), tip = vzTip();
  const tampil = (i, cx, cy) => {
    xl.setAttribute('x1', x(i)); xl.setAttribute('x2', x(i)); xl.style.display = '';
    tip.tampil(cx, cy, [{ v: 'Seri ' + (i + 1) }].concat(seriList.map((s, si) => ({ warna: VZ.seri[si], v: s.nilai[i] == null ? '–' : String(s.nilai[i]), l: s.nama }))));
  };
  hit.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(); const px = e.clientX - r.left; const i = Math.max(0, Math.min(jmlSeri - 1, Math.round(((px - pl) / iw) * (jmlSeri - 1)))); tampil(i, e.clientX, e.clientY); });
  hit.addEventListener('pointerleave', () => { tip.sembunyi(); xl.style.display = 'none'; });
  let fi = 0;
  hit.addEventListener('keydown', (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; fi = Math.max(0, Math.min(jmlSeri - 1, fi + (e.key === 'ArrowRight' ? 1 : -1))); const r = svg.getBoundingClientRect(); tampil(fi, r.left + x(fi), r.top + pt); });
  hit.addEventListener('blur', () => { tip.sembunyi(); xl.style.display = 'none'; });
}

/** Batang horizontal satu seri (medali per kontingen): nilai di ujung, rincian di tooltip. */
function grafikBatang(el, rows, opt) {
  if (!rows.length) { el.innerHTML = `<div class="empty small">${esc((opt && opt.kosong) || 'Belum ada data.')}</div>`; return; }
  const W = Math.max(300, el.clientWidth || 600), lw = Math.min(150, Math.round(W * 0.34)), pr = 36, bh = 18, gap = 12, pt = 6;
  const H = pt * 2 + rows.length * (bh + gap), maks = Math.max(...rows.map((r) => r.v)), iw = W - lw - pr;
  el.innerHTML = `<svg class="vz" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt && opt.aria || 'Grafik batang')}">
    <line x1="${lw}" x2="${lw}" y1="0" y2="${H}" stroke="#C9CFD8"/>
    ${rows.map((r, i) => { const yy = pt + i * (bh + gap), w = maks ? (r.v / maks) * iw : 0, nm = r.l.length > 20 ? r.l.slice(0, 19) + '…' : r.l;
      return `<g><text x="${lw - 8}" y="${yy + bh / 2 + 4}" text-anchor="end" class="vz-ax">${esc(nm)}</text>
        ${w ? `<path d="${pathBatang(lw, yy, w, bh, 4)}" fill="${VZ.s1}"/>` : ''}<text x="${lw + w + 6}" y="${yy + bh / 2 + 4}" class="vz-lbl">${r.v}</text>
        <rect x="0" y="${yy - gap / 2}" width="${W}" height="${bh + gap}" fill="transparent" tabindex="0" data-tv="${esc(r.tv)}" data-tl="${esc(r.l)}"/></g>`; }).join('')}</svg>`;
  pasangTipMark($('svg', el));
}

route('/admin/laporan', async (p, app) => {
  const mb = adminShell(app, 'laporan', 'Laporan & Grafik');
  const nomorAda = APP.boot.nomor.filter((n) => FORMATS(n.kode).some((f) => ['berjalan', 'dikunci'].includes(STATUS(n.kode, f.babak))));
  let kode = qparam('kode') || LS.get('lap_kode', '') || (nomorAda[0] || APP.boot.nomor[0] || {}).kode || '';
  if (!APP.boot.nomor.some((n) => n.kode === kode)) kode = (nomorAda[0] || APP.boot.nomor[0] || {}).kode || '';
  const babakAda = (k) => FORMATS(k).filter((f) => ['berjalan', 'dikunci'].includes(STATUS(k, f.babak)));
  let babak = qparam('babak') || ((babakAda(kode).find((f) => f.penilaian !== 'h2h') || babakAda(kode)[0] || FORMATS(kode)[0] || {}).babak) || 'KUAL';
  let pilihan = null, live = null, kontF = '';
  mb.innerHTML = `<h3 style="margin:0 0 10px">Ringkasan event</h3>
    <div class="grid g2"><div class="card"><div class="card-h"><div><h3>Progres input seri</h3><p>Babak aktif tiap nomor lomba</p></div></div><div id="lpProg"><div class="skel" style="height:140px"></div></div></div>
      <div class="card"><div class="card-h"><div><h3>Medali per kontingen</h3><p>Jumlah medali, urut klasemen (emas → perak → perunggu)</p></div><a class="btn sm sec" href="#/admin/juara">Tabel medali</a></div><div id="lpMed"><div class="skel" style="height:140px"></div></div></div></div>
    <div class="row wrap lp-filter" style="margin:24px 0 12px"><h3 style="margin:0 8px 0 0">Per nomor lomba</h3><select class="in" id="lpK" style="width:auto;max-width:100%">${APP.boot.nomor.map((n) => `<option value="${esc(n.kode)}" ${n.kode === kode ? 'selected' : ''}>${esc(n.kode)} — ${esc(n.nama)}</option>`).join('')}</select>
      <select class="in" id="lpB" style="width:auto"></select><span class="sp" style="flex:1"></span><button class="btn sm sec" id="lpX">${ic('dl')} Excel</button><button class="btn sm sec" id="lpP">${ic('print')} Cetak / PDF</button></div>
    <div id="lpIsi"><div class="skel" style="height:240px"></div></div>`;
  const isiBabak = () => {
    const list = FORMATS(kode); if (!list.some((f) => f.babak === babak)) babak = (babakAda(kode)[0] || list[0] || {}).babak;
    $('#lpB').innerHTML = list.map((f) => `<option value="${f.babak}" ${f.babak === babak ? 'selected' : ''}>${esc(f.nama_babak)} (${STATUS(kode, f.babak)})</option>`).join('');
  };
  isiBabak();
  const ro = new ResizeObserver(() => { clearTimeout(ro.t); ro.t = setTimeout(() => { if (live) renderNomor(live); }, 150); });
  ro.observe(mb);

  // ---- Ringkasan event ----
  swr('lap_arena', () => api('live.arena', {}), (list) => {
    const el = $('#lpProg'); if (!el) return;
    const ada = list.filter((n) => n.status === 'berjalan' || n.status === 'dikunci');
    el.innerHTML = ada.length ? ada.map((n) => { const pct = n.seri_target ? Math.round(n.seri_masuk / n.seri_target * 100) : (n.status === 'dikunci' ? 100 : 0);
      return `<div class="lp-met" tabindex="0" title="${esc(n.kode + ' ' + n.nama_babak + ': ' + n.seri_masuk + '/' + n.seri_target + ' seri')}"><div class="row between small"><span class="truncate"><b>${esc(n.kode)}</b> · ${esc(n.nama_babak)}</span><span>${n.jenis === 'h2h' && !n.seri_target ? esc(n.status) : `<b>${pct}%</b> <span class="muted">${fmtAngka(n.seri_masuk)}/${fmtAngka(n.seri_target)}</span>`}${pct >= 100 ? ' ✓' : ''}</span></div>
        <div class="lp-bar"><i style="width:${Math.min(100, pct)}%"></i></div></div>`; }).join('') : '<div class="empty small">Belum ada babak berjalan.</div>';
  }, { ttl: 15000 }).catch((e) => { $('#lpProg').innerHTML = `<p class="small" style="color:var(--danger)">${esc(e.message)}</p>`; });
  let medali = null;
  const renderMed = () => { const el = $('#lpMed'); if (!el || !medali) return; grafikBatang(el, medali.slice(0, 15).map((m) => ({ l: m.kontingen || '-', v: m.total, tv: `${m.emas} emas · ${m.perak} perak · ${m.perunggu} perunggu` })), { kosong: 'Belum ada juara ditetapkan.', aria: 'Jumlah medali per kontingen' }); };
  swr('juara', () => api('juara.daftar', {}), (d) => { medali = d.medali || []; renderMed(); }, { ttl: 15000 }).catch(() => { });

  // ---- Per nomor ----
  function renderNomor(d) {
    live = d; const el = $('#lpIsi'); if (!el) return;
    renderMed();
    if (d.status !== 'berjalan' && d.status !== 'dikunci') { el.innerHTML = `<div class="card"><div class="empty">${ic('chart')}<p>Babak ${esc(d.nama_babak)} belum berjalan.</p></div></div>`; return; }
    if (d.jenis === 'h2h') {
      el.innerHTML = `<div class="card pad0"><div class="card-h" style="padding:18px 20px 0"><h3>Hasil aduan · ${esc(d.nama_babak)}</h3></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Match</th><th>Pegiat A</th><th>Skor</th><th>Pegiat B</th><th>Pemenang</th></tr></thead><tbody>
        ${(d.matches || []).map((m) => `<tr><td>${m.no_match}</td><td>${esc(m.nama_a || '-')}</td><td class="num" style="font-size:18px">${m.skor_a} – ${m.skor_b}</td><td>${esc(m.nama_b || '-')}</td><td>${m.pemenang ? esc(m.pemenang === 'A' ? m.nama_a : m.nama_b) : '<span class="muted">-</span>'}</td></tr>`).join('')}</tbody></table></div></div>`;
      return;
    }
    const rows = d.rows || [], aktif = rows.filter((r) => r.masuk > 0);
    const totals = aktif.map((r) => Number(r.total));
    const top = rows.filter((r) => r.peringkat !== '')[0];
    const rata = totals.length ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length * 10) / 10 : 0;
    const pct = d.seri_target ? Math.round(d.seri_masuk / d.seri_target * 100) : 0;
    const maksSeri = d.jml_panah * d.poin_maks;
    if (!pilihan) pilihan = rows.filter((r) => r.peringkat !== '').slice(0, 3).map((r) => r.id);
    const konts = [...new Set(rows.map((r) => r.kontingen).filter(Boolean))].sort();
    el.innerHTML = `<div class="grid g4">
        <div class="card kpi"><div class="lbl">Pegiat dengan skor</div><div class="val num">${aktif.length}<span class="muted" style="font-size:20px">/${rows.length}</span></div></div>
        <div class="card kpi"><div class="lbl">Seri masuk</div><div class="val num">${pct}%</div><div class="muted small">${fmtAngka(d.seri_masuk)} dari ${fmtAngka(d.seri_target)} seri</div></div>
        <div class="card kpi"><div class="lbl">Total tertinggi</div><div class="val num">${top ? top.total : '-'}</div><div class="muted small truncate">${top ? esc(top.nama + ' · ' + (top.kontingen || '')) : ''}</div></div>
        <div class="card kpi"><div class="lbl">Rata-rata total</div><div class="val num">${String(rata).replace('.', ',')}</div><div class="muted small">maks per seri ${maksSeri}</div></div></div>
      <div class="grid g2" style="margin-top:16px"><div class="card"><div class="card-h"><div><h3>Sebaran total skor</h3><p>Jumlah pegiat per rentang total · ${esc(d.nama_babak)}</p></div></div><div id="lpHist"></div></div>
        <div class="card"><div class="card-h"><div><h3>Skor per seri</h3><p>Bandingkan hingga 4 pegiat</p></div></div>
          <div class="row wrap" id="lpChip" style="margin-bottom:8px"></div><div id="lpTren"></div></div></div>
      <div class="card pad0" style="margin-top:16px"><div class="card-h" style="padding:18px 20px 0;flex-wrap:wrap;gap:8px"><div><h3>Peringkat · ${esc(d.nama_babak)}</h3><p>${esc(d.nama_nomor)} · ${d.jml_seri} seri × ${d.jml_panah} panah${d.jml_lolos ? ' · ' + d.jml_lolos + ' lolos' : ''}</p></div>
        <select class="in" id="lpKt" style="width:auto"><option value="">Semua kontingen</option>${konts.map((k) => `<option ${k === kontF ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></div>
        <div class="tbl-wrap"><table class="tbl" id="lpTbl"><thead><tr><th>#</th><th>Nama</th><th>Kontingen</th><th class="hide-m">Stand</th>${rentang(d.jml_seri).map((i) => `<th class="hide-m">S${i + 1}</th>`).join('')}<th>Total</th><th class="hide-m">X</th><th>Status</th></tr></thead><tbody></tbody></table></div></div>`;
    grafikSebaran($('#lpHist'), totals);
    const renderTren = () => {
      const pil = pilihan.map((id) => rows.find((r) => r.id === id)).filter(Boolean);
      $('#lpChip').innerHTML = pil.map((r, i) => `<span class="lp-chip"><i style="background:${VZ.seri[i]}"></i>${esc(r.nama)}<button data-hps="${esc(r.id)}" aria-label="Hapus ${esc(r.nama)}">${ic('x')}</button></span>`).join('') +
        (pil.length < 4 ? `<select class="in" id="lpAdd" style="width:auto;height:32px;padding:0 8px"><option value="">+ Tambah pegiat</option>${rows.filter((r) => r.masuk && !pilihan.includes(r.id)).map((r) => `<option value="${esc(r.id)}">${esc((r.peringkat || '-') + '. ' + r.nama)}</option>`).join('')}</select>` : '');
      grafikTren($('#lpTren'), pil.map((r) => ({ nama: r.nama, nilai: rentang(d.jml_seri).map((i) => (r.seri && r.seri[i] != null ? Number(r.seri[i]) : null)) })), d.jml_seri, maksSeri, { tanpaLegenda: true });
      const a = $('#lpAdd'); if (a) a.onchange = () => { if (a.value) { pilihan.push(a.value); renderTren(); } };
    };
    $('#lpChip').onclick = (e) => { const b = e.target.closest('[data-hps]'); if (b) { pilihan = pilihan.filter((x) => x !== b.dataset.hps); renderTren(); } };
    renderTren();
    const renderTbl = () => {
      const t = rows.filter((r) => !kontF || r.kontingen === kontF);
      $('#lpTbl tbody').innerHTML = t.map((r) => `<tr><td><b class="num" style="font-size:18px">${r.peringkat === '' ? '-' : r.peringkat}</b></td><td>${esc(r.nama)}</td><td class="small">${esc(r.kontingen || '')}</td><td class="hide-m">${r.no_stand}${esc(r.posisi || '')}</td>
        ${rentang(d.jml_seri).map((i) => `<td class="hide-m">${r.seri && r.seri[i] != null ? r.seri[i] : '<span class="muted">·</span>'}</td>`).join('')}<td><b>${r.total}</b></td><td class="hide-m">${r.x || 0}</td>
        <td>${r.lolos === 'lolos' ? '<span class="badge b-ok">Lolos</span>' : r.status && r.status !== 'aktif' ? `<span class="badge b-err">${esc(r.status)}</span>` : r.so ? '<span class="badge b-tie">Shoot off</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="20" class="muted">Tidak ada data.</td></tr>';
    };
    $('#lpKt').onchange = (e) => { kontF = e.target.value; renderTbl(); };
    renderTbl();
  }
  const muatNomor = (force) => {
    const key = 'lap_' + kode + '|' + babak;
    if (live) $('#lpIsi').style.opacity = '.55';
    return swr(key, () => api('live', { kode, babak }), (d) => { $('#lpIsi').style.opacity = ''; renderNomor(d); }, { ttl: 10000, force })
      .catch((e) => { $('#lpIsi').innerHTML = `<p style="color:var(--danger)">${esc(e.message)}</p>`; });
  };
  $('#lpK').onchange = (e) => { kode = e.target.value; LS.set('lap_kode', kode); babak = ((babakAda(kode).find((f) => f.penilaian !== 'h2h') || babakAda(kode)[0] || FORMATS(kode)[0] || {}).babak); pilihan = null; kontF = ''; isiBabak(); muatNomor(); };
  $('#lpB').onchange = (e) => { babak = e.target.value; pilihan = null; muatNomor(); };
  $('#lpX').onclick = (e) => aksiT(e.target.closest('button'), async () => {
    if (!live) return;
    const sh = [];
    if (live.rows) sh.push({ nama: 'Peringkat ' + live.babak, rows: [['Peringkat', 'Nama', 'Kontingen', 'Stand', ...rentang(live.jml_seri).map((i) => 'S' + (i + 1)), 'Total', 'X', 'Status']].concat(live.rows.map((r) => [r.peringkat, r.nama, r.kontingen, r.no_stand + (r.posisi || ''), ...rentang(live.jml_seri).map((i) => (r.seri && r.seri[i] != null ? r.seri[i] : '')), r.total, r.x || 0, r.lolos === 'lolos' ? 'Lolos' : r.status || ''])) });
    if (live.matches) sh.push({ nama: 'Aduan ' + live.babak, rows: [['Match', 'Pegiat A', 'Skor A', 'Skor B', 'Pegiat B', 'Pemenang']].concat(live.matches.map((m) => [m.no_match, m.nama_a, m.skor_a, m.skor_b, m.nama_b, m.pemenang === 'A' ? m.nama_a : m.pemenang === 'B' ? m.nama_b : ''])) });
    if (medali && medali.length) sh.push({ nama: 'Medali', rows: [['Peringkat', 'Kontingen', 'Emas', 'Perak', 'Perunggu', 'Total']].concat(medali.map((m) => [m.peringkat, m.kontingen, m.emas, m.perak, m.perunggu, m.total])) });
    await unduhExcel('Laporan ' + live.kode + ' ' + live.babak, sh);
  }, 'Excel diunduh');
  $('#lpP').onclick = () => {
    if (!live || !live.rows) { toast('Cetak tersedia untuk babak peringkat (kualifikasi/eliminasi poin).', 'err'); return; }
    const per = 32, lembar = [];
    for (let i = 0; i < Math.max(1, live.rows.length); i += per) lembar.push(live.rows.slice(i, i + per));
    cetakDok('Laporan ' + live.kode, lembar.map((part, pi) => `<section class="lembar">${kopHtml('LAPORAN PERINGKAT', live.nama_nomor + ' · ' + live.nama_babak)}
      <table class="dk-t"><thead><tr><th>#</th><th>Nama</th><th>Kontingen</th><th>Stand</th>${rentang(live.jml_seri).map((i) => `<th>S${i + 1}</th>`).join('')}<th>Total</th><th>X</th><th>Ket.</th></tr></thead><tbody>
      ${part.map((r) => `<tr><td>${r.peringkat === '' ? '-' : r.peringkat}</td><td>${esc(r.nama)}</td><td>${esc(r.kontingen || '')}</td><td>${r.no_stand}${esc(r.posisi || '')}</td>${rentang(live.jml_seri).map((i) => `<td>${r.seri && r.seri[i] != null ? r.seri[i] : ''}</td>`).join('')}<td><b>${r.total}</b></td><td>${r.x || 0}</td><td>${r.lolos === 'lolos' ? 'Lolos' : esc(r.status && r.status !== 'aktif' ? r.status : '')}</td></tr>`).join('')}</tbody></table>
      <div class="dk-foot">Dicetak ${esc(new Date().toLocaleString('id-ID'))} · halaman ${pi + 1}/${lembar.length}</div></section>`).join(''));
  };
  await muatNomor();
  poll(() => muatNomor(true), 30000);
  return { destroy() { ro.disconnect(); const t = $('#vzTip'); if (t) t.style.display = 'none'; } };
}, { peran: PERAN_PANEL });

// ============================================================
// PAKET D — WHATSAPP (Fonnte) & CRM KONTAK
// ============================================================
route('/admin/wa', async (p, app) => {
  const mb = adminShell(app, 'wa', 'WhatsApp & Kontak');
  let tab = qparam('tab') || 'setel';
  mb.innerHTML = `<div class="seg" id="waT" style="margin-bottom:16px;max-width:100%;overflow-x:auto">${[['setel', 'Pengaturan'], ['antre', 'Antrean'], ['blast', 'Blast'], ['kontak', 'Kontak']].map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div><div id="waB"></div>`;
  const B = () => $('#waB');
  $('#waT').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; tab = b.dataset.t; $$('#waT button').forEach((x) => x.classList.toggle('on', x === b)); tampil(); };
  const tampil = () => ({ setel: tabSetel, antre: tabAntre, blast: tabBlast, kontak: tabKontak })[tab]();
  const badgeSt = (s) => ({ Antri: '<span class="badge b-info">Antri</span>', Terkirim: '<span class="badge b-ok">Terkirim</span>', Gagal: '<span class="badge b-err">Gagal</span>', Batal: '<span class="badge">Batal</span>', Berjalan: '<span class="badge b-or">Berjalan</span>', Selesai: '<span class="badge b-ok">Selesai</span>', Dihentikan: '<span class="badge">Dihentikan</span>' })[s] || `<span class="badge">${esc(s || '-')}</span>`;

  async function tabSetel() {
    B().innerHTML = '<div class="skel" style="height:300px"></div>';
    const render = (d) => {
      if (tab !== 'setel') return;
      const c = d.cfg, R = d.rekap;
      B().innerHTML = `<div class="grid g2"><div class="stack"><div class="card"><div class="card-h"><h3>Status</h3><button class="btn sm sec" id="waP">${ic('send')} Kirim antrean sekarang</button></div>
          <div class="wa-st"><div><span class="muted small">Token Fonnte</span><b>${d.token.ada ? `<span class="badge b-ok">${esc(d.token.samar)}</span>` : '<span class="badge b-err">Belum diisi</span>'}</b>${d.token.ada ? '' : '<a class="small" href="#/admin/pengaturan">Isi di Pengaturan → Kunci API</a>'}</div>
            <div><span class="muted small">Pemicu tiap 1 menit</span><b>${d.pemicu ? '<span class="badge b-ok">Aktif</span>' : '<span class="badge b-warn">Belum dipasang</span>'}</b><button class="btn sm ${d.pemicu ? 'sec' : ''}" id="waTr">${d.pemicu ? 'Lepas pemicu' : 'Pasang pemicu'}</button></div>
            <div><span class="muted small">Antrean</span><b>${R.Antri} antri · ${R.Terkirim} terkirim · ${R.Gagal} gagal</b><a class="small" href="javascript:void(0)" id="waLA">Lihat antrean</a></div></div></div>
        <div class="card"><div class="card-h"><h3>Saklar utama</h3></div>
          <label class="row" style="gap:10px;font-weight:600"><input type="checkbox" id="waOn" ${c.wa ? 'checked' : ''} style="width:20px;height:20px"> Kirim notifikasi WhatsApp otomatis</label>
          <p class="muted small" style="margin:6px 0 12px">Mati = tidak ada pesan baru yang dimasukkan ke antrean, apa pun pengaturan per kejadian.</p>
          <label class="f">Alamat aplikasi (untuk tautan di pesan)</label><input class="in" id="waLk" value="${esc(c.link)}" placeholder="https://username.github.io/formasprov/">
          <div class="grid g2" style="margin-top:10px"><div><label class="f">Ukuran batch blast</label><select class="in" id="waBt">${[10, 20, 50].map((n) => `<option ${n === c.batch ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
            <div><label class="f">Jeda antarpesan (detik)</label><input class="in" id="waJd" value="${esc(c.jeda)}" placeholder="4-9"></div></div>
          <p class="muted small">Blast dikirim per batch tiap menit dengan jeda acak antarpesan agar nomor tidak diblokir WhatsApp.</p></div>
        <div class="card"><div class="card-h"><h3>Kirim pesan uji</h3></div><div class="row"><input class="in grow" id="waUN" placeholder="08xxxxxxxxxx" inputmode="tel"><button class="btn sec" id="waU">${ic('send')} Kirim uji</button></div></div></div>
        <div class="card"><div class="card-h"><div><h3>Notifikasi per kejadian</h3><p>Centang untuk mengaktifkan. Teks bisa diubah; kosongkan untuk template bawaan.</p></div></div>
          ${Object.keys(d.events).map((k) => { const e = d.events[k], m = c.matriks[k];
            return `<div class="wa-ev"><label class="row" style="gap:10px;font-weight:600"><input type="checkbox" data-ev="${k}" ${m.wa ? 'checked' : ''} style="width:18px;height:18px"> ${esc(e.label)} <span class="badge">${esc(e.sasaran)}</span></label>
              <textarea class="in" data-tp="${k}" rows="4">${esc(m.pesan)}</textarea><div class="row between small"><span class="muted">Variabel: ${esc(e.vars).split(', ').map((v) => `<code>{${v}}</code>`).join(' ')}</span><a href="javascript:void(0)" data-rs="${k}">Template bawaan</a></div></div>`; }).join('')}
          <button class="btn" id="waS" style="margin-top:12px">Simpan pengaturan WhatsApp</button></div></div>`;
      $('#waLA').onclick = () => $('#waT [data-t="antre"]').click();
      $('#waP').onclick = (e) => aksiT(e.target.closest('button'), async () => { const r = await api('notif.proses', {}, { timeout: 120000 }); toast(r.pesan, r.gagal ? 'err' : 'ok', 5000); swrDrop('wa_'); tabSetel(); });
      $('#waTr').onclick = (e) => aksiT(e.target.closest('button'), async () => { await api('notif.pemicu', { pasang: !d.pemicu }); swrDrop('wa_'); tabSetel(); }, d.pemicu ? 'Pemicu dilepas' : 'Pemicu terpasang');
      $('#waU').onclick = (e) => aksiT(e.target.closest('button'), () => api('notif.uji', { hp: $('#waUN').value }, { timeout: 60000 }), 'Pesan uji terkirim. Cek WhatsApp tujuan.');
      B().addEventListener('click', (e) => { const r = e.target.closest('[data-rs]'); if (r) $(`[data-tp="${r.dataset.rs}"]`).value = d.events[r.dataset.rs].bawaan; });
      $('#waS').onclick = (e) => aksiT(e.target, async () => {
        const mat = {}; Object.keys(d.events).forEach((k) => { mat[k] = { wa: $(`[data-ev="${k}"]`).checked, pesan: $(`[data-tp="${k}"]`).value }; });
        await api('notif.simpan', { wa: $('#waOn').checked, link: $('#waLk').value.trim(), batch: Number($('#waBt').value), jeda: $('#waJd').value.trim(), matriks: mat });
        swrDrop('wa_');
      }, 'Pengaturan WhatsApp disimpan');
    };
    await swr('wa_info', () => api('notif.info', {}), render, { ttl: 5000 });
  }

  async function tabAntre() {
    let st = '';
    B().innerHTML = `<div class="row wrap" style="margin-bottom:12px"><select class="in" id="aqS" style="width:auto"><option value="">Semua status</option>${['Antri', 'Terkirim', 'Gagal', 'Batal'].map((s) => `<option>${s}</option>`).join('')}</select>
      <span class="sp" style="flex:1"></span><button class="btn sm sec" id="aqP">${ic('send')} Kirim sekarang</button><button class="btn sm sec" id="aqU">${ic('redo')} Ulang yang gagal</button><button class="btn sm danger" id="aqB">Batalkan semua antrean</button></div>
      <div class="card pad0"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Dibuat</th><th>Tujuan</th><th>Kejadian</th><th>Status</th><th class="hide-m">Keterangan</th></tr></thead><tbody id="aqT"><tr><td colspan="5"><div class="skel" style="height:60px"></div></td></tr></tbody></table></div></div>`;
    let data = [];
    const muat = async () => { data = await api('notif.antrean', { status: st, batas: 300 }); $('#aqT').innerHTML = data.map((r, i) => `<tr data-i="${i}" style="cursor:pointer"><td class="small">${tglJam(r.DibuatPada)}</td><td><b>${esc(r.NamaPenerima || '-')}</b><div class="muted small">${esc(r.Tujuan)}</div></td><td class="small">${esc(r.Event)}</td><td>${badgeSt(r.Status)}${Number(r.Percobaan) > 1 ? ` <span class="muted small">${r.Percobaan}×</span>` : ''}</td><td class="small muted hide-m">${esc(r.Respon || '')}</td></tr>`).join('') || `<tr><td colspan="5"><div class="empty">${ic('send')}<p>Antrean kosong.</p></div></td></tr>`; };
    $('#aqS').onchange = (e) => { st = e.target.value; muat(); };
    $('#aqT').onclick = (e) => { const tr = e.target.closest('[data-i]'); if (!tr) return; const r = data[Number(tr.dataset.i)]; modal('Isi pesan', `<p class="small muted" style="margin-top:0">${esc(r.NamaPenerima)} · ${esc(r.Tujuan)} · ${esc(r.Event)}</p><pre class="wa-pre">${esc(r.Pesan)}</pre>`, [{ label: 'Tutup' }]); };
    $('#aqP').onclick = (e) => aksiT(e.target.closest('button'), async () => { const r = await api('notif.proses', {}, { timeout: 120000 }); toast(r.pesan, 'ok', 5000); await muat(); });
    $('#aqU').onclick = (e) => aksiT(e.target.closest('button'), async () => { const r = await api('notif.ulang', {}); toast(r.diulang + ' pesan diantre ulang', 'ok'); await muat(); });
    $('#aqB').onclick = async (e) => { if (!(await konfirmasi('Batalkan antrean', 'Semua pesan berstatus Antri akan dibatalkan dan tidak dikirim.', 'Batalkan semua', 'danger'))) return; await aksiT(e.target, async () => { const r = await api('notif.batal', { semua: true }); toast(r.dibatalkan + ' pesan dibatalkan', 'ok'); await muat(); }); };
    await muat();
  }

  async function tabBlast() {
    B().innerHTML = `<div class="grid g2"><div class="card"><div class="card-h"><div><h3>Blast baru</h3><p>Hanya ke kontak CRM. Opt-out & nomor tidak terdaftar otomatis dikeluarkan.</p></div></div>
        <label class="f">Judul (internal)</label><input class="in" id="blJ" placeholder="mis. Info technical meeting">
        <label class="f" style="margin-top:10px">Pesan</label><textarea class="in" id="blP" rows="6" placeholder="Halo {nama}, ..."></textarea><p class="muted small" style="margin:4px 0 10px">Variabel: <code>{nama}</code> <code>{event}</code> <code>{link}</code></p>
        <div class="grid g2"><div><label class="f">Segmen</label><select class="in" id="blS"><option value="">Semua kontak</option>${['Pegiat', 'Petugas', 'Pegiat & Petugas', 'Umum'].map((s) => `<option>${s}</option>`).join('')}</select></div>
          <div><label class="f">Tag (opsional)</label><input class="in" id="blT" placeholder="mis. pelatih"></div>
          <div><label class="f">Kontingen (opsional)</label><input class="in" id="blK" placeholder="mis. Bandung"></div>
          <div><label class="f">Batch / menit</label><select class="in" id="blB"><option>10</option><option selected>20</option><option>50</option></select></div></div>
        <label class="row small" style="margin-top:10px;gap:8px"><input type="checkbox" id="blW"> Hanya nomor yang sudah dicek "Terdaftar"</label>
        <div id="blH" class="small" style="margin:10px 0"></div>
        <div class="row"><button class="btn sec" id="blC">${ic('users')} Hitung sasaran</button><button class="btn" id="blM">${ic('send')} Mulai blast</button></div></div>
      <div class="card pad0"><div class="card-h" style="padding:18px 20px 0"><h3>Riwayat blast</h3></div><div id="blL"><div class="skel" style="height:120px;margin:16px"></div></div></div></div>`;
    const sasaran = () => ({ segmen: $('#blS').value, tag: $('#blT').value.trim(), kontingen: $('#blK').value.trim(), hanyaTerdaftar: $('#blW').checked });
    const muat = async () => {
      const l = await api('blast.daftar', {});
      $('#blL').innerHTML = l.map((b) => { const pct = b.Total ? Math.round((Number(b.Terkirim) + Number(b.Gagal)) / b.Total * 100) : 0;
        return `<div class="wa-bl"><div class="row between"><b class="truncate">${esc(b.Judul)}</b>${badgeSt(b.Status)}</div><div class="muted small">${tglJam(b.Tanggal)} · ${b.Total} kontak · batch ${b.UkuranBatch}/menit · jeda ${esc(b.JedaDetik)} dtk</div>
          <div class="row" style="margin-top:6px"><div class="prog grow ${pct >= 100 ? 'done' : ''}"><i style="width:${pct}%"></i></div><span class="small">${b.Terkirim} terkirim${Number(b.Gagal) ? ', ' + b.Gagal + ' gagal' : ''}</span>${b.Status === 'Berjalan' ? `<button class="btn sm sec" data-hb="${esc(b.BlastID)}">Hentikan</button>` : ''}</div></div>`; }).join('') || `<div class="empty">${ic('mega')}<p>Belum ada blast.</p></div>`;
    };
    $('#blC').onclick = (e) => aksiT(e.target.closest('button'), async () => { const r = await api('blast.hitung', { sasaran: sasaran() }); $('#blH').innerHTML = `<b>${r.total} kontak</b> akan menerima pesan${r.contoh.length ? ': ' + r.contoh.map((x) => esc(x.nama)).join(', ') + (r.total > r.contoh.length ? ', …' : '') : ''}.`; });
    $('#blM').onclick = async (e) => {
      const d = { judul: $('#blJ').value.trim(), pesan: $('#blP').value.trim(), sasaran: sasaran(), batch: Number($('#blB').value) };
      if (!d.judul || !d.pesan) { toast('Judul dan pesan wajib diisi', 'err'); return; }
      const h = await api('blast.hitung', { sasaran: d.sasaran });
      if (!h.total) { toast('Tidak ada kontak yang cocok.', 'err'); return; }
      if (!(await konfirmasi('Mulai blast', `Kirim ke <b>${h.total} kontak</b>, ${d.batch} pesan per menit (±${Math.ceil(h.total / d.batch)} menit). Pesan yang sudah terkirim tidak bisa ditarik kembali.`, 'Mulai kirim'))) return;
      await aksiT(e.target.closest('button'), async () => { const r = await api('blast.buat', d); toast(`Blast dimulai: ${r.total} kontak${r.pemicu ? '' : '. Pasang pemicu di tab Pengaturan agar terkirim otomatis.'}`, r.pemicu ? 'ok' : 'err', 6000); await muat(); });
    };
    $('#blL').onclick = async (e) => { const b = e.target.closest('[data-hb]'); if (!b) return; if (!(await konfirmasi('Hentikan blast', 'Pesan yang belum terkirim akan dibatalkan.', 'Hentikan', 'danger'))) return; await aksiT(b, async () => { await api('blast.henti', { id: b.dataset.hb }); await muat(); }, 'Blast dihentikan'); };
    await muat();
  }

  async function tabKontak() {
    const f = { q: '', segmen: '', status: '', optout: false };
    B().innerHTML = `<div class="row wrap" style="margin-bottom:12px"><input class="in" id="ktQ" placeholder="Cari nama / nomor / tag" style="max-width:240px">
      <select class="in" id="ktS" style="width:auto"><option value="">Semua segmen</option>${['Pegiat', 'Petugas', 'Pegiat & Petugas', 'Umum'].map((s) => `<option>${s}</option>`).join('')}</select>
      <select class="in" id="ktW" style="width:auto"><option value="">Semua status WA</option><option>Terdaftar</option><option>Tidak Terdaftar</option><option>Belum dicek</option></select>
      <label class="row small" style="gap:6px"><input type="checkbox" id="ktO"> Opt-out</label><span class="sp" style="flex:1"></span>
      <button class="btn sm sec" id="ktSy">${ic('refresh')} Sinkron dari peserta & petugas</button><button class="btn sm sec" id="ktC">${ic('checkc')} Cek nomor WA</button><button class="btn sm sec" id="ktX">${ic('dl')} Excel</button><button class="btn sm" id="ktA">${ic('plus')} Kontak</button></div>
      <div class="card pad0"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Nama</th><th>No. WA</th><th class="hide-m">Segmen</th><th class="hide-m">Tag</th><th>Status WA</th><th class="hide-m">Pesan</th></tr></thead><tbody id="ktT"><tr><td colspan="6"><div class="skel" style="height:60px"></div></td></tr></tbody></table></div></div><p class="muted small" id="ktN"></p>`;
    let data = [];
    const badgeWa = (k) => (String(k.OptOut).toUpperCase() === 'YA' ? '<span class="badge b-warn">Opt-out</span> ' : '') + (k.StatusWA === 'Terdaftar' ? '<span class="badge b-ok">Terdaftar</span>' : k.StatusWA === 'Tidak Terdaftar' ? '<span class="badge b-err">Tidak terdaftar</span>' : '<span class="badge">Belum dicek</span>');
    const muat = async () => {
      data = await api('crm.daftar', f);
      $('#ktT').innerHTML = data.slice(0, 500).map((k, i) => `<tr data-i="${i}" style="cursor:pointer"><td><b>${esc(k.Nama)}</b><div class="muted small truncate" style="max-width:260px">${esc(k.Info || '')}</div></td><td class="num" style="font-size:16px">${esc(k.NoWA)}</td><td class="small hide-m">${esc(k.Segmen)}</td><td class="small hide-m">${esc(k.Tag || '')}</td><td>${badgeWa(k)}</td><td class="small hide-m">${Number(k.JumlahPesan || 0)}</td></tr>`).join('') || `<tr><td colspan="6"><div class="empty">${ic('users')}<p>Belum ada kontak. Tekan <b>Sinkron dari peserta & petugas</b>.</p></div></td></tr>`;
      $('#ktN').textContent = data.length + ' kontak' + (data.length > 500 ? ' (500 pertama ditampilkan; persempit pencarian)' : '');
    };
    let tq; $('#ktQ').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { f.q = e.target.value.trim(); muat(); }, 300); };
    $('#ktS').onchange = (e) => { f.segmen = e.target.value; muat(); };
    $('#ktW').onchange = (e) => { f.status = e.target.value; muat(); };
    $('#ktO').onchange = (e) => { f.optout = e.target.checked; muat(); };
    $('#ktSy').onclick = (e) => aksiT(e.target.closest('button'), async () => { const r = await api('crm.sync', {}); toast(`${r.baru} kontak baru, ${r.diperbarui} diperbarui (total ${r.total})`, 'ok', 5000); await muat(); });
    $('#ktC').onclick = (e) => aksiT(e.target.closest('button'), async () => { const r = await api('crm.cekwa', {}, { timeout: 120000 }); toast(r.pesan, 'ok', 6000); await muat(); });
    $('#ktX').onclick = (e) => aksiT(e.target.closest('button'), () => unduhExcel('Kontak WhatsApp', [{ nama: 'Kontak', rows: [['Nama', 'No WA', 'Segmen', 'Tag', 'Status WA', 'Opt-out', 'Info', 'Catatan', 'Jumlah pesan', 'Terakhir dihubungi']].concat(data.map((k) => [k.Nama, k.NoWA, k.Segmen, k.Tag, k.StatusWA, k.OptOut, k.Info, k.Catatan, k.JumlahPesan, k.TerakhirDihubungi])) }]), 'Excel diunduh');
    const form = (k) => {
      k = k || {};
      const m = modal(k.KontakID ? 'Kontak · ' + k.Nama : 'Tambah kontak', `<div class="grid g2"><div><label class="f">Nama</label><input class="in" id="kN" value="${esc(k.Nama || '')}"></div><div><label class="f">No. WhatsApp</label><input class="in" id="kW" value="${esc(k.NoWA || '')}" inputmode="tel"></div>
        <div><label class="f">Segmen</label><select class="in" id="kS">${['Pegiat', 'Petugas', 'Pegiat & Petugas', 'Umum'].map((s) => `<option ${s === (k.Segmen || 'Umum') ? 'selected' : ''}>${s}</option>`).join('')}</select></div><div><label class="f">Email</label><input class="in" id="kE" value="${esc(k.Email || '')}"></div>
        <div style="grid-column:1/-1"><label class="f">Tag (pisahkan koma)</label><input class="in" id="kT" value="${esc(k.Tag || '')}" placeholder="pelatih, ortu, sponsor"></div>
        <div style="grid-column:1/-1"><label class="f">Catatan</label><textarea class="in" id="kC" rows="2">${esc(k.Catatan || '')}</textarea></div></div>
        <label class="row small" style="margin-top:10px;gap:8px"><input type="checkbox" id="kO" ${String(k.OptOut).toUpperCase() === 'YA' ? 'checked' : ''}> Opt-out (tidak mau menerima blast)</label>
        ${k.KontakID ? `<p class="muted small">${esc(k.Info || '')}${k.Sumber ? ' · sumber: ' + esc(k.Sumber) : ''}</p><h4 style="margin:14px 0 6px">Riwayat interaksi</h4><div class="row"><select class="in" id="iK" style="width:auto">${['WA', 'Telepon', 'Tatap muka', 'Email', 'Lainnya'].map((s) => `<option>${s}</option>`).join('')}</select><input class="in grow" id="iR" placeholder="Ringkasan (mis. konfirmasi jadwal)"><button class="btn sm sec" id="iB">Catat</button></div><div id="iL" class="small" style="margin-top:8px"></div>` : ''}`,
      [k.KontakID ? { label: `${ic('trash')} Hapus`, cls: 'sec', onClick: async () => { if (!(await konfirmasi('Hapus kontak', 'Kontak dan riwayatnya dihapus. Sinkron berikutnya bisa menambahkannya lagi bila nomor masih ada di data peserta/petugas.', 'Hapus', 'danger'))) return false; await api('crm.hapus', { ids: [k.KontakID] }); await muat(); } } : null,
        { label: 'Simpan', onClick: async (el) => { await api('crm.simpan', { KontakID: k.KontakID, Nama: $('#kN', el).value, NoWA: $('#kW', el).value, Segmen: $('#kS', el).value, Email: $('#kE', el).value, Tag: $('#kT', el).value, Catatan: $('#kC', el).value, OptOut: $('#kO', el).checked }); toast('Kontak disimpan', 'ok'); await muat(); } }].filter(Boolean), { wide: true });
      if (!k.KontakID) return;
      const riwayat = async () => { const l = await api('crm.interaksi', { KontakID: k.KontakID }); const el = $('#iL', m.el); if (el) el.innerHTML = l.map((x) => `<div style="padding:6px 0;border-top:1px solid var(--line)"><b>${esc(x.Kanal)}</b> · ${esc(x.Arah)} · <span class="muted">${tglJam(x.Tanggal)} · ${esc(x.Oleh)}</span><div>${esc(x.Ringkasan)}</div></div>`).join('') || '<span class="muted">Belum ada.</span>'; };
      riwayat();
      $('#iB', m.el).onclick = (e) => aksiT(e.target, async () => { await api('crm.catat', { KontakID: k.KontakID, Kanal: $('#iK', m.el).value, Ringkasan: $('#iR', m.el).value }); $('#iR', m.el).value = ''; await riwayat(); });
    };
    $('#ktA').onclick = () => form(null);
    $('#ktT').onclick = (e) => { const tr = e.target.closest('[data-i]'); if (tr) form(data[Number(tr.dataset.i)]); };
    await muat();
  }
  await tampil();
}, { peran: ['admin'] });

// ============================================================
// PENGATURAN — Penyedia AI + Migrasi database (disisipkan ke halaman Pengaturan)
// ============================================================
(() => {
  const r = ROUTES.find((x) => x.re.test('/admin/pengaturan'));
  if (!r) return;
  const asli = r.fn;
  r.fn = async (p, app) => {
    const v = await asli(p, app);
    const mb = $('#mb'); if (!mb) return v;
    mb.insertAdjacentHTML('beforeend', `<div class="card" style="margin-top:16px"><div class="card-h"><div><h3>${ic('cam')} Penyedia AI · baca foto lembar skor</h3><p>Kunci API disimpan di Script Properties. Penyedia teratas dicoba lebih dulu; bila kuota habis, otomatis pindah ke berikutnya.</p></div></div><div id="aiP"><div class="skel" style="height:160px"></div></div></div>
      <div class="card" style="margin-top:16px"><div class="card-h"><div><h3>${ic('upload')} Migrasi data dari spreadsheet lama / arsip</h3><p>Spreadsheet sumber hanya dibaca. Aman diulang: data yang sama tidak digandakan.</p></div></div>
        <label class="f">URL atau ID spreadsheet sumber</label><input class="in" id="mgU" placeholder="https://docs.google.com/spreadsheets/d/…/edit">
        <div class="mg-tb" id="mgC"></div>
        <div class="row" style="margin-top:10px"><button class="btn sec" id="mgP">${ic('search')} Pindai dulu</button><button class="btn" id="mgJ" disabled>Jalankan migrasi</button></div><div id="mgH" style="margin-top:12px"></div></div>`);
    const TB = [['Arena', 'Arena / lapangan'], ['Nomor_Lomba', 'Nomor lomba'], ['Format_Babak', 'Format babak'], ['Stand_Bantalan', 'Stand bantalan'], ['Pengaturan', 'Pengaturan (hanya yang kosong)'], ['Petugas', 'Petugas + PIN lama'], ['Tugas_Petugas', 'Penugasan petugas'], ['Peserta', 'Peserta'], ['CRM_Kontak', 'Kontak WhatsApp']];
    $('#mgC').innerHTML = TB.map(([k, l]) => `<label class="row small" style="gap:6px"><input type="checkbox" data-mg="${k}" ${k === 'Peserta' ? '' : 'checked'}> ${esc(l)}</label>`).join('');
    const pilih = () => $$('[data-mg]').filter((x) => x.checked).map((x) => x.dataset.mg);
    const tabelHasil = (r, jalan) => `<p class="small" style="margin:0 0 6px">${jalan ? ic('check') + ' Migrasi selesai dari' : 'Hasil pindai'} <b>${esc(r.nama || 'spreadsheet sumber')}</b>${jalan ? '' : ' (belum ada yang ditulis)'}:</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Tabel</th><th>Di sumber</th><th>Tambah</th><th>Ubah</th><th>Lewati</th><th class="hide-m">Catatan</th></tr></thead><tbody>
      ${r.tabel.map((t) => `<tr><td>${esc(t.tabel)}</td><td>${t.ada ? t.sumber : '<span class="muted">tidak ada</span>'}</td><td><b>${t.tambah}</b></td><td><b>${t.ubah}</b></td><td>${t.lewati}</td><td class="small muted hide-m">${esc(t.pesan || (t.kolom_hilang.length ? 'kolom tidak ada: ' + t.kolom_hilang.join(', ') : ''))}</td></tr>`).join('')}</tbody></table></div>`;
    $('#mgP').onclick = (e) => aksiT(e.target.closest('button'), async () => {
      const r = await api('migrasi.pindai', { sumber: $('#mgU').value.trim(), tabel: pilih() }, { timeout: 180000 });
      $('#mgH').innerHTML = tabelHasil(r, false);
      $('#mgJ').disabled = !r.tabel.some((t) => t.tambah || t.ubah);
    });
    $('#mgJ').onclick = async (e) => {
      if (!(await konfirmasi('Jalankan migrasi', 'Data dari spreadsheet sumber akan ditambahkan / diperbarui sesuai hasil pindai. Spreadsheet sumber tidak diubah.', 'Jalankan'))) return;
      await aksiT(e.target, async () => { const r = await apiTulisBoot('migrasi.jalankan', { sumber: $('#mgU').value.trim(), tabel: pilih() }, { timeout: 300000 }); $('#mgH').innerHTML = tabelHasil(r, true); $('#mgJ').disabled = true; Object.keys(MEM).forEach((k) => { if (k !== 'boot') delete MEM[k]; }); }, 'Migrasi selesai');
    };
    if (window.AiSetup) {
      AiSetup.pasang($('#aiP'), {
        api: (aksiNama, data) => api(aksiNama, data, { timeout: 90000 }).catch((err) => ({ success: false, data: null, message: err.message })),
        toast: (pesan, jenis) => toast(pesan, jenis === 'ok' ? 'ok' : 'err', 4000),
        konfirmasi: (html, op) => konfirmasi('Konfirmasi', html, (op && op.ok) || 'Ya, lanjutkan', op && op.bahaya ? 'danger' : ''),
        ikon: (n) => ({ naik: ic('chev', 'ai-up'), turun: ic('chev', 'ai-down'), uji: ic('send'), ubah: ic('edit'), hapus: ic('trash'), tambah: ic('plus'), muat: ic('refresh'), tautan: ic('eye'), info: ic('alert') })[n]
      });
    } else $('#aiP').innerHTML = '<p class="small" style="color:var(--danger)">Komponen ai-setup.js belum termuat.</p>';
    return v;
  };
})();
