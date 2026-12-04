/* ============================================================
   FORMASPROV — dokumen.js (Tahap 2 · Paket A)
   Juara & medali, podium publik, Berita Acara, Dokumen siap
   cetak (score sheet ber-QR, kartu QR, daftar hadir, petugas)
   dan ekspor Excel. Semua PDF dibuat di browser (Cetak → Simpan
   sebagai PDF) agar tidak membebani kuota GAS.
   ============================================================ */
'use strict';

// Menu baru disisipkan sebelum Audit Log
MENU.splice(MENU.findIndex((m) => m[0] === 'audit'), 0,
  ['juara', 'Juara & Medali', 'medal', ['admin', 'dos', 'judge']],
  ['ba', 'Berita Acara', 'file', ['admin', 'dos', 'judge']],
  ['dokumen', 'Dokumen & Ekspor', 'print', ['admin', 'dos', 'judge']]);

PREFETCH['/admin/juara'] = () => { if (bolehPanel()) prefetchSWR('juara', () => apiB('juara.daftar', {}), 15000); };
PREFETCH['/admin/ba'] = () => { if (bolehPanel()) prefetchSWR('ba', () => apiB('ba.daftar', {}), 10000); };
PREFETCH['/podium'] = () => prefetchSWR('juara', () => apiB('juara.daftar', {}), 15000);

const WARNA_POS = { A: '#1E88E5', B: '#E53935', C: '#43A047', D: '#8E24AA' };
const KEYPAD_FE = { 'Fespati Ring 6': '6 5 4 3 2 1 M', 'Fespati Ring 5': '5 4 3 2 1 M', 'Bandulan': '2 1 M', 'Cakram Zhamby': 'HIT · MISS' };
const MEDALI = { 1: ['Emas', '#D4A017'], 2: ['Perak', '#9AA4B2'], 3: ['Perunggu', '#B8733D'] };
const namaEvent = () => (APP.boot.event && APP.boot.event.nama_event) || APP.boot.pengaturan.NAMA_EVENT || 'FORMASPROV';
const tglID = (s) => { if (!s) return ''; const d = new Date(s); return isNaN(d) ? String(s) : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); };
const rentang = (n) => Array.from({ length: Math.max(0, Number(n) || 0) }, (_, i) => i);
const kopEvent = () => { const ev = APP.boot.event || {}; return [namaEvent(), ev.lokasi, ev.tanggal_mulai ? tglID(ev.tanggal_mulai) + (ev.tanggal_selesai && ev.tanggal_selesai !== ev.tanggal_mulai ? ' – ' + tglID(ev.tanggal_selesai) : '') : ''].filter(Boolean); };

