/* ============================================================
   FORMASPROV — public.js
   Beranda publik, Live Score, Bagan, Layar Besar, Check-in
   mandiri, Login petugas.
   ============================================================ */
'use strict';

function pubShell(app, aktif, isi) {
  const ev = (APP.boot && APP.boot.pengaturan && APP.boot.pengaturan.NAMA_EVENT) || 'FORMASPROV';
  const arena = arenaPilih('arena');
  app.innerHTML = `
  <header class="topbar">
    <a class="brand" href="#/"><span class="logo">${ic('target')}</span><span class="t">FORMASPROV</span></a>
    <nav class="nav">
      <a href="#/" class="${aktif === 'home' ? 'on' : ''}">Live Score</a>
      <a href="#/bagan" class="${aktif === 'bagan' ? 'on' : ''}">Bagan</a>
      <a href="#/podium" class="${aktif === 'podium' ? 'on' : ''}">Juara</a>
      <a href="#/checkin" class="${aktif === 'checkin' ? 'on' : ''}">Check-in</a>
    </nav>
    <div class="sp"></div>
    <a class="btn sm hide-m" href="#/layar/${arena}" style="border-radius:99px">${ic('tv')} Layar Besar</a>
    <a class="btn sm sec" href="${APP.user ? berandaPeran(APP.user.peran) : '#/login'}" style="background:transparent;color:#fff;border-color:#3A557C">${APP.user ? esc(LABEL_PERAN[APP.user.peran] || 'Panel') : 'Petugas'}</a>
  </header>
  ${isi}
  <nav class="bottomnav">
    <a href="#/" class="${aktif === 'home' ? 'on' : ''}">${ic('board')}Live</a>
    <a href="#/bagan" class="${aktif === 'bagan' ? 'on' : ''}">${ic('tree')}Bagan</a>
    <a href="#/podium" class="${aktif === 'podium' ? 'on' : ''}">${ic('medal')}Juara</a>
    <a href="#/checkin" class="${aktif === 'checkin' ? 'on' : ''}">${ic('qr')}Check-in</a>
    <a href="${APP.user ? berandaPeran(APP.user.peran) : '#/login'}">${ic('users')}Petugas</a>
  </nav>`;
  document.title = ev;
}

