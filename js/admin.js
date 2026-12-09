/* ============================================================
   FORMASPROV — admin.js
   Panel Admin / Panitia / TD, DOS, Judge Entry.
   ============================================================ */
'use strict';

const MENU = [
  ['', 'Dashboard', 'dash', ['admin', 'dos', 'judge']],
  ['event', 'Event & Nomor Lomba', 'trophy', ['admin', 'dos']],
  ['peserta', 'Peserta', 'users', ['admin', 'dos', 'judge']],
  ['hadir', 'Daftar Hadir', 'userck', ['admin', 'dos']],
  ['stand', 'Stand & Petugas', 'grid', ['admin', 'dos']],
  ['bantalan', 'Bantalan', 'target', ['admin', 'dos', 'judge']],
  ['skor', 'Babak & Skor', 'board', ['admin', 'dos', 'judge']],
  ['dos', 'Panel DOS', 'mega', ['admin', 'dos', 'judge']],
  ['audit', 'Audit Log', 'hist', ['admin', 'dos', 'judge']],
  ['pengaturan', 'Pengaturan', 'gear', ['admin']]
];
const PERAN_PANEL = ['admin', 'dos', 'judge'];
const isAdmin = () => APP.user && APP.user.peran === 'admin';

function adminShell(app, aktif, judul, kanan) {
  const u = APP.user;
  const ev = (APP.boot.event && APP.boot.event.nama_event) || APP.boot.pengaturan.NAMA_EVENT || 'FORMASPROV';
  const berjalan = (APP.boot.status || []).filter((s) => s.status === 'berjalan').length;
  app.innerHTML = `<div class="shell">
    <aside class="side" id="side"><a class="brand" href="#/admin"><span class="logo">${ic('target')}</span><span>FORMASPROV<small>Panel Panitia / DOS</small></span></a>
      <nav>${MENU.filter((m) => m[3].includes(u.peran)).map((m) => `<a href="#/admin${m[0] ? '/' + m[0] : ''}" class="${aktif === m[0] ? 'on' : ''}">${ic(m[2])} ${m[1]}</a>`).join('')}
        ${['admin', 'judge'].includes(u.peran) ? `<a href="#/scorer">${ic('send')} Input Skor</a>` : ''}
        <a href="#/" target="_blank">${ic('eye')} Live Publik</a></nav>
      <div class="foot"><div class="row"><span class="avatar">${esc((u.nama || '?').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase())}</span><div><b>${esc(u.nama)}</b><div class="small" style="color:#9FB3D1">${esc(LABEL_PERAN[u.peran])}</div></div></div>
        <a href="javascript:void(0)" id="lo">${ic('out')} Logout</a></div></aside>
    <div class="main"><div class="mtop"><button class="btn ghost sm burger" id="bg">${ic('menu')}</button><h2 class="truncate">${esc(judul)}</h2>
      ${berjalan ? `<span class="badge b-or hide-m">● ${berjalan} babak berjalan</span>` : ''}<div class="sp" style="flex:1"></div><span class="muted small hide-m">${esc(ev)}</span>${kanan || ''}</div>
      <div class="mbody" id="mb"></div></div></div>`;
  $('#lo').onclick = () => logout();
  $('#bg').onclick = () => $('#side').classList.toggle('open');
  $('#side').addEventListener('click', (e) => { if (e.target.closest('a')) $('#side').classList.remove('open'); });
  return $('#mb');
}
const pilihNomor = (id, sel, opt) => `<select class="in" id="${id}" ${opt && opt.multi ? 'multiple size="6"' : ''}>${(opt && opt.semua) ? '<option value="">Semua nomor</option>' : ''}${APP.boot.nomor.filter((n) => n.aktif !== false && String(n.aktif) !== 'false').map((n) => `<option value="${esc(n.kode)}" ${n.kode === sel ? 'selected' : ''}>${esc(n.kode)} — ${esc(n.nama)}</option>`).join('')}</select>`;
const pilihBabak = (id, kode, sel) => `<select class="in" id="${id}">${FORMATS(kode).map((f) => `<option value="${f.babak}" ${f.babak === sel ? 'selected' : ''}>${esc(f.nama_babak)} (${STATUS(kode, f.babak)})</option>`).join('')}</select>`;