// ============================================================
// Pustaka (dimuat saat dibutuhkan)
// ============================================================
async function siapQR() { if (!window.QRCode) await muatScript('https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js'); }
async function siapXLSX() { if (!window.XLSX) await muatScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'); }
function isiQR(root) {
  if (!window.QRCode) return;
  $$('[data-qr]', root).forEach((el) => {
    if (el.dataset.qrOk) return; el.dataset.qrOk = '1';
    const s = Number(el.dataset.qs) || 96;
    new QRCode(el, { text: el.dataset.qr, width: s, height: s, correctLevel: QRCode.CorrectLevel.M });
  });
}

/** Unduh workbook. sheets = [{nama, rows:[[...]], lebar?:[...]}] */
async function unduhExcel(namaFile, sheets) {
  await siapXLSX();
  const wb = XLSX.utils.book_new();
  sheets.forEach((s) => {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    ws['!cols'] = (s.lebar || s.rows[0] || []).map((w, i) => ({ wch: typeof w === 'number' ? w : Math.min(40, Math.max(6, ...s.rows.slice(0, 200).map((r) => String(r[i] == null ? '' : r[i]).length + 1))) }));
    XLSX.utils.book_append_sheet(wb, ws, String(s.nama).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet');
  });
  XLSX.writeFile(wb, namaFile.replace(/[\\/:*?"<>|]/g, '-') + '.xlsx');
}

// ============================================================
// Tampilan cetak (pratinjau A4 → Cetak / Simpan sebagai PDF)
// ============================================================
function cetakDok(judul, html, opt) {
  opt = opt || {};
  tutupCetak();
  const w = document.createElement('div'); w.id = 'cetak';
  w.innerHTML = `<div class="cetak-bar"><b class="truncate">${esc(judul)}</b><span class="sp"></span>${opt.aksi || ''}
    <button class="btn sm" id="ckP">${ic('print')} Cetak / Simpan PDF</button><button class="btn sm sec" id="ckX">${ic('x')} Tutup</button></div>
    <div class="cetak-isi ${opt.landscape ? 'ls' : ''}">${html}</div>`;
  document.body.appendChild(w); document.body.classList.add('mode-cetak');
  let st = $('#cetakPage'); if (!st) { st = document.createElement('style'); st.id = 'cetakPage'; document.head.appendChild(st); }
  st.textContent = `@page{size:A4 ${opt.landscape ? 'landscape' : 'portrait'};margin:${opt.margin || '10mm'}}`;
  $('#ckX', w).onclick = tutupCetak;
  $('#ckP', w).onclick = () => { const t0 = document.title; document.title = judul; window.print(); setTimeout(() => { document.title = t0; }, 1500); };
  isiQR(w);
  return w;
}
function tutupCetak() { const w = $('#cetak'); if (w) w.remove(); document.body.classList.remove('mode-cetak'); }
window.addEventListener('hashchange', tutupCetak);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#cetak') && !$('.modal-bg')) tutupCetak(); });

const kopHtml = (judul, sub) => `<div class="dk-kop"><div class="dk-ev">${kopEvent().map(esc).join(' · ')}</div><h1>${esc(judul)}</h1>${sub ? `<div class="dk-sub">${esc(sub)}</div>` : ''}</div>`;

// ============================================================
// JUARA & MEDALI (admin)
// ============================================================
function podiumHtml(n, besar) {
  const by = {}; n.juara.forEach((j) => { (by[j.peringkat] = by[j.peringkat] || []).push(j); });
  const kol = (r) => {
    const js = by[r] || [];
    return `<div class="pod-k p${r}"><div class="pod-nm">${js.length ? js.map((j) => `<b class="truncate">${esc(j.nama)}</b><span class="truncate">${esc(j.kontingen)}</span>`).join('') : '<span class="muted">—</span>'}</div>
      <div class="pod-b"><span class="pod-r">${r}</span><small>${MEDALI[r][0]}</small></div></div>`;
  };
  return `<div class="pod ${besar ? 'besar' : ''}">${kol(2)}${kol(1)}${kol(3)}</div>`;
}
function medaliTabel(m) {
  if (!m.length) return '<p class="muted" style="padding:16px">Belum ada juara yang ditetapkan.</p>';
  const maks = Math.max(...m.map((x) => x.total), 1);
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>Kontingen</th><th class="num">🥇</th><th class="num">🥈</th><th class="num">🥉</th><th class="num">Total</th><th style="width:34%"></th></tr></thead><tbody>
    ${m.map((x) => `<tr><td class="num">${x.peringkat}</td><td><b>${esc(x.kontingen)}</b></td><td class="num">${x.emas}</td><td class="num">${x.perak}</td><td class="num">${x.perunggu}</td><td class="num"><b>${x.total}</b></td>
      <td><div class="mbar" title="${x.emas} emas, ${x.perak} perak, ${x.perunggu} perunggu"><i style="width:${x.emas / maks * 100}%;background:${MEDALI[1][1]}"></i><i style="width:${x.perak / maks * 100}%;background:${MEDALI[2][1]}"></i><i style="width:${x.perunggu / maks * 100}%;background:${MEDALI[3][1]}"></i></div></td></tr>`).join('')}</tbody></table></div>`;
}
function excelJuara(d) {
  const j = [['Kode', 'Nomor Lomba', 'Kategori', 'Peringkat', 'Medali', 'Nama', 'Kontingen', 'Klub', 'Skor Akhir']];
  d.nomor.forEach((n) => n.juara.forEach((x) => j.push([n.kode, n.nama, n.kategori, x.peringkat, (MEDALI[x.peringkat] || [''])[0], x.nama, x.kontingen, x.klub, x.total])));
  const m = [['Peringkat', 'Kontingen', 'Emas', 'Perak', 'Perunggu', 'Total']].concat(d.medali.map((x) => [x.peringkat, x.kontingen, x.emas, x.perak, x.perunggu, x.total]));
  return unduhExcel('Juara & Medali - ' + namaEvent(), [{ nama: 'Juara', rows: j }, { nama: 'Rekap Medali', rows: m }]);
}
function cetakJuara(d) {
  const sah = d.nomor.filter((n) => n.sah);
  const daftar = `<section class="lembar">${kopHtml('DAFTAR JUARA', 'Disahkan ' + new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }))}
    ${sah.length ? sah.map((n) => `<h3 class="dk-h3">${esc(n.kode)} — ${esc(n.nama)}</h3><table class="dk-t"><thead><tr><th style="width:16%">Peringkat</th><th>Nama</th><th>Kontingen</th><th>Klub</th><th class="r">Skor</th></tr></thead><tbody>
      ${n.juara.map((x) => `<tr><td>${x.peringkat} · ${(MEDALI[x.peringkat] || [''])[0]}</td><td><b>${esc(x.nama)}</b></td><td>${esc(x.kontingen)}</td><td>${esc(x.klub)}</td><td class="r">${esc(x.total)}</td></tr>`).join('')}</tbody></table>`).join('') : '<p>Belum ada juara yang ditetapkan.</p>'}
    <div class="dk-ttd"><div>Ketua Panitia<span></span></div><div>Director of Shooting<span></span></div></div></section>`;
  const rekap = `<section class="lembar">${kopHtml('REKAP PEROLEHAN MEDALI')}
    <table class="dk-t"><thead><tr><th>#</th><th>Kontingen</th><th class="r">Emas</th><th class="r">Perak</th><th class="r">Perunggu</th><th class="r">Total</th></tr></thead><tbody>
    ${d.medali.map((x) => `<tr><td>${x.peringkat}</td><td><b>${esc(x.kontingen)}</b></td><td class="r">${x.emas}</td><td class="r">${x.perak}</td><td class="r">${x.perunggu}</td><td class="r"><b>${x.total}</b></td></tr>`).join('')}</tbody></table></section>`;
  cetakDok('Daftar Juara - ' + namaEvent(), daftar + rekap);
}

route('/admin/juara', async (p, app) => {
  const mb = adminShell(app, 'juara', 'Juara & Medali');
  let data = null, tab = qparam('tab') || 'podium';
  mb.innerHTML = `<div class="row between wrap" style="margin-bottom:14px"><div class="row wrap" style="gap:10px"><div class="seg" id="tb"><button data-t="podium">Podium per nomor</button><button data-t="medali">Rekap medali</button></div><span class="muted small" id="inf"></span></div>
    <div class="row wrap" style="gap:8px"><a class="btn sm sec" href="#/podium" target="_blank">${ic('tv')} Podium publik</a><button class="btn sm sec" id="jX">${ic('dl')} Excel</button><button class="btn sm" id="jP">${ic('print')} Cetak PDF</button></div></div><div id="jb"><div class="skel" style="height:260px"></div></div>`;
  const render = () => {
    if (!data) return;
    $$('#tb button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    const sah = data.nomor.filter((n) => n.sah).length;
    $('#inf').textContent = sah + ' dari ' + data.nomor.length + ' nomor sudah ada juaranya';
    $('#jb').innerHTML = tab === 'medali' ? `<div class="card pad0">${medaliTabel(data.medali)}</div>`
      : `<div class="grid g3">${data.nomor.map((n) => `<div class="card"><div class="card-h"><div><h3>${esc(n.kode)}</h3><p class="truncate">${esc(n.nama)}</p></div>${n.sah ? '<span class="badge b-ok">Sah</span>' : '<span class="badge">Belum</span>'}</div>
        ${n.sah ? podiumHtml(n) : '<p class="muted small" style="margin:0">Juara ditetapkan otomatis saat babak terakhir (final & perunggu, atau peringkat akhir untuk JP/U9) dikunci.</p>'}</div>`).join('')}</div>`;
  };
  $('#tb').onclick = (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; render(); } };
  $('#jX').onclick = (e) => aksi(e.target.closest('button'), () => excelJuara(data));
  $('#jP').onclick = () => data && cetakJuara(data);
  await swr('juara', () => api('juara.daftar'), (d) => { data = d; render(); }, { ttl: 15000 });
}, { peran: PERAN_PANEL });

// ============================================================
// PODIUM PUBLIK + LAYAR BESAR
// ============================================================
route('/podium', async (p, app) => {
  pubShell(app, 'podium', `<main class="pub-main"><div class="row between wrap" style="margin-bottom:16px"><div><h2>Juara & Medali</h2><p class="muted" style="margin:4px 0 0">Diperbarui otomatis.</p></div>
    <div class="row"><div class="seg" id="tb"><button data-t="podium" class="on">Podium</button><button data-t="medali">Medali</button></div><a class="btn sm hide-m" href="#/layar-juara">${ic('tv')} Layar besar</a></div></div><div id="jb"><div class="skel" style="height:300px"></div></div></main>`);
  let data = null, tab = 'podium';
  const render = () => {
    if (!data || !$('#jb')) return;
    $$('#tb button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    const sah = data.nomor.filter((n) => n.sah);
    $('#jb').innerHTML = tab === 'medali' ? `<div class="card pad0">${medaliTabel(data.medali)}</div>`
      : sah.length ? `<div class="grid g3">${sah.map((n) => `<div class="card"><div class="card-h"><div><h3>${esc(n.nama)}</h3><p>${esc(n.kode)}</p></div></div>${podiumHtml(n)}</div>`).join('')}</div>`
        : '<div class="card"><p class="muted" style="margin:0">Belum ada juara yang disahkan. Pantau terus!</p></div>';
  };
  $('#tb').onclick = (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; render(); } };
  const muat = async () => { try { data = await apiGet('juara.daftar'); render(); } catch (e) { } };
  await muat();
  APP.timers.push(setInterval(muat, 30000));
});

route('/layar-juara', async (p, app) => {
  app.innerHTML = `<div class="big" id="big"><div class="bh"><div class="row" style="gap:14px"><span class="logo" style="width:52px;height:52px">${ic('medal')}</span><div><div class="bt" id="bt">Juara</div><div class="bsub" id="bs">${esc(namaEvent())}</div></div></div></div><div id="bb"></div></div>`;
  let data = null, idx = 0;
  const putar = async () => {
    try { data = await apiGet('juara.daftar'); } catch (e) { if (!data) return; }
    const sah = data.nomor.filter((n) => n.sah);
    const slide = sah.length ? idx % (sah.length + 1) : 0; idx++;
    if (!sah.length || slide === sah.length) {
      $('#bt').textContent = 'Rekap Perolehan Medali';
      $('#bb').innerHTML = `<div class="big-medali">${medaliTabel(data.medali.slice(0, 12))}</div>`;
    } else {
      const n = sah[slide];
      $('#bt').textContent = n.nama; $('#bs').textContent = n.kode + ' · ' + namaEvent();
      $('#bb').innerHTML = podiumHtml(n, true);
    }
  };
  await putar();
  APP.timers.push(setInterval(putar, Number(APP.boot.pengaturan.ROTASI_LAYAR_DETIK || 20) * 1000));
  try { document.addEventListener('dblclick', () => document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(), { once: true }); } catch (e) { }
});

// ============================================================
// BERITA ACARA
// ============================================================
const JENIS_BA = ['hasil babak', 'protes', 'perubahan peserta', 'insiden'];
const bolehTtd = () => APP.user && ['admin', 'dos'].includes(APP.user.peran);

function htmlBA(b) {
  const n = APP.boot.nomor.find((x) => x.kode === b.kode_nomor) || {};
  const f = FORMATS(b.kode_nomor).find((x) => x.babak === b.babak) || {};
  return `<section class="lembar">${kopHtml('BERITA ACARA')}
    <table class="dk-m"><tr><td>Nomor</td><td>: ${esc(b.id)}</td></tr><tr><td>Jenis</td><td>: ${esc(b.jenis)}</td></tr>
    ${b.kode_nomor ? `<tr><td>Nomor lomba</td><td>: ${esc(b.kode_nomor)}${n.nama ? ' — ' + esc(n.nama) : ''}</td></tr>` : ''}${b.babak ? `<tr><td>Babak</td><td>: ${esc(f.nama_babak || b.babak)}</td></tr>` : ''}
    <tr><td>Waktu</td><td>: ${esc(fmtTgl(b.waktu))}</td></tr><tr><td>Status</td><td>: ${b.status === 'final' ? 'FINAL' : 'DRAFT'}</td></tr></table>
    <div class="dk-isi">${esc(b.isi)}</div>
    <div class="dk-ttd"><div>Saksi<span>${esc(b.saksi || '')}</span></div><div>Director of Shooting (DOS)<span>${esc(b.ttd_dos || '')}</span></div></div></section>`;
}

route('/admin/ba', async (p, app) => {
  const mb = adminShell(app, 'ba', 'Berita Acara', bolehTtd() ? `<button class="btn sm" id="bN">${ic('plus')} Buat berita acara</button>` : '');
  let data = [], f = { jenis: '', status: '', kode: '' };
  mb.innerHTML = `<div class="card pad0"><div class="row wrap" style="padding:14px 16px;gap:10px">
      <select class="in" id="fJ" style="width:190px"><option value="">Semua jenis</option>${JENIS_BA.map((j) => `<option>${j}</option>`).join('')}</select>
      <select class="in" id="fS" style="width:150px"><option value="">Semua status</option><option value="draft">Draft</option><option value="final">Final</option></select>
      <div style="min-width:220px">${pilihNomor('fK', '', { semua: true })}</div><span class="muted small" id="cnt"></span>
      <span class="sp" style="flex:1"></span><button class="btn sm sec" id="bP">${ic('print')} Cetak yang tampil</button></div>
    <div id="lst"><div class="skel" style="height:200px;margin:16px"></div></div></div>`;
  const tampil = () => data.filter((b) => (!f.jenis || b.jenis === f.jenis) && (!f.status || b.status === f.status) && (!f.kode || b.kode_nomor === f.kode));
  const render = () => {
    const rows = tampil();
    $('#cnt').textContent = rows.length + ' berita acara';
    $('#lst').innerHTML = rows.length ? rows.map((b) => `<div class="ba-row" data-id="${esc(b.id)}"><div class="row wrap" style="gap:8px"><span class="badge ${b.jenis === 'protes' ? 'b-err' : b.jenis === 'insiden' ? 'b-or' : b.jenis === 'hasil babak' ? 'b-info' : ''}">${esc(b.jenis)}</span>
        ${b.kode_nomor ? `<b>${esc(b.kode_nomor)}</b>` : ''}${b.babak ? `<span class="muted small">${esc(b.babak)}</span>` : ''}<span class="sp" style="flex:1"></span>
        ${b.status === 'final' ? `<span class="badge b-ok">${ic('check')} Final</span>` : '<span class="badge">Draft</span>'}<span class="muted small">${esc(fmtTgl(b.waktu))}</span></div>
        <div class="ba-isi">${esc(String(b.isi).slice(0, 240))}${String(b.isi).length > 240 ? '…' : ''}</div></div>`).join('')
      : '<p class="muted" style="padding:16px;margin:0">Belum ada berita acara. Draft dibuat otomatis saat babak dikunci, ada perubahan peserta, atau kejadian dilaporkan.</p>';
  };
  const load = (force) => swr('ba', () => api('ba.daftar'), (d) => { data = d; render(); }, { ttl: 10000, force });
  $('#fJ').onchange = (e) => { f.jenis = e.target.value; render(); };
  $('#fS').onchange = (e) => { f.status = e.target.value; render(); };
  $('#fK').onchange = (e) => { f.kode = e.target.value; render(); };
  $('#bP').onclick = () => { const r = tampil(); if (!r.length) return toast('Tidak ada berita acara untuk dicetak'); cetakDok('Berita Acara - ' + namaEvent(), r.map(htmlBA).join('')); };

  const buka = (b) => {
    const final = b.status === 'final', bisa = bolehTtd() && !final;
    const m = modal('Berita acara · ' + b.jenis, `<div class="row wrap small muted" style="gap:12px;margin-bottom:10px"><span>${esc(b.id)}</span>${b.kode_nomor ? `<span>${esc(b.kode_nomor)} ${esc(b.nama_nomor || '')}</span>` : ''}${b.babak ? `<span>Babak ${esc(b.babak)}</span>` : ''}<span>Dibuat ${esc(b.nama_pembuat || '')} · ${esc(fmtTgl(b.waktu))}</span></div>
      <label class="f">Isi</label><textarea class="in" id="bI" rows="12" ${bisa ? '' : 'readonly'} style="font-family:inherit">${esc(b.isi)}</textarea>
      <div class="grid g2" style="margin-top:10px"><div><label class="f">Saksi (nama & jabatan)</label><input class="in" id="bS" value="${esc(b.saksi || '')}" ${bisa ? '' : 'readonly'}></div>
      <div><label class="f">Tanda tangan DOS</label><input class="in" value="${esc(b.ttd_dos || 'Belum ditandatangani')}" readonly></div></div>
      ${final && b.url_pdf ? `<p class="small" style="margin:10px 0 0">${ic('file')} PDF di Drive: <a href="${esc(b.url_pdf)}" target="_blank" rel="noopener">buka berkas</a></p>` : ''}
      ${bisa ? '<p class="muted small" style="margin:10px 0 0">Tanda tangani menjadikan berita acara FINAL (tidak bisa disunting lagi) dan menyimpan PDF-nya ke folder Drive 04_Berita_Acara.</p>' : ''}`,
    [{ label: `${ic('print')} Cetak`, cls: 'sec', onClick: (el) => { const x = Object.assign({}, b, bisa ? { isi: $('#bI', el).value, saksi: $('#bS', el).value } : {}); cetakDok('Berita Acara ' + b.id, htmlBA(x)); } },
      ...(isAdmin() && final ? [{ label: 'Buka kembali', cls: 'sec', onClick: async () => { await api('ba.simpan', { id: b.id, buka: true }); toast('Berita acara dibuka kembali', 'ok'); load(true); } }] : []),
      ...(bolehTtd() && final ? [{ label: 'Buat ulang PDF', cls: 'sec', onClick: async () => { await api('ba.pdf', { id: b.id }); toast('PDF dibuat ulang', 'ok'); load(true); } }] : []),
      ...(bisa ? [{ label: 'Simpan draft', cls: 'sec', onClick: async (el) => { await api('ba.simpan', { id: b.id, isi: $('#bI', el).value, saksi: $('#bS', el).value }); toast('Draft disimpan', 'ok'); load(true); } },
        { label: `${ic('check')} Tanda tangani & final`, onClick: async (el) => {
          if (!$('#bS', el).value.trim() && !(await konfirmasi('Tanpa saksi?', 'Kolom saksi masih kosong. Tetap tanda tangani?', 'Ya, tanda tangani'))) return false;
          const r = await api('ba.ttd', { id: b.id, isi: $('#bI', el).value, saksi: $('#bS', el).value });
          toast(r.url_pdf ? 'Berita acara final, PDF tersimpan di Drive' : 'Berita acara final (PDF gagal dibuat, coba "Buat ulang PDF")', r.url_pdf ? 'ok' : 'err', 5000); load(true);
        } }] : [])], { wide: true, noFocus: !bisa });
    return m;
  };
  $('#lst').onclick = (e) => { const r = e.target.closest('[data-id]'); if (r) { const b = data.find((x) => x.id === r.dataset.id); if (b) buka(b); } };
  const bn = $('#bN');
  if (bn) bn.onclick = () => {
    const m = modal('Buat berita acara', `<div class="grid g2"><div><label class="f">Jenis</label><select class="in" id="nJ">${JENIS_BA.map((j) => `<option>${j}</option>`).join('')}</select></div>
      <div><label class="f">Nomor lomba</label>${pilihNomor('nK', '', { semua: true })}</div><div><label class="f">Babak</label><select class="in" id="nB"><option value="">(tidak ada)</option></select></div>
      <div><label class="f">Saksi</label><input class="in" id="nS"></div></div>
      <label class="f" style="margin-top:10px">Isi</label><textarea class="in" id="nI" rows="8" placeholder="Jenis hasil babak: isi otomatis dari peringkat/hasil match; tulisan di sini ditambahkan di bawahnya."></textarea>`,
    [{ label: 'Batal', cls: 'sec' }, { label: 'Buat draft', onClick: async (el) => {
      const r = await api('ba.buat', { jenis: $('#nJ', el).value, kode: $('#nK', el).value, babak: $('#nB', el).value, isi: $('#nI', el).value, saksi: $('#nS', el).value });
      toast('Draft berita acara dibuat', 'ok'); await load(true); const b = data.find((x) => x.id === r.id); if (b) buka(b);
    } }], { wide: true });
    const nk = $('#nK', m.el), nb = $('#nB', m.el);
    nk.onchange = () => { nb.innerHTML = '<option value="">(tidak ada)</option>' + FORMATS(nk.value).map((x) => `<option value="${esc(x.babak)}">${esc(x.nama_babak)} (${STATUS(nk.value, x.babak)})</option>`).join(''); };
  };
  await load();
}, { peran: PERAN_PANEL });

// ============================================================
// DOKUMEN & EKSPOR
// ============================================================
function htmlScoreSheet(d, kode, babak, terisi) {
  const f = d.format, n = d.nomor, jp = Number(f.jml_panah), js = Number(f.jml_seri);
  const per = {}; d.rows.forEach((r) => { (per[r.no_stand] = per[r.no_stand] || []).push(r); });
  const nilai = KEYPAD_FE[n.target_face] || rentang(n.poin_maks).map((i) => Number(n.poin_maks) - i).join(' ') + ' M';
  const angka = (v) => v == null || v === '' ? '' : String(v).toUpperCase();
  return Object.keys(per).map(Number).sort((a, b) => a - b).map((no) => {
    const rs = per[no], gel = rs[0].gelombang, kodeQR = `FPSS|${kode}|${babak}|${no}|${rs.map((r) => r.posisi).join(',')}`;
    return `<section class="lembar ss"><div class="ss-h"><div style="min-width:0"><div class="dk-ev">${kopEvent().map(esc).join(' · ')}</div>
        <h1>SCORE SHEET · STAND ${no}</h1><div class="ss-n">${esc(kode)} — ${esc(n.nama)} · <b>${esc(f.nama_babak)}</b>${gel ? ' · Gelombang ' + esc(gel) : ''}</div>
        <div class="ss-k">Jarak ${esc(n.jarak || '-')} · ${esc(n.target_face || '')} · ${js} seri × ${jp} panah · Nilai yang sah: <b>${esc(nilai)}</b></div></div>
        <div class="ss-qr" data-qr="${esc(kodeQR)}" data-qs="96"></div></div>
      ${rs.map((r) => {
        let ak = 0;
        return `<div class="ss-p"><div class="ss-ph"><span class="pos" style="background:${WARNA_POS[r.posisi] || '#555'}">${esc(r.posisi)}</span><b class="truncate">${esc(r.nama || '(kosong)')}</b><span class="truncate">${esc(r.kontingen || '')}</span>${r.status && r.status !== 'aktif' ? `<em>${esc(r.status)}</em>` : ''}</div>
        <table class="ss-t"><thead><tr><th class="sr">Seri</th>${rentang(jp).map((i) => `<th>${i + 1}</th>`).join('')}<th class="tt">Total</th><th class="tt">Akum.</th><th class="pf">Paraf</th></tr></thead><tbody>
        ${rentang(js).map((i) => {
          const s = terisi && r.seri ? r.seri[i] : null;
          if (s) ak += Number(s.total) || 0;
          return `<tr><td class="sr">${i + 1}</td>${rentang(jp).map((k) => `<td>${s ? esc(angka(s.panah[k])) : ''}</td>`).join('')}<td class="tt">${s ? esc(s.total) : ''}</td><td class="tt">${s ? ak : ''}</td><td class="pf"></td></tr>`;
        }).join('')}</tbody></table></div>`;
      }).join('')}
      <div class="dk-ttd tiga"><div>Scorer<span></span></div><div>Line Judge<span></span></div><div>Judge<span></span></div></div>
      <div class="dk-foot">Kode lembar ${esc(kodeQR)} · ${terisi ? 'berisi skor tercatat' : 'lembar kosong'} · dicetak ${esc(new Date().toLocaleString('id-ID'))}</div></section>`;
  }).join('');
}

function htmlKartu(list) {
  const kartu = list.map((x) => `<div class="kq" data-kq="${esc(x.id_peserta)}"><div class="kq-h">${esc(namaEvent())}</div><div class="kq-b"><div style="min-width:0">
      <div class="kq-no">No. ${esc(x.no_urut || '-')}</div><div class="kq-nm">${esc(x.nama)}</div><div class="kq-km"><span>${esc(x.kode_nomor)}</span></div>
      <div class="kq-kt">${esc(x.kontingen || '')}${x.klub ? ' · ' + esc(x.klub) : ''}</div></div><div class="kq-qr" data-qr="FP:${esc(x.token_qr)}" data-qs="104"></div></div>
      <div class="kq-f">Tunjukkan QR ini saat registrasi ulang<button class="btn sm sec kq-dl" data-dl="${esc(x.id_peserta)}">${ic('dl')} PNG</button></div></div>`);
  const hal = []; for (let i = 0; i < kartu.length; i += 8) hal.push(`<section class="lembar"><div class="kq-grid">${kartu.slice(i, i + 8).join('')}</div></section>`);
  return hal.join('');
}

/** Gambar kartu ke PNG (untuk dikirim lewat WA). */
function unduhKartuPng(el, x) {
  const c = document.createElement('canvas'); c.width = 1000; c.height = 640;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1000, 640);
  g.fillStyle = '#0B1F3A'; g.fillRect(0, 0, 1000, 92);
  g.fillStyle = '#fff'; g.font = 'bold 34px Arial'; g.fillText(namaEvent().slice(0, 48), 36, 60);
  g.fillStyle = '#F57C00'; g.font = 'bold 30px Arial'; g.fillText('No. ' + (x.no_urut || '-'), 36, 160);
  g.fillStyle = '#111'; g.font = 'bold 54px Arial';
  const kata = String(x.nama).split(' '); let baris = '', y = 236;
  kata.forEach((k) => { if (g.measureText(baris + k).width > 560 && baris) { g.fillText(baris.trim(), 36, y); y += 62; baris = ''; } baris += k + ' '; });
  g.fillText(baris.trim(), 36, y);
  g.fillStyle = '#1E3A8A'; g.font = 'bold 36px Arial'; g.fillText(x.kode_nomor, 36, y + 70);
  g.fillStyle = '#444'; g.font = '30px Arial'; g.fillText(((x.kontingen || '') + (x.klub ? ' · ' + x.klub : '')).slice(0, 40), 36, y + 120);
  g.fillStyle = '#666'; g.font = '24px Arial'; g.fillText('Tunjukkan QR ini saat registrasi ulang', 36, 600);
  const q = $('[data-qr] img[src^="data"], [data-qr] canvas', el);
  if (q) g.drawImage(q, 640, 150, 320, 320);
  c.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'Kartu ' + x.nama + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); });
}

function htmlDaftarHadir(d, kode) {
  const nomor = APP.boot.nomor.filter((n) => !kode || n.kode === kode);
  const per = {}; d.peserta.forEach((x) => { (per[x.kode_nomor] = per[x.kode_nomor] || []).push(x); });
  const hal = nomor.filter((n) => (per[n.kode] || []).length).map((n) => {
    const rs = per[n.kode].slice().sort((a, b) => String(a.kontingen).localeCompare(String(b.kontingen)) || String(a.nama).localeCompare(String(b.nama)));
    const h = rs.filter((x) => x.hadir).length;
    return `<section class="lembar">${kopHtml('DAFTAR HADIR PESERTA', n.kode + ' — ' + n.nama + ' · hadir ' + h + ' dari ' + rs.length)}
      <table class="dk-t"><thead><tr><th style="width:5%">No</th><th style="width:8%">No. Urut</th><th>Nama</th><th>Kontingen</th><th>Klub</th><th style="width:10%">Status</th><th style="width:10%">Hadir</th><th style="width:16%">Tanda tangan</th></tr></thead><tbody>
      ${rs.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.no_urut)}</td><td><b>${esc(x.nama)}</b></td><td>${esc(x.kontingen)}</td><td>${esc(x.klub)}</td><td>${esc(x.status)}</td><td>${x.hadir ? esc(fmtJam(x.hadir)) : ''}</td><td class="ttd-c">${i % 2 ? '<span class="r">' + (i + 1) + '.</span>' : (i + 1) + '.'}</td></tr>`).join('')}</tbody></table></section>`;
  });
  const kont = {}; d.peserta.filter((x) => !kode || x.kode_nomor === kode).forEach((x) => { const k = kont[x.kontingen || '-'] = kont[x.kontingen || '-'] || { t: 0, h: 0 }; k.t++; if (x.hadir) k.h++; });
  const rekap = `<section class="lembar">${kopHtml('REKAP KEHADIRAN')}
    <h3 class="dk-h3">Per nomor lomba</h3><table class="dk-t"><thead><tr><th>Nomor</th><th class="r">Peserta</th><th class="r">Hadir</th><th class="r">Belum</th></tr></thead><tbody>
    ${d.rekap.filter((r) => !kode || r.kode === kode).map((r) => `<tr><td>${esc(r.kode)}</td><td class="r">${r.total}</td><td class="r">${r.hadir}</td><td class="r">${r.total - r.hadir}</td></tr>`).join('')}</tbody></table>
    <h3 class="dk-h3">Per kontingen</h3><table class="dk-t"><thead><tr><th>Kontingen</th><th class="r">Peserta</th><th class="r">Hadir</th><th class="r">Belum</th></tr></thead><tbody>
    ${Object.keys(kont).sort().map((k) => `<tr><td>${esc(k)}</td><td class="r">${kont[k].t}</td><td class="r">${kont[k].h}</td><td class="r">${kont[k].t - kont[k].h}</td></tr>`).join('')}</tbody></table></section>`;
  return rekap + hal.join('');
}