// ============================================================
// BERANDA
// ============================================================
route('/', async (p, app) => {
  const b = APP.boot, ev = b.event || {}, peng = b.pengaturan || {};
  let arena = arenaPilih('arena');
  pubShell(app, 'home', `
    <section class="hero"><div style="max-width:1280px;margin:0 auto" class="row between wrap">
      <div><span class="live-dot" id="hlive">LIVE</span>
        <h1>${esc(ev.nama_event || peng.NAMA_EVENT || 'FORMASPROV')}</h1>
        <div class="row wrap" style="color:#C9D4E5;gap:18px">${ev.tanggal_mulai ? `<span class="row">${ic('cal')} ${esc(fmtTglSaja(ev.tanggal_mulai))}${ev.tanggal_selesai ? ' – ' + esc(fmtTglSaja(ev.tanggal_selesai)) : ''}</span>` : ''}
        ${ev.lokasi ? `<span class="row">${ic('map')} ${esc(ev.lokasi)}</span>` : ''}</div></div>
    </div></section>
    <main class="pub-main">
      <div class="grid g4" id="kpi" style="margin-bottom:28px"></div>
      <div class="row between wrap" style="margin-bottom:16px"><div><h2>Daftar Nomor Lomba</h2><p class="muted" style="margin:4px 0 0">Pilih arena untuk memantau skor langsung, bagan eliminasi, dan juara.</p></div>
        <div class="seg" id="seg">${b.arena.map((a) => `<button data-a="${esc(a.id_arena)}" class="${a.id_arena === arena ? 'on' : ''}">${esc(a.nama)}</button>`).join('')}</div></div>
      <div class="grid g3" id="cards"></div>
    </main>`);

  const render = (list) => {
    const totSeri = list.reduce((a, x) => a + x.seri_masuk, 0), totT = list.reduce((a, x) => a + x.seri_target, 0);
    const berjalan = list.filter((x) => x.status === 'berjalan');
    $('#hlive').textContent = berjalan.length ? 'LIVE · ' + berjalan.length + ' nomor berjalan' : 'Menunggu dimulai';
    $('#kpi').innerHTML = [
      ['Nomor Lomba', list.length, 'board'], ['Sedang Berjalan', berjalan.length, 'timer'],
      ['Seri Terinput', totT ? Math.round(totSeri / totT * 100) + '%' : '–', 'chart', 'color:var(--orange)'],
      ['Tie / Shoot Off', list.reduce((a, x) => a + x.tie, 0), 'flag']
    ].map((k) => `<div class="card kpi"><div class="lbl"><span style="text-transform:uppercase;letter-spacing:.04em;font-size:12px;font-weight:600">${k[0]}</span>${ic(k[2])}</div><div class="val num" style="${k[3] || ''}">${k[1]}</div></div>`).join('');
    $('#cards').innerHTML = list.filter((x) => x.arena === arena).map((x) => {
      const n = NOMOR(x.kode);
      const st = x.status === 'berjalan' ? `<span class="badge b-or" style="border:1px solid #F97316">${esc(x.nama_babak)}${x.seri_target ? ' · ' + Math.round(x.seri_masuk / x.seri_target * 100) + '%' : ''}</span>`
        : x.status === 'dikunci' ? `<span class="badge b-ok">${esc(x.nama_babak)} selesai</span>` : '<span class="badge">Belum dimulai</span>';
      return `<div class="ncard"><div class="row between"><span class="kode num">${esc(x.kode)}</span><span class="badge b-info">${esc(n.kategori || '')}</span></div>
        <div style="font-weight:600;margin:6px 0 4px">${esc(x.nama)}</div>
        <div class="row muted small">${ic('ruler')} ${esc(n.jarak || '')} · ${esc(n.target_face || '')}</div>
        <div class="row wrap" style="margin-top:10px">${st}${x.tie ? `<span class="badge b-tie">${x.tie} tie</span>` : ''}</div>
        ${x.top.length ? `<div style="margin-top:10px">${x.top.map((t) => `<div class="row small"><b class="num" style="width:18px">${t.peringkat}</b><span class="grow truncate">${esc(t.nama)} <span class="muted">· ${esc(t.kontingen)}</span></span><b class="num" style="font-size:18px">${t.total}</b></div>`).join('')}</div>` : ''}
        <div class="acts"><a href="#/live/${encodeURIComponent(x.kode)}">${ic('board')} Live Score</a>${FORMATS(x.kode).some((f) => f.penilaian === 'h2h') ? `<a href="#/bagan/${encodeURIComponent(x.kode)}">${ic('tree')} Bagan</a>` : ''}</div></div>`;
    }).join('') || '<div class="empty">Belum ada nomor lomba di arena ini.</div>';
  };
  $('#seg').onclick = (e) => {
    const bt = e.target.closest('button'); if (!bt) return;
    arena = bt.dataset.a; LS.set('arena', arena);
    $$('#seg button').forEach((x) => x.classList.toggle('on', x === bt));
    if (MEM.arena_all) render(MEM.arena_all.d);
  };
  const load = (force) => swr('arena_all', () => apiGet('live.arena', {}), render, { ttl: 10000, force });
  if (!MEM.arena_all && !LS.get('c_arena_all')) $('#cards').innerHTML = '<div class="skel" style="height:220px"></div>'.repeat(3);
  await load();
  poll(() => load(true), Number(APP.boot.pengaturan.INTERVAL_LIVE_DETIK || 15) * 1000);
});
function fmtTglSaja(s) { const d = new Date(s); return isNaN(d) ? s : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); }

// ============================================================
// LIVE SCORE per nomor
// ============================================================
PREFETCH['/live/'] = (h) => { const k = decodeURIComponent(h.split('/')[2] || ''); if (k && !MEM['live_' + k + '_']) apiGet('live', { kode: k }).then((d) => { MEM['live_' + k + '_'] = { t: Date.now(), d }; }).catch(() => { }); };

route('/live/:kode', (p, app) => renderLive(p.kode, '', app));
route('/live/:kode/:babak', (p, app) => renderLive(p.kode, p.babak, app));