// ============================================================
// DASHBOARD
// ============================================================
// Prefetch niat: kunci SAMA PERSIS dengan yang dipakai render (swr) → buka menu = 0 menunggu
const bolehPanel = () => APP.user && PERAN_PANEL.includes(APP.user.peran);
PREFETCH['/admin'] = () => { if (bolehPanel()) prefetchSWR('dash', () => apiB('dashboard', {}), 10000); };
PREFETCH['/admin/peserta'] = () => { if (bolehPanel()) prefetchSWR('peserta', () => apiB('peserta.daftar', {}), 15000); };
PREFETCH['/admin/hadir'] = () => { if (APP.user && ['admin', 'dos'].includes(APP.user.peran)) prefetchSWR('hadir', () => apiB('hadir.daftar', {}), 10000); };
PREFETCH['/admin/stand'] = () => { if (APP.user && ['admin', 'dos'].includes(APP.user.peran)) { prefetchSWR('stand', () => apiB('stand.daftar', {}), 15000); prefetchSWR('petugas', () => apiB('petugas.daftar', {}), 15000); } };
PREFETCH['/admin/dos'] = () => { if (bolehPanel()) prefetchSWR('dos', () => apiB('dos.ringkasan', {}), 6000); };
PREFETCH['/admin/audit'] = () => { if (bolehPanel()) prefetchSWR('audit', () => apiB('audit.daftar', { limit: 500 }), 10000); };
PREFETCH['/admin/event'] = () => { };
route('/admin', async (p, app) => {
  const mb = adminShell(app, '', 'Dashboard');
  mb.innerHTML = '<div class="grid g6">' + '<div class="skel" style="height:130px"></div>'.repeat(6) + '</div>';
  const TAHAP = ['Setup', 'Impor', 'Daftar Hadir', 'Bantalan', 'Kualifikasi', 'Eliminasi', 'Juara', 'Berita Acara'];
  const render = (d) => {
    const pct = d.peserta ? Math.round(d.hadir / d.peserta * 100) : 0;
    mb.innerHTML = `<div class="grid g6">
      ${kpi('Peserta Terdaftar', d.peserta, d.nomor + ' nomor lomba', 'users')}
      ${kpi('Hadir', d.hadir, pct + '% check-in', 'checkc', 'color:var(--ok)')}
      ${kpi('Bantalan Dipublikasi', d.terbit + '/' + d.nomor, 'kualifikasi', 'target')}
      ${kpi('Seri Terinput', d.seri_persen + '%', 'babak berjalan', 'chart', '', 'color:var(--orange)')}
      ${kpi('Tie Menunggu', d.tie, 'shoot off penentu', 'flag', '', '', d.tie ? '<span class="badge b-tie">PERLU AKSI</span>' : '')}
      ${kpi('Juara Ditetapkan', d.juara + '/' + d.nomor, 'nomor lomba', 'trophy')}</div>
    <div class="card" style="margin-top:20px"><div class="card-h"><h3>Alur Operasional Turnamen</h3><span class="muted small">Tahap ${d.tahap} dari 8</span></div>
      <div class="steps">${TAHAP.map((t, i) => `<div class="step ${i + 1 < d.tahap ? 'done' : i + 1 === d.tahap ? 'now' : ''}"><i>${i + 1 < d.tahap ? '✓' : i + 1}</i><span class="truncate">${t}</span></div>`).join('')}</div></div>
    <div class="card pad0" style="margin-top:20px"><div class="card-h" style="padding:18px 20px 0"><div><h3>Monitoring Nomor Lomba</h3><p>Progres input seri dan kontrol kunci babak</p></div><a class="btn sm navy" href="#/admin/dos">Panel DOS</a></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Kode</th><th>Nomor Lomba</th><th>Babak Aktif</th><th>Status</th><th style="min-width:160px">Progres</th><th></th></tr></thead><tbody>
      ${d.monitoring.map((n) => `<tr><td><b class="num" style="font-size:20px">${esc(n.kode)}</b></td><td>${esc(n.nama)}</td><td>${esc(n.nama_babak)}${n.status === 'berjalan' ? ` <span class="muted small">seri ${n.seri_berjalan || 0}/${n.jml_seri}</span>` : ''}</td>
        <td>${n.tie.some((t) => t.penentu) || n.match_so.length ? `<span class="badge b-tie">${n.tie.filter((t) => t.penentu).length + n.match_so.length} TIE</span>` : n.status === 'berjalan' && n.progres === 100 ? '<span class="badge b-info">SIAP KUNCI</span>' : badgeStatus(n.status)}</td>
        <td><div class="row"><div class="prog grow ${n.progres === 100 ? 'done' : ''}"><i style="width:${n.progres || 0}%"></i></div><b class="small">${n.progres || 0}%</b></div></td>
        <td style="text-align:right">${n.status === 'belum' ? `<a class="btn sm sec" href="#/admin/bantalan?kode=${encodeURIComponent(n.kode)}">Generate</a>` : n.status === 'draft' ? `<a class="btn sm" href="#/admin/bantalan?kode=${encodeURIComponent(n.kode)}&babak=${n.babak}">Publikasi</a>` : `<a class="btn sm" href="#/admin/dos?kode=${encodeURIComponent(n.kode)}">Panel DOS</a>`}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="grid g3" style="margin-top:20px">${d.arena.map((a) => `<div class="card"><div class="row between"><span class="badge b-navy">ARENA ${esc(a.nama.toUpperCase())}</span><span class="small" style="color:var(--ok)">● ${navigator.onLine ? 'Online' : 'Offline'}</span></div>
      <div class="num" style="font-size:40px;margin:12px 0 4px">${a.aktif} Stand Aktif</div><div class="muted small">${a.rusak ? a.rusak + ' stand rusak · ' : ''}${a.peserta} pegiat</div>
      <div class="row" style="margin-top:14px"><span class="pos pos-A" style="width:12px;height:12px"></span><span class="pos pos-B" style="width:12px;height:12px"></span><span class="pos pos-C" style="width:12px;height:12px"></span><span class="pos pos-D" style="width:12px;height:12px"></span><span class="sp" style="flex:1"></span><a href="#/admin/stand" style="color:var(--orange);font-weight:600;font-size:13px;text-decoration:none">Lihat Stand →</a></div></div>`).join('')}
      <div class="card"><div class="card-h"><h3>Audit Log Terbaru</h3><a href="#/admin/audit" style="color:var(--orange);font-weight:600;font-size:13px;text-decoration:none">Semua Log</a></div>
        ${d.audit.map((a) => `<div class="row" style="padding:8px 0;border-top:1px solid var(--line);align-items:flex-start">${ic('checkc')}<div class="grow"><div class="small"><b>${esc(a.aksi)}</b> ${esc(a.id_baris)}</div><div class="muted small">${esc(a.id_petugas)}</div></div><span class="muted small">${fmtJam(a.waktu)}</span></div>`).join('') || '<p class="muted">Belum ada aktivitas.</p>'}</div></div>`;
  };
  await swr('dash', () => api('dashboard'), render, { ttl: 10000 });
  poll(() => swr('dash', () => api('dashboard'), render, { force: true }), 20000);
}, { peran: PERAN_PANEL });
function kpi(lbl, val, sub, icon, subStyle, valStyle, extra) {
  return `<div class="card kpi"><div class="lbl"><span>${lbl}</span>${extra || ic(icon)}</div><div class="val num" style="${valStyle || ''}">${val}</div><div class="small" style="${subStyle || 'color:var(--text-2)'}">${sub}</div></div>`;
}

// ============================================================
// EVENT & NOMOR LOMBA & FORMAT BABAK (F-03, F-04)
// ============================================================
route('/admin/event', async (p, app) => {
  const mb = adminShell(app, 'event', 'Event & Nomor Lomba');
  const render = () => {
    const b = APP.boot, ev = b.event || {};
    mb.innerHTML = `<div class="grid g2"><div class="card"><div class="card-h"><h3>Informasi Event</h3></div>
      <div class="stack"><div><label class="f">Nama event</label><input class="in" id="evN" value="${esc(ev.nama_event || '')}"></div>
      <div class="row"><div class="grow"><label class="f">Tanggal mulai</label><input type="date" class="in" id="evM" value="${esc(String(ev.tanggal_mulai || '').slice(0, 10))}"></div><div class="grow"><label class="f">Tanggal selesai</label><input type="date" class="in" id="evS" value="${esc(String(ev.tanggal_selesai || '').slice(0, 10))}"></div></div>
      <div><label class="f">Lokasi</label><input class="in" id="evL" value="${esc(ev.lokasi || '')}"></div>
      ${isAdmin() ? '<button class="btn" id="evSave">Simpan event</button>' : ''}</div></div>
      <div class="card"><div class="card-h"><h3>Arena</h3>${isAdmin() ? `<a class="btn sm sec" href="#/admin/stand">${ic('grid')} Kelola arena & stand</a>` : ''}</div>${b.arena.length ? '' : '<p class="muted">Belum ada arena. Buat di menu <b>Stand & Petugas → + Arena</b>, lalu pilih arena untuk tiap nomor lomba.</p>'}${b.arena.map((a) => `<div class="row between" style="padding:10px 0;border-top:1px solid var(--line)"><div><b>${esc(a.nama)}</b><div class="muted small">${esc(a.keterangan || '')}</div></div><span class="badge b-info">${esc(a.jumlah_stand)} stand</span></div>`).join('')}
      <p class="muted small">Jumlah stand diatur di menu Stand & Petugas.</p></div></div>
      <div class="card pad0" style="margin-top:20px"><div class="card-h" style="padding:18px 20px 0"><div><h3>Nomor Lomba</h3><p>Target face, poin maksimal, dan arena dapat diubah Admin</p></div>${isAdmin() ? `<button class="btn sm" id="nAdd">${ic('plus')} Nomor lomba</button>` : ''}</div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Kode</th><th>Nama</th><th>Kategori</th><th>Cabang</th><th>Gender</th><th>Jarak</th><th>Target face</th><th>Poin maks</th><th>Arena</th><th>Aktif</th><th></th></tr></thead><tbody>
      ${b.nomor.map((n) => `<tr><td><b class="num" style="font-size:18px">${esc(n.kode)}</b></td><td>${esc(n.nama)}</td><td>${esc(n.kategori)}</td><td>${esc(n.cabang)}</td><td>${esc(n.gender)}${String(n.gender_campur) === 'true' ? ' <span class="muted small">(boleh campur)</span>' : ''}</td><td>${esc(n.jarak)}</td><td>${esc(n.target_face)}</td><td class="num" style="font-size:18px">${esc(n.poin_maks)}</td><td>${n.arena ? esc(NAMA_ARENA(n.arena)) : '<span class="badge b-warn">Belum diatur</span>'}</td><td>${String(n.aktif) === 'false' ? '<span class="badge">Tidak</span>' : '<span class="badge b-ok">Ya</span>'}</td>
        <td><button class="btn sm ghost" data-fmt="${esc(n.kode)}">Format babak</button>${isAdmin() ? `<button class="btn sm ghost" data-ed="${esc(n.kode)}">${ic('edit')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
    const sv = $('#evSave');
    if (sv) sv.onclick = () => aksi(sv, async () => { await apiTulisBoot('master.event', { nama_event: $('#evN').value, tanggal_mulai: $('#evM').value, tanggal_selesai: $('#evS').value, lokasi: $('#evL').value }); }, 'Event disimpan');
    const na = $('#nAdd'); if (na) na.onclick = () => formNomor({});
  };
  const formNomor = (n) => {
    const baru = !n.kode;
    const opt = (arr, v) => arr.map((x) => `<option ${String(x) === String(v) ? 'selected' : ''}>${x}</option>`).join('');
    modal(baru ? 'Tambah nomor lomba' : 'Ubah ' + n.kode, `<div class="grid g2">
      <div><label class="f">Kode</label><input class="in" id="nK" value="${esc(n.kode || '')}" ${baru ? '' : 'disabled'}></div><div><label class="f">Nama</label><input class="in" id="nN" value="${esc(n.nama || '')}"></div>
      <div><label class="f">Kategori</label><select class="in" id="nKt">${opt(['Utama', 'Eksibisi'], n.kategori)}</select></div><div><label class="f">Cabang</label><select class="in" id="nC">${opt(['Horsebow', 'Jemparingan', 'Zhamby'], n.cabang)}</select></div>
      <div><label class="f">Gender (L/P/C=campur)</label><select class="in" id="nG">${opt(['P', 'L', 'C'], n.gender)}</select></div><div><label class="f">Jarak</label><input class="in" id="nJ" value="${esc(n.jarak || '')}"></div>
      <div><label class="f">Target face</label><select class="in" id="nT">${opt(Object.keys(APP.boot.keypad), n.target_face)}</select></div><div><label class="f">Poin maksimal</label><input type="number" class="in" id="nP" value="${esc(n.poin_maks || 6)}"></div>
      <div><label class="f">Arena</label><select class="in" id="nA"><option value="">— pilih arena —</option>${APP.boot.arena.map((a) => `<option value="${esc(a.id_arena)}" ${a.id_arena === n.arena ? 'selected' : ''}>${esc(a.nama)}</option>`).join('')}</select></div>
      <div><label class="f">Urutan tampil</label><input type="number" class="in" id="nU" value="${esc(n.urutan || 99)}"></div>
      ${baru ? `<div><label class="f">Salin format babak dari</label>${pilihNomor('nSalin', 'U12 PA')}</div>` : ''}
      <div class="stack" style="padding-top:22px"><label class="chk"><input type="checkbox" id="nAk" ${String(n.aktif) === 'false' ? '' : 'checked'}> Aktif</label><label class="chk"><input type="checkbox" id="nGc" ${String(n.gender_campur) === 'true' ? 'checked' : ''}> Gender boleh campur dalam 1 stand</label></div></div>`,
    [{ label: 'Batal', cls: 'sec' }, { label: 'Simpan', onClick: async (el) => {
      await apiTulisBoot('master.nomor', { kode: $('#nK', el).value.trim(), nama: $('#nN', el).value, kategori: $('#nKt', el).value, cabang: $('#nC', el).value, gender: $('#nG', el).value, jarak: $('#nJ', el).value,
        target_face: $('#nT', el).value, poin_maks: Number($('#nP', el).value), poin_min: 0, arena: $('#nA', el).value, aktif: $('#nAk', el).checked, gender_campur: $('#nGc', el).checked, urutan: Number($('#nU', el).value),
        salin_format_dari: baru ? $('#nSalin', el).value : undefined });
      render(); toast('Nomor lomba disimpan', 'ok');
    } }], { wide: true });
  };
  const formFormat = (kode) => {
    const rows = FORMATS(kode);
    const m = modal('Format babak — ' + kode, `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Babak</th><th>Nama</th><th>Seri</th><th>Panah</th><th>Waktu (dtk)</th><th>Skema</th><th>Penilaian</th><th>Lolos</th></tr></thead><tbody>
      ${rows.map((f, i) => `<tr data-i="${i}"><td><b>${esc(f.babak)}</b></td><td><input class="in" data-k="nama_babak" value="${esc(f.nama_babak)}"></td>
        <td><input class="in" type="number" data-k="jml_seri" value="${f.jml_seri}" style="width:70px"></td><td><input class="in" type="number" data-k="jml_panah" value="${f.jml_panah}" style="width:70px" max="9"></td>
        <td><input class="in" type="number" data-k="waktu_detik" value="${f.waktu_detik}" style="width:90px"></td>
        <td><select class="in" data-k="skema">${['AB', 'ABC', 'ABCD'].map((s) => `<option ${s === f.skema ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
        <td>${esc(f.penilaian)}</td><td><input class="in" type="number" data-k="jml_lolos" value="${f.jml_lolos}" style="width:70px"></td></tr>`).join('')}</tbody></table></div>`,
    isAdmin() ? [{ label: 'Batal', cls: 'sec' }, { label: 'Simpan format', onClick: async (el) => {
      const out = $$('tr[data-i]', el).map((tr) => { const f = rows[Number(tr.dataset.i)]; const o = Object.assign({}, f); $$('[data-k]', tr).forEach((x) => { o[x.dataset.k] = x.type === 'number' ? Number(x.value) : x.value; }); return o; });
      if (out.some((o) => o.jml_panah > 9 || o.jml_panah < 1)) throw new Error('Jumlah panah 1–9.');
      await apiTulisBoot('master.format', { rows: out }); toast('Format disimpan', 'ok');
    } }] : [], { wide: true });
    if (!isAdmin()) $$('input,select', m.el).forEach((x) => x.disabled = true);
  };
  mb.addEventListener('click', (e) => {
    const f = e.target.closest('[data-fmt]'); if (f) return formFormat(f.dataset.fmt);
    const ed = e.target.closest('[data-ed]'); if (ed) return formNomor(NOMOR(ed.dataset.ed));
  });
  render();
  muatBoot().then(render).catch(() => { });
}, { peran: ['admin', 'dos'] });

// ============================================================
// PESERTA + IMPOR (F-01, F-90, F-91)
// ============================================================
route('/admin/peserta', async (p, app) => {
  const mb = adminShell(app, 'peserta', 'Peserta', isAdmin() ? `<button class="btn sm danger" id="tDel" hidden>${ic('trash')} Hapus terpilih</button><button class="btn sm sec" id="tAdd">${ic('plus')} Tambah</button><button class="btn sm" id="tImp">${ic('upload')} Impor</button>` : '');
  let data = [], f = { q: '', kode: qparam('kode') || '', status: '' }, tampil = [];
  const adm = isAdmin(), terpilih = new Set();
  mb.innerHTML = `<div class="card pad0"><div class="row wrap" style="padding:14px 16px;gap:10px"><div class="grow" style="min-width:220px;position:relative"><input class="in" id="fq" placeholder="Cari nama, kontingen, klub, no. dada…"></div>
    <div style="min-width:220px">${pilihNomor('fk', f.kode, { semua: true })}</div>
    <select class="in" id="fs" style="width:150px"><option value="">Semua status</option>${['aktif', 'DNS', 'mundur', 'DQ', 'diganti'].map((s) => `<option>${s}</option>`).join('')}</select><span class="muted small" id="cnt"></span></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr>${adm ? '<th style="width:34px"><input type="checkbox" id="cAll" title="Pilih semua yang tampil"></th>' : ''}<th>No</th><th>Nama</th><th>G</th><th>Kontingen</th><th>Klub</th><th>Nomor</th><th>No. HP</th><th>Hadir</th><th>Status</th><th></th></tr></thead><tbody id="tb"><tr><td colspan="11"><div class="skel" style="height:200px"></div></td></tr></tbody></table></div></div>`;
  const render = () => {
    const q = f.q.toLowerCase();
    const rows = data.filter((x) => (!f.kode || x.kode_nomor === f.kode) && (!f.status || x.status === f.status) && (!q || [x.nama, x.kontingen, x.klub, x.no_urut].join(' ').toLowerCase().includes(q)));
    tampil = rows.slice(0, 800);
    $('#cnt').textContent = rows.length + ' dari ' + data.length + ' peserta';
    $('#tb').innerHTML = tampil.map((x) => `<tr>${adm ? `<td><input type="checkbox" data-c="${x.id_peserta}" ${terpilih.has(x.id_peserta) ? 'checked' : ''}></td>` : ''}<td class="num">${esc(x.no_urut)}</td><td><b>${esc(x.nama)}</b></td><td>${esc(x.gender)}</td><td>${esc(x.kontingen)}</td><td>${esc(x.klub)}</td><td><span class="badge b-info">${esc(x.kode_nomor)}</span></td><td>${esc(x.no_hp)}</td>
      <td>${x.hadir ? `<span class="badge b-ok">${fmtJam(x.hadir)}</span>` : '<span class="badge">Belum</span>'}</td>
      <td>${x.status === 'aktif' ? '<span class="badge b-ok">aktif</span>' : `<span class="badge ${x.status === 'DQ' ? 'b-err' : ''}">${esc(x.status)}</span>`}</td>
      <td style="white-space:nowrap">${isAdmin() ? `<button class="btn sm ghost" data-e="${x.id_peserta}" title="Ubah">${ic('edit')}</button><button class="btn sm ghost" data-st="${x.id_peserta}">Status</button>${x.status === 'aktif' ? `<button class="btn sm ghost" data-g="${x.id_peserta}">Ganti</button>` : ''}<button class="btn sm ghost" data-del="${x.id_peserta}" title="Hapus">${ic('trash')}</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="10" class="empty">Belum ada peserta. Klik Impor untuk memasukkan data.</td></tr>';
  };
  const perbaruiPilih = () => {
    const ada = new Set(data.map((x) => x.id_peserta)); [...terpilih].forEach((id) => { if (!ada.has(id)) terpilih.delete(id); });
    const td = $('#tDel'); if (td) { td.hidden = !terpilih.size; td.innerHTML = `${ic('trash')} Hapus terpilih (${terpilih.size})`; }
    const ca = $('#cAll'); if (ca) { const n = tampil.filter((x) => terpilih.has(x.id_peserta)).length; ca.checked = !!tampil.length && n === tampil.length; ca.indeterminate = n > 0 && n < tampil.length; }
  };
  const hapusPeserta = async (ids) => {
    const list = ids.map(byId).filter(Boolean); if (!list.length) return;
    const nama = list.slice(0, 8).map((x) => '<li>' + esc(x.nama) + ' <span class="muted small">(' + esc(x.kode_nomor) + ', ' + esc(x.kontingen) + ')</span></li>').join('') + (list.length > 8 ? `<li class="muted">…dan ${list.length - 8} lainnya</li>` : '');
    modal('Hapus ' + list.length + ' peserta?', `<ul style="margin:0 0 10px;padding-left:20px">${nama}</ul>
      <p class="muted small" style="margin:0 0 10px">Data peserta, penempatan bantalan, dan kehadirannya dihapus permanen. Peserta yang <b>sudah punya skor</b> tidak akan dihapus; untuk mereka gunakan status <b>mundur</b> atau <b>DQ</b>.</p>
      <label class="f">Alasan (opsional)</label><input class="in" id="hA" placeholder="mis. salah input / dobel">`,
    [{ label: 'Batal', cls: 'sec' }, { label: 'Hapus permanen', cls: 'danger', onClick: async (el) => {
      const r = await api('peserta.hapus', { ids: list.map((x) => x.id_peserta), alasan: $('#hA', el).value });
      list.forEach((x) => terpilih.delete(x.id_peserta));
      if (r.ditolak && r.ditolak.length) toast(`${r.dihapus} dihapus. ${r.ditolak.length} tidak dihapus karena sudah punya skor: ${r.ditolak.slice(0, 3).map((x) => x.nama).join(', ')}${r.ditolak.length > 3 ? '…' : ''}. Gunakan status mundur/DQ untuk mereka.`, 'err', 8000);
      else toast(r.dihapus + ' peserta dihapus', 'ok');
      load(true);
    } }]);
  };
  const load = (force) => swr('peserta', () => api('peserta.daftar'), (d) => { data = d; render(); perbaruiPilih(); }, { ttl: 15000, force });
  $('#fq').oninput = (e) => { f.q = e.target.value; render(); perbaruiPilih(); };
  $('#fk').onchange = (e) => { f.kode = e.target.value; render(); perbaruiPilih(); };
  $('#fs').onchange = (e) => { f.status = e.target.value; render(); perbaruiPilih(); };
  mb.addEventListener('change', (e) => {
    const c = e.target;
    if (c.id === 'cAll') { tampil.forEach((x) => { if (c.checked) terpilih.add(x.id_peserta); else terpilih.delete(x.id_peserta); }); $$('[data-c]', mb).forEach((b) => { b.checked = c.checked; }); perbaruiPilih(); }
    else if (c.dataset && c.dataset.c) { if (c.checked) terpilih.add(c.dataset.c); else terpilih.delete(c.dataset.c); perbaruiPilih(); }
  });
  const byId = (id) => data.find((x) => x.id_peserta === id);
  const formPeserta = (x) => modal(x ? 'Ubah peserta' : 'Tambah peserta', `<div class="grid g2">
      <div><label class="f">Nama</label><input class="in" id="pN" value="${esc(x ? x.nama : '')}"></div><div><label class="f">Nomor lomba</label>${pilihNomor('pK', x ? x.kode_nomor : '')}</div>
      <div><label class="f">Gender</label><select class="in" id="pG"><option value="">(ikuti nomor)</option><option ${x && x.gender === 'P' ? 'selected' : ''}>P</option><option ${x && x.gender === 'L' ? 'selected' : ''}>L</option></select></div>
      <div><label class="f">Tanggal lahir</label><input class="in" type="date" id="pT" value="${esc(x ? String(x.tgl_lahir).slice(0, 10) : '')}"></div>
      <div><label class="f">Kontingen</label><input class="in" id="pKt" value="${esc(x ? x.kontingen : '')}"></div><div><label class="f">Klub</label><input class="in" id="pKl" value="${esc(x ? x.klub : '')}"></div>
      <div><label class="f">No. HP / WA</label><input class="in" id="pH" value="${esc(x ? x.no_hp : '')}"></div>${x ? '<div><label class="f">Alasan perubahan</label><input class="in" id="pA"></div>' : ''}</div>`,
  [{ label: 'Batal', cls: 'sec' }, { label: 'Simpan', onClick: async (el) => {
    await api('peserta.simpan', { id_peserta: x ? x.id_peserta : undefined, nama: $('#pN', el).value, kode_nomor: $('#pK', el).value, gender: $('#pG', el).value, tgl_lahir: $('#pT', el).value,
      kontingen: $('#pKt', el).value, klub: $('#pKl', el).value, no_hp: $('#pH', el).value, alasan: x ? $('#pA', el).value : '' });
    toast('Tersimpan', 'ok'); load(true);
  } }], { wide: true });
  mb.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.e) formPeserta(byId(b.dataset.e));
    if (b.dataset.del) hapusPeserta([b.dataset.del]);
    if (b.dataset.st) {
      const x = byId(b.dataset.st);
      modal('Status ' + x.nama, `<label class="f">Status baru</label><select class="in" id="sS">${['aktif', 'DNS', 'mundur', 'DQ'].map((s) => `<option ${s === x.status ? 'selected' : ''}>${s}</option>`).join('')}</select>
        <p class="muted small">DNS = tidak hadir (sebelum generate). Mundur/DQ: slot dikosongkan, skor dibekukan, tidak ikut peringkat lolos. Berita acara draft dibuat otomatis.</p>
        <label class="f">Alasan</label><input class="in" id="sA">`, [{ label: 'Batal', cls: 'sec' }, { label: 'Simpan', cls: 'danger', onClick: async (el) => {
        await api('peserta.status', { id_peserta: x.id_peserta, status: $('#sS', el).value, alasan: $('#sA', el).value }); toast('Status diubah', 'ok'); load(true);
      } }]);
    }
    if (b.dataset.g) {
      const x = byId(b.dataset.g);
      modal('Ganti peserta: ' + x.nama, `<p class="muted" style="margin-top:0">Pengganti dari kontingen yang sama (${esc(x.kontingen)}). Stand & posisi dipertahankan.</p>
        <div class="stack"><div><label class="f">Nama pengganti</label><input class="in" id="gN"></div><div><label class="f">Klub</label><input class="in" id="gK" value="${esc(x.klub)}"></div><div><label class="f">No. HP</label><input class="in" id="gH"></div><div><label class="f">Alasan</label><input class="in" id="gA"></div></div>`,
      [{ label: 'Batal', cls: 'sec' }, { label: 'Ganti peserta', onClick: async (el) => {
        await api('peserta.ganti', { id_lama: x.id_peserta, nama_baru: $('#gN', el).value, klub: $('#gK', el).value, no_hp: $('#gH', el).value, alasan: $('#gA', el).value }); toast('Peserta diganti', 'ok'); load(true);
      } }]);
    }
  });
  const ta = $('#tAdd'); if (ta) ta.onclick = () => formPeserta(null);
  const tdl = $('#tDel'); if (tdl) tdl.onclick = () => hapusPeserta([...terpilih]);
  const ti = $('#tImp'); if (ti) ti.onclick = () => imporWizard(() => load(true));
  await load();
}, { peran: PERAN_PANEL });

/** Wizard impor: file Excel/CSV atau link Google Sheets → pemetaan kolom → pratinjau → impor */
function imporWizard(selesai) {
  let header = [], rows = [], sumber = '';
  const KOLOM = [['nama', 'Nama', /nama|name/i], ['gender', 'Gender', /gender|jenis.?kelamin|jk|l\/p|sex/i], ['tgl_lahir', 'Tgl lahir', /lahir|birth|tgl/i],
    ['kontingen', 'Kontingen', /kontingen|kota|kab|daerah|provinsi|asal/i], ['klub', 'Klub', /klub|club|perkumpulan/i], ['kode_nomor', 'Nomor lomba', /nomor|kategori|kelas|lomba|event|kode/i], ['no_hp', 'No. HP', /hp|telp|phone|wa|whatsapp/i]];
  const m = modal('Impor peserta', `<div id="iw"><div class="grid g2">
      <label class="dz" id="dz">${ic('upload')}<div style="font-weight:700;margin-top:6px">Pilih file Excel (.xlsx) atau CSV</div><div class="muted small">atau seret file ke sini</div><input type="file" id="fi" accept=".xlsx,.xls,.csv" hidden></label>
      <div class="card" style="box-shadow:none"><label class="f">Atau link Google Sheets</label><input class="in" id="gs" placeholder="https://docs.google.com/spreadsheets/d/..."><button class="btn sec block" style="margin-top:10px" id="gsB">Baca Sheets</button>
      <p class="muted small">Sheets harus bisa dibuka oleh akun Google pemilik aplikasi.</p></div></div>
      <p class="muted small">Kolom yang dikenali: nama, gender, tgl lahir, kontingen, klub, nomor lomba (kode seperti "U12 PA" atau nama lengkap), no HP.</p></div>`, [], { wide: true, sticky: true });
  const el = m.el;
  const parseFile = async (file) => {
    sumber = file.name;
    if (/\.csv$/i.test(file.name)) {
      const txt = await file.text();
      const sep = (txt.split('\n')[0].match(/;/g) || []).length > (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
      const arr = parseCSV(txt, sep);
      header = arr[0] || []; rows = arr.slice(1).filter((r) => r.join('').trim());
    } else {
      await muatScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const arr = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
      header = arr[0] || []; rows = arr.slice(1).filter((r) => r.join('').trim());
    }
    pemetaan();
  };
  $('#fi', el).onchange = (e) => e.target.files[0] && parseFile(e.target.files[0]).catch((x) => toast(x.message, 'err'));
  const dz = $('#dz', el);
  dz.ondragover = (e) => { e.preventDefault(); dz.style.borderColor = 'var(--orange)'; };
  dz.ondrop = (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) parseFile(f).catch((x) => toast(x.message, 'err')); };
  $('#gsB', el).onclick = (e) => aksi(e.target, async () => { const r = await api('peserta.imporSheet', { url: $('#gs', el).value }); header = r.header; rows = r.rows; sumber = 'Google Sheets'; pemetaan(); });

  function pemetaan() {
    const auto = {};
    KOLOM.forEach(([k, , re]) => { const i = header.findIndex((h, idx) => re.test(String(h)) && !Object.values(auto).includes(idx)); auto[k] = i; });
    $('#iw', el).innerHTML = `<p><b>${rows.length}</b> baris dari <b>${esc(sumber)}</b>. Cocokkan kolom:</p><div class="grid g4">${KOLOM.map(([k, l]) => `<div><label class="f">${l}${['nama', 'kontingen', 'kode_nomor'].includes(k) ? ' *' : ''}</label>
      <select class="in" data-map="${k}"><option value="-1">— tidak ada —</option>${header.map((h, i) => `<option value="${i}" ${auto[k] === i ? 'selected' : ''}>${esc(h || 'Kolom ' + (i + 1))}</option>`).join('')}</select></div>`).join('')}</div>
      <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn" id="cek">Pratinjau & periksa</button></div><div id="pv"></div>`;
    $('#cek', el).onclick = (e) => aksi(e.target, pratinjau);
  }
  const ambil = () => {
    const map = {}; $$('[data-map]', el).forEach((s) => map[s.dataset.map] = Number(s.value));
    return rows.map((r, i) => { const o = { _baris: i + 2 }; Object.keys(map).forEach((k) => { if (map[k] >= 0) o[k] = r[map[k]]; }); return o; });
  };
  async function pratinjau() {
    const data = ambil();
    let tot = { valid: 0, masalah: [], per_nomor: {} };
    for (let i = 0; i < data.length; i += 500) {
      const r = await api('peserta.impor', { rows: data.slice(i, i + 500), dryRun: true });
      tot.valid += r.valid; tot.masalah = tot.masalah.concat(r.masalah);
      Object.keys(r.per_nomor).forEach((k) => tot.per_nomor[k] = (tot.per_nomor[k] || 0) + r.per_nomor[k]);
    }
    $('#pv', el).innerHTML = `<div class="grid g2" style="margin-top:16px"><div class="card" style="box-shadow:none"><h3 style="color:var(--ok)">${tot.valid} baris valid</h3>
      <div class="row wrap" style="margin-top:8px">${Object.keys(tot.per_nomor).map((k) => `<span class="badge b-info">${esc(k)}: ${tot.per_nomor[k]}</span>`).join('')}</div></div>
      <div class="card" style="box-shadow:none"><h3 style="color:${tot.masalah.length ? 'var(--danger)' : 'var(--ok)'}">${tot.masalah.length} baris bermasalah</h3>
      <div style="max-height:220px;overflow:auto;margin-top:8px">${tot.masalah.map((x) => `<div class="small" style="padding:4px 0;border-top:1px solid var(--line)">Baris ${x.baris}: <b>${esc(x.nama || '-')}</b> — ${esc(x.alasan)}</div>`).join('')}</div></div></div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn sec" id="unduhM" ${tot.masalah.length ? '' : 'disabled'}>${ic('dl')} Unduh laporan masalah</button><button class="btn ok" id="go" ${tot.valid ? '' : 'disabled'}>Impor ${tot.valid} peserta</button></div>`;
    $('#unduhM', el).onclick = () => unduhCSV('masalah_impor.csv', [['baris', 'nama', 'alasan']].concat(tot.masalah.map((x) => [x.baris, x.nama, x.alasan])));
    $('#go', el).onclick = (e) => aksi(e.target, async () => {
      let n = 0;
      for (let i = 0; i < data.length; i += 500) { const r = await api('peserta.impor', { rows: data.slice(i, i + 500), sumber }); n += r.disimpan || 0; }
      m.close(); swrDrop('peserta'); toast(n + ' peserta diimpor', 'ok'); selesai && selesai();
    });
  }
}
/** Baca file Excel/CSV → { header, rows } (dipakai impor peserta & petugas) */
async function bacaFileTabel(file) {
  if (/\.csv$/i.test(file.name)) {
    const txt = await file.text();
    const sep = (txt.split('\n')[0].match(/;/g) || []).length > (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    const arr = parseCSV(txt.replace(/^﻿/, ''), sep);
    return { header: arr[0] || [], rows: arr.slice(1).filter((r) => r.join('').trim()) };
  }
  await muatScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  const arr = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
  return { header: arr[0] || [], rows: arr.slice(1).filter((r) => r.join('').trim()) };
}

/** Wizard impor petugas: file Excel/CSV → cocokkan kolom → pratinjau → impor → daftar PIN akun baru */
function imporPetugas(selesai) {
  let header = [], rows = [], sumber = '';
  const KOLOM = [['id_petugas', 'ID Petugas', /^id|id.?petugas|username|user|login/i], ['nama', 'Nama', /nama|name/i], ['peran', 'Peran', /peran|role|jabatan|tugas.?sebagai|posisi/i],
    ['no_hp', 'No. HP', /hp|telp|phone|wa|whatsapp/i], ['pin', 'PIN (opsional)', /pin/i], ['arena', 'Arena (opsional)', /arena|lapangan/i],
    ['stand_awal', 'Stand awal (opsional)', /stand.?awal|dari|mulai|^stand$/i], ['stand_akhir', 'Stand akhir (opsional)', /stand.?akhir|sampai|hingga/i], ['babak', 'Babak (opsional)', /babak|round/i]];
  const contoh = () => {
    const ar = (APP.boot.arena[0] || {}).nama || 'Utama Horsebow';
    const rows = [['id_petugas', 'nama', 'peran', 'no_hp', 'pin', 'arena', 'stand_awal', 'stand_akhir', 'babak'],
      ['sc01', 'Contoh Scorer', 'Scorer', '081234567890', '', ar, 1, 2, ''], ['lj01', 'Contoh Line Judge', 'Line Judge', '', '', ar, 1, 5, ''],
      ['', 'ID dikosongkan dibuat otomatis', 'Judge Entry', '', '', '', '', '', ''], ['dos01', 'Contoh DOS', 'DOS', '', '123456', '', '', '', '']];
    if (typeof unduhExcel === 'function') unduhExcel('Contoh impor petugas', [{ nama: 'Petugas', rows }]).catch(() => unduhCSV('contoh_impor_petugas.csv', rows));
    else unduhCSV('contoh_impor_petugas.csv', rows);
  };
  const m = modal('Impor petugas', `<div id="iwp"><label class="dz" id="dzp">${ic('upload')}<div style="font-weight:700;margin-top:6px">Pilih file Excel (.xlsx) atau CSV</div><div class="muted small">atau seret file ke sini</div><input type="file" id="fip" accept=".xlsx,.xls,.csv" hidden></label>
      <p class="muted small" style="margin:12px 0 4px">Kolom yang dikenali: <b>nama</b> dan <b>peran</b> (wajib), ID petugas, no HP, PIN, serta tugas stand (arena, stand awal, stand akhir, babak).</p>
      <ul class="muted small" style="margin:0 0 10px;padding-left:20px"><li>Peran boleh ditulis Scorer, Line Judge, Judge Entry, DOS, atau Admin.</li><li>ID kosong dibuat otomatis (sc01, lj01, je01, …). ID yang sudah ada akan diperbarui nama, peran, dan HP-nya; PIN-nya tidak berubah.</li><li>Akun baru mendapat PIN 6 angka (dari kolom PIN atau acak) yang tampil sekali di akhir.</li></ul>
      <button class="btn sm sec" id="cth">${ic('dl')} Unduh contoh file</button></div>`, [], { wide: true, sticky: true });
  const el = m.el;
  $('#cth', el).onclick = contoh;
  const muat = async (file) => { sumber = file.name; const t = await bacaFileTabel(file); header = t.header; rows = t.rows; if (!rows.length) throw new Error('File tidak berisi baris data.'); pemetaan(); };
  $('#fip', el).onchange = (e) => e.target.files[0] && muat(e.target.files[0]).catch((x) => toast(x.message, 'err'));
  const dz = $('#dzp', el);
  dz.ondragover = (e) => { e.preventDefault(); dz.style.borderColor = 'var(--orange)'; };
  dz.ondrop = (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) muat(f).catch((x) => toast(x.message, 'err')); };
  function pemetaan() {
    const auto = {};
    KOLOM.forEach(([k, , re]) => { auto[k] = header.findIndex((h, idx) => re.test(String(h).trim()) && !Object.values(auto).includes(idx)); });
    $('#iwp', el).innerHTML = `<p><b>${rows.length}</b> baris dari <b>${esc(sumber)}</b>. Cocokkan kolom:</p><div class="grid g3">${KOLOM.map(([k, l]) => `<div><label class="f">${l}${['nama', 'peran'].includes(k) ? ' *' : ''}</label>
      <select class="in" data-mp="${k}"><option value="-1">— tidak ada —</option>${header.map((h, i) => `<option value="${i}" ${auto[k] === i ? 'selected' : ''}>${esc(h || 'Kolom ' + (i + 1))}</option>`).join('')}</select></div>`).join('')}</div>
      <div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn" id="cekp">Pratinjau & periksa</button></div><div id="pvp"></div>`;
    $('#cekp', el).onclick = (e) => aksi(e.target, pratinjau);
  }
  const ambil = () => {
    const map = {}; $$('[data-mp]', el).forEach((x) => map[x.dataset.mp] = Number(x.value));
    return rows.map((r, i) => { const o = { _baris: i + 2 }; Object.keys(map).forEach((k) => { if (map[k] >= 0) o[k] = String(r[map[k]] == null ? '' : r[map[k]]).trim(); }); return o; });
  };
  async function pratinjau() {
    const data = ambil();
    if (data.length > 300) throw new Error('Maksimal 300 petugas per impor. Pecah file menjadi beberapa bagian.');
    const r = await api('petugas.impor', { rows: data, dryRun: true });
    const per = {}; r.pratinjau.forEach((x) => { per[x.peran] = (per[x.peran] || 0) + 1; });
    $('#pvp', el).innerHTML = `<div class="grid g2" style="margin-top:16px"><div class="card" style="box-shadow:none"><h3 style="color:var(--ok)">${r.valid} baris siap</h3>
        <p class="small" style="margin:4px 0 8px">${r.baru} akun baru · ${r.diperbarui} diperbarui${r.tugas ? ' · ' + r.tugas + ' dengan tugas stand' : ''}</p>
        <div class="row wrap">${Object.keys(per).map((k) => `<span class="badge b-info">${esc(LABEL_PERAN[k] || k)}: ${per[k]}</span>`).join('')}</div>
        <div style="max-height:200px;overflow:auto;margin-top:10px">${r.pratinjau.slice(0, 200).map((x) => `<div class="small" style="padding:3px 0;border-top:1px solid var(--line)"><code>${esc(x.id_petugas)}</code>${x.otomatis ? ' <span class="muted">(otomatis)</span>' : ''} · <b>${esc(x.nama)}</b> · ${esc(LABEL_PERAN[x.peran] || x.peran)} <span class="badge ${x.status === 'baru' ? 'b-ok' : 'b-warn'}">${x.status}</span></div>`).join('')}</div></div>
      <div class="card" style="box-shadow:none"><h3 style="color:${r.masalah.length ? 'var(--danger)' : 'var(--ok)'}">${r.masalah.length} baris bermasalah</h3>
        <div style="max-height:260px;overflow:auto;margin-top:8px">${r.masalah.map((x) => `<div class="small" style="padding:4px 0;border-top:1px solid var(--line)">Baris ${x.baris}: <b>${esc(x.nama || x.id_petugas || '-')}</b> — ${esc(x.alasan)}</div>`).join('') || '<p class="muted small">Tidak ada.</p>'}</div></div></div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn sec" id="umP" ${r.masalah.length ? '' : 'disabled'}>${ic('dl')} Unduh laporan masalah</button><button class="btn ok" id="goP" ${r.valid ? '' : 'disabled'}>Impor ${r.valid} petugas</button></div>`;
    $('#umP', el).onclick = () => unduhCSV('masalah_impor_petugas.csv', [['baris', 'id_petugas', 'nama', 'alasan']].concat(r.masalah.map((x) => [x.baris, x.id_petugas, x.nama, x.alasan])));
    $('#goP', el).onclick = (e) => aksi(e.target, async () => {
      // Kirim hanya baris yang lolos, dengan ID final dari pratinjau (termasuk ID otomatis)
      const idBaris = {}; r.pratinjau.forEach((x) => { idBaris[x.baris] = x.id_petugas; });
      const kirim = data.filter((x) => idBaris[x._baris]).map((x) => Object.assign({}, x, { id_petugas: idBaris[x._baris] }));
      let disimpan = 0, tugas = 0, pins = [];
      for (let i = 0; i < kirim.length; i += 25) {
        const h = await api('petugas.impor', { rows: kirim.slice(i, i + 25), sumber });
        disimpan += h.disimpan || 0; tugas += h.tugas_ditambah || 0; pins = pins.concat(h.pin || []);
      }
      m.close(); toast(disimpan + ' petugas diimpor' + (tugas ? ', ' + tugas + ' tugas stand' : ''), 'ok');
      if (selesai) await selesai();
      if (pins.length) tampilPinImpor(pins);
    });
  }
}
/** PIN akun baru hasil impor: tampil sekali, bisa diunduh untuk dibagikan */
function tampilPinImpor(pins) {
  const rows = [['id_petugas', 'nama', 'peran', 'pin']].concat(pins.map((x) => [x.id_petugas, x.nama, LABEL_PERAN[x.peran] || x.peran, x.pin]));
  const unduh = () => { if (typeof unduhExcel === 'function') unduhExcel('PIN petugas baru - ' + new Date().toISOString().slice(0, 10), [{ nama: 'PIN', rows }]).catch(() => unduhCSV('pin_petugas_baru.csv', rows)); else unduhCSV('pin_petugas_baru.csv', rows); };
  const m = modal(`PIN ${pins.length} petugas baru`, `<p class="small" style="margin-top:0;color:var(--danger)"><b>PIN hanya tampil sekali.</b> Unduh atau catat sekarang, lalu bagikan ke masing-masing petugas. PIN yang hilang bisa direset lewat ikon kunci.</p>
    <div class="tbl-wrap" style="max-height:50vh"><table class="tbl"><thead><tr><th>ID</th><th>Nama</th><th>Peran</th><th>PIN</th></tr></thead><tbody>${pins.map((x) => `<tr><td><code>${esc(x.id_petugas)}</code></td><td>${esc(x.nama)}</td><td>${esc(LABEL_PERAN[x.peran] || x.peran)}</td><td class="num" style="font-size:20px;letter-spacing:.12em">${esc(x.pin)}</td></tr>`).join('')}</tbody></table></div>`,
  [{ label: `${ic('dl')} Unduh daftar PIN`, cls: 'sec', onClick: () => { unduh(); return false; } }, { label: 'Sudah dicatat', cls: 'ok' }], { sticky: true, wide: true });
  return m;
}
function parseCSV(txt, sep) {
  const out = []; let row = [], cur = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; row.push(cur); out.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur || row.length) { row.push(cur); out.push(row); }
  return out;
}
function unduhCSV(nama, rows) {
  const csv = rows.map((r) => r.map((x) => '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"').join(',')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })); a.download = nama; a.click();
}

// ============================================================
// DAFTAR HADIR (F-31, F-32, F-33)
// ============================================================
route('/admin/hadir', async (p, app) => {
  const mb = adminShell(app, 'hadir', 'Daftar Hadir', isAdmin() ? `<button class="btn sm" id="scanB">${ic('qr')} Pindai QR</button><button class="btn sm sec" id="mejaB">QR Meja</button>` : '');
  let data = { peserta: [], rekap: [] }, q = '', fk = '';
  mb.innerHTML = `<div class="grid g4" id="rk"></div><div class="card pad0" style="margin-top:20px"><div class="row wrap" style="padding:14px 16px;gap:10px"><input class="in grow" id="hq" placeholder="Cari nama / kontingen…" style="min-width:200px"><div style="min-width:220px">${pilihNomor('hk', '', { semua: true })}</div>
    <button class="btn sm sec" id="unduh">${ic('dl')} Ekspor CSV</button></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>No</th><th>Nama</th><th>Kontingen</th><th>Nomor</th><th>Status</th><th>Hadir</th><th></th></tr></thead><tbody id="ht"></tbody></table></div></div>`;
  const render = () => {
    $('#rk').innerHTML = data.rekap.map((r) => `<div class="card"><div class="row between"><b class="num" style="font-size:22px">${esc(r.kode)}</b><span class="small muted">${r.hadir}/${r.total}</span></div><div class="prog ${r.hadir === r.total ? 'done' : ''}" style="margin-top:10px"><i style="width:${r.total ? r.hadir / r.total * 100 : 0}%"></i></div></div>`).join('');
    const ql = q.toLowerCase();
    $('#ht').innerHTML = data.peserta.filter((x) => (!fk || x.kode_nomor === fk) && (!ql || (x.nama + ' ' + x.kontingen).toLowerCase().includes(ql))).slice(0, 600).map((x) => `<tr>
      <td class="num">${esc(x.no_urut)}</td><td><b>${esc(x.nama)}</b></td><td>${esc(x.kontingen)}</td><td>${esc(x.kode_nomor)}</td><td>${esc(x.status)}</td>
      <td>${x.hadir ? `<span class="badge b-ok">✓ ${fmtJam(x.hadir)} · ${esc(x.metode)}</span>` : '<span class="badge">Belum</span>'}</td>
      <td style="white-space:nowrap">${isAdmin() ? (x.hadir ? `<button class="btn sm ghost" data-b="${x.id_peserta}">Batal</button>` : `<button class="btn sm ok" data-h="${x.id_peserta}">Hadir</button> ${x.status === 'aktif' ? `<button class="btn sm ghost" data-dns="${x.id_peserta}">DNS</button>` : ''}`) : ''}</td></tr>`).join('');
  };
  const load = (force) => swr('hadir', () => api('hadir.daftar'), (d) => { data = d; render(); }, { ttl: 10000, force });
  $('#hq').oninput = (e) => { q = e.target.value; render(); };
  $('#hk').onchange = (e) => { fk = e.target.value; render(); };
  $('#unduh').onclick = () => unduhCSV('daftar_hadir.csv', [['no', 'nama', 'kontingen', 'nomor', 'status', 'hadir', 'metode']].concat(data.peserta.map((x) => [x.no_urut, x.nama, x.kontingen, x.kode_nomor, x.status, x.hadir, x.metode])));
  mb.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.h) { const id = b.dataset.h; const x = data.peserta.find((y) => y.id_peserta === id); x.hadir = new Date().toISOString(); x.metode = 'manual'; render(); // optimistic
      api('hadir.catat', { id_peserta: id }).then(() => load(true)).catch((er) => { toast(er.message, 'err'); x.hadir = ''; render(); }); }
    if (b.dataset.b) { await aksi(b, () => api('hadir.batal', { id_peserta: b.dataset.b })); load(true); }
    if (b.dataset.dns) { if (await konfirmasi('Tandai DNS', 'Peserta tidak akan diikutkan saat generate bantalan.', 'Tandai DNS', 'danger')) { await aksi(b, () => api('peserta.status', { id_peserta: b.dataset.dns, status: 'DNS', alasan: 'Tidak hadir' }), 'Ditandai DNS'); load(true); } }
  });
  const sb = $('#scanB'); if (sb) sb.onclick = () => pemindaiQR(async (teks) => { const r = await api('hadir.catat', { token_qr: teks }); load(true); return r; });
  const mj = $('#mejaB'); if (mj) mj.onclick = async () => {
    const r = await api('hadir.kodeMeja');
    const url = location.href.split('#')[0] + '#/checkin?meja=' + r.kode;
    await muatScript('https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js');
    const md = modal('QR Meja Registrasi', `<p class="muted" style="margin-top:0">Cetak dan tempel di meja registrasi. Peserta memindai lalu memilih namanya.</p><div id="qrm" style="display:flex;justify-content:center;padding:12px"></div><p class="small" style="word-break:break-all">${esc(url)}</p>`, [{ label: ic('print') + ' Cetak', cls: 'sec', onClick: () => { window.print(); return false; } }]);
    new QRCode($('#qrm', md.el), { text: url, width: 240, height: 240 });
  };
  await load();
  poll(() => load(true), 20000);
}, { peran: ['admin', 'dos'] });