function htmlPetugas(list) {
  const urut = ['admin', 'dos', 'judge', 'scorer', 'linejudge'];
  const rs = list.filter((x) => x.aktif !== false).sort((a, b) => urut.indexOf(a.peran) - urut.indexOf(b.peran) || String(a.nama).localeCompare(String(b.nama)));
  const tugas = (x) => (x.tugas || []).map((t) => `${NAMA_ARENA(t.arena) || t.arena || ''} stand ${t.stand_awal}–${t.stand_akhir}${t.babak ? ' (' + t.babak + ')' : ''}`).join('; ');
  return `<section class="lembar">${kopHtml('DAFTAR PETUGAS & STAND YANG DIAWASI')}
    <table class="dk-t"><thead><tr><th style="width:5%">No</th><th>Nama</th><th>ID</th><th>Peran</th><th>Tugas / stand</th><th style="width:16%">Tanda tangan</th></tr></thead><tbody>
    ${rs.map((x, i) => `<tr><td>${i + 1}</td><td><b>${esc(x.nama)}</b></td><td>${esc(x.id_petugas)}</td><td>${esc(LABEL_PERAN[x.peran] || x.peran)}</td><td>${esc(tugas(x) || '-')}</td><td class="ttd-c"></td></tr>`).join('')}</tbody></table></section>`;
}