async function renderLive(kode, babak, app) {
  const n = NOMOR(kode);
  pubShell(app, 'home', `<main class="pub-main">
    <div class="row between wrap" style="margin-bottom:14px"><div><a href="#/" class="muted small row" style="text-decoration:none">${ic('chevl')} Semua nomor</a>
      <div class="row" style="margin-top:6px"><span class="num" style="font-size:36px;color:var(--navy)">${esc(kode)}</span><div><b>${esc(n.nama)}</b><div class="muted small">${esc(n.jarak || '')} · ${esc(n.target_face || '')}</div></div></div></div>
      <div class="row wrap" id="tabs"></div></div>
    <div id="lv"><div class="skel" style="height:400px"></div></div></main>`);
  const key = 'live_' + kode + '_' + (babak || '');
  let prevRank = LS.get('rk_' + kode + babak, {});
  const render = (d) => {
    $('#tabs').innerHTML = d.babak_list.map((b) => `<a class="btn sm ${b.babak === d.babak ? 'navy' : 'sec'} ${b.status === 'belum' || b.status === 'draft' ? 'disabled' : ''}" href="#/live/${encodeURIComponent(kode)}/${b.babak}">${esc(b.nama)}</a>`).join('')
      + (d.babak_list.some((b) => ['E16', 'E8', 'E4', 'FIN'].includes(b.babak)) ? `<a class="btn sm ghost" href="#/bagan/${encodeURIComponent(kode)}">${ic('tree')} Bagan</a>` : '');
    if (d.status !== 'berjalan' && d.status !== 'dikunci') { $('#lv').innerHTML = `<div class="card empty">${ic('timer')}<p>${esc(d.nama_babak)} belum dimulai.</p></div>`; return; }
    if (d.jenis === 'h2h') { $('#lv').innerHTML = `<div class="card"><div class="card-h"><h3>${esc(d.nama_babak)}</h3>${badgeStatus(d.status)}</div><div class="grid g3">${d.matches.map(matchHtml).join('')}</div></div>`; return; }
    const lolos = d.jml_lolos;
    let html = `<div class="card pad0"><div class="row between" style="padding:14px 16px;border-bottom:1px solid var(--line)"><div><h3>${esc(d.nama_babak)}</h3>
      <div class="muted small">${d.jml_seri} seri × ${d.jml_panah} panah · diperbarui ${fmtJam(d.diperbarui)}</div></div><div class="row">${badgeStatus(d.status)}${d.seri_target ? `<span class="badge b-info">${Math.round(d.seri_masuk / d.seri_target * 100)}% seri</span>` : ''}</div></div>`;
    const rk = {};
    d.rows.forEach((r, i) => {
      if (lolos && i > 0 && d.rows[i - 1].peringkat !== '' && d.rows[i - 1].peringkat <= lolos && (r.peringkat === '' || r.peringkat > lolos)) html += `<div class="cutline"><span>Batas lolos ${lolos} besar</span></div>`;
      rk[r.id] = r.peringkat;
      const naik = prevRank[r.id] && r.peringkat !== '' ? prevRank[r.id] - r.peringkat : 0;
      html += `<div class="lead ${r.so ? 'tie' : ''} ${r.peringkat === '' ? 'out' : ''}">
        <div class="rk num ${r.peringkat === 1 ? 'r1' : r.peringkat === 2 ? 'r2' : r.peringkat === 3 ? 'r3' : ''}">${r.peringkat === '' ? '–' : r.peringkat}</div>
        <div class="grow"><div class="row"><b class="truncate">${esc(r.nama)}</b>${r.so ? '<span class="badge b-tie">SHOOT OFF</span>' : ''}${r.peringkat === '' ? `<span class="badge b-err">${esc(r.status)}</span>` : ''}
          ${naik > 0 ? `<span class="up">▲${naik}</span>` : naik < 0 ? `<span class="down">▼${-naik}</span>` : ''}</div>
          <div class="muted small truncate">${esc(r.kontingen)} · Bantalan ${r.no_stand}${r.posisi}</div>
          <div class="seri-mini" style="margin-top:4px">${(r.seri || []).map((s) => `<span>${s == null ? '·' : s}</span>`).join('')}</div></div>
        <span class="pos pos-${r.posisi}" style="width:auto;padding:0 8px;font-size:12px">${r.no_stand}${r.posisi}</span>
        <div class="tot num">${r.total === '' ? '' : r.total}</div></div>`;
    });
    html += d.rows.length ? '' : '<div class="empty">Belum ada skor masuk.</div>';
    $('#lv').innerHTML = html + '</div>';
    if (Object.keys(prevRank).length === 0 || d.status === 'dikunci') { prevRank = rk; LS.set('rk_' + kode + babak, rk); }
  };
  const load = (force) => swr(key, () => apiGet('live', babak ? { kode, babak } : { kode }), render, { ttl: 8000, force });
  await load();
  poll(() => load(true), Number(APP.boot.pengaturan.INTERVAL_LIVE_DETIK || 15) * 1000);
  // simpan peringkat sebelumnya tiap 2 menit agar indikator naik/turun bermakna
  APP.timers.push(setInterval(() => { const c = MEM[key]; if (c && c.d.rows) { const m = {}; c.d.rows.forEach((r) => m[r.id] = r.peringkat); prevRank = m; LS.set('rk_' + kode + babak, m); } }, 120000));
}