/** Pemindai QR kamera: BarcodeDetector bawaan, cadangan jsQR. onScan(teks) → hasil {nama,...} */
async function pemindaiQR(onScan) {
  const m = modal('Pindai QR Peserta', `<div class="scan"><video id="vd" playsinline muted></video><div class="frame"></div></div><div id="hs" style="margin-top:12px;min-height:60px"></div>`, [], { noFocus: true });
  let stream, aktif = true, terakhir = '', jeda = 0;
  const v = $('#vd', m.el);
  const tutup = () => { aktif = false; if (stream) stream.getTracks().forEach((t) => t.stop()); };
  $('[data-x]', m.el).addEventListener('click', tutup);
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
  catch (e) { $('#hs', m.el).innerHTML = '<p style="color:var(--danger)">Kamera tidak bisa diakses. Izinkan kamera atau gunakan centang manual.</p>'; return; }
  v.srcObject = stream; await v.play();
  let detector = null;
  if ('BarcodeDetector' in window) { try { detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { } }
  if (!detector) await muatScript('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js');
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  const loop = async () => {
    if (!aktif || !document.body.contains(v)) return tutup();
    let teks = null;
    try {
      if (detector) { const r = await detector.detect(v); if (r[0]) teks = r[0].rawValue; }
      else if (v.videoWidth) { cv.width = v.videoWidth; cv.height = v.videoHeight; cx.drawImage(v, 0, 0); const img = cx.getImageData(0, 0, cv.width, cv.height); const c = jsQR(img.data, img.width, img.height); if (c) teks = c.data; }
    } catch (e) { }
    if (teks && (teks !== terakhir || Date.now() > jeda)) {
      terakhir = teks; jeda = Date.now() + 3000; vib(40);
      try {
        const r = await onScan(teks);
        $('#hs', m.el).innerHTML = `<div class="lead flash-ok"><span style="color:var(--ok)">${ic('checkc')}</span><div class="grow"><b>${esc(r.nama)}</b><div class="small muted">${esc(r.kontingen)} · ${esc(r.kode_nomor)}</div></div><span class="badge ${r.sudah ? 'b-warn' : 'b-ok'}">${r.sudah ? 'Sudah hadir ' + fmtJam(r.waktu) : 'Hadir ✓'}</span></div>`;
      } catch (e) { $('#hs', m.el).innerHTML = `<p style="color:var(--danger);font-weight:600">${esc(e.message)}</p>`; }
    }
    requestAnimationFrame(() => setTimeout(loop, 120));
  };
  loop();
}

// ============================================================
// STAND & PETUGAS (F-05, F-20 s.d. F-23)
// ============================================================
route('/admin/stand', async (p, app) => {
  const mb = adminShell(app, 'stand', 'Stand & Petugas');
  let arena = arenaPilih('st_arena'), stands = [], petugas = [];
  let pq = '', pf = '', ps = '', ptampil = [];
  const pilihP = new Set();
  /** Isi tabel petugas sesuai kotak cari & saringan peran (tanpa menggambar ulang seluruh halaman) */
  const renderPetugas = () => {
    const tb = $('#ptb'); if (!tb) return;
    const q = pq.trim().toLowerCase();
    const ada = new Set(petugas.map((x) => x.id_petugas)); [...pilihP].forEach((id) => { if (!ada.has(id)) pilihP.delete(id); });
    ptampil = petugas.filter((x) => (!pf || x.peran === pf) && (!ps || (ps === 'aktif') === !!x.aktif) && (!q || [x.id_petugas, x.nama, LABEL_PERAN[x.peran], x.peran, x.no_hp].join(' ').toLowerCase().includes(q)));
    const adm = isAdmin();
    tb.innerHTML = ptampil.map((x) => `<tr style="${x.aktif ? '' : 'opacity:.5'}">${adm ? `<td><input type="checkbox" data-pc="${esc(x.id_petugas)}" ${pilihP.has(x.id_petugas) ? 'checked' : ''}></td>` : ''}<td><b>${esc(x.nama)}</b>${x.aktif ? '' : ' <span class="badge">nonaktif</span>'}<div><code class="pid">${esc(x.id_petugas)}</code></div></td><td><span class="badge b-info">${esc(LABEL_PERAN[x.peran])}</span></td>
        <td>${x.tugas.filter((t) => t.arena === arena).map((t) => `<span class="badge" style="margin:2px">Stand ${t.stand_awal}–${t.stand_akhir}${t.babak ? ' · ' + esc(t.babak) : ''} ${adm ? `<a href="javascript:void(0)" data-th="${t.id}" style="color:var(--danger);text-decoration:none">×</a>` : ''}</span>`).join('') || '<span class="muted small">—</span>'}</td>
        ${adm ? `<td class="aksi"><button class="btn sm ghost" data-tg="${esc(x.id_petugas)}" title="Tambah tugas stand">+ Tugas</button><button class="btn sm ghost ik" data-pe="${esc(x.id_petugas)}" title="Ubah petugas">${ic('edit')}</button><button class="btn sm ghost ik" data-pin="${esc(x.id_petugas)}" title="Reset PIN">${ic('key')}</button><button class="btn sm ghost ik" data-phap="${esc(x.id_petugas)}" title="Hapus petugas" style="color:var(--danger)">${ic('trash')}</button></td>` : ''}</tr>`).join('')
      || `<tr><td colspan="${adm ? 5 : 3}" class="empty">${petugas.length ? 'Tidak ada petugas yang cocok.' : 'Belum ada petugas. Klik + Petugas atau Impor.'}</td></tr>`;
    const c = $('#pcnt'); if (c) c.textContent = (ptampil.length === petugas.length ? petugas.length : ptampil.length + ' dari ' + petugas.length) + ' petugas';
    perbaruiPilihP();
  };
  const perbaruiPilihP = () => {
    const bar = $('#pSel');
    if (bar) {
      const pil = petugas.filter((x) => pilihP.has(x.id_petugas)), nA = pil.filter((x) => x.aktif).length, nN = pil.length - nA;
      bar.hidden = !pilihP.size; $('#pSelN').textContent = pilihP.size + ' dipilih';
      const off = $('#pOff'), on = $('#pOn');
      off.hidden = !nA; off.innerHTML = `${ic('lock')} Nonaktifkan (${nA})`;
      on.hidden = !nN; on.innerHTML = `${ic('unlock')} Aktifkan (${nN})`;
      $('#pDel').innerHTML = `${ic('trash')} Hapus terpilih (${pilihP.size})`;
    }
    const a = $('#pAll'); if (a) { const n = ptampil.filter((x) => pilihP.has(x.id_petugas)).length; a.checked = !!ptampil.length && n === ptampil.length; a.indeterminate = n > 0 && n < ptampil.length; }
  };
  /** Aktifkan / nonaktifkan banyak petugas sekaligus (akun nonaktif tidak bisa login; data & tugasnya tetap) */
  const aturAktif = async (aktif, btn) => {
    const pil = petugas.filter((x) => pilihP.has(x.id_petugas) && !!x.aktif !== aktif);
    if (!pil.length) return;
    const daftar = pil.slice(0, 8).map((x) => esc(x.nama)).join(', ') + (pil.length > 8 ? ` dan ${pil.length - 8} lainnya` : '');
    const ok = await konfirmasi(aktif ? `Aktifkan ${pil.length} petugas` : `Nonaktifkan ${pil.length} petugas`,
      `${daftar}.<br><br>${aktif ? 'Mereka bisa login lagi dengan PIN lama.' : 'Mereka tidak bisa login, dan yang sedang login langsung keluar. Skor, tugas stand, dan PIN tetap tersimpan, jadi bisa diaktifkan lagi kapan saja.'}`,
      aktif ? 'Aktifkan' : 'Nonaktifkan', aktif ? '' : 'danger');
    if (!ok) return;
    let r; try { r = await aksi(btn, () => api('petugas.aktif', { ids: pil.map((x) => x.id_petugas), aktif })); } catch (er) { return; }
    pilihP.clear(); swrDrop('petugas'); await load(true);
    const tolak = r.ditolak.length ? ' ' + r.ditolak.map((x) => x.id_petugas + ' tidak diubah (' + x.alasan + ')').join(', ') + '.' : '';
    toast(r.diubah + ' petugas ' + (aktif ? 'diaktifkan' : 'dinonaktifkan') + '.' + tolak, r.ditolak.length ? 'err' : 'ok', r.ditolak.length ? 6000 : 3000);
  };
  /** Hapus satu atau banyak petugas: cek dulu jejak datanya, lalu konfirmasi dengan mengetik HAPUS / ID */
  const hapusPetugas = async (ids, btn) => {
    let c; try { c = await aksi(btn, () => api('petugas.hapus', { ids, cek: true })); } catch (er) { return; }
    const satu = ids.length === 1 && c.boleh.length === 1, kunci = satu ? c.boleh[0].id_petugas : 'HAPUS';
    const jejakSkor = c.boleh.filter((x) => x.skor || x.shoot_off), totTugas = c.boleh.reduce((a, x) => a + x.tugas, 0);
    const daftar = c.boleh.slice(0, 10).map((x) => `<li><b>${esc(x.nama)}</b> <span class="muted small">(${esc(x.id_petugas)}, ${esc(LABEL_PERAN[x.peran] || x.peran)}${x.skor ? ', ' + x.skor + ' seri skor' : ''}${x.shoot_off ? ', ' + x.shoot_off + ' panah shoot off' : ''})</span></li>`).join('') + (c.boleh.length > 10 ? `<li class="muted">…dan ${c.boleh.length - 10} lainnya</li>` : '');
    const tolak = c.ditolak.length ? `<p class="small" style="color:var(--danger);margin:0 0 10px">Tidak ikut dihapus: ${c.ditolak.map((x) => esc(x.id_petugas) + ' (' + esc(x.alasan) + ')').join(', ')}.</p>` : '';
    if (!c.boleh.length) return modal('Tidak bisa dihapus', tolak || '<p>Tidak ada petugas yang bisa dihapus.</p>', [{ label: 'Tutup', cls: 'sec' }]);
    modal(satu ? 'Hapus petugas' : `Hapus ${c.boleh.length} petugas`, `<p style="margin-top:0">${satu ? 'Akun ini dihapus' : 'Akun-akun ini dihapus'} secara permanen:</p><ul style="margin:0 0 10px;padding-left:20px;max-height:220px;overflow:auto">${daftar}</ul>${tolak}
      <ul class="small" style="margin:0 0 12px;padding-left:20px;color:var(--text-2)"><li>Langsung tidak bisa login dan keluar dari semua perangkat.</li>${totTugas ? `<li>${totTugas} tugas stand ikut dihapus.</li>` : ''}
        <li>${jejakSkor.length ? `${jejakSkor.length === 1 && satu ? 'Akun ini pernah menginput ' + [c.boleh[0].skor ? c.boleh[0].skor + ' seri skor' : '', c.boleh[0].shoot_off ? c.boleh[0].shoot_off + ' panah shoot off' : ''].filter(Boolean).join(' dan ') : jejakSkor.length + ' akun pernah menginput skor'}. Data itu <b>tidak</b> ikut terhapus; bersihkan terpisah bila itu data uji coba.` : 'Belum ada skor yang diinput akun ini.'}</li>
        <li>Tercatat di Audit Log. ID yang sama boleh dibuat lagi nanti.</li></ul>
      <label class="f">Ketik <b>${esc(kunci)}</b> untuk memastikan</label><input class="in" id="phK" autocomplete="off" placeholder="${esc(kunci)}">
      <label class="f" style="margin-top:10px">Alasan (opsional)</label><input class="in" id="phA" placeholder="mis. akun uji coba / salah ketik">`,
    [{ label: 'Batal', cls: 'sec' }, { label: 'Hapus permanen', cls: 'danger', onClick: async (el) => {
      const ketik = $('#phK', el).value.trim();
      if (satu ? ketik.toLowerCase() !== kunci : ketik.toUpperCase() !== 'HAPUS') { toast(satu ? 'Ketik ID petugas persis untuk menghapus.' : 'Ketik HAPUS untuk menghapus.', 'err'); return false; }
      const r = await api('petugas.hapus', { ids: c.boleh.map((x) => x.id_petugas), alasan: $('#phA', el).value.trim() });
      c.boleh.forEach((x) => pilihP.delete(x.id_petugas));
      swrDrop('petugas'); await load(true);
      toast(r.dihapus + ' petugas dihapus' + (r.ditolak.length ? '. ' + r.ditolak.length + ' tidak dihapus.' : ''), r.ditolak.length ? 'err' : 'ok', r.ditolak.length ? 6000 : 3000);
    } }], { wide: !satu });
  };
  const render = () => {
    if (!APP.boot.arena.some((a) => a.id_arena === arena)) arena = arenaPilih('st_arena');
    const ar = APP.boot.arena.find((a) => a.id_arena === arena) || {};
    const sa = stands.filter((s) => s.arena === arena);
    const pakai = APP.boot.nomor.filter((n) => n.arena === arena).map((n) => n.kode);
    if (!APP.boot.arena.length) {
      mb.innerHTML = `<div class="card empty">${ic('grid')}<h3>Belum ada arena</h3><p>Buat arena sesuai lapangan, misalnya <b>Utama Horsebow</b>, <b>Utama Jemparingan</b>, <b>Eksibisi U9</b>, <b>Eksibisi Zhamby</b>. Tiap arena punya penomoran & jumlah stand sendiri (tanpa batas 40).</p>${isAdmin() ? `<button class="btn" id="arAdd">${ic('plus')} Arena</button>` : ''}</div>`;
      return;
    }
    mb.innerHTML = `<div class="row between wrap" style="margin-bottom:16px;gap:10px"><div class="row wrap" style="gap:8px"><div class="seg" id="seg">${APP.boot.arena.map((a) => `<button data-a="${esc(a.id_arena)}" class="${a.id_arena === arena ? 'on' : ''}">${esc(a.nama)}</button>`).join('')}</div>
        ${isAdmin() ? `<button class="btn sm sec" id="arAdd">${ic('plus')} Arena</button><button class="btn sm ghost" id="arEd" title="Ubah arena">${ic('edit')}</button><button class="btn sm ghost" id="arDel" title="Hapus arena" style="color:var(--danger)">Hapus</button>` : ''}</div>
      ${isAdmin() ? `<div class="row"><label class="f" style="margin:0">Jumlah stand</label><input class="in" type="number" min="0" max="999" id="jml" value="${sa.filter((s) => s.status !== 'cadangan').length || ar.jumlah_stand || 0}" style="width:90px"><button class="btn sm" id="jmlB">Terapkan</button><button class="btn sm sec" id="rgB">Atur rentang</button></div>` : ''}</div>
    <p class="muted small" style="margin:-6px 0 14px">${esc(ar.keterangan || '')}${pakai.length ? ` · Nomor lomba di arena ini: <b>${pakai.map(esc).join(', ')}</b>` : ' · <span style="color:var(--warn)">Belum ada nomor lomba yang memakai arena ini</span> (atur di Event & Nomor Lomba).'}</p>
    <div class="grid g2 g-stand"><div class="card" style="min-width:0"><div class="card-h"><div><h3>Stand Bantalan</h3><p>Tandai rusak/cadangan & peruntukan nomor lomba (kosong = semua)</p></div>${isAdmin() ? `<button class="btn sm sec" id="pindahB">${ic('swap')} Pindah stand rusak</button>` : ''}</div>
      <div class="tbl-wrap" style="max-height:60vh"><table class="tbl"><thead><tr><th>No</th><th>Status</th><th style="white-space:normal">Peruntukan (kode, pisah koma)</th></tr></thead><tbody>
      ${sa.map((s) => `<tr><td class="num" style="font-size:18px">${s.no_stand}</td><td><select class="in" data-st="${esc(s.id_stand)}" ${isAdmin() ? '' : 'disabled'} style="width:112px">${['aktif', 'rusak', 'cadangan'].map((x) => `<option ${x === s.status ? 'selected' : ''}>${x}</option>`).join('')}</select></td>
        <td><input class="in" data-per="${esc(s.id_stand)}" value="${esc(s.kode_nomor_peruntukan || '')}" placeholder="semua" size="8" ${isAdmin() ? '' : 'disabled'}></td></tr>`).join('')}</tbody></table></div></div>
    <div class="card" style="min-width:0"><div class="card-h" style="margin-bottom:10px"><div><h3>Petugas</h3><p>Scorer per stand, line judge 1 per N stand, judge entry per arena</p></div></div>
      ${isAdmin() ? `<div class="ptool"><button class="btn sm" id="pAdd">${ic('plus')} Petugas</button><button class="btn sm sec" id="pImp">${ic('upload')} Impor</button><button class="btn sm sec" id="autoLJ">Bagi line judge</button></div>` : ''}
      <div class="row wrap" style="gap:8px;margin-bottom:10px"><input class="in grow" id="pq" placeholder="Cari ID, nama, peran, no. HP…" value="${esc(pq)}" style="min-width:180px">
        <select class="in" id="pf" style="width:auto"><option value="">Semua peran</option>${Object.keys(LABEL_PERAN).map((k) => `<option value="${k}" ${pf === k ? 'selected' : ''}>${LABEL_PERAN[k]}</option>`).join('')}</select>
        <select class="in" id="ps" style="width:auto"><option value="">Semua status</option><option value="aktif" ${ps === 'aktif' ? 'selected' : ''}>Aktif</option><option value="nonaktif" ${ps === 'nonaktif' ? 'selected' : ''}>Nonaktif</option></select>
        <span class="muted small" id="pcnt"></span></div>
      ${isAdmin() ? `<div class="psel" id="pSel" hidden><b id="pSelN"></b><button class="btn sm sec" id="pOff"></button><button class="btn sm sec" id="pOn"></button><button class="btn sm danger" id="pDel"></button><button class="btn sm ghost" id="pClr">Batal pilih</button></div>` : ''}
      <div class="tbl-wrap" style="max-height:60vh"><table class="tbl tbl-p"><thead><tr>${isAdmin() ? '<th style="width:34px"><input type="checkbox" id="pAll" title="Pilih semua yang tampil"></th>' : ''}<th>Nama / ID</th><th>Peran</th><th style="white-space:normal">Tugas <span style="font-weight:500">· ${esc(ar.nama || arena)}</span></th>${isAdmin() ? '<th class="aksi"></th>' : ''}</tr></thead><tbody id="ptb"></tbody></table></div>
      <button class="btn sm sec" style="margin-top:12px" id="cetakP">${ic('print')} Ekspor daftar petugas (CSV)</button></div></div>`;
    renderPetugas();
  };
  const load = async (force) => {
    await Promise.all([
      swr('stand', () => apiB('stand.daftar', {}), (d) => { stands = d; }, { ttl: 15000, force }),
      swr('petugas', () => apiB('petugas.daftar', {}), (d) => { petugas = d; }, { ttl: 15000, force })
    ]);
    render();
  };
  const formArena = (a) => modal(a ? 'Ubah arena' : 'Tambah arena', `<div class="stack">
      <div><label class="f">Nama arena</label><input class="in" id="aN" value="${esc(a ? a.nama : '')}" placeholder="mis. Utama Jemparingan"></div>
      <div><label class="f">Keterangan (opsional)</label><input class="in" id="aK" value="${esc(a ? a.keterangan || '' : '')}" placeholder="mis. Bantalan jerami bundar, lapangan barat"></div>
      ${a ? '' : '<div><label class="f">Jumlah stand</label><input class="in" type="number" id="aJ" min="0" max="999" value="20"><p class="muted small">Bisa diubah kapan saja, tanpa batas 40.</p></div>'}</div>`,
  [{ label: 'Batal', cls: 'sec' }, { label: 'Simpan', onClick: async (el) => {
    const r = await apiTulisBoot('master.arena', { id_arena: a ? a.id_arena : '', nama: $('#aN', el).value.trim(), keterangan: $('#aK', el).value.trim(), jumlah_stand: a ? undefined : Number($('#aJ', el).value) });
    arena = r.id_arena; LS.set('st_arena', arena); swrDrop('stand'); await load(true); toast(a ? 'Arena diperbarui' : 'Arena ditambahkan', 'ok');
  } }]);
  const formRentang = () => {
    const nomor = APP.boot.nomor;
    modal('Atur rentang stand', `<div class="stack">
      <div class="row"><div class="grow"><label class="f">Dari stand</label><input class="in" type="number" id="rA" value="1" min="1"></div><div class="grow"><label class="f">Sampai stand</label><input class="in" type="number" id="rB" value="${stands.filter((s) => s.arena === arena).length || 1}" min="1"></div></div>
      <div><label class="f">Peruntukan nomor lomba</label><div class="stack" style="max-height:200px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:8px">
        ${nomor.map((n) => `<label class="chk"><input type="checkbox" data-rk="${esc(n.kode)}"> <b>${esc(n.kode)}</b> <span class="muted small">${esc(n.nama)} · ${esc(n.target_face || '')}</span></label>`).join('')}</div>
        <label class="chk" style="margin-top:6px"><input type="checkbox" id="rP" checked> Terapkan peruntukan (tanpa centang nomor = boleh semua nomor)</label></div>
      <div><label class="f">Status</label><select class="in" id="rS"><option value="">Tidak diubah</option><option>aktif</option><option>rusak</option><option>cadangan</option></select></div></div>`,
    [{ label: 'Batal', cls: 'sec' }, { label: 'Terapkan', onClick: async (el) => {
      const d = { arena, dari: Number($('#rA', el).value), sampai: Number($('#rB', el).value) };
      if ($('#rP', el).checked) d.peruntukan = $$('[data-rk]', el).filter((x) => x.checked).map((x) => x.dataset.rk).join(',');
      if ($('#rS', el).value) d.status = $('#rS', el).value;
      const r = await api('stand.rentang', d); swrDrop('stand'); await load(true); toast(r.diubah + ' stand diperbarui', 'ok');
    } }], { wide: true });
  };
  const tampilPin = (r) => modal('PIN petugas', `<p>Bagikan PIN ini kepada <b>${esc(r.id_petugas)}</b>. PIN hanya tampil sekali.</p><div class="num" style="font-size:56px;text-align:center;letter-spacing:.2em">${esc(r.pin)}</div>`, [{ label: 'Sudah dicatat', cls: 'ok' }], { sticky: true });
  const formPetugas = (x) => modal(x ? 'Ubah petugas' : 'Tambah petugas', `<div class="stack"><div><label class="f">ID Petugas (untuk login)</label><input class="in" id="fI" value="${esc(x ? x.id_petugas : '')}" ${x ? 'disabled' : ''} placeholder="mis. scorer12"></div>
    <div><label class="f">Nama</label><input class="in" id="fN" value="${esc(x ? x.nama : '')}"></div>
    <div><label class="f">Peran</label><select class="in" id="fP">${Object.keys(LABEL_PERAN).map((k) => `<option value="${k}" ${x && x.peran === k ? 'selected' : ''}>${LABEL_PERAN[k]}</option>`).join('')}</select></div>
    <div><label class="f">No. HP</label><input class="in" id="fH" value="${esc(x ? x.no_hp : '')}"></div>${x ? `<label class="chk"><input type="checkbox" id="fA" ${x.aktif ? 'checked' : ''}> Aktif</label>` : ''}</div>`,
  [{ label: 'Batal', cls: 'sec' }, { label: 'Simpan', onClick: async (el) => {
    const r = await api('petugas.simpan', { id_petugas: $('#fI', el).value, nama: $('#fN', el).value, peran: $('#fP', el).value, no_hp: $('#fH', el).value, aktif: x ? $('#fA', el).checked : true });
    swrDrop('petugas'); await load(true); if (r.pin) tampilPin(r); else toast('Tersimpan', 'ok');
  } }]);
  mb.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-a]'); if (t && t.closest('#seg')) { arena = t.dataset.a; LS.set('st_arena', arena); return render(); }
    const b = e.target.closest('button,a'); if (!b) return;
    if (b.id === 'arAdd' || b.id === 'arEd') return formArena(b.id === 'arEd' ? APP.boot.arena.find((a) => a.id_arena === arena) : null);
    if (b.id === 'arDel') {
      const ar = APP.boot.arena.find((a) => a.id_arena === arena); if (!ar) return;
      if (!(await konfirmasi('Hapus arena', `Hapus arena <b>${esc(ar.nama)}</b> beserta seluruh standnya? Hanya bisa bila tidak ada nomor lomba yang memakainya.`, 'Hapus', 'danger'))) return;
      try { await aksi(b, () => apiTulisBoot('master.arenaHapus', { id_arena: arena }), 'Arena dihapus'); } catch (er) { return; }
      swrDrop('stand'); swrDrop('petugas'); arena = arenaPilih('st_arena'); return load(true);
    }
    if (b.id === 'rgB') return formRentang();
    if (b.id === 'jmlB') { stands = await aksi(b, () => apiTulisBoot('stand.buat', { arena, jumlah: Number($('#jml').value) }), 'Jumlah stand diperbarui'); swrDrop('stand'); return load(true); }
    if (b.id === 'pAdd') return formPetugas(null);
    if (b.id === 'autoLJ') {
      const n = await tanya('Bagi line judge otomatis', 'Jumlah stand per line judge', { nilai: APP.boot.pengaturan.JML_STAND_PER_LINE_JUDGE || 5, ok: 'Bagi', info: 'Pembagian lama line judge di arena ini akan diganti. Tetap bisa diedit manual.' });
      if (!n) return;
      const r = await aksi(b, () => api('tugas.autoLine', { arena, per: Number(n) }), 'Line judge dibagi');
      if (r.stand_tanpa_pengawas) toast(r.stand_tanpa_pengawas + ' stand belum punya line judge (petugas kurang).', 'err', 6000);
      swrDrop('petugas'); return load(true);
    }
    if (b.id === 'pindahB') {
      modal('Pindah stand rusak', `<p class="muted" style="margin-top:0">Seluruh isi stand (pegiat + skor) dipindah ke stand cadangan. Stand asal ditandai rusak, berita acara insiden dibuat otomatis.</p>
        <div class="row"><div class="grow"><label class="f">Dari stand</label><input class="in" type="number" id="pdD"></div><div class="grow"><label class="f">Ke stand</label><input class="in" type="number" id="pdK"></div></div><label class="f" style="margin-top:10px">Alasan</label><input class="in" id="pdA">`,
      [{ label: 'Batal', cls: 'sec' }, { label: 'Pindahkan', cls: 'danger', onClick: async (el) => { const r = await api('bantalan.pindahStand', { arena, dari: $('#pdD', el).value, ke: $('#pdK', el).value, alasan: $('#pdA', el).value }); toast(r.dipindah + ' slot dipindah', 'ok'); swrDrop('stand'); load(true); } }]);
      return;
    }
    if (b.id === 'cetakP') return unduhCSV('petugas.csv', [['id', 'nama', 'peran', 'arena', 'stand_awal', 'stand_akhir', 'babak']].concat(...petugas.map((x) => x.tugas.length ? x.tugas.map((t) => [x.id_petugas, x.nama, LABEL_PERAN[x.peran], t.arena, t.stand_awal, t.stand_akhir, t.babak]) : [[x.id_petugas, x.nama, LABEL_PERAN[x.peran], '', '', '', '']])));
    if (b.dataset.pe) return formPetugas(petugas.find((x) => x.id_petugas === b.dataset.pe));
    if (b.dataset.pin) { if (await konfirmasi('Reset PIN', 'Buat PIN baru untuk ' + b.dataset.pin + '? Sesi lamanya akan berakhir.', 'Reset PIN')) tampilPin(await aksi(b, () => api('petugas.resetPin', { id_petugas: b.dataset.pin }))); return; }
    if (b.dataset.phap) return hapusPetugas([b.dataset.phap], b);
    if (b.id === 'pDel') return hapusPetugas([...pilihP], b);
    if (b.id === 'pOff') return aturAktif(false, b);
    if (b.id === 'pOn') return aturAktif(true, b);
    if (b.id === 'pClr') { pilihP.clear(); return renderPetugas(); }
    if (b.id === 'pImp') return imporPetugas(async () => { swrDrop('petugas'); await load(true); });
    if (b.dataset.th) { await aksi(null, () => api('tugas.hapus', { id: b.dataset.th })); swrDrop('petugas'); return load(true); }
    if (b.dataset.tg) {
      modal('Tugas ' + b.dataset.tg, `<div class="stack"><div class="row"><div class="grow"><label class="f">Stand awal</label><input class="in" type="number" id="tA" value="1"></div><div class="grow"><label class="f">Stand akhir</label><input class="in" type="number" id="tB" value="1"></div></div>
        <div><label class="f">Babak (kosong = semua babak)</label><select class="in" id="tC"><option value="">Semua babak</option>${['KUAL', 'R32', 'R30', 'R10', 'E16', 'E8', 'E4', 'BRZ', 'FIN'].map((x) => `<option>${x}</option>`).join('')}</select></div>
        <p class="muted small">Arena: ${esc(arena)}. Scorer hanya bisa input skor untuk stand dalam rentang ini.</p></div>`,
      [{ label: 'Batal', cls: 'sec' }, { label: 'Simpan', onClick: async (el) => { await api('tugas.simpan', { id_petugas: b.dataset.tg, arena, stand_awal: $('#tA', el).value, stand_akhir: $('#tB', el).value, babak: $('#tC', el).value }); swrDrop('petugas'); load(true); } }]);
    }
  });
  mb.addEventListener('input', (e) => { if (e.target.id === 'pq') { pq = e.target.value; renderPetugas(); } });
  mb.addEventListener('change', async (e) => {
    const s = e.target;
    if (s.id === 'pf') { pf = s.value; return renderPetugas(); }
    if (s.id === 'ps') { ps = s.value; return renderPetugas(); }
    if (s.id === 'pAll') { ptampil.forEach((x) => { if (s.checked) pilihP.add(x.id_petugas); else pilihP.delete(x.id_petugas); }); $$('[data-pc]', mb).forEach((c) => { c.checked = s.checked; }); return perbaruiPilihP(); }
    if (s.dataset.pc) { if (s.checked) pilihP.add(s.dataset.pc); else pilihP.delete(s.dataset.pc); return perbaruiPilihP(); }
    if (s.dataset.st) { await aksi(null, () => api('stand.simpan', { id_stand: s.dataset.st, status: s.value }), 'Status stand disimpan'); swrDrop('stand'); }
    if (s.dataset.per !== undefined) { await aksi(null, () => api('stand.simpan', { id_stand: s.dataset.per, kode_nomor_peruntukan: s.value.trim() }), 'Peruntukan disimpan'); swrDrop('stand'); }
  });
  await load();
}, { peran: ['admin', 'dos'] });

