/* ============================================================
   FORMASPROV — officer.js
   Layar Scorer (Mode Terik Matahari, offline-first) & Line Judge.
   ============================================================ */
'use strict';

// ============================================================
// SCORER
// ============================================================
route('/scorer', async (p, app) => {
  const u = APP.user;
  const isPetugasPenuh = u.peran !== 'scorer';
  const params = isPetugasPenuh ? { arena: qparam('arena') || arenaPilih('sc_arena'), stand_awal: qparam('dari') || LS.get('sc_dari', 1), stand_akhir: qparam('sampai') || LS.get('sc_sampai', 10) } : {};
  const S = {
    kartu: [], ki: LS.get('sc_ki', 0), seri: null, cur: { s: 0, a: 0 },
    draft: LS.get('sc_draft', {}), antre: [], timer: null, sisa: 0, editMode: false, so: [], tugas: []
  };
  const keyTugas = 'tugas_' + u.id + '_' + JSON.stringify(params);

  app.innerHTML = `<div class="sc">
    <div class="sc-top"><div class="sc-hdr"><span class="chip-role">${esc((LABEL_PERAN[u.peran] || '').toUpperCase())}</span>
      <div class="grow truncate" id="hInfo" style="font-weight:600;font-size:14px">Memuat tugas…</div>
      <span class="num" id="hSeri" style="font-size:24px"></span><span class="timer num" id="tmr" title="Ketuk untuk mulai/berhenti">--:--</span>
      <button class="btn ghost sm" id="mn" style="color:#fff">${ic('menu')}</button></div>
      <div class="conn" id="conn"><span class="row" style="gap:6px">${ic('wifi')} Online · tersinkron</span><span id="jam"></span></div>
      <div class="stabs" id="stabs"></div><div id="soBar"></div><div id="fotoQ"></div></div>
    <div class="sc-body" id="body"><div class="skel" style="height:160px"></div></div>
    <div class="kp" id="kp"></div></div>`;

  // ---------- Status koneksi ----------
  const renderConn = () => {
    const c = $('#conn'); if (!c) return;
    const off = !navigator.onLine || SYNC.status === 'offline';
    if (SYNC.gagal) { c.className = 'conn err'; c.innerHTML = `<span class="row" style="gap:6px">${ic('alert')} ${SYNC.gagal} seri ditolak server</span><a id="lihatGagal">Lihat</a>`; }
    else if (off || SYNC.jumlah) { c.className = 'conn off'; c.innerHTML = `<span class="row" style="gap:6px">${ic(off ? 'wifioff' : 'send')} ${off ? 'Offline' : 'Mengirim'} · ${SYNC.jumlah} skor antre</span><a id="kirimNow">Kirim sekarang</a>`; }
    else { c.className = 'conn'; c.innerHTML = `<span class="row" style="gap:6px">${ic('checkc')} Online · tersinkron</span><span>${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>`; }
    const k = $('#kirimNow'); if (k) k.onclick = () => { SYNC.status = 'online'; SYNC.run(); };
    const g = $('#lihatGagal'); if (g) g.onclick = lihatGagal;
  };
  // Pendengar milik layar ini saja: dilepas sendiri saat layar ditutup (tidak menghapus pendengar layar lain)
  const onSync = async () => { renderConn(); S.antre = await QDB.all(); if ($('#body')) renderBody(); };
  SYNC.on(onSync);
  const lepas = { destroy() { SYNC.listeners = SYNC.listeners.filter((f) => f !== onSync); } };
  const navLayar = _navSeq;
  APP.timers.push(setInterval(renderConn, 30000));

  // ---------- Antrean foto lembar offline (F-55) ----------
  const renderFotoQ = () => {
    const el = $('#fotoQ'); if (!el) return false;   // layar sudah ditutup → berhenti mendengar
    if (typeof FOTOQ === 'undefined' || (!FOTOQ.jumlah && !FOTOQ.gagal)) { el.innerHTML = ''; return true; }
    const teks = [FOTOQ.jumlah ? `${FOTOQ.jumlah} foto lembar menunggu dikirim` : '', FOTOQ.gagal ? `${FOTOQ.gagal} foto ditolak server` : ''].filter(Boolean).join(' · ');
    el.innerHTML = `<div class="fotoq"><span class="row" style="gap:6px">${ic('cam')} ${teks}</span><a id="fqLihat">Lihat</a></div>`;
    $('#fqLihat').onclick = () => lihatAntreFoto();
    return true;
  };
  if (typeof FOTOQ !== 'undefined') { FOTOQ.on(renderFotoQ); FOTOQ.refresh(); }

  async function lihatGagal() {
    const all = (await QDB.all()).filter((x) => x.status === 'gagal');
    modal('Seri ditolak server', all.map((x) => `<div class="lead"><div class="grow"><b>${esc(x.meta ? x.meta.nama : x.id_peserta)}</b> · Seri ${x.seri_ke}<div class="small" style="color:var(--danger)">${esc(x.pesan)}</div></div>
      <button class="btn sm sec" data-del="${x.client_uuid}">Buang</button></div>`).join('') || '<p>Tidak ada.</p>', [
      { label: 'Kirim ulang semua', cls: '', onClick: () => SYNC.ulangGagal() }
    ]).el.addEventListener('click', async (e) => { const b = e.target.closest('[data-del]'); if (b) { await SYNC.hapusGagal(b.dataset.del); b.closest('.lead').remove(); } });
  }

  // ---------- Helpers ----------
  const K = () => S.kartu[S.ki];
  const dkey = (k, seri) => k.key + '#' + seri;
  const slotsAktif = (k) => k.slot.map((s, i) => ({ s, i })).filter((x) => x.s.aktif);
  const isZ = (k) => k.keypad[0] === 'HIT';

  function statusSeri(k, slot, seri) {
    const q = S.antre.find((x) => x.kode_nomor === k.kode_nomor && x.babak === k.babak && x.id_peserta === slot.id_peserta && Number(x.seri_ke) === seri);
    if (q) return { st: q.status === 'gagal' ? 'gagal' : 'antre', panah: q.panah, pesan: q.pesan };
    const sv = slot.skor[seri];
    if (sv) return { st: 'ok', panah: sv.panah, total: sv.total };
    const t = TERKIRIM.get(k.kode_nomor, k.babak, slot.id_peserta, seri);
    if (t) return { st: 'ok', panah: t.panah, total: t.total };
    return { st: '' };
  }
  function nilai(v) { v = String(v == null ? '' : v).toUpperCase(); if (v === '' || v === 'M' || v === 'MISS') return 0; if (v === 'HIT') return 1; return Number(v) || 0; }
  function nilaiDraft(k, seri, si) {
    const d = S.draft[dkey(k, seri)];
    if (d && d[si]) return d[si];
    const st = statusSeri(k, k.slot[si], seri);
    return st.panah ? st.panah.map((x) => String(x)) : [];
  }
  function totalAkum(k, slot, kecualiSeri) {
    let t = 0;
    for (let s = 1; s <= k.jml_seri; s++) {
      if (s === kecualiSeri) continue;
      const st = statusSeri(k, slot, s);
      if (st.panah) t += st.panah.reduce((a, v) => a + nilai(v), 0);
    }
    return t;
  }
  function seriDefault(k) {
    for (let s = 1; s <= k.jml_seri; s++) {
      if (slotsAktif(k).some((x) => !statusSeri(k, x.s, s).st)) return s;
    }
    return k.jml_seri;
  }
  function simpanDraft() { LS.set('sc_draft', S.draft); }
  function setCursorAwal() {
    const k = K(); const act = slotsAktif(k);
    for (const x of act) {
      const v = nilaiDraft(k, S.seri, x.i);
      if (v.length < k.jml_panah) { S.cur = { s: x.i, a: v.length }; return; }
    }
    S.cur = { s: act.length ? act[0].i : 0, a: 0 };
  }

  // ---------- Render ----------
  function renderTabs() {
    $('#stabs').innerHTML = S.kartu.length > 1 ? S.kartu.map((k, i) => `<button class="${i === S.ki ? 'on' : ''}" data-i="${i}">Stand ${k.no_stand} · ${esc(k.kode_nomor)} ${esc(k.babak)}${k.gelombang && String(k.gelombang) !== '1' ? ' G' + esc(k.gelombang) : ''}</button>`).join('') : '';
    $('#stabs').style.display = S.kartu.length > 1 ? '' : 'none';
  }
  function renderHeader() {
    const k = K();
    $('#hInfo').textContent = `Stand ${k.no_stand} · ${k.nama_babak} · ${k.kode_nomor}`;
    $('#hSeri').innerHTML = `Seri ${S.seri}/${k.jml_seri}`;
    if (!S.timer) { S.sisa = k.waktu_detik; renderTimer(); }
  }
  function renderTimer() {
    const t = $('#tmr'); if (!t) return;
    const m = Math.floor(Math.max(S.sisa, 0) / 60), s = Math.max(S.sisa, 0) % 60;
    t.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    t.classList.toggle('low', S.sisa <= 30 && !!S.timer);
  }
  $('#tmr').onclick = () => {
    if (S.timer) { clearInterval(S.timer); S.timer = null; S.sisa = K().waktu_detik; renderTimer(); return; }
    S.sisa = K().waktu_detik;
    S.timer = setInterval(() => { S.sisa--; renderTimer(); if (S.sisa === 30 || S.sisa === 0) vib([200, 100, 200]); if (S.sisa <= 0) { clearInterval(S.timer); S.timer = null; } }, 1000);
    APP.timers.push(S.timer);
  };

  function renderBody() {
    const k = K(); if (!k) return;
    const nav = [];
    for (let s = 1; s <= k.jml_seri; s++) {
      const sts = slotsAktif(k).map((x) => statusSeri(k, x.s, s).st);
      const cls = sts.some((x) => x === 'gagal') ? 's-err' : sts.some((x) => x === 'antre') ? 's-q' : sts.length && sts.every((x) => x === 'ok') ? 's-ok' : '';
      nav.push(`<button class="${s === S.seri ? 'on' : ''} ${cls}" data-seri="${s}">${s}</button>`);
    }
    let html = `<div class="seri-nav" id="snav">${nav.join('')}</div>`;
    k.slot.forEach((sl, si) => {
      const v = nilaiDraft(k, S.seri, si);
      const st = statusSeri(k, sl, S.seri);
      const totSeri = v.reduce((a, x) => a + nilai(x), 0);
      const akum = totalAkum(k, sl, S.seri) + totSeri;
      const boxes = [];
      for (let a = 0; a < k.jml_panah; a++) {
        const x = v[a] == null ? '' : String(v[a]);
        const X = x.toUpperCase();
        const cls = ['ab', S.cur.s === si && S.cur.a === a && sl.aktif ? 'cur' : '',
          X === 'M' || X === 'MISS' ? 'miss' : '', X === 'HIT' ? 'hit' : '', X !== '' && Number(X) === k.poin_maks && !isZ(k) ? 'max' : '', isZ(k) && X ? 'mz' : ''].join(' ');
        boxes.push(`<div class="${cls}" data-s="${si}" data-a="${a}">${esc(x)}</div>`);
      }
      const ico = st.st === 'ok' ? '<span class="badge b-ok">✓ terkirim</span>' : st.st === 'antre' ? '<span class="badge b-warn">⏳ antre</span>' : st.st === 'gagal' ? `<span class="badge b-err" title="${esc(st.pesan)}">⚠ gagal</span>` : '';
      html += `<div class="pcard ${sl.aktif ? '' : 'off'}"><div class="bar bar-${sl.posisi}"></div><div class="in2">
        <div class="row between" style="align-items:flex-start"><div class="row" style="min-width:0;gap:10px"><span class="pos pos-${sl.posisi}" style="width:36px;height:36px;font-size:18px">${sl.posisi}</span>
          <div style="min-width:0"><div class="nama truncate">${esc(sl.nama)}</div><div class="muted small truncate">${esc(sl.kontingen)} · #${esc(sl.no_urut)} ${sl.aktif ? '' : '· <b style="color:var(--danger)">' + esc(sl.status) + '</b>'}</div></div></div>
          <div style="text-align:right"><div class="stot num">${totSeri}</div><div class="small muted num" style="font-size:13px;font-weight:700">Total: ${akum}</div></div></div>
        <div class="arrows ${k.jml_panah > 6 ? 'n9' : ''}">${boxes.join('')}</div>
        ${ico || st.pesan ? `<div class="row" style="margin-top:8px">${ico}${st.pesan ? `<span class="small" style="color:var(--danger)">${esc(st.pesan)}</span>` : ''}</div>` : ''}</div></div>`;
    });
    $('#body').innerHTML = html;
    const on = $('#snav button.on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  function renderKeypad() {
    const k = K(); if (!k) { $('#kp').innerHTML = ''; return; }
    const z = isZ(k);
    const keys = k.keypad.map((x) => {
      const cls = z ? (x === 'HIT' ? 'hit' : 'missz') : x === 'M' ? 'miss' : Number(x) === k.poin_maks ? 'max' : '';
      return `<button class="key ${cls}" data-k="${x}">${x}</button>`;
    }).join('');
    $('#kp').innerHTML = `<div class="keys" style="grid-template-columns:repeat(${k.keypad.length},1fr)">${keys}</div>
      <div class="helpers"><button data-h="del">${ic('back')} Hapus terakhir</button><button data-h="miss" style="color:var(--danger)">Semua ${z ? 'MISS' : 'Miss'}</button><button data-h="ulang">${ic('redo')} Ulang seri</button></div>
      <div class="row" style="gap:10px"><button class="btn sec lg" style="flex:0 0 42%" data-h="foto" title="Foto lembar → dibaca AI → diperiksa">${ic('cam')} Foto Lembar</button>
      <button class="btn ok lg grow" data-h="kirim">${ic('send')} Kirim Seri</button></div>`;
  }

  function renderAll() {
    if (!S.kartu.length) return;
    if (S.ki >= S.kartu.length) S.ki = 0;
    if (S.seri == null || S.seri > K().jml_seri) S.seri = seriDefault(K());
    renderTabs(); renderHeader(); setCursorAwal(); renderBody(); renderKeypad();
  }

  // ---------- Input ----------
  function setNilai(si, arr) {
    const k = K(); const kk = dkey(k, S.seri);
    S.draft[kk] = S.draft[kk] || {};
    S.draft[kk][si] = arr;
    simpanDraft();
  }
  function tekan(val) {
    const k = K(); const { s, a } = S.cur;
    if (!k.slot[s] || !k.slot[s].aktif) return;
    vib(12);
    const arr = nilaiDraft(k, S.seri, s).slice();
    arr[a] = val;
    setNilai(s, arr);
    // Kursor otomatis ke panah berikutnya, lalu ke pegiat berikutnya (F-41)
    if (a + 1 < k.jml_panah) S.cur = { s, a: a + 1 };
    else {
      const act = slotsAktif(k).map((x) => x.i);
      const next = act.find((i) => i > s && nilaiDraft(k, S.seri, i).filter((x) => x != null && x !== '').length < k.jml_panah);
      S.cur = next != null ? { s: next, a: nilaiDraft(k, S.seri, next).filter((x) => x != null && x !== '').length } : { s, a };
    }
    renderBody();
  }
  function hapusTerakhir() {
    const k = K(); let { s, a } = S.cur;
    const arr = nilaiDraft(k, S.seri, s).slice();
    let idx = arr[a] != null && arr[a] !== '' ? a : a - 1;
    if (idx < 0) {
      const act = slotsAktif(k).map((x) => x.i).filter((i) => i < s);
      if (!act.length) return;
      s = act[act.length - 1];
      const prev = nilaiDraft(k, S.seri, s).slice();
      idx = prev.length - 1; prev.length = Math.max(idx, 0); setNilai(s, prev); S.cur = { s, a: Math.max(idx, 0) }; renderBody(); return;
    }
    arr.splice(idx, 1, undefined); arr.length = idx; setNilai(s, arr);
    S.cur = { s, a: idx }; vib(8); renderBody();
  }
  async function kirimSeri(btn) {
    const k = K();
    const act = slotsAktif(k);
    const kurang = act.filter((x) => nilaiDraft(k, S.seri, x.i).filter((v) => v != null && v !== '').length < k.jml_panah);
    if (kurang.length) { toast(`Lengkapi ${k.jml_panah} panah untuk ${kurang.map((x) => x.s.posisi).join(', ')}`, 'err'); S.cur = { s: kurang[0].i, a: nilaiDraft(k, S.seri, kurang[0].i).filter((v) => v != null && v !== '').length }; renderBody(); return; }
    const items = []; let adaEdit = false;
    act.forEach((x) => {
      const panah = nilaiDraft(k, S.seri, x.i).slice(0, k.jml_panah);
      const st = statusSeri(k, x.s, S.seri);
      if (st.st === 'ok' && st.panah && st.panah.map(String).join() === panah.map(String).join()) return; // tidak berubah
      if (st.st === 'ok') adaEdit = true;
      items.push({ client_uuid: uuid(), babak: k.babak, kode_nomor: k.kode_nomor, no_stand: k.no_stand, posisi: x.s.posisi, id_peserta: x.s.id_peserta, seri_ke: S.seri, panah, sumber: 'manual', meta: { nama: x.s.nama } });
    });
    if (!items.length) { toast('Seri ini sudah terkirim tanpa perubahan.'); majuSeri(); return; }
    if (adaEdit && !(await konfirmasi('Edit seri terkirim', 'Seri ini sudah pernah terkirim. Perubahan akan tercatat di audit log. Lanjutkan?', 'Kirim perubahan'))) return;
    vib([30, 40, 30]);
    // Optimistic: masuk antrean lokal dulu (IndexedDB), UI langsung lanjut
    const sementara = items.map((it) => Object.assign({}, it, { status: 'antre', ts: Date.now() }));
    S.antre = S.antre.concat(sementara);
    delete S.draft[dkey(k, S.seri)]; simpanDraft();
    SYNC.enqueue(items);
    toast('Seri ' + S.seri + ' disimpan' + (navigator.onLine ? ' & dikirim' : ' (antre offline)'), 'ok', 1600);
    majuSeri();
  }
  function majuSeri() {
    const k = K();
    if (S.seri < k.jml_seri) S.seri++;
    if (S.timer) { clearInterval(S.timer); S.timer = null; }
    S.sisa = k.waktu_detik; renderTimer();
    renderHeader(); setCursorAwal(); renderBody();
  }

  // ---------- Event ----------
  $('#kp').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.k) return tekan(b.dataset.k);
    const h = b.dataset.h;
    if (h === 'del') hapusTerakhir();
    else if (h === 'miss') {
      const k = K(); const { s } = S.cur; const arr = nilaiDraft(k, S.seri, s).slice();
      for (let i = 0; i < k.jml_panah; i++) if (arr[i] == null || arr[i] === '') arr[i] = isZ(k) ? 'MISS' : 'M';
      setNilai(s, arr);
      const act = slotsAktif(k).map((x) => x.i); const nx = act.find((i) => i > s);
      if (nx != null) S.cur = { s: nx, a: 0 };
      renderBody();
    } else if (h === 'ulang') {
      konfirmasi('Ulang seri', 'Kosongkan semua isian seri ' + S.seri + ' di stand ini?', 'Kosongkan', 'danger').then((y) => {
        if (!y) return; const k = K(); const kk = dkey(k, S.seri); S.draft[kk] = {}; k.slot.forEach((_, i) => S.draft[kk][i] = []); simpanDraft(); setCursorAwal(); renderBody();
      });
    } else if (h === 'kirim') kirimSeri(b);
    else if (h === 'foto') { if (typeof fotoLembar === 'function') fotoLembar(K(), () => muat(true)); else toast('Modul foto lembar belum termuat. Muat ulang halaman.', 'err'); }
  });
  $('#body').addEventListener('click', (e) => {
    const sn = e.target.closest('[data-seri]');
    if (sn) { S.seri = Number(sn.dataset.seri); renderHeader(); setCursorAwal(); renderBody(); return; }
    const ab = e.target.closest('.ab');
    if (ab) { const si = Number(ab.dataset.s); if (!K().slot[si].aktif) return; const filled = nilaiDraft(K(), S.seri, si).filter((v) => v != null && v !== '').length; S.cur = { s: si, a: Math.min(Number(ab.dataset.a), filled) }; renderBody(); }
  });
  $('#stabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]'); if (!b) return;
    S.ki = Number(b.dataset.i); LS.set('sc_ki', S.ki); S.seri = null; if (S.timer) { clearInterval(S.timer); S.timer = null; }
    renderAll();
  });
  $('#mn').onclick = () => {
    const m = modal('Menu', `<div class="stack">
      ${isPetugasPenuh ? `<div><label class="f">Arena</label><select class="in" id="mA">${APP.boot.arena.map((a) => `<option value="${a.id_arena}" ${a.id_arena === params.arena ? 'selected' : ''}>${esc(a.nama)}</option>`).join('')}</select></div>
      <div class="row"><div class="grow"><label class="f">Stand dari</label><input class="in" type="number" id="mD" value="${params.stand_awal}"></div><div class="grow"><label class="f">sampai</label><input class="in" type="number" id="mS" value="${params.stand_akhir}"></div></div>` : ''}
      ${S.tugas.length ? `<button class="btn sec block" id="mT">${ic('userck')} Tugas saya</button>` : ''}
      <button class="btn sec block" id="mR">${ic('refresh')} Muat ulang tugas</button>
      <button class="btn sec block" id="mK">${ic('flag')} Laporkan kejadian</button>
      ${isPetugasPenuh ? `<a class="btn sec block" href="${berandaPeran(u.peran)}">${ic('dash')} Kembali ke panel</a>` : ''}
      <button class="btn danger block" id="mL">${ic('out')} Keluar</button>
      <p class="muted small">${esc(u.nama)} · ${esc(LABEL_PERAN[u.peran])}</p></div>`, isPetugasPenuh ? [{ label: 'Terapkan stand', onClick: (el) => {
      LS.set('sc_arena', $('#mA', el).value); LS.set('sc_dari', $('#mD', el).value); LS.set('sc_sampai', $('#mS', el).value);
      const tuju = `#/scorer?arena=${$('#mA', el).value}&dari=${$('#mD', el).value}&sampai=${$('#mS', el).value}`;
      if (location.hash === tuju) navigasi(); else location.hash = tuju;   // satu kali muat, bukan dua
    } }] : []);
    $('#mR', m.el).onclick = () => { m.close(); muat(true); muatSO(); };
    const mt = $('#mT', m.el); if (mt) mt.onclick = () => { m.close(); lihatTugas(); };
    $('#mL', m.el).onclick = async () => { if (SYNC.jumlah && !(await konfirmasi('Masih ada antrean', SYNC.jumlah + ' skor belum terkirim. Tetap keluar? Antrean tetap tersimpan di perangkat ini.', 'Keluar'))) return; m.close(); logout(); };
    $('#mK', m.el).onclick = async () => { m.close(); const isi = await tanya('Laporkan kejadian', 'Uraian kejadian', { area: true, ok: 'Kirim' }); if (isi) await aksi(null, () => api('kejadian.lapor', { isi, kode: K() && K().kode_nomor, babak: K() && K().babak, no_stand: K() && K().no_stand }), 'Laporan terkirim'); };
  };
  document.addEventListener('keydown', function kd(e) {
    if (!$('#kp')) return document.removeEventListener('keydown', kd);
    if ($('.modal-bg')) return;
    const k = K(); if (!k) return;
    const key = e.key.toUpperCase();
    if (k.keypad.includes(key)) tekan(key);
    else if (key === 'H' && isZ(k)) tekan('HIT');
    else if ((key === 'M' || key === '0') && !isZ(k)) tekan('M');
    else if (key === 'M' && isZ(k)) tekan('MISS');
    else if (e.key === 'Backspace') hapusTerakhir();
    else if (e.key === 'Enter') kirimSeri();
  });

  // ---------- Shoot off dari layar scorer (F-76) ----------
  function renderSO() {
    const b = $('#soBar'); if (!b) return;
    if (!S.so.length) { b.innerHTML = ''; return; }
    const stands = [...new Set(S.so.flatMap((x) => x.stand))].sort((a, c) => a - c);
    b.innerHTML = `<button class="sobar" id="soBtn"><span class="row" style="gap:8px">${ic('flag')} Shoot off perlu diisi (${S.so.length}) · stand ${esc(stands.join(', '))}</span><b>Isi</b></button>`;
    $('#soBtn').onclick = () => (S.so.length === 1 ? isiSO(S.so[0]) : pilihSO());
  }
  function pilihSO() {
    const m = modal('Pilih shoot off', `<div class="stack">${S.so.map((x, i) => `<button class="btn sec block" data-soi="${i}" style="justify-content:flex-start;text-align:left;white-space:normal">${ic('flag')} ${esc(x.kode)} ${esc(x.nama_babak)} · ${esc(x.judul)} · stand ${esc(x.stand.join('/'))}</button>`).join('')}</div>`, []);
    m.el.addEventListener('click', (e) => { const b = e.target.closest('[data-soi]'); if (b) { m.close(); isiSO(S.so[Number(b.dataset.soi)]); } });
  }
  function isiSO(it) {
    const ronde = (x) => (x.so || []).map((r) => Number(r.panah_ke) || 0);
    const maxR = Math.max(0, ...it.pegiat.flatMap(ronde));
    const milik = it.pegiat.filter((x) => x.tugas);
    const pk0 = maxR > 0 && milik.some((x) => !ronde(x).includes(maxR)) ? maxR : maxR + 1;
    const nilaiDi = (x, pk) => (x.so || []).find((r) => Number(r.panah_ke) === pk);
    const riwayat = (x) => (x.so || []).length ? (x.so || []).slice().sort((a, c) => a.panah_ke - c.panah_ke).map((r) => `SO${r.panah_ke}: <b>${esc(r.nilai)}</b>${r.jarak_ke_pusat_mm !== '' && r.jarak_ke_pusat_mm != null ? ' · ' + esc(r.jarak_ke_pusat_mm) + ' mm' : ''}${r.menang ? ' · menang' : ''}`).join(' &nbsp; ') : 'Belum ada shoot off';
    const m = modal('Shoot off · ' + it.kode + ' ' + it.nama_babak, `<p class="muted small" style="margin-top:0">${esc(it.judul)}. Satu panah penentu. Nilai lebih tinggi menang; bila sama, Judge memutuskan yang lebih dekat ke titik tengah.</p>
      <div class="row" style="gap:10px;align-items:center"><label class="f" style="margin:0">Panah shoot off ke-</label><input class="in num" type="number" id="soN" min="1" value="${pk0}" style="width:80px;font-size:20px"></div>
      <div class="stack" style="margin-top:10px">${it.pegiat.filter((x) => x.tugas).map((x) => {
        const ada = nilaiDi(x, pk0);
        return `<div class="pcard ${x.tugas ? '' : 'off'}" data-p="${esc(x.id_peserta)}" data-t="${x.tugas ? 1 : 0}" data-val="${x.tugas && ada ? esc(ada.nilai) : ''}"><div class="in2">
          <div class="row between" style="align-items:flex-start"><div style="min-width:0"><div class="nama truncate">${esc(x.nama)}</div><div class="muted small truncate">${esc(x.kontingen || '')} · stand ${esc(x.no_stand)}</div></div></div>
          <div class="small muted" style="margin-top:4px">${riwayat(x)}</div>
          ${x.tugas ? `<div class="sokeys">${it.keypad.map((k) => `<button type="button" class="key ${ada && String(ada.nilai).toUpperCase() === String(k).toUpperCase() ? 'on' : ''}" data-sv="${esc(k)}">${esc(k)}</button>`).join('')}</div>
            <div class="row" style="gap:8px;margin-top:8px;align-items:center"><label class="small" style="font-weight:600">Jarak ke titik tengah (mm, bila diukur)</label><input class="in" type="number" inputmode="numeric" data-j value="${ada && ada.jarak_ke_pusat_mm !== '' && ada.jarak_ke_pusat_mm != null ? esc(ada.jarak_ke_pusat_mm) : ''}" style="width:100px"></div>`
            : ''}</div></div>`;
      }).join('')}</div>
      ${it.pegiat.some((x) => !x.tugas) ? `<details style="margin-top:10px"><summary class="small" style="cursor:pointer;font-weight:600">${it.pegiat.filter((x) => !x.tugas).length} pegiat lain dalam tie ini (stand lain, diisi scorer stand tersebut)</summary>
        <div class="stack small" style="margin-top:6px">${it.pegiat.filter((x) => !x.tugas).map((x) => `<div class="muted" data-p="${esc(x.id_peserta)}" data-t="0">Stand ${esc(x.no_stand)} · ${esc(x.nama)} · ${esc(x.kontingen || '')} · ${riwayat(x)}</div>`).join('')}</div></details>` : ''}`, [
      { label: 'Batal', cls: 'sec' },
      { label: ic('send') + ' Simpan shoot off', cls: 'ok', onClick: async (el) => {
        const pk = Number($('#soN', el).value) || 1;
        const rows = $$('[data-p][data-t="1"]', el);
        const entries = rows.map((r) => ({ id_peserta: r.dataset.p, panah_ke: pk, nilai: r.dataset.val, jarak_ke_pusat_mm: $('[data-j]', r).value }));
        if (entries.some((e) => !e.nilai)) { toast('Ketuk nilai untuk semua pegiat di stand Anda', 'err'); return false; }
        await api('so.simpan', Object.assign({ kode: it.kode, babak: it.babak, konteks: it.konteks, ref: it.ref, entries }, params));
        vib([30, 40, 30]);
        toast('Shoot off tersimpan', 'ok');
        muatSO();
      } }
    ]);
    m.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sv]'); if (!b) return;
      const card = b.closest('[data-p]'); card.dataset.val = b.dataset.sv; vib(12);
      $$('[data-sv]', card).forEach((x) => x.classList.toggle('on', x === b));
    });
  }
  function muatSO() {
    if (!navigator.onLine) return Promise.resolve();
    return api('so.tugas', params).then((d) => { S.so = (d && d.so) || []; renderSO(); }).catch(() => { });
  }

  // ---------- Tugas saya (arena + rentang stand + babak) ----------
  const tugasHtml = (list) => list.map((t) => `<div class="tg-row"><div class="tg-st"><small>Stand</small><b class="num">${t.stand_awal === t.stand_akhir ? t.stand_awal : t.stand_awal + '–' + t.stand_akhir}</b></div>
    <div style="min-width:0"><b>${esc(t.nama_arena)}</b><div class="muted small">${t.babak ? 'Babak ' + esc(t.nama_babak || t.babak) : 'Semua babak'}</div>${t.nomor && t.nomor.length ? `<div class="muted small">Nomor lomba: ${t.nomor.map(esc).join(', ')}</div>` : ''}</div></div>`).join('');
  const lihatTugas = () => modal('Tugas saya', `<div class="tg-list">${tugasHtml(S.tugas)}</div><p class="muted small" style="margin:10px 0 0">Anda hanya bisa input skor di stand dalam rentang ini. Hubungi Admin bila tugasnya berubah.</p>`, [{ label: 'Tutup', cls: 'sec' }]);
  function kosong(d) {
    S.tugas = d.tugas || [];
    const t0 = S.tugas[0];
    $('#hInfo').textContent = t0 ? `Stand ${t0.stand_awal === t0.stand_akhir ? t0.stand_awal : t0.stand_awal + '–' + t0.stand_akhir} · ${t0.nama_arena}${S.tugas.length > 1 ? ' +' + (S.tugas.length - 1) : ''}` : 'Tidak ada stand aktif';
    $('#stabs').innerHTML = ''; $('#stabs').style.display = 'none';
    $('#body').innerHTML = S.tugas.length
      ? `<div class="tg-card"><div class="tg-h">${ic('userck')}<div><h3>Tugas saya</h3><p class="muted small">${esc(u.nama)} · ${esc(LABEL_PERAN[u.peran] || '')}</p></div></div>
        <div class="tg-list">${tugasHtml(S.tugas)}</div>
        <p class="tg-info">${ic('timer')}<span>Belum ada babak berjalan di stand Anda. Halaman input skor terbuka otomatis begitu babak dimulai dan bantalannya diumumkan panitia.</span></p>
        <button class="btn sec block" id="rl">${ic('refresh')} Muat ulang</button></div>`
      : `<div class="empty">${ic('timer')}<p>${esc(d.pesan || 'Belum ada babak berjalan di stand tugas Anda.')}</p><button class="btn sec" id="rl">${ic('refresh')} Muat ulang</button></div>`;
    $('#kp').innerHTML = ''; const r = $('#rl'); if (r) r.onclick = () => muat(true);
  }
  // ---------- Muat tugas (cache lokal → tampil instan, juga saat offline) ----------
  async function muat(force) {
    S.antre = await QDB.all();
    await swr(keyTugas, () => api('skor.tugas', params), (d) => {
      S.kartu = d.kartu || []; S.tugas = d.tugas || [];
      if (!S.kartu.length) { kosong(d); return; }
      // Bersihkan TERKIRIM lokal yang sudah dikonfirmasi server
      renderAll();
    }, { ttl: force ? 0 : 20000, force });
  }
  renderConn();
  await muat();
  if (navLayar !== _navSeq) return lepas;   // layar ini sudah diganti sebelum selesai dimuat: jangan pasang pengatur waktu
  muatSO();
  APP.timers.push(setInterval(muatSO, 60000));
  // Segarkan tugas berkala (ganti babak / perubahan penempatan) tanpa mengganggu input
  APP.timers.push(setInterval(() => { if (navigator.onLine && !SYNC.jumlah) api('skor.tugas', params).then((d) => { const lama = JSON.stringify(S.kartu.map((k) => [k.key, k.versi, k.slot.map((s) => s.id_peserta)])); MEM[keyTugas] = { t: Date.now(), d }; LS.set('c_' + keyTugas, MEM[keyTugas]); const baru = JSON.stringify((d.kartu || []).map((k) => [k.key, k.versi, k.slot.map((s) => s.id_peserta)])); S.kartu = d.kartu || []; S.tugas = d.tugas || []; if (!S.kartu.length) kosong(d); else if (lama !== baru) { toast('Penempatan diperbarui'); renderAll(); } else renderBody(); }).catch(() => { }); }, 60000));
  SYNC.run();
  return lepas;
}, { peran: ['scorer', 'judge', 'admin'] });