/** Hasil lengkap satu nomor: satu sheet per babak (semua seri & panah) + sheet peringkat. */
async function excelHasilLengkap(kode) {
  const fm = FORMATS(kode).filter((f) => STATUS(kode, f.babak) !== 'belum');
  if (!fm.length) throw new Error('Belum ada babak yang berjalan untuk ' + kode + '.');
  const tabel = await Promise.all(fm.map((f) => apiB('skor.tabel', { kode, babak: f.babak }).catch(() => null)));
  const sheets = [];
  fm.forEach((f, i) => {
    const d = tabel[i]; if (!d || !d.rows.length) return;
    const jp = Number(d.format.jml_panah), js = Number(d.format.jml_seri);
    const head = ['Stand', 'Posisi', 'Gelombang', 'Nama', 'Kontingen', 'Status'];
    rentang(js).forEach((s) => { rentang(jp).forEach((k) => head.push('S' + (s + 1) + ' P' + (k + 1))); head.push('S' + (s + 1) + ' Total'); });
    head.push('Total');
    const rows = [head].concat(d.rows.map((r) => {
      const o = [r.no_stand, r.posisi, r.gelombang || '', r.nama, r.kontingen, r.status]; let tot = 0;
      rentang(js).forEach((s) => { const x = r.seri[s]; rentang(jp).forEach((k) => o.push(x ? x.panah[k] : '')); o.push(x ? x.total : ''); tot += x ? Number(x.total) || 0 : 0; });
      o.push(tot); return o;
    }));
    sheets.push({ nama: f.babak + ' ' + f.nama_babak, rows });
  });
  const live = await Promise.all(fm.map((f) => apiB('live', { kode, babak: f.babak }).catch(() => null)));
  live.forEach((l, i) => {
    if (!l) return;
    if (l.jenis === 'h2h') {
      sheets.push({ nama: 'Hasil ' + fm[i].babak, rows: [['Match', 'Seed A', 'Peserta A', 'Kontingen A', 'Skor A', 'Skor B', 'Peserta B', 'Kontingen B', 'Seed B', 'Pemenang']].concat((l.matches || []).map((m) => [m.no_match, m.seed_a, m.nama_a, m.kontingen_a || '', m.skor_a, m.skor_b, m.nama_b, m.kontingen_b || '', m.seed_b, m.pemenang === 'A' ? m.nama_a : m.pemenang === 'B' ? m.nama_b : ''])) });
    } else if (l.rows && l.rows.length) {
      sheets.push({ nama: 'Peringkat ' + fm[i].babak, rows: [['Peringkat', 'Nama', 'Kontingen', 'Stand', 'Posisi', 'Total', 'X', 'Status lolos', 'Shoot off']].concat(l.rows.map((r) => [r.peringkat, r.nama, r.kontingen, r.no_stand, r.posisi, r.total, r.x, r.lolos || '', r.so ? 'ya' : ''])) });
    }
  });
  if (!sheets.length) throw new Error('Belum ada data skor untuk ' + kode + '.');
  await unduhExcel('Hasil ' + kode + ' - ' + namaEvent(), sheets);
}