// ============================================================
// GENERATE BANTALAN (F-10 s.d. F-19)
// ============================================================
route('/admin/bantalan', async (p, app) => {
  const mb = adminShell(app, 'bantalan', 'Generate Nomor Bantalan');
  let kode = qparam('kode') || LS.get('bt_kode', APP.boot.nomor[0].kode);
  let babak = qparam('babak') || LS.get('bt_babak_' + kode, 'KUAL');
  let data = null, sel = null;
  const gabung = () => LS.get('bt_gabung', []);
  const render = () => {
    const n = NOMOR(kode), f = FORMATS(kode).find((x) => x.babak === babak) || {};
    const kodes = babak === 'KUAL' ? [kode].concat(gabung().filter((k) => k !== kode && NOMOR(k).arena === n.arena)) : [kode];
    const st = data ? data.status : [];
    const draft = st.some((s) => s.status === 'draft'), terbit = st.length && st.every((s) => s.status === 'berjalan' || s.status === 'dikunci');
    const bentrok = data ? data.stands.filter((s) => s.validasi === 'BENTROK') : [];
    mb.innerHTML = `<div class="grid" style="grid-template-columns:320px 1fr;align-items:start" id="bgrid">
      <div class="card stack"><h3>${ic('gear')} Pengaturan</h3>
        <div><label class="f">Nomor lomba</label>${pilihNomor('bK', kode)}</div>
        <div><label class="f">Babak</label>${pilihBabak('bB', kode, babak)}</div>
        ${babak === 'KUAL' ? `<div><label class="f">Generate bersama (arena sama)</label><div class="stack" style="max-height:160px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:8px">${APP.boot.nomor.filter((x) => x.arena === n.arena && x.kode !== kode).map((x) => `<label class="chk"><input type="checkbox" data-gb="${esc(x.kode)}" ${gabung().includes(x.kode) ? 'checked' : ''}> ${esc(x.kode)}</label>`).join('')}</div></div>
        <div><label class="f">Putra & putri</label><div class="seg" id="mode"><button data-m="bersamaan" class="${LS.get('bt_mode', APP.boot.pengaturan.MODE_MAIN || 'bersamaan') === 'bersamaan' ? 'on' : ''}">Bersamaan</button><button data-m="bergantian" class="${LS.get('bt_mode', APP.boot.pengaturan.MODE_MAIN) === 'bergantian' ? 'on' : ''}">Bergantian</button></div>
          <p class="muted small" style="margin:6px 0 0">Bersamaan: stand dimulai dari putri, tidak pernah dicampur.</p></div>
        ${n.gender === 'C' ? `<label class="chk"><input type="checkbox" id="bCamp" ${String(n.gender_campur) === 'true' ? 'checked' : ''}> Campur gender dalam 1 stand</label>` : ''}
        <label class="chk"><input type="checkbox" id="bHadir"> Hanya peserta yang sudah hadir</label>` : ''}
        <div><label class="f">Nomor stand awal</label><input class="in" type="number" id="bS" value="${LS.get('bt_sa_' + kode, 1)}" min="1"></div>
        <div class="badge b-info" style="white-space:normal;padding:8px 10px">Skema ${esc(f.skema || '-')} · ${esc(f.jml_seri)} seri × ${esc(f.jml_panah)} panah${data && data.stands.length ? ` · ${data.stands.length} bantalan · ${new Set(data.stands.map((s) => s.gelombang)).size} gelombang` : ''}</div>
        ${isAdmin() ? `<button class="btn navy block" id="gen">${ic('shuffle')} Generate</button>` : ''}
        <p class="muted small" style="margin:0">${babak === 'KUAL' ? 'Sistem mencoba puluhan putaran acak dan memilih sebaran dengan bentrok kontingen/klub paling sedikit.' : 'Babak lanjutan disusun dari hasil babak sebelumnya yang sudah dikunci (tie penentu harus selesai).'}</p></div>
      <div><div class="card" style="margin-bottom:14px"><div class="row between wrap"><div class="row wrap">${st.map((s) => `<span class="badge b-navy">${esc(s.kode)}</span>${badgeStatus(s.status)}<span class="muted small">versi ${esc(s.versi || 0)}</span>`).join(' ')}
          ${bentrok.length ? `<span class="badge b-tie">${bentrok.length} bantalan bentrok kontingen</span>` : ''}</div>
          <div class="row">${isAdmin() && draft ? `<button class="btn" id="pub" ${bentrok.length ? 'disabled title="Validasi semua bentrok terlebih dahulu"' : ''}>${ic('send')} Publikasikan</button>` : ''}${terbit ? '<span class="badge b-ok">Terpublikasi</span>' : ''}</div></div>
          ${bentrok.length && isAdmin() ? '<p class="small" style="color:#854D0E;margin:8px 0 0">Validasi semua bentrok terlebih dahulu: setujui dengan catatan, tukar pegiat (seret atau ketuk 2 slot), atau generate ulang.</p>' : ''}
          ${isAdmin() ? '<p class="muted small" style="margin:6px 0 0">Tukar posisi: seret kartu pegiat ke slot lain, atau ketuk satu slot lalu ketuk slot tujuan.</p>' : ''}</div>
        ${belumCard()}
        <div id="sg">${data ? standGrid(data) : '<div class="skel" style="height:300px"></div>'}</div></div></div>`;
    if (window.innerWidth < 960) $('#bgrid').style.gridTemplateColumns = '1fr';
    $('#bK').onchange = (e) => { kode = e.target.value; LS.set('bt_kode', kode); babak = LS.get('bt_babak_' + kode, 'KUAL'); data = null; render(); load(); };
    $('#bB').onchange = (e) => { babak = e.target.value; LS.set('bt_babak_' + kode, babak); data = null; render(); load(); };
    $$('[data-gb]').forEach((c) => c.onchange = () => { const g = new Set(gabung()); c.checked ? g.add(c.dataset.gb) : g.delete(c.dataset.gb); LS.set('bt_gabung', Array.from(g)); data = null; render(); load(); });
    const md = $('#mode'); if (md) md.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; LS.set('bt_mode', b.dataset.m); $$('#mode button').forEach((x) => x.classList.toggle('on', x === b)); };
    const g = $('#gen'); if (g) g.onclick = async () => {
      LS.set('bt_sa_' + kode, $('#bS').value);
      const paksa = terbit ? await konfirmasi('Generate ulang', 'Penempatan sudah dipublikasikan. Generate ulang akan menggantinya (hanya bila belum ada skor).', 'Generate ulang', 'danger') : true;
      if (!paksa) return;
      const r = await aksi(g, () => apiTulisBoot('bantalan.generate', { kode: kodes, babak, mode: LS.get('bt_mode', APP.boot.pengaturan.MODE_MAIN || 'bersamaan'), stand_awal: Number($('#bS').value), campur: $('#bCamp') ? $('#bCamp').checked : undefined, hanya_hadir: $('#bHadir') ? $('#bHadir').checked : false, paksa: terbit }));
      data = r.lihat; render();
      toast(`${r.jml_stand} bantalan, ${r.jml_gelombang} gelombang${r.bentrok.length ? ', ' + r.bentrok.filter((b) => b.kontingen).length + ' bentrok kontingen' : ', tanpa bentrok kontingen'}`, r.bentrok.some((b) => b.kontingen) ? '' : 'ok', 5000);
    };
    const pb = $('#pub'); if (pb) pb.onclick = async () => { await aksi(pb, () => apiTulisBoot('bantalan.publikasi', { kode: kodes, babak }), 'Penempatan dipublikasikan'); load(true); };
    pasangDnD();
    $$('[data-tp]').forEach((b) => b.onclick = () => tempatkan(data.belum.find((x) => x.id_peserta === b.dataset.tp)));
  };
  /** Peserta aktif yang belum punya bantalan (datang terlambat / didaftarkan setelah undian) (F-92) */
  function belumCard() {
    if (!isAdmin() || !data || !data.belum || !data.belum.length) return '';
    return `<div class="card" id="belum" style="margin-bottom:14px;border-color:var(--warn)"><div class="row between wrap"><h3 style="margin:0">${ic('users')} Peserta belum punya bantalan (${data.belum.length})</h3>
      <span class="muted small">Datang terlambat atau didaftarkan setelah undian</span></div>
      <div class="stack" style="margin-top:10px">${data.belum.map((x) => `<div class="row between" style="gap:10px;border-top:1px solid var(--line);padding-top:8px"><div style="min-width:0"><div class="nm truncate"><b>${esc(x.nama)}</b>${data.status.length > 1 ? ` <span class="badge b-navy">${esc(x.kode_nomor)}</span>` : ''}</div><div class="muted small truncate">${esc(x.kontingen)}${x.klub ? ' · ' + esc(x.klub) : ''}</div></div>
        <button class="btn sm navy" data-tp="${esc(x.id_peserta)}">${ic('plus')} Tempatkan</button></div>`).join('')}</div></div>`;
  }
  function slotKosong(kodeP) {
    const f = FORMATS(kodeP).find((x) => x.babak === babak) || {};
    const ukuran = { AB: 2, ABC: 3, ABCD: 4 }[f.skema] || 3, out = [];
    data.stands.filter((s) => s.kode_nomor === kodeP).forEach((s) => {
      for (let i = 0; i < ukuran; i++) {
        const pos = 'ABCD'[i], x = s.slot.find((y) => y.posisi === pos);
        if (!x) out.push({ no_stand: s.no_stand, posisi: pos, gelombang: s.gelombang, ket: 'kosong' });
        else if (x.status && x.status !== 'aktif') out.push({ no_stand: s.no_stand, posisi: pos, gelombang: s.gelombang, ket: 'bekas ' + x.nama + ' (' + x.status + ')' });
      }
    });
    return out;
  }
  function tempatkan(ps) {
    if (!ps) return;
    const berjalan = data.status.some((s) => s.kode === ps.kode_nomor && s.status === 'berjalan');
    const kosong = slotKosong(ps.kode_nomor), multiGel = new Set(data.stands.map((s) => s.gelombang)).size > 1;
    modal('Tempatkan ' + ps.nama, `<p class="muted small" style="margin:0 0 10px">${esc(ps.kontingen)}${ps.klub ? ' · ' + esc(ps.klub) : ''} · ${esc(ps.kode_nomor)}</p>
      <label class="f">Slot tujuan</label><select class="in" id="tpS"><option value="">Otomatis (slot kosong terbaik, hindari kontingen sama)</option>
      ${kosong.map((k) => `<option value="${k.no_stand}|${k.posisi}|${esc(k.gelombang)}">Stand ${String(k.no_stand).padStart(2, '0')}${k.posisi}${multiGel ? ' · gel. ' + esc(k.gelombang) : ''} · ${esc(k.ket)}</option>`).join('')}</select>
      <p class="muted small" style="margin:6px 0 12px">Bila semua slot penuh, sistem membuka stand baru setelah stand terakhir. Peserta lain tidak diacak ulang.</p>
      ${berjalan ? '<label class="f">Alasan (wajib, babak sudah berjalan)</label><input class="in" id="tpA" placeholder="Mis. terlambat registrasi, disetujui panitia">' : ''}`, [
      { label: 'Batal', cls: 'sec' },
      { label: ic('plus') + ' Tempatkan', cls: 'navy', onClick: async (el) => {
        const v = $('#tpS', el).value, alasan = $('#tpA', el) ? $('#tpA', el).value.trim() : '';
        if (berjalan && !alasan) { toast('Alasan wajib diisi', 'err'); return false; }
        const [no_stand, posisi, gelombang] = v ? v.split('|') : [];
        const r = await api('bantalan.tempatkan', { kode: ps.kode_nomor, babak, id_peserta: ps.id_peserta, no_stand, posisi, gelombang, alasan }, { tulis: true });
        toast(`${ps.nama} ditempatkan di stand ${r.no_stand}${r.posisi}`, 'ok', 4000);
        load(true);
      } }
    ]);
  }
  function standGrid(d) {
    if (!d.stands.length) return `<div class="card empty">${ic('target')}<p>Belum ada penempatan. Atur lalu klik Generate.</p></div>`;
    const f = FORMATS(kode).find((x) => x.babak === babak) || {};
    const ukuran = { AB: 2, ABC: 3, ABCD: 4 }[f.skema] || 3;
    let gel = null, html = '';
    d.stands.forEach((s) => {
      if (s.gelombang !== gel) { if (gel !== null) html += '</div>'; gel = s.gelombang; html += `<h3 style="margin:16px 0 10px">Gelombang ${esc(gel)}</h3><div class="sgrid">`; }
      const slots = [];
      for (let i = 0; i < ukuran; i++) {
        const pos = 'ABCD'[i], x = s.slot.find((y) => y.posisi === pos);
        slots.push(x ? `<div class="slot" draggable="${isAdmin()}" data-slot="${s.no_stand}|${pos}|${esc(s.gelombang)}"><span class="pos pos-${pos}">${pos}</span><div style="min-width:0"><div class="nm truncate">${esc(x.nama)}${x.status && x.status !== 'aktif' ? ` <span class="badge b-err">${esc(x.status)}</span>` : ''}</div><div class="muted small truncate">${esc(x.kontingen)}${x.klub ? ' · ' + esc(x.klub) : ''}</div></div></div>`
          : `<div class="slot kosong" data-slot="${s.no_stand}|${pos}|${esc(s.gelombang)}"><span class="pos pos-${pos}" style="opacity:.35">${pos}</span>Slot kosong</div>`);
      }
      const bt = s.validasi === 'BENTROK';
      html += `<div class="stand ${bt ? 'bentrok' : ''}"><div class="stand-h"><span class="num" style="font-size:20px">Stand ${String(s.no_stand).padStart(2, '0')}</span>
        ${bt ? (isAdmin() ? `<button class="btn sm" style="background:var(--warn);color:var(--text)" data-ok="${s.no_stand}|${esc(s.gelombang)}">Setujui bentrok</button>` : '<span class="badge b-tie">Bentrok</span>') : s.bentrok_kontingen ? (String(s.validasi || '').indexOf('OK') === 0 ? `<span class="badge b-warn" title="${esc(s.validasi)}">Disetujui</span>` : `<span class="badge b-info" title="${babak === 'KUAL' ? 'Ada pegiat dari kontingen yang sama' : 'Lawan/urutan ditentukan hasil babak sebelumnya; satu kontingen diperbolehkan'}">Satu kontingen</span>`) : s.bentrok_klub ? '<span class="badge b-info">Klub sama</span>' : '<span class="badge b-ok">Valid</span>'}</div>${slots.join('')}
        ${s.id_match ? `<div class="small muted" style="padding:6px 12px;border-top:1px solid var(--line)">${esc(s.id_match)}</div>` : ''}</div>`;
    });
    return html + '</div>' + (d.matches.filter((m) => m.status === 'bye').length ? `<p class="muted small" style="margin-top:12px">Bye: ${d.matches.filter((m) => m.status === 'bye').map((m) => 'match ' + m.no_match).join(', ')}</p>` : '');
  }
  async function tukar(a, b) {
    if (a === b) return;
    const [na, pa, ga] = a.split('|'), [nb, pb, gb] = b.split('|');
    const terbit = data.status.some((s) => s.status === 'berjalan');
    let alasan = '';
    if (terbit) { alasan = await tanya('Tukar setelah publikasi', 'Alasan perubahan (masuk berita acara)'); if (!alasan) return; }
    data = await aksi(null, () => api('bantalan.tukar', { kode, babak, a: { no_stand: na, posisi: pa, gelombang: ga }, b: { no_stand: nb, posisi: pb, gelombang: gb }, alasan }), 'Ditukar');
    sel = null; render();
  }
  function pasangDnD() {
    if (!isAdmin()) return;
    const sg = $('#sg');
    sg.addEventListener('dragstart', (e) => { const s = e.target.closest('.slot'); if (s) e.dataTransfer.setData('text/plain', s.dataset.slot); });
    sg.addEventListener('dragover', (e) => { const s = e.target.closest('.slot'); if (s) { e.preventDefault(); s.classList.add('drop'); } });
    sg.addEventListener('dragleave', (e) => { const s = e.target.closest('.slot'); if (s) s.classList.remove('drop'); });
    sg.addEventListener('drop', (e) => { const s = e.target.closest('.slot'); if (!s) return; e.preventDefault(); s.classList.remove('drop'); tukar(e.dataTransfer.getData('text/plain'), s.dataset.slot).catch(() => { }); });
    sg.addEventListener('click', async (e) => {
      const ok = e.target.closest('[data-ok]');
      if (ok) { const [no, gel] = ok.dataset.ok.split('|'); const cat = await tanya('Setujui bentrok stand ' + no, 'Catatan validasi', { info: 'Persetujuan tercatat di Audit Log (F-10).' }); if (!cat) return; await aksi(ok, () => api('bantalan.setujuiBentrok', { kode, babak, no_stand: no, gelombang: gel, catatan: cat }), 'Disetujui'); return load(true); }
      const s = e.target.closest('.slot'); if (!s) return;
      if (!sel) { sel = s.dataset.slot; s.classList.add('sel'); }
      else { const a = sel; sel = null; $$('.slot.sel').forEach((x) => x.classList.remove('sel')); tukar(a, s.dataset.slot).catch(() => { }); }
    });
  }
  const load = async (force) => {
    const n = NOMOR(kode);
    const kodes = babak === 'KUAL' ? [kode].concat(gabung().filter((k) => k !== kode && NOMOR(k).arena === n.arena)) : [kode];
    await swr('bt_' + kodes.join(',') + '_' + babak, () => api('bantalan.lihat', { kode: kodes, babak }), (d) => { data = d; render(); }, { ttl: 5000, force });
  };
  render();
  await load();
}, { peran: PERAN_PANEL });