function matchHtml(m) {
  const side = (s) => {
    const win = m.pemenang === s;
    const nm = m['nama_' + s.toLowerCase()], kt = m['kontingen_' + s.toLowerCase()], sd = m['seed_' + s.toLowerCase()], sk = m['skor_' + s.toLowerCase()];
    const so = m['so_' + s.toLowerCase()] || [];
    return `<div class="side ${win ? 'win' : ''}"><span class="seed">${sd || ''}</span><div class="grow"><div class="truncate">${esc(nm)}</div><div class="muted small truncate">${esc(kt)}</div></div>
      ${so.length ? `<span class="badge b-tie">SO ${so.map((x) => esc(x.nilai)).join('/')}</span>` : ''}<span class="sk num">${m.status === 'bye' ? '' : sk}</span></div>`;
  };
  return `<div class="match">${side('A')}${side('B')}<div class="mf"><span>${m.status === 'bye' ? 'BYE' : 'Stand ' + (m.no_stand || '-')}</span>
    <span>${m.perlu_shoot_off ? '<b style="color:#854D0E">Perlu shoot off</b>' : m.pemenang ? 'Selesai' : m.lengkap ? '' : 'Berjalan'}</span></div></div>`;
}

// ============================================================
// BAGAN ADUAN
// ============================================================
route('/bagan', (p, app) => {
  const list = APP.boot.nomor.filter((n) => FORMATS(n.kode).some((f) => f.penilaian === 'h2h'));
  pubShell(app, 'bagan', `<main class="pub-main"><h2 style="margin-bottom:14px">Bagan Aduan</h2><div class="grid g3">${list.map((n) =>
    `<a class="ncard" style="text-decoration:none" href="#/bagan/${encodeURIComponent(n.kode)}"><span class="kode num">${esc(n.kode)}</span><div style="font-weight:600;margin-top:6px">${esc(n.nama)}</div></a>`).join('')}</div></main>`);
});
route('/bagan/:kode', async (p, app) => {
  const n = NOMOR(p.kode);
  pubShell(app, 'bagan', `<main class="pub-main"><a href="#/bagan" class="muted small row" style="text-decoration:none">${ic('chevl')} Semua bagan</a>
    <div class="row" style="margin:6px 0 16px"><span class="num" style="font-size:36px;color:var(--navy)">${esc(p.kode)}</span><b>${esc(n.nama)}</b></div>
    <div id="bg"><div class="skel" style="height:400px"></div></div></main>`);
  const render = (d) => { $('#bg').innerHTML = baganHtml(d); };
  const load = (force) => swr('bagan_' + p.kode, () => apiGet('bagan', { kode: p.kode }), render, { ttl: 10000, force });
  await load();
  poll(() => load(true), 15000);
});
function baganHtml(d) {
  const utama = d.babak.filter((b) => b.babak !== 'BRZ');
  const brz = d.babak.find((b) => b.babak === 'BRZ');
  if (!d.babak.some((b) => b.matches.length)) return `<div class="card empty">${ic('tree')}<p>Bagan belum tersedia. Muncul setelah babak aduan dipublikasikan.</p></div>`;
  return `<div class="bracket">${utama.map((b) => `<div class="bcol"><h4>${esc(b.nama)}</h4>${b.matches.length ? b.matches.map(matchHtml).join('') : '<div class="match"><div class="side muted">Menunggu</div><div class="side muted">Menunggu</div></div>'}</div>`).join('')}
    ${brz ? `<div class="bcol"><h4>${esc(brz.nama)}</h4>${brz.matches.map(matchHtml).join('') || '<div class="match"><div class="side muted">Menunggu</div></div>'}</div>` : ''}</div>`;
}