// ============================================================
// LINE JUDGE — stand yang diawasi + pegiat
// ============================================================
route('/linejudge', async (p, app) => {
  const u = APP.user;
  app.innerHTML = `<div class="sc"><div class="sc-top"><div class="sc-hdr"><span class="chip-role">LINE JUDGE</span><div class="grow truncate" style="font-weight:600">${esc(u.nama)}</div>
    <button class="btn ghost sm" id="lo" style="color:#fff">${ic('out')}</button></div></div><div class="sc-body" id="body" style="padding-bottom:24px"><div class="skel" style="height:200px"></div></div></div>`;
  $('#lo').onclick = () => logout();
  const render = (list) => {
    if (!list.length) { $('#body').innerHTML = `<div class="empty">${ic('flag')}<p>Belum ada pembagian stand untuk Anda.</p></div>`; return; }
    $('#body').innerHTML = list.map((t) => {
      const per = {};
      t.penempatan.forEach((x) => { (per[x.no_stand + '|' + x.kode_nomor + '|' + x.babak] = per[x.no_stand + '|' + x.kode_nomor + '|' + x.babak] || []).push(x); });
      return `<div class="card" style="margin-bottom:12px"><div class="card-h"><div><h3>${esc((APP.boot.arena.find((a) => a.id_arena === t.arena) || {}).nama || t.arena)} · Stand ${t.stand_awal}–${t.stand_akhir}</h3><p>${t.babak ? esc(t.babak) : 'Semua babak'}</p></div></div>
        ${Object.keys(per).length ? Object.keys(per).sort((a, b) => parseInt(a) - parseInt(b)).map((k) => { const s = per[k]; return `<div style="border-top:1px solid var(--line);padding:10px 0"><div class="row between"><b class="num" style="font-size:22px">Stand ${s[0].no_stand}</b><span class="badge b-info">${esc(s[0].kode_nomor)} · ${esc(NAMA_BABAK(s[0].kode_nomor, s[0].babak))}</span></div>
          ${s.sort((a, b) => a.posisi < b.posisi ? -1 : 1).map((x) => `<div class="row" style="margin-top:6px"><span class="pos pos-${x.posisi}">${x.posisi}</span><span class="grow">${esc(x.nama)} <span class="muted small">· ${esc(x.kontingen)}</span></span></div>`).join('')}
          <button class="btn sm sec" style="margin-top:8px" data-lapor="${s[0].no_stand}|${esc(s[0].kode_nomor)}|${esc(s[0].babak)}">${ic('flag')} Tandai kejadian</button></div>`; }).join('') : '<p class="muted">Belum ada babak berjalan di stand ini.</p>'}</div>`;
    }).join('');
  };
  $('#body').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-lapor]'); if (!b) return;
    const [no, kode, babak] = b.dataset.lapor.split('|');
    const isi = await tanya('Kejadian di stand ' + no, 'Uraian (mis. pelanggaran garis, alat rusak)', { area: true, ok: 'Kirim' });
    if (isi) await aksi(b, () => api('kejadian.lapor', { isi, no_stand: no, kode, babak }), 'Kejadian dicatat untuk berita acara');
  });
  const load = (force) => swr('lj_' + u.id, () => api('tugas.saya'), render, { ttl: 15000, force });
  await load();
  poll(() => load(true), 30000);
}, { peran: ['linejudge'] });