// ============================================================
// BABAK & SKOR — tabel skor, koreksi wajib alasan (F-60 s.d. F-63)
// ============================================================
route('/admin/skor', async (p, app) => {
  const mb = adminShell(app, 'skor', 'Babak & Skor', ['admin', 'judge'].includes(APP.user.peran) ? `<a class="btn sm" href="#/scorer">${ic('send')} Input skor</a>` : '');
  let kode = qparam('kode') || LS.get('sk_kode', APP.boot.nomor[0].kode), babak = qparam('babak') || '', data = null, q = '';
  if (!babak) { const f = FORMATS(kode); babak = (f.filter((x) => ['berjalan', 'dikunci'].includes(STATUS(kode, x.babak))).pop() || f[0] || {}).babak; }
  // "Belum kirim": sebut seri yang benar-benar kosong (bisa seri 1 walau seri 2 sudah masuk), dihitung dari tabel
  const janggalBenar = (d) => {
    const maks = Math.max(0, ...d.rows.map((r) => r.seri.reduce((m, x, i) => (x ? i + 1 : m), 0)));
    return d.janggal.map((j) => {
      if (j.jenis !== 'belum kirim') return j;
      const r = d.rows.find((x) => x.nama === j.nama && Number(x.no_stand) === Number(j.no_stand)); if (!r) return j;
      const kosong = []; for (let i = 0; i < maks; i++) if (!r.seri[i]) kosong.push(i + 1);
      return kosong.length ? Object.assign({}, j, { seri: kosong.join(', ') }) : j;
    });
  };
  const render = () => {
    if (data && data.janggal) data.janggal = janggalBenar(data);
    mb.innerHTML = `<div class="card" style="margin-bottom:16px"><div class="row wrap" style="gap:12px"><div style="min-width:240px">${pilihNomor('sK', kode)}</div><div style="min-width:220px">${pilihBabak('sB', kode, babak)}</div>
      <input class="in" id="sq" placeholder="Cari nama / stand" style="max-width:220px" value="${esc(q)}"><span class="sp" style="flex:1"></span>
      ${data ? badgeStatus(data.status) : ''}${isAdmin() && data && data.status === 'dikunci' ? `<button class="btn sm danger" id="buka">${ic('unlock')} Buka kembali</button>` : ''}
      ${data ? `<button class="btn sm sec" id="exp">${ic('dl')} CSV</button>` : ''}</div></div>
      ${data && data.janggal.length ? `<div class="card" style="margin-bottom:16px;border-color:var(--warn)"><h3 style="margin-bottom:8px">${ic('alert')} Penanda skor janggal (${data.janggal.length})</h3><div class="row wrap">${data.janggal.slice(0, 40).map((j) => `<span class="badge ${j.id_ocr ? 'b-or' : 'b-warn'}" ${j.ket ? `title="${esc(j.ket)}"` : ''}>Stand ${j.no_stand} · ${esc(j.nama)} · ${esc(j.jenis)} seri ${j.seri}</span>`).join('')}</div>
        ${data.janggal.some((j) => j.id_ocr) ? `<div class="stack small" style="margin-top:10px">${data.janggal.filter((j) => j.id_ocr).slice(0, 20).map((j) => `<div>${ic('cam')} Stand ${j.no_stand} · <b>${esc(j.nama)}</b> seri ${j.seri}: <span class="mono">${esc(j.ket)}</span></div>`).join('')}<a class="muted" href="#/admin/ocr">Buka Verifikasi Foto Skor →</a></div>` : ''}</div>` : ''}
      <div class="card pad0"><div class="tbl-wrap"><table class="tbl" id="st"><thead><tr><th>Stand</th><th>Pegiat</th>${data ? Array.from({ length: Number(data.format.jml_seri) }, (_, i) => `<th style="text-align:center">S${i + 1}</th>`).join('') : ''}<th style="text-align:right">Total</th></tr></thead>
      <tbody>${data ? data.rows.filter((r) => !q || (r.nama + ' ' + r.no_stand).toLowerCase().includes(q.toLowerCase())).map((r) => `<tr><td><span class="pos pos-${r.posisi}" style="width:auto;padding:0 8px">${r.no_stand}${r.posisi}</span></td>
        <td><b>${esc(r.nama)}</b><div class="muted small">${esc(r.kontingen)}${r.status !== 'aktif' ? ' · <b style="color:var(--danger)">' + esc(r.status) + '</b>' : ''}</div></td>
        ${r.seri.map((s, i) => `<td style="text-align:center;cursor:pointer" data-cell="${esc(r.id_peserta)}|${i + 1}">${s ? `<b class="num" style="font-size:20px;${s.koreksi.length ? 'color:var(--orange)' : ''}">${s.total}</b><div class="small muted" style="font-size:10px">${esc(s.panah.join(' '))}</div>${s.koreksi.length ? '<span class="badge b-or" style="font-size:9px">dikoreksi</span>' : ''}` : '<span class="muted">·</span>'}</td>`).join('')}
        <td style="text-align:right" class="num"><b style="font-size:22px">${r.seri.reduce((a, s) => a + (s ? s.total : 0), 0)}</b></td></tr>`).join('') : '<tr><td colspan="9"><div class="skel" style="height:200px"></div></td></tr>'}</tbody></table></div></div>`;
    $('#sK').onchange = (e) => { kode = e.target.value; LS.set('sk_kode', kode); const f = FORMATS(kode); babak = (f.filter((x) => ['berjalan', 'dikunci'].includes(STATUS(kode, x.babak))).pop() || f[0] || {}).babak; data = null; render(); load(); };
    $('#sB').onchange = (e) => { babak = e.target.value; data = null; render(); load(); };
    $('#sq').oninput = (e) => { q = e.target.value; const pos = e.target.selectionStart; render(); const s = $('#sq'); s.focus(); s.setSelectionRange(pos, pos); };
    const bk = $('#buka'); if (bk) bk.onclick = async () => { const a = await tanya('Buka kembali babak', 'Alasan (berita acara dibuat otomatis)'); if (!a) return; await aksi(bk, () => apiTulisBoot('babak.status', { kode, babak, status: 'berjalan', alasan: a }), 'Babak dibuka kembali'); load(true); };
    const ex = $('#exp'); if (ex) ex.onclick = () => unduhCSV(`skor_${kode}_${babak}.csv`, [['stand', 'posisi', 'nama', 'kontingen'].concat(data.rows[0] ? data.rows[0].seri.map((_, i) => 'seri' + (i + 1)) : []).concat(['total'])].concat(data.rows.map((r) => [r.no_stand, r.posisi, r.nama, r.kontingen].concat(r.seri.map((s) => s ? s.panah.join(' ') + ' = ' + s.total : '')).concat([r.seri.reduce((a, s) => a + (s ? s.total : 0), 0)]))));
  };
  mb.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cell]'); if (!c || !data) return;
    const [pid, seri] = c.dataset.cell.split('|');
    const r = data.rows.find((x) => x.id_peserta === pid), s = r.seri[Number(seri) - 1];
    const bisa = ['admin', 'judge'].includes(APP.user.peran) && data.status === 'berjalan';
    if (!s) { if (bisa) toast('Seri belum diinput. Gunakan menu Input Skor untuk stand ' + r.no_stand + '.'); return; }
    const kp = APP.boot.keypad[data.nomor.target_face] || ['6', '5', '4', '3', '2', '1', 'M'];
    modal(`${r.nama} · Seri ${seri}`, `<p class="muted" style="margin-top:0">Stand ${r.no_stand}${r.posisi} · diinput ${esc(s.oleh)} (${esc(s.sumber)}) ${fmtTgl(s.waktu)}</p>
      <label class="f">Nilai panah (pisahkan spasi; keypad: ${kp.join(' ')})</label><input class="in num" id="kv" style="font-size:24px;height:52px" value="${esc(s.panah.join(' '))}" ${bisa ? '' : 'disabled'}>
      ${bisa ? '<label class="f" style="margin-top:12px">Alasan koreksi (wajib)</label><input class="in" id="ka">' : ''}
      ${s.koreksi.length ? `<h4 style="margin:16px 0 6px">Riwayat perubahan</h4>${s.koreksi.map((k) => `<div class="small" style="padding:6px 0;border-top:1px solid var(--line)"><b>${esc(k.lama)}</b> → <b style="color:var(--orange)">${esc(k.baru)}</b> · ${esc(k.oleh)} · ${fmtTgl(k.waktu)}<div class="muted">${esc(k.alasan)}</div></div>`).join('')}` : ''}
      ${!bisa && data.status === 'dikunci' ? '<p class="small" style="color:var(--danger)">Babak dikunci. Admin harus membuka kembali untuk koreksi.</p>' : ''}`,
    bisa ? [{ label: 'Batal', cls: 'sec' }, { label: 'Simpan koreksi', onClick: async (el) => {
      const panah = $('#kv', el).value.trim().toUpperCase().split(/[\s,]+/).filter(Boolean);
      await api('skor.koreksi', { id: s.id, panah, alasan: $('#ka', el).value }); toast('Koreksi tersimpan & tercatat di audit log', 'ok'); load(true);
    } }] : []);
  });
  const load = (force) => swr('sk_' + kode + '_' + babak, () => api('skor.tabel', { kode, babak }), (d) => { data = d; render(); }, { ttl: 8000, force });
  render();
  await load();
  poll(() => load(true), 20000);
}, { peran: PERAN_PANEL });