// ============================================================
// LAYAR BESAR (TV/proyektor, mode gelap, rotasi otomatis)
// ============================================================
route('/layar/:arena', async (p, app) => {
  app.innerHTML = `<div class="big" id="big"><div class="bh"><div class="row" style="gap:14px"><span class="logo" style="width:52px;height:52px">${ic('target')}</span><div><div class="bt" id="bt">FORMASPROV</div><div class="bsub" id="bs"></div></div></div>
    <div style="text-align:right"><div class="num" style="font-size:54px" id="jam"></div><div class="bsub">${esc((APP.boot.arena.find((a) => a.id_arena === p.arena) || {}).nama || p.arena)}</div></div></div><div id="bb"></div></div>`;
  const jam = () => { const e = $('#jam'); if (e) e.textContent = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); };
  jam(); APP.timers.push(setInterval(jam, 10000));
  let idx = 0;
  const putar = async () => {
    let list;
    try { list = await apiGet('live.arena', { arena: p.arena }); } catch (e) { return; }
    const aktif = list.filter((x) => x.status === 'berjalan' || x.status === 'dikunci');
    if (!aktif.length) { $('#bb').innerHTML = '<div class="bsub" style="text-align:center;margin-top:20vh;font-size:32px">Menunggu lomba dimulai…</div>'; return; }
    const x = aktif[idx % aktif.length]; idx++;
    const d = await apiGet('live', { kode: x.kode }).catch(() => null);
    if (!d) return;
    $('#bt').textContent = d.kode + ' · ' + d.nama_nomor;
    $('#bs').textContent = d.nama_babak + (d.seri_target ? ' · ' + Math.round(d.seri_masuk / d.seri_target * 100) + '% seri terinput' : '');
    if (d.jenis === 'h2h') {
      const bg = await apiGet('bagan', { kode: d.kode }).catch(() => null);
      $('#bb').innerHTML = bg ? baganHtml(bg) : '';
      return;
    }
    const rows = d.rows.filter((r) => r.peringkat !== '').slice(0, 16);
    $('#bb').innerHTML = `<div class="cols">${rows.map((r) => `<div class="brow ${r.so ? 'tie' : r.peringkat <= 3 ? 'g' + r.peringkat : ''}"><div class="r num">${r.peringkat}</div>
      <div style="min-width:0"><div class="nm truncate">${esc(r.nama)}</div><div class="kt truncate">${esc(r.kontingen)}${r.so ? ' · <b style="color:#FFD60A">SHOOT OFF</b>' : ''}</div></div>
      <div class="kt num" style="font-size:22px">${(r.seri || []).map((s) => s == null ? '·' : s).join(' ')}</div><div class="t num">${r.total}</div></div>`).join('')}</div>`;
  };
  await putar();
  APP.timers.push(setInterval(putar, Number(APP.boot.pengaturan.ROTASI_LAYAR_DETIK || 20) * 1000));
  try { document.documentElement.requestFullscreen && document.addEventListener('dblclick', () => document.documentElement.requestFullscreen(), { once: true }); } catch (e) { }
});

// ============================================================
// CHECK-IN MANDIRI (peserta pindai QR meja → pilih nama)
// ============================================================
route('/checkin', (p, app) => {
  const meja = qparam('meja') || LS.get('meja', '');
  if (qparam('meja')) LS.set('meja', qparam('meja'));
  pubShell(app, 'checkin', `<main class="pub-main" style="max-width:560px">
    <div class="card"><h2>Check-in Kehadiran</h2><p class="muted">Pindai QR di meja registrasi, lalu cari dan pilih nama Anda.</p>
    ${meja ? `<label class="f">Cari nama</label><input class="in" id="q" placeholder="Ketik minimal 3 huruf" autocomplete="off"><div id="hs" style="margin-top:12px"></div>`
    : `<div class="empty">${ic('qr')}<p>Buka halaman ini dengan memindai QR meja registrasi.</p></div>`}</div></main>`);
  if (!meja) return;
  let t;
  $('#q').oninput = (e) => {
    clearTimeout(t);
    const q = e.target.value.trim();
    if (q.length < 3) { $('#hs').innerHTML = ''; return; }
    t = setTimeout(async () => {
      try {
        const r = await api('hadir.cari', { q, meja });
        $('#hs').innerHTML = r.map((x) => `<div class="lead"><div class="grow"><b>${esc(x.nama)}</b><div class="muted small">${esc(x.kontingen)} · ${esc(x.kode_nomor)}</div></div><button class="btn sm ok" data-id="${esc(x.id_peserta)}">Hadir</button></div>`).join('') || '<p class="muted">Nama tidak ditemukan.</p>';
      } catch (err) { $('#hs').innerHTML = `<p style="color:var(--danger)">${esc(err.message)}</p>`; }
    }, 250);
  };
  $('#hs').onclick = async (e) => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    const r = await aksi(b, () => api('hadir.mandiri', { id_peserta: b.dataset.id, meja }));
    modal('Check-in', `<div class="empty" style="padding:10px">${ic('checkc')}<h3>${esc(r.nama)}</h3><p>${r.sudah ? 'Sudah tercatat hadir pukul ' + fmtJam(r.waktu) : 'Kehadiran tercatat. Selamat bertanding!'}</p></div>`, [{ label: 'Tutup', cls: 'ok' }]);
  };
});