route('/admin/dokumen', async (p, app) => {
  const mb = adminShell(app, 'dokumen', 'Dokumen & Ekspor');
  const kartu = (id, ikon, judul, ket, isi, tombol) => `<div class="card" id="${id}"><div class="card-h"><div><h3>${ic(ikon)} ${judul}</h3><p>${ket}</p></div></div><div class="stack">${isi}<div class="row wrap">${tombol}</div></div></div>`;
  mb.innerHTML = `<div class="grid g2">
    ${kartu('kSS', 'board', 'Score sheet ber-QR', 'Satu lembar per bantalan. QR berisi nomor lomba, babak, stand, dan posisi untuk input lewat foto.',
      `<div class="grid g2"><div><label class="f">Nomor lomba</label>${pilihNomor('ssK', qparam('kode') || '')}</div><div><label class="f">Babak</label><div id="ssBw"></div></div></div>
       <label class="row small" style="gap:8px"><input type="checkbox" id="ssI"> Isi dengan skor yang sudah tercatat</label>`,
      `<button class="btn" id="ssP">${ic('print')} Pratinjau & cetak</button>`)}
    ${kartu('kKQ', 'qr', 'Kartu QR peserta', 'Delapan kartu per lembar A4. Dipindai petugas saat registrasi ulang. Tiap kartu bisa diunduh sebagai PNG untuk dikirim lewat WA.',
      `<div class="grid g2"><div><label class="f">Nomor lomba</label>${pilihNomor('kqK', '', { semua: true })}</div><div><label class="f">Kontingen</label><select class="in" id="kqT"><option value="">Semua kontingen</option></select></div></div>`,
      `<button class="btn" id="kqP">${ic('print')} Pratinjau & cetak</button>`)}
    ${kartu('kDH', 'userck', 'Daftar hadir', 'Rekap hadir per nomor & kontingen, lalu daftar per nomor lomba dengan kolom tanda tangan.',
      `<div><label class="f">Nomor lomba</label>${pilihNomor('dhK', '', { semua: true })}</div>`,
      `<button class="btn" id="dhP">${ic('print')} Cetak PDF</button><button class="btn sec" id="dhX">${ic('dl')} Excel</button>`)}
    ${kartu('kPT', 'users', 'Daftar petugas', 'Semua petugas aktif beserta stand yang diawasi.', '',
      `<button class="btn" id="ptP">${ic('print')} Cetak PDF</button><button class="btn sec" id="ptX">${ic('dl')} Excel</button>`)}
    ${kartu('kHX', 'chart', 'Ekspor hasil lengkap (Excel)', 'Satu file per nomor lomba: setiap babak berisi semua seri dan panah, ditambah peringkat atau hasil match.',
      `<div><label class="f">Nomor lomba</label>${pilihNomor('hxK', '')}</div>`,
      `<button class="btn" id="hxX">${ic('dl')} Unduh hasil nomor ini</button><button class="btn sec" id="hxA">${ic('dl')} Semua nomor</button>`)}
    ${kartu('kJX', 'medal', 'Juara & rekap medali', 'Daftar juara 1–3 tiap nomor lomba dan perolehan medali per kontingen.', '',
      `<button class="btn" id="jxP">${ic('print')} Cetak PDF</button><button class="btn sec" id="jxX">${ic('dl')} Excel</button><button class="btn sec" id="psX">${ic('dl')} Data peserta (Excel)</button>`)}
  </div>`;
  const isiBabak = () => { const k = $('#ssK').value; $('#ssBw').innerHTML = pilihBabak('ssB', k, (FORMATS(k).find((f) => ['berjalan', 'dikunci'].includes(STATUS(k, f.babak))) || FORMATS(k)[0] || {}).babak); };
  isiBabak(); $('#ssK').onchange = isiBabak;
  let peserta = null;
  const ambilPeserta = async () => peserta || (peserta = await api('peserta.daftar'));
  ambilPeserta().then((ps) => { $('#kqT').innerHTML = '<option value="">Semua kontingen</option>' + [...new Set(ps.map((x) => x.kontingen).filter(Boolean))].sort().map((k) => `<option>${esc(k)}</option>`).join(''); }).catch(() => { });

  $('#ssP').onclick = (e) => aksi(e.target.closest('button'), async () => {
    const k = $('#ssK').value, b = $('#ssB').value;
    const [d] = await Promise.all([api('skor.tabel', { kode: k, babak: b }), siapQR()]);
    if (!d.rows.length) throw new Error('Penempatan ' + k + ' ' + b + ' belum dipublikasikan. Generate & publikasikan bantalan dulu.');
    cetakDok('Score sheet ' + k + ' ' + b, htmlScoreSheet(d, k, b, $('#ssI').checked), { margin: '8mm' });
  });
  $('#kqP').onclick = (e) => aksi(e.target.closest('button'), async () => {
    const [ps] = await Promise.all([ambilPeserta(), siapQR()]);
    const k = $('#kqK').value, t = $('#kqT').value;
    const list = ps.filter((x) => x.status !== 'diganti' && (!k || x.kode_nomor === k) && (!t || x.kontingen === t)).sort((a, b) => String(a.no_urut).localeCompare(String(b.no_urut)));
    if (!list.length) throw new Error('Tidak ada peserta untuk filter ini.');
    const w = cetakDok('Kartu QR peserta', htmlKartu(list), { margin: '8mm' });
    w.addEventListener('click', (ev) => { const bt = ev.target.closest('[data-dl]'); if (bt) { const x = list.find((y) => y.id_peserta === bt.dataset.dl); unduhKartuPng(bt.closest('.kq'), x); } });
  });
  $('#dhP').onclick = (e) => aksi(e.target.closest('button'), async () => { const d = await api('hadir.daftar'); cetakDok('Daftar hadir', htmlDaftarHadir(d, $('#dhK').value)); });
  $('#dhX').onclick = (e) => aksi(e.target.closest('button'), async () => {
    const d = await api('hadir.daftar'), k = $('#dhK').value;
    const rows = [['Nomor', 'No. Urut', 'Nama', 'Kontingen', 'Klub', 'Status', 'Hadir', 'Metode']].concat(d.peserta.filter((x) => !k || x.kode_nomor === k).map((x) => [x.kode_nomor, x.no_urut, x.nama, x.kontingen, x.klub, x.status, x.hadir ? fmtTgl(x.hadir) : '', x.metode]));
    await unduhExcel('Daftar hadir - ' + namaEvent(), [{ nama: 'Daftar hadir', rows }, { nama: 'Rekap', rows: [['Nomor', 'Peserta', 'Hadir', 'Belum']].concat(d.rekap.map((r) => [r.kode, r.total, r.hadir, r.total - r.hadir])) }]);
  });
  $('#ptP').onclick = (e) => aksi(e.target.closest('button'), async () => cetakDok('Daftar petugas', htmlPetugas(await api('petugas.daftar'))));
  $('#ptX').onclick = (e) => aksi(e.target.closest('button'), async () => {
    const l = await api('petugas.daftar');
    const rows = [['ID', 'Nama', 'Peran', 'No. HP', 'Arena', 'Babak', 'Stand awal', 'Stand akhir']];
    l.forEach((x) => { const t = x.tugas && x.tugas.length ? x.tugas : [{}]; t.forEach((g) => rows.push([x.id_petugas, x.nama, LABEL_PERAN[x.peran] || x.peran, x.no_hp, g.arena ? NAMA_ARENA(g.arena) : '', g.babak || '', g.stand_awal || '', g.stand_akhir || ''])); });
    await unduhExcel('Daftar petugas - ' + namaEvent(), [{ nama: 'Petugas', rows }]);
  });
  $('#hxX').onclick = (e) => aksi(e.target.closest('button'), () => excelHasilLengkap($('#hxK').value), 'File Excel diunduh');
  $('#hxA').onclick = (e) => aksi(e.target.closest('button'), async () => {
    const kode = APP.boot.nomor.map((n) => n.kode).filter((k) => FORMATS(k).some((f) => STATUS(k, f.babak) !== 'belum'));
    if (!kode.length) throw new Error('Belum ada nomor lomba yang berjalan.');
    for (const k of kode) { await excelHasilLengkap(k); await jeda(400); }
  }, 'File Excel diunduh');
  $('#jxP').onclick = (e) => aksi(e.target.closest('button'), async () => cetakJuara(await api('juara.daftar')));
  $('#jxX').onclick = (e) => aksi(e.target.closest('button'), async () => excelJuara(await api('juara.daftar')));
  $('#psX').onclick = (e) => aksi(e.target.closest('button'), async () => {
    const ps = await api('peserta.daftar');
    await unduhExcel('Peserta - ' + namaEvent(), [{ nama: 'Peserta', rows: [['No. Urut', 'Nama', 'Gender', 'Tgl lahir', 'Kontingen', 'Klub', 'Nomor', 'No. HP', 'Status', 'Hadir']].concat(ps.map((x) => [x.no_urut, x.nama, x.gender, String(x.tgl_lahir || '').slice(0, 10), x.kontingen, x.klub, x.kode_nomor, x.no_hp, x.status, x.hadir ? fmtTgl(x.hadir) : ''])) }]);
  });
}, { peran: PERAN_PANEL });