// ============================================================
// PANEL DOS (F-76, F-83)
// ============================================================
route('/admin/dos', async (p, app) => {
  let arena = arenaPilih('dos_arena'), kode = qparam('kode') || LS.get('dos_kode', ''), ring = null, rk = null;
  const mb = adminShell(app, 'dos', 'Panel DOS');
  const bolehKunci = ['admin', 'dos'].includes(APP.user.peran);
  const render = () => {
    if (!ring) { mb.innerHTML = '<div class="skel" style="height:400px"></div>'; return; }
    const list = ring.nomor.filter((n) => n.arena === arena);
    if (!kode || !list.find((n) => n.kode === kode)) kode = (list.find((n) => n.status === 'berjalan') || list[0] || {}).kode;
    const n = list.find((x) => x.kode === kode) || {};
    const ties = n.tie || [], mso = n.match_so || [];
    const penentu = ties.filter((t) => t.penentu).length + mso.length;
    const terkirim = (n.stands || []).filter((s) => s.seri_lengkap >= (n.seri_berjalan || 1)).length;
    mb.innerHTML = `<div class="row between wrap" style="margin-bottom:16px;gap:12px"><div class="seg" id="seg">${APP.boot.arena.map((a) => `<button data-a="${a.id_arena}" class="${a.id_arena === arena ? 'on' : ''}">Arena ${esc(a.nama)}</button>`).join('')}</div>
      <div class="grow" style="max-width:520px"><div class="row between small"><b>${esc(n.kode || '')} · ${esc(n.nama_babak || '')} · ${n.progres || 0}% seri terkirim</b><span style="color:var(--ok);font-weight:700">${terkirim} / ${(n.stands || []).length} Bantalan</span></div><div class="prog done" style="margin-top:6px"><i style="width:${n.progres || 0}%"></i></div></div>
      ${n.status === 'berjalan' ? `<span class="badge b-ok">● Seri ${n.seri_berjalan || 0}/${n.jml_seri}</span>` : badgeStatus(n.status)}</div>
    <div class="row wrap" style="margin-bottom:16px">${list.map((x) => `<button class="btn sm ${x.kode === kode ? 'navy' : 'sec'}" data-k="${esc(x.kode)}">${esc(x.kode)} ${x.tie.some((t) => t.penentu) || x.match_so.length ? '<span class="badge b-tie">TIE</span>' : x.status === 'berjalan' ? '<span style="color:var(--orange)">●</span>' : ''}</button>`).join('')}</div>
    <div class="grid" style="grid-template-columns:minmax(0,1fr) 380px;align-items:start" id="dg">
      <div class="stack"><div class="card"><div class="card-h"><div><h3>Matriks Bantalan</h3><p>Pengiriman skor per bantalan pada seri ${n.seri_berjalan || 1}</p></div></div>
        <div class="row wrap" style="margin-bottom:12px"><span class="badge b-ok">● Lengkap</span><span class="badge b-warn">● Sebagian</span><span class="badge">● Belum kirim</span></div>
        <div class="mat">${(n.stands || []).map((s) => { const cur = n.seri_berjalan || 1; const c = s.seri_lengkap >= cur ? '' : s.sebagian ? 'antre' : 'belum';
          return `<div class="mcell ${c}" title="${esc(s.isi.join('\n'))}"><div class="row between"><span class="n num">${String(s.no_stand).padStart(2, '0')}</span><span>${c ? (c === 'antre' ? '⏳' : '–') : '✓'}</span></div><div class="s">${c === '' ? 'SERI ' + s.seri_lengkap : c === 'antre' ? 'SEBAGIAN' : 'BELUM'}${String(s.gelombang) !== '1' ? ' · G' + esc(s.gelombang) : ''}</div></div>`; }).join('') || '<p class="muted">Belum ada babak berjalan.</p>'}</div></div>
        <div class="card pad0"><div class="card-h" style="padding:18px 20px 0"><div><h3>Klasemen Sementara — ${esc(n.kode || '')}</h3><p>Peringkat dengan garis batas lolos</p></div><a class="btn sm ghost" href="#/live/${encodeURIComponent(n.kode || '')}" target="_blank">Live publik →</a></div><div id="rkw"><div class="skel" style="height:200px;margin:16px"></div></div></div></div>
      <div class="card"><div class="card-h"><h3>Antrean Tie & Shoot Off</h3><span class="badge b-tie">${penentu} penentu</span></div>
        ${ties.map((t) => `<div class="tiecard"><div class="row between"><span class="badge b-navy">${t.penentu ? 'Penentu' : 'Bukan penentu'}</span><span class="small"><b>Skor sama: ${t.total}</b></span></div>
          <div style="font-weight:700;margin:8px 0 2px">Peringkat ${t.peringkat} · ${t.pegiat.map((x) => esc(x.nama)).join(' vs ')}</div><div class="small">Bantalan ${t.pegiat.map((x) => x.no_stand).join(' & ')} · 1 panah penentu</div>
          ${bolehKunci || APP.user.peran === 'judge' ? `<button class="btn navy block" style="margin-top:10px" data-so="${esc(t.grup)}">${ic('timer')} Input Shoot Off</button>` : ''}</div>`).join('')}
        ${mso.map((m) => `<div class="tiecard"><div class="row between"><span class="badge b-navy">Aduan · Match ${m.no_match}</span><span class="small"><b>${m.skor_a} – ${m.skor_b}</b></span></div><div style="font-weight:700;margin:8px 0">${esc(m.nama_a)} vs ${esc(m.nama_b)}</div>
          <button class="btn navy block" data-som="${esc(m.id_match)}">${ic('timer')} Input Shoot Off</button></div>`).join('')}
        ${!ties.length && !mso.length ? '<div class="empty" style="padding:20px">Tidak ada tie.</div>' : ''}</div></div>
    <div class="card" style="margin-top:16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">${penentu ? `<span style="color:var(--danger)" class="row">${ic('alert')} Selesaikan ${penentu} tie terlebih dahulu sebelum mengunci babak.</span>` : '<span class="muted">Periksa klasemen lalu kunci babak untuk menetapkan hasil.</span>'}
      <span class="sp" style="flex:1"></span>${isAdmin() ? `<a class="btn sec" href="#/admin/bantalan?kode=${encodeURIComponent(n.kode || '')}">Generate babak berikutnya</a>` : ''}
      ${bolehKunci && n.status === 'berjalan' ? `<button class="btn" id="kunci" ${penentu ? 'disabled' : ''}>${ic('lock')} Setujui & Kunci Babak</button>` : ''}</div>`;
    if (window.innerWidth < 1100) $('#dg').style.gridTemplateColumns = '1fr';
    renderRk(n);
  };
  const renderRk = (n) => {
    const w = $('#rkw'); if (!w) return;
    if (!rk || rk.kode !== n.kode) { w.innerHTML = '<div class="skel" style="height:200px;margin:16px"></div>'; return; }
    if (rk.jenis === 'h2h') { w.innerHTML = `<div class="grid g2" style="padding:16px">${(rk.matches || []).map(matchHtml).join('')}</div>`; return; }
    const lolos = rk.jml_lolos; let h = '';
    (rk.rows || []).forEach((r, i) => {
      if (lolos && i > 0 && rk.rows[i - 1].peringkat !== '' && rk.rows[i - 1].peringkat <= lolos && (r.peringkat === '' || r.peringkat > lolos)) h += `<div class="cutline" style="margin:8px 0"><span>Batas Lolos ${lolos} Besar</span></div>`;
      h += `<div class="lead ${r.perlu_shoot_off ? 'tie' : ''} ${r.peringkat === '' ? 'out' : ''}"><div class="rk num ${r.peringkat === 1 ? 'r1' : r.peringkat === 2 ? 'r2' : r.peringkat === 3 ? 'r3' : ''}">${r.peringkat === '' ? '–' : r.peringkat}</div>
        <div class="grow"><b>${esc(r.nama)}</b>${r.perlu_shoot_off ? ` <span class="small" style="color:#854D0E;font-weight:700">(TIE${r.penentu ? ' PENENTU' : ''})</span>` : ''}<div class="muted small">Bantalan ${r.no_stand} · ${esc(r.kontingen)} · X ${r.x == null ? '-' : r.x}${r.so && r.so.length ? ' · SO ' + r.so.map((s) => esc(s.nilai) + (s.jarak_ke_pusat_mm !== '' && s.jarak_ke_pusat_mm != null ? '/' + s.jarak_ke_pusat_mm + 'mm' : '')).join(', ') : ''}</div></div>
        <span class="pos pos-${r.posisi}" style="width:auto;padding:0 8px;font-size:12px">${r.no_stand}${r.posisi}</span>${r.perlu_shoot_off ? '<span class="badge b-tie">SHOOT OFF</span>' : ''}<div class="tot num">${r.total}</div></div>`;
    });
    w.innerHTML = h || '<div class="empty">Belum ada skor.</div>';
  };
  const inputSO = (konteks, ref, pegiat, judul) => {
    modal('Shoot Off — ' + judul, `<p class="muted" style="margin-top:0">Satu panah penentu (20 detik). Nilai lebih tinggi menang; bila sama, yang lebih dekat ke titik tengah (mm) atau pilih pemenang oleh juri. Zhamby: ulangi sampai ada pemenang.</p>
      <div><label class="f">Panah ke-</label><input class="in" type="number" id="soN" value="${Math.max(1, ...pegiat.map((x) => (x.so || []).length + 1))}" style="width:90px"></div>
      <table class="tbl" style="margin-top:10px"><thead><tr><th>Pegiat</th><th>Nilai</th><th>Jarak (mm)</th><th>Menang (juri)</th></tr></thead><tbody>
      ${pegiat.map((x) => `<tr data-p="${esc(x.id_peserta)}"><td><b>${esc(x.nama)}</b><div class="muted small">${esc(x.kontingen || '')}</div></td><td><input class="in num" data-v style="width:80px;font-size:20px" placeholder="6/M/HIT"></td><td><input class="in" type="number" data-j style="width:90px"></td><td><input type="radio" name="menang" data-m></td></tr>`).join('')}</tbody></table>`,
    [{ label: 'Batal', cls: 'sec' }, { label: 'Simpan shoot off', onClick: async (el) => {
      const pk = Number($('#soN', el).value) || 1;
      const entries = $$('tr[data-p]', el).map((tr) => ({ id_peserta: tr.dataset.p, panah_ke: pk, nilai: $('[data-v]', tr).value.trim().toUpperCase(), jarak_ke_pusat_mm: $('[data-j]', tr).value, menang: $('[data-m]', tr).checked }));
      if (entries.some((e) => e.nilai === '')) throw new Error('Isi nilai semua pegiat.');
      await api('so.simpan', { kode, babak: ring.nomor.find((x) => x.kode === kode).babak, konteks, ref, entries });
      toast('Shoot off tersimpan, peringkat diperbarui', 'ok'); load(true);
    } }], { wide: true });
  };
  mb.addEventListener('click', async (e) => {
    const a = e.target.closest('#seg [data-a]'); if (a) { arena = a.dataset.a; LS.set('dos_arena', arena); kode = ''; rk = null; render(); loadRk(); return; }
    const k = e.target.closest('[data-k]'); if (k) { kode = k.dataset.k; LS.set('dos_kode', kode); rk = null; render(); loadRk(); return; }
    const so = e.target.closest('[data-so]'); if (so) { const n = ring.nomor.find((x) => x.kode === kode); const t = n.tie.find((x) => x.grup === so.dataset.so); return inputSO('peringkat', t.grup, t.pegiat, 'Peringkat ' + t.peringkat); }
    const som = e.target.closest('[data-som]'); if (som) { const n = ring.nomor.find((x) => x.kode === kode); const m = n.match_so.find((x) => x.id_match === som.dataset.som);
      return inputSO('aduan', m.id_match, [{ id_peserta: m.peserta_a, nama: m.nama_a, kontingen: m.kontingen_a, so: m.so_a }, { id_peserta: m.peserta_b, nama: m.nama_b, kontingen: m.kontingen_b, so: m.so_b }], 'Match ' + m.no_match); }
    if (e.target.closest('#kunci')) {
      const n = ring.nomor.find((x) => x.kode === kode);
      if (!(await konfirmasi('Setujui & kunci babak', `Kunci ${n.nama_babak} ${n.kode}? Setelah dikunci, skor hanya bisa dikoreksi bila Admin membuka kembali babak. Draft berita acara hasil babak dibuat otomatis.`, 'Kunci babak'))) return;
      try { await aksi(e.target.closest('#kunci'), () => apiTulisBoot('babak.status', { kode, babak: n.babak, status: 'dikunci' }), 'Babak dikunci'); }
      catch (er) {
        if (/paksa/.test(er.message) && isAdmin() && (await konfirmasi('Kunci paksa?', esc(er.message), 'Kunci paksa', 'danger'))) await aksi(null, () => apiTulisBoot('babak.status', { kode, babak: n.babak, status: 'dikunci', paksa: true }), 'Babak dikunci');
        else return;
      }
      load(true);
    }
  });
  const loadRk = async (force) => {
    if (!kode) return;
    await swr('dosrk_' + kode, () => api('dos.peringkat', { kode }), (d) => { rk = d; const n = ring && ring.nomor.find((x) => x.kode === kode); if (n) renderRk(n); }, { ttl: 6000, force });
  };
  const load = async (force) => {
    await swr('dos', () => api('dos.ringkasan'), (d) => { ring = d; render(); }, { ttl: 6000, force });
    await loadRk(force);
  };
  render();
  await load();
  poll(() => load(true), 12000);
}, { peran: PERAN_PANEL });