// ============================================================
// LOGIN PETUGAS — ID + PIN 6 digit (keypad besar)
// ============================================================
route('/login', (p, app) => {
  if (APP.user) { location.hash = berandaPeran(APP.user.peran); return; }
  let pin = '';
  app.innerHTML = `<div class="login-wrap"><div class="login">
    <a href="#/" class="brand" style="color:var(--navy);margin-bottom:14px"><span class="logo">${ic('target')}</span>FORMASPROV</a>
    <h2>Login Petugas</h2><p class="muted" style="margin:4px 0 16px">Masukkan ID Petugas dan PIN 6 digit.</p>
    <label class="f">ID Petugas</label><input class="in" id="lid" autocomplete="username" autocapitalize="off" value="${esc(LS.get('lastId', ''))}" style="height:48px;font-size:17px">
    <div id="pwBox" hidden style="margin-top:12px"><label class="f">Sandi akses darurat</label><input class="in" id="lpw" type="password" autocomplete="current-password" style="height:48px;font-size:17px"><button class="btn block" id="pwOk" style="margin-top:12px">Masuk</button></div>
    <div class="pin-dots" id="dots">${'<i></i>'.repeat(6)}</div>
    <div class="pinpad" id="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => `<button data-k="${x}">${x}</button>`).join('')}<button data-k="del" style="font-size:16px">Hapus</button><button data-k="0">0</button><button data-k="ok" style="background:var(--orange);color:#fff;border-color:var(--orange);font-size:18px">Masuk</button></div>
    <p class="muted small" style="text-align:center;margin-top:14px">Lupa PIN? Hubungi Admin untuk reset.</p></div></div>`;
  const dots = () => $$('#dots i').forEach((d, i) => d.classList.toggle('on', i < pin.length));
  // Akun darurat memakai sandi huruf+angka, bukan PIN 6 digit
  const isDarurat = () => $('#lid').value.trim().toLowerCase() === 'darurat';
  const modeLogin = () => { const d = isDarurat(); $('#pwBox').hidden = !d; $('#dots').hidden = d; $('#pad').hidden = d; };
  const masuk = async (btn) => {
    const id = $('#lid').value.trim().toLowerCase();
    if (!id || (isDarurat() ? !pin : pin.length < 6)) { toast(isDarurat() ? 'Isi sandi akses darurat' : 'Lengkapi ID dan 6 digit PIN', 'err'); return; }
    try {
      const opt = { sesudah: [{ key: 'boot', action: 'boot' }, { key: 'dash', action: 'dashboard' }] };
      CS.hapusPetugas();
      const r = await aksi(btn, () => api('login', { id, pin }, opt));
      simpanSesi(r.token, r.user); LS.set('lastId', id);
      if (!opt.sesudahOk) muatBoot(true).catch(() => { });
      const ke = qparam('ke');
      location.hash = ke ? '#' + ke : berandaPeran(r.user.peran);
    } catch (e) { pin = ''; dots(); if ($('#lpw')) $('#lpw').value = ''; }
  };
  $('#lid').addEventListener('input', modeLogin); modeLogin();
  $('#pwOk').onclick = (e) => { pin = $('#lpw').value; masuk(e.target); };
  $('#lpw').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); pin = $('#lpw').value; masuk($('#pwOk')); } });
  $('#pad').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    vib(8);
    const k = b.dataset.k;
    if (k === 'del') pin = pin.slice(0, -1);
    else if (k === 'ok') return masuk(b);
    else if (pin.length < 6) pin += k;
    dots();
    if (pin.length === 6) masuk($('[data-k=ok]'));
  };
  document.addEventListener('keydown', function kd(e) {
    if (!$('#pad')) return document.removeEventListener('keydown', kd);
    if (isDarurat()) return;
    if (document.activeElement === $('#lid')) { if (e.key === 'Enter') { e.preventDefault(); $('#lid').blur(); } return; }
    if (/^\d$/.test(e.key) && pin.length < 6) { pin += e.key; dots(); if (pin.length === 6) masuk($('[data-k=ok]')); }
    else if (e.key === 'Backspace') { pin = pin.slice(0, -1); dots(); }
    else if (e.key === 'Enter') masuk($('[data-k=ok]'));
  });
});