// ============================================================
// AUDIT LOG
// ============================================================
route('/admin/audit', async (p, app) => {
  const mb = adminShell(app, 'audit', 'Audit Log');
  let q = '', fa = '', data = [], nama = {};
  mb.innerHTML = `<div class="card pad0"><div class="row wrap" style="padding:14px 16px;gap:10px"><input class="in grow" id="aq" placeholder="Cari aksi, petugas, nama pegiat, alasan…" style="min-width:220px">
      <select class="in" id="af" style="width:auto;min-width:200px"><option value="">Semua aksi</option></select><span class="muted small" id="acnt"></span></div>
    <div class="tbl-wrap au-wrap"><table class="tbl au-tbl"><thead><tr><th>Waktu</th><th>Petugas</th><th>Aksi</th><th>Data</th><th>Perubahan</th><th>Alasan</th></tr></thead><tbody id="at"><tr><td colspan="6"><div class="skel" style="height:200px"></div></td></tr></tbody></table></div></div>`;
  const render = () => {
    const ql = q.toLowerCase();
    const sel = $('#af'); if (!sel) return;
    const aksiAda = [...new Set(data.map((a) => a.aksi))].sort((x, y) => auditLabel(x).localeCompare(auditLabel(y)));
    if (sel.options.length - 1 !== aksiAda.length) sel.innerHTML = '<option value="">Semua aksi</option>' + aksiAda.map((k) => `<option value="${esc(k)}" ${k === fa ? 'selected' : ''}>${esc(auditLabel(k))}</option>`).join('');
    const rows = data.filter((a) => (!fa || a.aksi === fa) && (!ql || (JSON.stringify(a) + ' ' + auditLabel(a.aksi) + ' ' + auditTeks(a, nama)).toLowerCase().includes(ql)));
    $('#acnt').textContent = rows.length + ' catatan';
    $('#at').innerHTML = rows.slice(0, 300).map((a, i) => { const r = auditRingkas(a, nama);
      return `<tr><td class="au-w" data-l="Waktu">${fmtTgl(a.waktu)}</td><td data-l="Petugas"><code>${esc(a.id_petugas)}</code></td>
      <td data-l="Aksi"><span class="badge ${auditWarna(a.aksi)}" title="${esc(a.aksi)}">${esc(auditLabel(a.aksi))}</span></td>
      <td class="small" data-l="Data"><b>${esc(AUDIT_TABEL[a.tabel] || a.tabel || '–')}</b><div class="muted au-id">${esc(auditId(a.id_baris, nama))}</div></td>
      <td class="au-p" data-l="Perubahan">${r.html}${r.lebih ? `<button class="btn sm ghost au-more" data-ai="${data.indexOf(a)}">Rincian</button>` : ''}</td>
      <td class="small${a.alasan ? '' : ' au-kosong'}" data-l="Alasan">${a.alasan ? esc(a.alasan) : '<span class="muted">–</span>'}</td></tr>`; }).join('')
      || '<tr><td colspan="6" class="empty">Belum ada catatan.</td></tr>';
  };
  $('#aq').oninput = (e) => { q = e.target.value; render(); };
  $('#af').onchange = (e) => { fa = e.target.value; render(); };
  mb.addEventListener('click', (e) => { const b = e.target.closest('[data-ai]'); if (b) auditRincian(data[Number(b.dataset.ai)], nama); });
  // Nama pegiat untuk menggantikan kode ID (PMX…) — dimuat di latar, tabel langsung tampil
  swr('peserta', () => api('peserta.daftar'), (d) => { nama = {}; (d || []).forEach((x) => { nama[x.id_peserta] = x.nama; }); if (data.length) render(); }, { ttl: 60000 }).catch(() => { });
  await swr('audit', () => api('audit.daftar', { limit: 500 }), (d) => { data = d; render(); }, { ttl: 10000 });
}, { peran: PERAN_PANEL });

// ---------- Audit Log: terjemahan kode → kalimat yang mudah dibaca ----------
const AUDIT_LABEL = {
  SKOR_EDIT: 'Kirim ulang seri', SKOR_KOREKSI: 'Koreksi skor', SO_SIMPAN: 'Simpan shoot off', SO_UBAH: 'Ubah shoot off',
  BABAK_KUNCI: 'Kunci babak', BABAK_BUKA: 'Buka kembali babak', BANTALAN_GENERATE: 'Generate bantalan', BANTALAN_PUBLIKASI: 'Publikasi bantalan',
  BANTALAN_TUKAR: 'Tukar posisi bantalan', BANTALAN_TEMPATKAN: 'Tempatkan peserta', BENTROK_DISETUJUI: 'Setujui bentrok', STAND_PINDAH: 'Pindah stand',
  STAND_UBAH: 'Ubah stand', STAND_RENTANG: 'Ubah rentang stand', STAND_JUMLAH: 'Ubah jumlah stand', ARENA_TAMBAH: 'Tambah arena', ARENA_UBAH: 'Ubah arena', ARENA_HAPUS: 'Hapus arena',
  PESERTA_TAMBAH: 'Tambah peserta', PESERTA_UBAH: 'Ubah peserta', PESERTA_STATUS: 'Ubah status peserta', PESERTA_IMPOR: 'Impor peserta', PESERTA_HAPUS: 'Hapus peserta', PESERTA_GANTI: 'Ganti peserta',
  HADIR_BATAL: 'Batalkan kehadiran', NOMOR_TAMBAH: 'Tambah nomor lomba', NOMOR_UBAH: 'Ubah nomor lomba', FORMAT_UBAH: 'Ubah format babak', EVENT_UBAH: 'Ubah event', PENGATURAN_UBAH: 'Ubah pengaturan',
  PETUGAS_TAMBAH: 'Tambah petugas', PETUGAS_UBAH: 'Ubah petugas', PETUGAS_HAPUS: 'Hapus petugas', PETUGAS_AKTIF: 'Aktifkan petugas', PETUGAS_NONAKTIF: 'Nonaktifkan petugas', PETUGAS_IMPOR: 'Impor petugas', PIN_RESET: 'Reset PIN', TUGAS_SIMPAN: 'Atur tugas petugas', TUGAS_HAPUS: 'Hapus tugas petugas', TUGAS_AUTO_LINE: 'Bagi line judge otomatis',
  JUARA_TETAP: 'Tetapkan juara', BA_BUAT: 'Buat berita acara', BA_TTD: 'Tanda tangan berita acara', BA_PDF: 'Cetak berita acara', KEJADIAN: 'Laporan kejadian',
  OCR_KIRIM: 'Kirim foto lembar', OCR_KONFIRMASI: 'Konfirmasi foto lembar', OCR_BATAL: 'Batalkan foto lembar', RAHASIA_UBAH: 'Ubah kunci API', CACHE_RESET: 'Segarkan cache server',
  NOTIF_SETEL: 'Atur notifikasi', NOTIF_UJI: 'Uji notifikasi', NOTIF_ULANG: 'Kirim ulang notifikasi', NOTIF_BATAL: 'Batalkan notifikasi', NOTIF_PEMICU: 'Atur pemicu notifikasi',
  BLAST_BUAT: 'Buat pesan massal', BLAST_HENTI: 'Hentikan pesan massal', CRM_TAMBAH: 'Tambah kontak', CRM_UBAH: 'Ubah kontak', CRM_HAPUS: 'Hapus kontak', CRM_SYNC: 'Sinkron kontak', CRM_CEKWA: 'Cek nomor WA',
  MIGRASI: 'Migrasi data', ARSIP_EVENT: 'Arsipkan event'
};
const AUDIT_TABEL = { Skor_Seri: 'Skor', Shoot_Off: 'Shoot off', Penempatan: 'Bantalan', Status_Babak: 'Status babak', Peserta: 'Peserta', Kehadiran: 'Kehadiran', Nomor_Lomba: 'Nomor lomba',
  Format_Babak: 'Format babak', Arena: 'Arena', Stand_Bantalan: 'Stand', Petugas: 'Petugas', Tugas_Petugas: 'Tugas petugas', Juara: 'Juara', Berita_Acara: 'Berita acara', Antrian_OCR: 'Foto lembar',
  Pengaturan: 'Pengaturan', Event: 'Event', Match_Aduan: 'Aduan', CRM_Kontak: 'Kontak' };
const AUDIT_KUNCI = { id_peserta: 'Pegiat', id_lama: 'Pegiat lama', panah_ke: 'Panah ke', nilai: 'Nilai', jarak_ke_pusat_mm: 'Jarak ke pusat (mm)', menang: 'Menang', nama: 'Nama', nama_baru: 'Nama baru',
  kode_nomor: 'Nomor', babak: 'Babak', no_stand: 'Stand', posisi: 'Posisi', status: 'Status', kontingen: 'Kontingen', klub: 'Klub', no_hp: 'No. HP', gender: 'Gender', tgl_lahir: 'Tgl lahir',
  stand: 'Stand', gelombang: 'Gelombang', bentrok: 'Bentrok', jumlah: 'Jumlah', sumber: 'Sumber', arena: 'Arena', stand_awal: 'Stand awal', stand_akhir: 'Stand akhir', id_petugas: 'Petugas', peran: 'Peran',
  seri_ke: 'Seri', total_seri: 'Total', alasan: 'Alasan', konteks: 'Konteks', ref: 'Ref', versi: 'Versi', aktif: 'Aktif', jml_seri: 'Jumlah seri', jml_panah: 'Jumlah panah', waktu_detik: 'Waktu (detik)', jml_lolos: 'Jumlah lolos' };
const auditLabel = (k) => AUDIT_LABEL[k] || String(k || '').toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const auditWarna = (k) => /HAPUS|BATAL|ARSIP|RESET/.test(k) ? 'b-err' : /KOREKSI|EDIT|UBAH|TUKAR|PINDAH|BUKA|GANTI|STATUS/.test(k) ? 'b-warn' : /KUNCI|JUARA|TTD|DISETUJUI|PUBLIKASI/.test(k) ? 'b-ok' : 'b-info';
function auditParse(v) { const t = v == null ? '' : String(v).trim(); if (!t) return null; if (/^[[{]/.test(t)) { try { return JSON.parse(t); } catch (e) { } } return t; }
function auditVal(v, nama, k) {
  if (v == null || v === '') return '–';
  if (v === true || v === 'true') return 'ya'; if (v === false || v === 'false') return 'tidak';
  if (typeof v === 'object') return JSON.stringify(v);
  const t = String(v);
  if (nama[t]) return nama[t];
  if (k === 'panah' || /^([0-9MXHIT]+,)+[0-9MXHIT]+$/i.test(t)) return t.split(',').join(' ');
  return t;
}
const auditId = (id, nama) => String(id || '').split('|').filter(Boolean).map((x) => nama[x] || x).join(' · ') || '–';
const auditKey = (k) => AUDIT_KUNCI[k] || k.replace(/_/g, ' ');
const AUDIT_PENTING = ['nama', 'id_peserta', 'kode_nomor', 'babak', 'no_stand', 'posisi', 'status', 'panah_ke', 'nilai', 'menang', 'kontingen', 'jumlah'];
const escP = (t) => esc(String(t).length > 140 ? String(t).slice(0, 140) + '…' : t);   // ringkasan: teks panjang dipotong, utuh di Rincian
function auditBarisObj(o, nama) {   // satu objek → "Nama Pegiat · Panah ke 1 · Nilai 4"
  const ks = Object.keys(o).filter((k) => o[k] !== '' && o[k] != null && o[k] !== false && o[k] !== 'false')
    .sort((x, y) => ((AUDIT_PENTING.indexOf(x) + 1 || 99) - (AUDIT_PENTING.indexOf(y) + 1 || 99)));
  return ks.map((k) => (k === 'id_peserta' || k === 'nama' ? `<b>${escP(auditVal(o[k], nama, k))}</b>` : `${esc(auditKey(k))} <b>${escP(auditVal(o[k], nama, k))}</b>`)).join(' · ');
}
/** Ringkasan kolom Perubahan: paling banyak 4 baris; selebihnya lewat tombol Rincian */
function auditRingkas(a, nama) {
  const L = auditParse(a.nilai_lama), B = auditParse(a.nilai_baru), baris = [];
  const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  if (obj(L) && obj(B)) {
    Object.keys(Object.assign({}, L, B)).forEach((k) => { if (String(L[k] ?? '') !== String(B[k] ?? '')) baris.push(`${esc(auditKey(k))}: <s>${escP(auditVal(L[k], nama, k))}</s> → <b>${escP(auditVal(B[k], nama, k))}</b>`); });
    if (!baris.length) baris.push('<span class="muted">Tidak ada isi yang berubah</span>');
  } else if (Array.isArray(B) || Array.isArray(L)) {
    if (Array.isArray(L) && L.length) baris.push(`<span class="muted">Sebelumnya ${L.length} baris</span>`);
    (Array.isArray(B) ? B : []).forEach((x) => baris.push(obj(x) ? auditBarisObj(x, nama) : escP(auditVal(x, nama))));
  } else if (obj(B) || obj(L)) {
    if (L != null && !obj(L)) baris.push(`Sebelumnya: <s>${escP(auditVal(L, nama))}</s>`);
    if (obj(B)) Object.keys(B).filter((k) => B[k] !== '' && B[k] != null).sort((x, y) => ((AUDIT_PENTING.indexOf(x) + 1 || 99) - (AUDIT_PENTING.indexOf(y) + 1 || 99))).forEach((k) => baris.push(`${esc(auditKey(k))}: <b>${escP(auditVal(B[k], nama, k))}</b>`));
    if (obj(L) && B == null) Object.keys(L).filter((k) => L[k] !== '' && L[k] != null).forEach((k) => baris.push(`${esc(auditKey(k))}: <s>${escP(auditVal(L[k], nama, k))}</s>`));
  } else if (L != null && B != null) baris.push(`<s>${escP(auditVal(L, nama))}</s> → <b>${escP(auditVal(B, nama))}</b>`);
  else if (B != null) baris.push(`<b>${escP(auditVal(B, nama))}</b>`);
  else if (L != null) baris.push(`<s>${escP(auditVal(L, nama))}</s>`);
  const potong = baris.slice(0, 4).map((x) => `<span class="au-l">${x}</span>`).join('') + (baris.length > 4 ? `<span class="au-l muted">… ${baris.length - 4} baris lagi</span>` : '');
  const panjang = String(a.nilai_lama || '').length + String(a.nilai_baru || '').length;
  return { html: potong || '<span class="muted">–</span>', lebih: baris.length > 4 || panjang > 220 || (obj(L) && obj(B)) };
}
const auditTeks = (a, nama) => auditRingkas(a, nama).html.replace(/<[^>]+>/g, ' ');
/** Rincian lengkap satu catatan: sebelum & sesudah dalam bentuk tabel */
function auditRincian(a, nama) {
  const tabel = (v) => {
    if (v == null) return '<p class="muted">–</p>';
    if (Array.isArray(v)) {
      const ks = [...new Set([].concat(...v.map((x) => (x && typeof x === 'object' ? Object.keys(x) : []))))];
      if (!ks.length) return `<p>${v.map((x) => esc(auditVal(x, nama))).join(', ')}</p>`;
      return `<div class="tbl-wrap"><table class="tbl au-dt"><thead><tr>${ks.map((k) => `<th>${esc(auditKey(k))}</th>`).join('')}</tr></thead><tbody>${v.map((x) => `<tr>${ks.map((k) => `<td>${esc(auditVal(x[k], nama, k))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    if (typeof v === 'object') return `<div class="tbl-wrap"><table class="tbl au-dt"><tbody>${Object.keys(v).map((k) => `<tr><th style="width:40%">${esc(auditKey(k))}</th><td>${esc(auditVal(v[k], nama, k))}</td></tr>`).join('')}</tbody></table></div>`;
    return `<p style="overflow-wrap:anywhere">${esc(auditVal(v, nama))}</p>`;
  };
  modal(auditLabel(a.aksi), `<p class="muted small" style="margin-top:0">${fmtTgl(a.waktu)} · oleh <code>${esc(a.id_petugas)}</code> · ${esc(AUDIT_TABEL[a.tabel] || a.tabel || '')} ${esc(auditId(a.id_baris, nama))}${a.alasan ? ' · alasan: ' + esc(a.alasan) : ''}</p>
    <h4 style="margin:12px 0 6px">Sebelum</h4>${tabel(auditParse(a.nilai_lama))}<h4 style="margin:16px 0 6px">Sesudah</h4>${tabel(auditParse(a.nilai_baru))}`, [], { wide: true });
}

// ============================================================
// PENGATURAN (Kelas C di Sheet, rahasia via Script Properties)
// ============================================================
route('/admin/pengaturan', async (p, app) => {
  const mb = adminShell(app, 'pengaturan', 'Pengaturan');
  const pg = APP.boot.pengaturan;
  const F = [['NAMA_EVENT', 'Nama event'], ['MODE_MAIN', 'Mode main putra/putri (bersamaan/bergantian)'], ['JML_STAND_PER_LINE_JUDGE', 'Stand per line judge (default 5)'], ['INTERVAL_LIVE_DETIK', 'Interval live score publik (detik)'], ['ROTASI_LAYAR_DETIK', 'Rotasi layar besar (detik)'], ['TIMER_SERI_TAMPIL', 'Tampilkan timer seri (ya/tidak)']];
  mb.innerHTML = `<div class="grid g2"><div class="card"><div class="card-h"><h3>Pengaturan Umum</h3></div><div class="stack">${F.map(([k, l]) => `<div><label class="f">${l}</label><input class="in" data-pg="${k}" value="${esc(pg[k] || '')}"></div>`).join('')}
      <button class="btn" id="pgS">Simpan pengaturan</button></div></div>
    <div class="stack"><div class="card"><div class="card-h"><div><h3>${ic('key')} Kunci API & Token</h3><p>Disimpan di Script Properties, tidak pernah dikirim utuh ke browser</p></div></div><div id="rh"><div class="skel" style="height:120px"></div></div></div>
      <div class="card"><h3>Sistem</h3><p class="muted small">Versi aplikasi ${APP.v}. Server: <code style="word-break:break-all">${esc(FP_CONFIG.GAS_URL)}</code></p>
        <div class="row wrap"><button class="btn sec" id="cr">${ic('refresh')} Segarkan cache server</button><button class="btn sec" id="cl">Bersihkan cache perangkat</button></div></div>
      <div class="card" style="border-color:var(--danger)"><div class="card-h"><div><h3>${ic('arsip')} Arsipkan & mulai event baru</h3><p>Untuk memakai aplikasi lagi di event berikutnya</p></div></div>
        <p class="small" style="margin-top:0">Seluruh spreadsheet disalin dulu ke Google Drive sebagai arsip (data lama tetap utuh dan bisa dibuka kapan saja). Lalu data event dikosongkan: <b>peserta, kehadiran, bantalan, skor, shoot-off, aduan, peringkat, juara, berita acara, log audit</b>.</p>
        <p class="small">Yang <b>tetap</b>: arena & stand, nomor lomba & format babak, petugas & PIN, penugasan, pengaturan, kunci API.</p>
        <button class="btn danger" id="arB">${ic('arsip')} Arsipkan & mulai event baru…</button><div id="arH"></div></div></div></div>`;
  $('#pgS').onclick = (e) => aksi(e.target, async () => { const d = {}; $$('[data-pg]').forEach((x) => d[x.dataset.pg] = x.value.trim()); await apiTulisBoot('master.pengaturan', d); }, 'Pengaturan disimpan');
  $('#cr').onclick = (e) => aksi(e.target, () => api('cache.reset'), 'Cache server disegarkan');
  $('#arB').onclick = (e) => aksi(e.target, async () => {
    const inf = await api('arsip.info');
    const ev = inf.event || {}, J = inf.jumlah || {};
    const L = [['Peserta', 'peserta'], ['Skor_Seri', 'baris skor'], ['Penempatan', 'penempatan bantalan'], ['Kehadiran', 'kehadiran'], ['Match_Aduan', 'match aduan'], ['Juara', 'juara'], ['Berita_Acara', 'berita acara']];
    modal('Arsipkan & mulai event baru', `<p style="margin-top:0">Event sekarang: <b>${esc(ev.nama_event || '-')}</b></p>
      <ul class="small" style="margin:0 0 12px;padding-left:20px">${L.map(([k, l]) => `<li>${J[k] || 0} ${l}</li>`).join('')}</ul>
      <div class="grid g2"><div><label class="f">Nama event baru</label><input class="in" id="aN" value="${esc(ev.nama_event || '')}"></div><div><label class="f">Lokasi</label><input class="in" id="aL" value="${esc(ev.lokasi || '')}"></div>
      <div><label class="f">Tanggal mulai</label><input class="in" type="date" id="aT1"></div><div><label class="f">Tanggal selesai</label><input class="in" type="date" id="aT2"></div></div>
      <p class="small" style="color:var(--danger);margin:12px 0 6px">Data event di aplikasi akan dikosongkan. Arsip salinan spreadsheet dibuat lebih dulu. Ketik <b>${esc(inf.konfirmasi)}</b> untuk melanjutkan.</p>
      <input class="in" id="aK" autocomplete="off" placeholder="${esc(inf.konfirmasi)}">`,
    [{ label: 'Batal', cls: 'sec' }, { label: 'Arsipkan & kosongkan', cls: 'danger', onClick: async (el) => {
      if ($('#aK', el).value.trim().toUpperCase() !== inf.konfirmasi) { toast('Ketik ' + inf.konfirmasi + ' untuk konfirmasi', 'err'); return false; }
      const r = await apiTulisBoot('arsip.event', { konfirmasi: $('#aK', el).value.trim(), nama_event: $('#aN', el).value.trim(), lokasi: $('#aL', el).value.trim(), tanggal_mulai: $('#aT1', el).value, tanggal_selesai: $('#aT2', el).value });
      Object.keys(MEM).forEach((k) => { if (k !== 'boot') delete MEM[k]; });
      Object.keys(localStorage).filter((k) => k.indexOf('fp_c_') === 0 && k !== 'fp_c_boot').forEach((k) => localStorage.removeItem(k));
      try { Object.keys(sessionStorage).filter((k) => k.indexOf('fp_c_') === 0).forEach((k) => sessionStorage.removeItem(k)); } catch (x) {}
      $('#arH').innerHTML = `<p class="small" style="margin:10px 0 0">${ic('check')} Arsip tersimpan: <a href="${esc(r.url_arsip)}" target="_blank" rel="noopener">${esc(r.nama_arsip)}</a>. Event baru <b>${esc(r.event.nama_event)}</b> siap diisi peserta.</p>`;
      toast('Event diarsipkan. Siap untuk event baru.', 'ok', 5000);
    } }], { wide: true, sticky: true });
  });
  $('#cl').onclick = () => { Object.keys(localStorage).filter((k) => k.indexOf('fp_c_') === 0).forEach((k) => localStorage.removeItem(k)); Object.keys(MEM).forEach((k) => delete MEM[k]); toast('Cache perangkat dibersihkan', 'ok'); };
  const rr = (list) => {
    if (!$('#rh')) return;   // halaman sudah ditinggalkan
    $('#rh').innerHTML = list.map((r) => `<div style="padding:10px 0;border-top:1px solid var(--line)"><div class="row between"><b class="small">${esc(r.label)}</b>${r.ada ? `<span class="badge b-ok">${esc(r.samaran)}</span>` : '<span class="badge">Belum diisi</span>'}</div>
      <div class="row" style="margin-top:6px"><input class="in" type="password" data-rh="${r.kunci}" placeholder="Isi baru (kosong = tidak berubah)" autocomplete="new-password"></div></div>`).join('') + '<button class="btn sec" id="rhS" style="margin-top:10px">Simpan kunci</button><p class="muted small">Ketik <code>__HAPUS__</code> untuk menghapus. Token Fonnte dipakai untuk notifikasi WhatsApp. Kunci AI diisi di kartu <b>Penyedia AI</b> di bawah.</p>';
    $('#rhS').onclick = (e) => aksi(e.target, async () => { const d = {}; $$('[data-rh]').forEach((x) => { if (x.value.trim()) d[x.dataset.rh] = x.value.trim(); }); const r = await api('rahasia.simpan', d); rr(r.daftar); }, 'Kunci disimpan');
  };
  api('rahasia.daftar').then(rr).catch((e) => { if ($('#rh')) $('#rh').innerHTML = `<p style="color:var(--danger)">${esc(e.message)}</p>`; });
}, { peran: ['admin'] });
