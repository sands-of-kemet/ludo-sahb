/* لودو صحاب - app logic */
const firebaseConfig = {
  apiKey: "AIzaSyCf0WqqBQwCnYREq_lz6inv3qZkq-9C7iE",
  authDomain: "ludo-sahb.firebaseapp.com",
  databaseURL: "https://ludo-sahb-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "ludo-sahb",
  storageBucket: "ludo-sahb.firebasestorage.app",
  messagingSenderId: "547957694564",
  appId: "1:547957694564:web:47d1895327f56a71b23f71"
};
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth(), db = firebase.database();

const OWNER_EMAIL = 'zayenmalik25@gmail.com';
const S = {
  uid: null, profile: null, mode: 'bot', room: null, game: null,
  mySeat: 0, dice: null, busy: false, chatRef: null, roomRef: null
};
window.__S = S;
const MODES = {
  '1v1': { seats: [0, 1], label: '1 ضد 1', teams: false },
  '3p': { seats: [0, 1, 2], label: '3 لاعبين', teams: false },
  '4p': { seats: [0, 1, 2, 3], label: '4 لاعبين', teams: false },
  '2v2': { seats: [0, 1, 2, 3], label: 'تيم 2 ضد 2', teams: true }
};
let CURMODE = '4p';
function paintModes() {
  document.querySelectorAll('.modebtn').forEach(b => b.classList.toggle('sel', b.dataset.mode === CURMODE));
}
document.querySelectorAll('.modebtn').forEach(b => {
  b.onclick = () => { CURMODE = b.dataset.mode; paintModes(); toast('الوضع: ' + MODES[CURMODE].label); };
});
paintModes();
const $ = id => document.getElementById(id);
const ASSET = {
  piece: { red: 'assets/piece_red.png', green: 'assets/piece_green.png', yellow: 'assets/piece_yellow.png', blue: 'assets/piece_blue.png' },
  av: { red: 'assets/av_red.jpg', green: 'assets/av_green.jpg', yellow: 'assets/av_yellow.jpg', blue: 'assets/av_blue.jpg' }
};
const img = {};
function loadImages() {
  return Promise.all([...Object.entries(ASSET.piece), ...Object.entries(ASSET.av)].map(([k, v]) => new Promise(r => {
    const im = new Image(); im.onload = () => { img[v] = im; r(); }; im.onerror = r; im.src = v;
  })));
}
function toast(m) { const t = $('toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(() => t.style.display = 'none', 2200); }
const NAVSTACK = [];
let NAV_GUARD = false;
function go(id) {
  const cur = document.querySelector('.screen.on');
  if (cur && cur.id !== id && cur.id !== 'login' && !NAV_GUARD) {
    NAVSTACK.push(cur.id);
    if (NAVSTACK.length > 40) NAVSTACK.shift();
    try { history.pushState({ s: id }, ''); } catch (e) {}
  }
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id));
}
function backStep() {
  const crop = $('cropModal');
  if (crop && crop.style.display === 'flex') { crop.style.display = 'none'; CROP.img = null; return true; }
  const cb = $('confirmBox');
  if (cb && !cb.classList.contains('hidden')) { cb.classList.add('hidden'); return true; }
  while (NAVSTACK.length && NAVSTACK[NAVSTACK.length - 1] === 'login') NAVSTACK.pop();
  const cur = document.querySelector('.screen.on');
  if (cur && cur.id === 'game' && (S.mode === 'bot' || S.room)) { askExit(); return true; }
  if (NAVSTACK.length) { const prev = NAVSTACK.pop(); NAV_GUARD = true; go(prev); NAV_GUARD = false; return true; }
  if (cur && cur.id !== 'home' && cur.id !== 'login') { NAV_GUARD = true; go('home'); NAV_GUARD = false; return true; }
  return false;
}
window.__back = () => (backStep() ? 'handled' : 'exit');
window.addEventListener('popstate', () => { if (!backStep()) { try { history.pushState({}, ''); } catch (e) {} } });

/* ---------- auth ---------- */
$('btnGoogle').onclick = () => {
  if (window.AndroidApp && window.AndroidApp.signInGoogle) { window.AndroidApp.signInGoogle(); return; }
  auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e => toast('تعذر الدخول بجوجل: ' + e.code));
};
window.__nativeGoogleToken = (idToken) => {
  const cred = firebase.auth.GoogleAuthProvider.credential(idToken);
  auth.signInWithCredential(cred).catch(e => toast('تعذر الدخول بجوجل: ' + e.code));
};
window.__nativeGoogleError = (code) => toast('تعذر الدخول بجوجل (' + code + ')');
function grabRefInput() { try { const v = ($('refInput') && $('refInput').value || '').trim(); if (v) localStorage.setItem('ludo_ref', v); } catch (e) {} }
$('btnGuest').onclick = () => { grabRefInput(); auth.signInAnonymously().catch(e => toast('تعذر الدخول: ' + e.code)); };
$('btnEmailLogin').onclick = () => { grabRefInput(); auth.signInWithEmailAndPassword($('email').value.trim(), $('pass').value).catch(e => toast('بيانات غلط: ' + e.code)); };
$('btnEmailSignup').onclick = () => { grabRefInput(); auth.createUserWithEmailAndPassword($('email').value.trim(), $('pass').value).catch(e => toast('تعذر إنشاء الحساب: ' + e.code)); };

auth.onAuthStateChanged(async u => {
  if (!u) { go('login'); return; }
  S.uid = u.uid;
  const ref = db.ref('users/' + u.uid);
  const snap = await ref.get();
  if (snap.exists()) S.profile = snap.val();
  else {
    S.profile = { name: (u.displayName || 'لاعب'), avatar: 'red', coins: 500, gems: 25, frame: 1, title: 'مبتدئ', wins: 0, games: 0, created: Date.now() };
    await ref.set(S.profile);
  }
  const isOwnerAcc = (u.email || '').toLowerCase() === OWNER_EMAIL;
  if (isOwnerAcc) {
    S.profile.owner = true;
    if (S.profile.frame !== 6) S.profile.frame = 6;
    if (S.profile.titleId !== 'owner') S.profile.titleId = 'owner';
    if (S.profile.theme !== 'owner') S.profile.theme = 'owner';
    if ((S.profile.coins || 0) < 100000000 || (S.profile.gems || 0) < 100000000) {
      S.profile.coins = 999999999; S.profile.gems = 999999999;
      ref.child('coins').set(999999999); ref.child('gems').set(999999999);
    }
    ref.child('theme').set('owner');
    ref.child('owner').set(true);
    ref.child('frame').set(6);
    ref.child('titleId').set('owner');
  }
  paintProfile();
  ensurePlayerId().then(() => { loadInvites(); applyRefCode(); });
  const pr = db.ref('presence/' + S.uid);
  pr.set({ name: S.profile.name, ts: Date.now() });
  pr.onDisconnect().remove();
  if (isOwnerAcc) $('btnAdmin').style.display = 'block';
  watchSocial();
  go('home');
});
function titleName() {
  const p = S.profile || {};
  if (p.owner && p.titleId === 'owner') return 'صاحب اللودو';
  const t = (typeof TITLES !== 'undefined') && TITLES.find(x => x.id === p.titleId);
  return t ? t.name : (p.title || 'مبتدئ');
}
function applyFrame(wrap, id) {
  if (!wrap) return;
  let f = wrap.querySelector('.frame');
  if (!id) { if (f) f.remove(); return; }
  if (!f) { f = document.createElement('img'); f.className = 'frame'; wrap.appendChild(f); }
  const src = 'assets/frame_' + id + '.png';
  if (f.getAttribute('src') !== src) f.src = src;
}
function themeOf() { return (S.profile && S.profile.theme) || 'palace'; }
const THEMES = [
  { id: 'palace', name: 'قصر', price: 0 },
  { id: 'desert', name: 'صحراء', price: 900 },
  { id: 'neon', name: 'نيون', price: 1200 },
  { id: 'wood', name: 'خشب', price: 1200 },
  { id: 'sunset', name: 'غروب', price: 1500 },
  { id: 'night', name: 'ليل', price: 40, cur: 'gems' },
  { id: 'forest', name: 'غابة', price: 55, cur: 'gems' },
  { id: 'owner', name: 'ملكي', price: 0, owner: true }
];
function ownsTheme(id) {
  if (id === 'palace') return true;
  if (id === 'owner') return !!(S.profile && S.profile.owner);
  return !!(S.profile && S.profile.themes && S.profile.themes[id]);
}
function applyTheme() {
  const t = themeOf();
  const url = 'assets/bg_' + t + '.jpg';
  document.querySelectorAll('.screen').forEach(sc => {
    if (sc.id === 'game') return;
    sc.style.backgroundImage = 'linear-gradient(180deg,rgba(16,8,32,.72),rgba(16,8,32,.94)),url(' + url + ')';
    sc.style.backgroundSize = 'cover';
    sc.style.backgroundPosition = 'center';
  });
}
function animateCoins(el, val) {
  if (!el) return;
  const to = Number(val) || 0;
  const from = Number(el.getAttribute('data-v') || to);
  el.setAttribute('data-v', String(to));
  if (from === to) { el.textContent = to; return; }
  const pill = el.closest('.pill');
  if (pill) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); }
  const t0 = performance.now(), dur = 620;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = Math.round(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function paintProfile() {
  const p = S.profile; if (!p) return;
  if (typeof paintIcons === 'function') paintIcons();
  $('myName').textContent = p.name; $('myTitle').textContent = titleName();
  animateCoins($('coins'), p.coins); $('gems').textContent = p.gems;
  const cv = $('coinVal'); if (cv) cv.textContent = p.coins;
  if (typeof renderStakes === 'function') renderStakes();
  if (typeof paintRockets === 'function') paintRockets();
if ($('swStones')) $('swStones').onclick = () => {
  const now = !stonesOn(); saveSet({ stones: now }); paintStones(); clickSfx();
  toast(now ? 'وضع الحجر اتفتح: القطع نايمة لحد السدسة' : 'وضع الحجر اتقفل');
};
paintStones();
  if (typeof paintStones === 'function') paintStones();
  if (typeof renderOwnerBox === 'function') renderOwnerBox();
  if (typeof applyNameStyle === 'function') applyNameStyle();
  if (typeof applyBoardFrame === 'function') applyBoardFrame();
  if (typeof renderCollect === 'function') renderCollect();
if ($('swRockets')) $('swRockets').onclick = () => {
  const now = !rocketsOn(); saveSet({ rockets: now }); paintRockets(); clickSfx();
  toast(now ? 'وضع الصواريخ اتفتح' : 'وضع الصواريخ اتقفل');
};
paintRockets();
  $('myAvatar').src = avatarSrc(p);
  $('pAvatar').src = avatarSrc(p);
  applyFrame($('pAvWrap'), p.frame || 1);
  applyFrame($('myAvWrap'), p.frame || 1);
  $('pName').textContent = p.name; $('pTitle').textContent = titleName();
  $('nameInput').value = p.name;
  if (p.frame > 1) { const f = document.createElement('img'); }
}
function saveProfile(patch) {
  setTimeout(() => { try { syncUserNode(); } catch (e) {} }, 0);
  S.profile = Object.assign({}, S.profile, patch);
  db.ref('users/' + S.uid).update(patch);
  paintProfile();
}


/* ---------- home pager ---------- */
let HP = 0;
function setHP(i) {
  HP = Math.max(0, Math.min(1, i));
  const t = $('hpTrack'); if (!t) return;
  t.style.transform = 'translateX(' + (-HP * 50) + '%)';
  const d = $('hpDots'); if (d) [...d.children].forEach((x, k) => x.classList.toggle('on', k === HP));
  const nx = $('hpNext'), pv = $('hpPrev');
  if (nx) nx.style.opacity = HP >= 1 ? '.35' : '1';
  if (pv) pv.style.opacity = HP <= 0 ? '.35' : '1';
}
function initPager() {
  const w = $('hpWrap'); if (!w) return;
  const nx = $('hpNext'), pv = $('hpPrev');
  if (nx) nx.onclick = () => { clickSfx(); setHP(HP + 1); };
  if (pv) pv.onclick = () => { clickSfx(); setHP(HP - 1); };
  const dots = $('hpDots');
  if (dots) [...dots.children].forEach((d, k) => { d.onclick = () => { clickSfx(); setHP(k); }; });
  let sx = 0, sy = 0, lock = 0, active = false;
  w.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; active = true; lock = 0; }, { passive: true });
  w.addEventListener('touchmove', e => {
    if (!active) return;
    const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (!lock) { if (Math.abs(dx) > 12 || Math.abs(dy) > 12) lock = Math.abs(dx) > Math.abs(dy) ? 1 : 2; }
    if (lock === 1) e.preventDefault();
  }, { passive: false });
  w.addEventListener('touchend', e => {
    if (!active) return; active = false;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (lock === 1 && Math.abs(dx) > 44) { clickSfx(); setHP(HP + (dx < 0 ? 1 : -1)); }
  });
  let mx0 = 0, my0 = 0, md = false;
  w.addEventListener('mousedown', e => { mx0 = e.clientX; my0 = e.clientY; md = true; });
  w.addEventListener('mouseup', e => {
    if (!md) return; md = false;
    const dx = e.clientX - mx0, dy = e.clientY - my0;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) setHP(HP + (dx < 0 ? 1 : -1));
  });
  setHP(0);
}
function renderFriendsBox() {
  const b = $('friendsBox'); if (!b) return;
  const n = (S.friends && Object.keys(S.friends).length) || 0;
  b.innerHTML = '<div class="ivhead"><div><div class="ivttl">أصحابك</div>'
    + '<div class="sub">' + (n ? n + ' صاحب عندك' : 'لسه مفيش أصحاب — ابعت كودك أو دوّر برقم صاحبك') + '</div></div>'
    + '<button class="btn sm gold" style="margin:0;padding:8px 14px" onclick="go(\'profile\')">افتح</button></div>';
}

/* ---------- board drawing ---------- */
const CV = $('board');
let CX = CV.getContext('2d');
const OFF = document.createElement('canvas'); OFF.width = CV.width; OFF.height = CV.height;
const OFFX = OFF.getContext('2d');
/* ---------- 3D renderer (three.js) with 2D fallback ---------- */
const USE3D = (typeof R3 !== 'undefined') && R3.init(CV);
if (USE3D) document.body.classList.add('has3d');
window.__use3d = () => USE3D;
/* fake perspective tilt: the board is drawn flat into OFF, then composited back in strips */
const TILT = { A: 0.80, B: 0.34 };
function tiltYraw(v) { return (v - 0.5) * TILT.A / (1 + TILT.B * (0.5 - v)); }
const TY0 = tiltYraw(0), TY1 = tiltYraw(1);
function tiltS(v) { return 1 / (1 + TILT.B * (0.5 - v)); }
const TSMAX = Math.max(tiltS(0), tiltS(1));
function invV(vn) {
  const Yraw = TY0 + vn * (TY1 - TY0);
  const w = Yraw * (1 + 0.5 * TILT.B) / (TILT.A + Yraw * TILT.B);
  return Math.min(1, Math.max(0, w + 0.5));
}
function warpPoint(x, y) {
  const u = x / N, v = y / N;
  const vn = (tiltYraw(v) - TY0) / (TY1 - TY0);
  const s = tiltS(v) / TSMAX;
  return [(0.5 + (u - 0.5) * s) * N, vn * N];
}
function unWarp(x, y) {
  const un = x / N, vn = y / N;
  const Yraw = TY0 + vn * (TY1 - TY0);
  const w = Yraw * (1 + 0.5 * TILT.B) / (TILT.A + Yraw * TILT.B);
  const v = Math.min(1, Math.max(0, w + 0.5));
  const s = tiltS(v) / TSMAX;
  return [(0.5 + (un - 0.5) / s) * N, v * N];
}
window.__warp = { warpPoint: warpPoint, unWarp: unWarp };
function compositeTilt() {
  const W = CV.width, H = CV.height, rows = 96;
  CX.clearRect(0, 0, W, H);
  try {
    CX.save(); CX.filter = 'blur(16px)';
    CX.fillStyle = 'rgba(0,0,0,.55)';
    CX.beginPath(); CX.ellipse(W * 0.5, H * 0.97, W * 0.40, H * 0.030, 0, 0, 7); CX.fill();
    CX.restore();
  } catch (e) {}
  for (let j = 0; j < rows; j++) {
    const vn0 = j / rows, vn1 = (j + 1) / rows;
    const v0 = invV(vn0), v1 = invV(vn1), vm = (v0 + v1) / 2;
    const s = tiltS(vm) / TSMAX;
    const dw = W * s, dx = (W - dw) / 2;
    const sy = v0 * H, sh = Math.max(1, (v1 - v0) * H);
    CX.drawImage(OFF, 0, sy, W, sh, dx, vn0 * H, dw, (vn1 - vn0) * H + 0.8);
  }
}
const DICE_BTN = document.getElementById('diceBtn'), PIPS = document.getElementById('pips');
const N = 15, C = CV.width / N;
const YARD_COL = { 0: [240, 68, 64], 1: [34, 190, 96], 2: [250, 186, 40], 3: [56, 132, 244] };
const SEAT_POS = { 0: 'tl', 1: 'tr', 2: 'br', 3: 'bl' };
const CORNERS = ['tl', 'tr', 'br', 'bl'];
/* the local player always sits at the bottom-left: rotate the whole board by q quarter turns */
function rotQ() { const L = (S.mySeat == null ? 0 : S.mySeat); return (3 - L + 4) % 4; }
function toDisplay(x, y) {
  const q = rotQ(); if (!q) return [x, y];
  const u = x - 7.5, v = y - 7.5; let ud, vd;
  if (q === 1) { ud = -v; vd = u; } else if (q === 2) { ud = -u; vd = -v; } else { ud = v; vd = -u; }
  return [ud + 7.5, vd + 7.5];
}
function toCanonical(x, y) {
  const q = rotQ(); if (!q) return [x, y];
  const u = x - 7.5, v = y - 7.5; let a, b;
  if (q === 1) { a = v; b = -u; } else if (q === 2) { a = -u; b = -v; } else { a = -v; b = u; }
  return [a + 7.5, b + 7.5];
}
function renderSeats(st) {
  const box = $('pCards'); if (!box) return;
  const seats = (st.seats && st.seats.length) ? st.seats : (((MODES[st.mode || CURMODE] || {}).seats) || [0, 1, 2, 3]);
  const pl = S.roomPlayers || {};
  box.innerHTML = seats.map(p => {
    const info = pl[p] || {};
    const nm = info.name || (p === S.mySeat ? 'أنت' : 'لاعب ' + (p + 1));
    const av = (p === S.mySeat && S.profile) ? avatarSrc(S.profile) : (ASSET.av[info.avatar] || ASSET.av[['red','green','yellow','blue'][p % 4]] || ASSET.av.red);
    const active = st.turn === p;
    const mate = !!(st.teams && p !== S.mySeat && (p % 2) === (S.mySeat % 2));
    const tcol = st.teams ? (p % 2 === 0 ? '#3ddc84' : '#ff6b6b') : '';
    const skin = (S.profile && S.profile.diceSkin) || 'ice';
    const fid = (p === S.mySeat) ? ((S.profile && S.profile.frame) || 1) : (info.frame || 1);
    const die = (active && st.dice && p !== S.mySeat) ? `<img class="pdie" src="assets/hd_${skin}_${st.dice}.png" alt="">` : '';
    return `<div class="pcard ${CORNERS[(p + rotQ()) % 4]} ${active ? 'on' : ''} ${mate ? 'mate' : ''}" data-seat="${p}" style="--c:rgb(${YARD_COL[p].join(',')})${st.teams ? ';--tc:' + tcol : ''}">
      <span class="avwrap pavwrap" data-fid="${fid}"><img class="pav avatar" src="${av}" alt=""></span><div class="pname">${nm}</div>${mate ? '<span class="ptag">شريكك</span>' : ''}${die}
      ${(p === S.mySeat && V.on) ? `<span class="pmic ${V.muted ? 'off' : ''}">${svgIco(V.muted ? ICON.micOff : ICON.mic)}</span>` : ''}
      <div class="pmeter"><i></i></div></div>`;
  }).join('');
  box.querySelectorAll('.pavwrap').forEach(w => { try { applyFrame(w, +w.dataset.fid); } catch (e) {} });
  paintBubbles();
  const mine = box.querySelector('.pcard[data-seat="' + S.mySeat + '"]');
  if (mine && DICE_BTN) { mine.appendChild(DICE_BTN); DICE_BTN.style.display = 'grid'; }
}
function vgrad(x, y, w, h, c0, c1) { const g = CX.createLinearGradient(x, y, x, y + h); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; }
function rocketGlyph(cx, cy, r) {
  CX.save();
  CX.beginPath(); CX.arc(cx, cy, r, 0, 7);
  const g = CX.createRadialGradient(cx - r * .3, cy - r * .35, r * .15, cx, cy, r);
  g.addColorStop(0, '#fff0b8'); g.addColorStop(.55, '#ffc247'); g.addColorStop(1, '#f08a1e');
  CX.fillStyle = g; CX.fill();
  CX.strokeStyle = 'rgba(120,58,8,.55)'; CX.lineWidth = 1.6; CX.stroke();
  CX.beginPath(); CX.arc(cx, cy, r + 1.6, 0, 7); CX.strokeStyle = 'rgba(255,90,60,.75)'; CX.lineWidth = 1.6; CX.stroke();
  CX.fillStyle = '#3a1d6b';
  CX.beginPath();
  CX.moveTo(cx, cy - r * .72);
  CX.bezierCurveTo(cx + r * .40, cy - r * .18, cx + r * .32, cy + r * .22, cx + r * .15, cy + r * .38);
  CX.lineTo(cx - r * .15, cy + r * .38);
  CX.bezierCurveTo(cx - r * .32, cy + r * .22, cx - r * .40, cy - r * .18, cx, cy - r * .72);
  CX.fill();
  CX.beginPath(); CX.moveTo(cx - r * .18, cy + r * .10); CX.lineTo(cx - r * .48, cy + r * .46); CX.lineTo(cx - r * .14, cy + r * .40); CX.closePath(); CX.fill();
  CX.beginPath(); CX.moveTo(cx + r * .18, cy + r * .10); CX.lineTo(cx + r * .48, cy + r * .46); CX.lineTo(cx + r * .14, cy + r * .40); CX.closePath(); CX.fill();
  CX.beginPath(); CX.arc(cx, cy - r * .16, r * .12, 0, 7); CX.fillStyle = '#9be8ff'; CX.fill();
  CX.beginPath(); CX.moveTo(cx - r * .13, cy + r * .42); CX.lineTo(cx, cy + r * .88); CX.lineTo(cx + r * .13, cy + r * .42); CX.closePath();
  CX.fillStyle = '#ff6a2b'; CX.fill();
  CX.restore();
}
const FXS = [];
function fxAtCell(seat, i, pos, col) {
  let gx, gy;
  if (pos === -1) { const y0 = YARD[seat][i]; gx = y0[0]; gy = y0[1]; }
  else { const c = cellOf(seat, i, pos); gx = c[0] + 0.5; gy = c[1] + 0.5; }
  if (USE3D) { try { R3.fx(gx, gy, col || '#ffd977'); } catch (e) {} return; }
  const [dx, dy] = toDisplay(gx, gy);
  const C2 = CV.width / 15;
  FXS.push({ x: dx * C2, y: dy * C2, t0: performance.now(), col: col || '#ffd977' });
  fxLoop();
}
function fxLoop() {
  if (FXS.running) return;
  FXS.running = true;
  const step = () => {
    if (!S.game || !FXS.length) { FXS.running = false; return; }
    drawBoard(S.game, S.game.theme);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function drawFx(C) {
  const now = performance.now();
  for (let k = FXS.length - 1; k >= 0; k--) {
    const f = FXS[k]; const t = (now - f.t0) / 560;
    if (t >= 1) { FXS.splice(k, 1); continue; }
    CX.save();
    CX.globalAlpha = Math.max(0, 1 - t);
    CX.strokeStyle = f.col; CX.lineWidth = Math.max(1.5, C * 0.14 * (1 - t));
    CX.beginPath(); CX.arc(f.x, f.y, C * (0.42 + t * 0.85), 0, 7); CX.stroke();
    CX.globalAlpha = Math.max(0, 0.5 * (1 - t));
    CX.beginPath(); CX.arc(f.x, f.y, C * (0.30 + t * 0.45), 0, 7); CX.stroke();
    CX.restore();
  }
}
function drawBoard(st, theme) {
  renderSeats(st);
  const MAIN_CX = CX; CX = OFFX;
  const T = theme || 'palace';
  const bgs = { palace: ['#fdf9ef', '#efe4cb'], desert: ['#f9eed4', '#dfc196'], neon: ['#1b1233', '#2a1b52'], wood: ['#f5e6cd', '#cfa876'] };
  const pk = PACKBG[packStyle()];
  const [bg, edge] = pk || bgs[T] || bgs.palace;
  const dark = T === 'neon';
  const W = CV.width;
  const q = USE3D ? 0 : rotQ();
  CX.save();
  if (q) { CX.translate(W / 2, W / 2); CX.rotate(q * Math.PI / 2); CX.translate(-W / 2, -W / 2); }
  CX.clearRect(0, 0, W, W);
  const BIN = 7;
  roundRect(BIN, BIN, W - BIN * 2, W - BIN * 2, 36); CX.clip();
  CX.fillStyle = vgrad(0, 0, W, W, bg, edge); CX.fillRect(0, 0, W, W);
  const vg = CX.createRadialGradient(W * .5, W * .42, W * .18, W * .5, W * .5, W * .8);
  vg.addColorStop(0, 'rgba(255,255,255,.10)'); vg.addColorStop(1, dark ? 'rgba(0,0,0,.5)' : 'rgba(96,66,26,.10)');
  CX.fillStyle = vg; CX.fillRect(0, 0, W, W);
  // yards
  for (let p = 0; p < 4; p++) {
    const [x0, y0] = [p === 0 || p === 3 ? 0 : 9, p < 2 ? 0 : 9];
    const X = x0 * C + 4, Y = y0 * C + 4, SZ = 6 * C - 8;
    const [r, g2, b] = YARD_COL[p];
    CX.save(); CX.shadowColor = 'rgba(40,24,6,.30)'; CX.shadowBlur = 16; CX.shadowOffsetY = 6;
    roundRect(X, Y, SZ, SZ, 20);
    CX.fillStyle = vgrad(X, Y, SZ, SZ, 'rgb(' + Math.min(255, r + 58) + ',' + Math.min(255, g2 + 58) + ',' + Math.min(255, b + 58) + ')', 'rgb(' + Math.round(r * .80) + ',' + Math.round(g2 * .80) + ',' + Math.round(b * .80) + ')');
    CX.fill(); CX.restore();
    CX.save(); roundRect(X, Y, SZ, SZ, 20); CX.clip();
    const gl = CX.createLinearGradient(X, Y, X + SZ * .75, Y + SZ * .65);
    gl.addColorStop(0, 'rgba(255,255,255,.45)'); gl.addColorStop(.5, 'rgba(255,255,255,.07)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    CX.fillStyle = gl; CX.fillRect(X, Y, SZ, SZ); CX.restore();
    CX.save(); CX.shadowColor = 'rgba(0,0,0,.22)'; CX.shadowBlur = 10; CX.shadowOffsetY = 2;
    roundRect(X + .5 * C, Y + .5 * C, 5 * C, 5 * C, 14); CX.fillStyle = 'rgba(255,255,255,.30)'; CX.fill(); CX.restore();
    CX.strokeStyle = 'rgba(255,255,255,.55)'; CX.lineWidth = 1.5; roundRect(X + .5 * C, Y + .5 * C, 5 * C, 5 * C, 14); CX.stroke();
    CX.strokeStyle = 'rgba(255,231,170,.6)'; CX.lineWidth = 2; roundRect(X + 1, Y + 1, SZ - 2, SZ - 2, 19); CX.stroke();
  }
  // center home triangles
  const cx0 = 7.5 * C, cy0 = 7.5 * C;
  const tri = [
    [[6 * C, 6 * C], [9 * C, 6 * C], [cx0, cy0]],
    [[9 * C, 6 * C], [9 * C, 9 * C], [cx0, cy0]],
    [[9 * C, 9 * C], [6 * C, 9 * C], [cx0, cy0]],
    [[6 * C, 9 * C], [6 * C, 6 * C], [cx0, cy0]]
  ];
  tri.forEach((pts, i) => {
    const [r, g2, b] = YARD_COL[i];
    const mx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3, my = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
    const tg = CX.createRadialGradient(mx, my, C * .2, mx, my, C * 2.4);
    tg.addColorStop(0, 'rgb(' + Math.min(255, r + 45) + ',' + Math.min(255, g2 + 45) + ',' + Math.min(255, b + 45) + ')');
    tg.addColorStop(1, 'rgb(' + Math.round(r * .78) + ',' + Math.round(g2 * .78) + ',' + Math.round(b * .78) + ')');
    CX.save(); CX.shadowColor = 'rgba(0,0,0,.25)'; CX.shadowBlur = 10;
    CX.beginPath(); CX.moveTo(pts[0][0], pts[0][1]); CX.lineTo(pts[1][0], pts[1][1]); CX.lineTo(pts[2][0], pts[2][1]); CX.closePath();
    CX.fillStyle = tg; CX.fill(); CX.restore();
    CX.beginPath(); CX.moveTo(pts[0][0], pts[0][1]); CX.lineTo(pts[1][0], pts[1][1]); CX.lineTo(pts[2][0], pts[2][1]); CX.closePath();
    CX.strokeStyle = 'rgba(255,255,255,.8)'; CX.lineWidth = 2; CX.stroke();
  });
  const cg = CX.createRadialGradient(cx0 - C * .2, cy0 - C * .2, C * .1, cx0, cy0, C * .58);
  cg.addColorStop(0, dark ? '#2a2140' : '#ffffff'); cg.addColorStop(1, dark ? '#0f0a1f' : '#f3e7cd');
  CX.beginPath(); CX.arc(cx0, cy0, C * .55, 0, 7); CX.fillStyle = cg; CX.fill();
  CX.strokeStyle = 'rgba(255,201,87,.95)'; CX.lineWidth = 3; CX.stroke();
  CX.beginPath(); CX.arc(cx0, cy0, C * .44, 0, 7); CX.strokeStyle = 'rgba(255,255,255,.55)'; CX.lineWidth = 1.2; CX.stroke();
  // path cells
  for (let i = 0; i < PATH.length; i++) {
    const [x, y] = PATH[i];
    const X = x * C + 2.5, Y = y * C + 2.5, SZ = C - 5, safe = SAFE.has(i);
    CX.save();
    CX.shadowColor = dark ? 'rgba(0,0,0,.55)' : 'rgba(70,48,16,.22)'; CX.shadowBlur = 5; CX.shadowOffsetY = 1.8;
    roundRect(X, Y, SZ, SZ, 7);
    CX.fillStyle = safe
      ? vgrad(X, Y, SZ, SZ, dark ? '#ffd98a' : '#fff0c4', dark ? '#e0a63a' : '#eec367')
      : vgrad(X, Y, SZ, SZ, dark ? 'rgba(255,255,255,.16)' : '#ffffff', dark ? 'rgba(255,255,255,.05)' : '#f8f2e6');
    CX.fill(); CX.restore();
    CX.strokeStyle = dark ? 'rgba(255,255,255,.10)' : 'rgba(120,92,44,.28)'; CX.lineWidth = 1.2;
    roundRect(X, Y, SZ, SZ, 7); CX.stroke();
    CX.beginPath(); CX.moveTo(X + 3, Y + 1.6); CX.lineTo(X + SZ - 3, Y + 1.6);
    CX.strokeStyle = 'rgba(255,255,255,.85)'; CX.lineWidth = 1.2; CX.stroke();
    if (safe) { starGlow(x * C + C / 2, y * C + C / 2, C * 0.23); }
  }
  // rocket cells
  if (st && st.rockets && st.rocketCells && st.rocketCells.length) {
    for (let ri = 0; ri < st.rocketCells.length; ri++) {
      const rc = PATH[st.rocketCells[ri]];
      if (rc) rocketGlyph(rc[0] * C + C / 2, rc[1] * C + C / 2, C * 0.36);
    }
  }
  // home columns
  for (let p = 0; p < 4; p++) {
    const [r, g2, b] = YARD_COL[p];
    for (const [x, y] of HOME_PATH[p]) {
      const X = x * C + 2.5, Y = y * C + 2.5, SZ = C - 5;
      CX.save(); CX.shadowColor = 'rgba(0,0,0,.22)'; CX.shadowBlur = 6; CX.shadowOffsetY = 2;
      roundRect(X, Y, SZ, SZ, 7);
      CX.fillStyle = vgrad(X, Y, SZ, SZ, 'rgb(' + Math.min(255, r + 50) + ',' + Math.min(255, g2 + 50) + ',' + Math.min(255, b + 50) + ')', 'rgb(' + Math.round(r * .82) + ',' + Math.round(g2 * .82) + ',' + Math.round(b * .82) + ')');
      CX.fill(); CX.restore();
      CX.beginPath(); CX.moveTo(X + 3, Y + 1.6); CX.lineTo(X + SZ - 3, Y + 1.6);
      CX.strokeStyle = 'rgba(255,255,255,.7)'; CX.lineWidth = 1.2; CX.stroke();
    }
  }
  const BFP = { wood: ['#8a5a2b', '#c98a4b'], emerald: ['#0f7a52', '#6cf0b0'], gold: ['#b8860b', '#ffe9a8'], royal: ['#3d1f7a', '#c9a6ff'], invite: ['#0e6b8a', '#8ff0ff'] };
  const bfid = (S.profile && S.profile.boardFrame) || 'none';
  if (BFP[bfid]) {
    CX.save();
    CX.lineWidth = 16; CX.strokeStyle = BFP[bfid][0]; roundRect(9, 9, W - 18, W - 18, 32); CX.stroke();
    CX.lineWidth = 7; CX.strokeStyle = BFP[bfid][1]; roundRect(18, 18, W - 36, W - 36, 26); CX.stroke();
    CX.restore();
  }
  CX.restore();
  // tokens are drawn upright after the board rotation, so gloss and shadow stay below them
  if (!USE3D) for (let p = 0; p < 4; p++) for (let i = 0; i < 4; i++) {
    const pos = st.tokens[p][i];
    let gx, gy;
    if (pos === -1) { const y0 = YARD[p][i]; gx = y0[0]; gy = y0[1]; }
    else { const c = cellOf(p, i, pos); gx = c[0] + 0.5; gy = c[1] + 0.5; }
    const [dx, dy] = toDisplay(gx, gy);
    const asleep = st.stones && pos === -1;
    glossyToken(dx * C, dy * C, asleep ? C * 0.38 : C * 0.42, asleep ? [150, 148, 160] : YARD_COL[p], asleep ? '' : packStyle());
    if (!asleep) {
      const ps = pieceStyle();
      if (ps) {
        const sp = animalSprite(ps);
        if (sp) CX.drawImage(sp, dx * C - C * 0.425, dy * C - C * 0.425, C * 0.85, C * 0.85);
        else animalFace(MASCOT[ps], dx * C, dy * C, C * 0.37);
      }
    }
  }
  try { if (!USE3D) drawFx(C); } catch (e) {}
  CX = MAIN_CX;
  if (USE3D) {
    CX.clearRect(0, 0, CV.width, CV.height);
    R3.setBoard(OFF);
    const ps = pieceStyle();
    R3.setStyle(ps || 'none', ps ? animalSprite(ps) : null, p => 'rgb(' + YARD_COL[p].join(',') + ')');
    R3.setSeat(rotQ());
    const list = [];
    for (let p = 0; p < 4; p++) for (let i = 0; i < 4; i++) {
      const pos = st.tokens[p][i]; let gx, gy;
      if (pos === -1) { const y0 = YARD[p][i]; gx = y0[0]; gy = y0[1]; }
      else { const c = cellOf(p, i, pos); gx = c[0] + 0.5; gy = c[1] + 0.5; }
      const asleep = !!(st.stones && pos === -1);
      list.push({ p: p, i: i, gx: gx, gy: gy, flat: asleep });
    }
    R3.sync(list);
    return;
  }
  compositeTilt();
}
function starGlow(cx, cy, r) {
  CX.save(); CX.shadowColor = 'rgba(255,190,70,.85)'; CX.shadowBlur = 8;
  star(cx, cy, r, '#ffd470'); CX.restore();
  star(cx, cy, r * .74, '#fff3c9');
}

const PACKBG = {
  ice: ['#eef7ff', '#bcd8ef'], wood: ['#f5e6cd', '#cfa876'], choc: ['#f3e3d3', '#b5855f'],
  tiger: ['#fbe9c2', '#d99a3f'], gold: ['#fdf3d4', '#d8b45c'], neon: ['#1b1233', '#2a1b52'],
  emerald: ['#e9f8ef', '#9fd3b2'], royal: ['#f4ecff', '#c2a9e6']
};
function packStyle() { return (S.profile && S.profile.diceSkin) || 'ice'; }
const MASCOT_AR = { ice: 'بطريق', wood: 'سنجاب', choc: 'دب', tiger: 'نمر', gold: 'أسد', neon: 'تعلب', emerald: 'ضفدع', royal: 'بومة' };
function pieceStyle() {
  const ps = S.profile && S.profile.pieceStyle;
  if (ps === 'classic') return null;
  if (ps && MASCOT[ps]) return ps;
  return packStyle();
}
const ANIMAL_IMG = {};
function animalSprite(styleId) {
  const kind = MASCOT[styleId]; if (!kind) return null;
  let im = ANIMAL_IMG[kind];
  if (!im) {
    im = new Image(); im.src = 'assets/animal_' + kind + '.png';
    im.onload = () => { try { if (S.game) drawBoard(S.game, S.game.theme); } catch (e) {} };
    ANIMAL_IMG[kind] = im;
  }
  return (im.complete && im.naturalWidth) ? im : null;
}
const MASCOT = { ice: 'penguin', wood: 'squirrel', choc: 'bear', tiger: 'tiger', gold: 'lion', neon: 'fox', emerald: 'frog', royal: 'owl' };
function animalFace(kind, cx, cy, r) {
  if (!kind) return;
  const C2 = CX;
  C2.save();
  C2.beginPath(); C2.ellipse(cx, cy + r * 0.02, r * 1.08, r * 1.04, 0, 0, 7); C2.fillStyle = 'rgba(28,14,8,.5)'; C2.fill();
  const eye = (x, y, rr) => {
    C2.beginPath(); C2.arc(cx + x, cy + y, rr, 0, 7); C2.fillStyle = '#fff'; C2.fill();
    C2.beginPath(); C2.arc(cx + x, cy + y, rr * 0.55, 0, 7); C2.fillStyle = '#1a1024'; C2.fill();
    C2.beginPath(); C2.arc(cx + x - rr * 0.18, cy + y - rr * 0.2, rr * 0.16, 0, 7); C2.fillStyle = 'rgba(255,255,255,.95)'; C2.fill();
  };
  const ears = (col, spread, rad, dy) => {
    C2.fillStyle = col;
    [-1, 1].forEach(s => {
      C2.beginPath(); C2.arc(cx + s * r * spread, cy - r * dy, rad, 0, 7); C2.fill();
    });
  };
  const muzzle = (col, w, h) => {
    C2.beginPath(); C2.ellipse(cx, cy + r * 0.30, r * w, r * h, 0, 0, 7); C2.fillStyle = col; C2.fill();
  };
  const nose = (col, sz) => {
    C2.beginPath(); C2.arc(cx, cy + r * 0.20, r * sz, 0, 7); C2.fillStyle = col; C2.fill();
  };
  if (kind === 'tiger') {
    C2.fillStyle = '#f39a3d'; C2.beginPath(); C2.arc(cx, cy, r * 0.94, 0, 7); C2.fill();
    ears('#e07f24', 0.60, r * 0.28, 0.82);
    muzzle('#fff3e2', 0.40, 0.26); nose('#e2506a', 0.09);
    C2.strokeStyle = '#2a1a10'; C2.lineWidth = r * 0.11; C2.lineCap = 'round';
    [-1, 1].forEach(s => {
      for (let k = 0; k < 2; k++) {
        C2.beginPath();
        C2.moveTo(cx + s * r * (0.62 + k * 0.06), cy - r * (0.34 - k * 0.30));
        C2.lineTo(cx + s * r * (0.92 + k * 0.02), cy - r * (0.44 - k * 0.30));
        C2.stroke();
      }
    });
    C2.strokeStyle = 'rgba(42,26,16,.85)'; C2.lineWidth = r * 0.08;
    C2.beginPath(); C2.moveTo(cx, cy - r * 0.62); C2.lineTo(cx, cy - r * 0.34); C2.stroke();
    eye(-0.34, -0.10, r * 0.15); eye(0.34, -0.10, r * 0.15);
  } else if (kind === 'lion') {
    C2.fillStyle = '#8a4f12';
    for (let k = 0; k < 8; k++) {
      const a = k * (Math.PI * 2 / 8) - Math.PI / 2;
      C2.beginPath(); C2.arc(cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68, r * 0.42, 0, 7); C2.fill();
    }
    C2.beginPath(); C2.arc(cx, cy, r * 0.80, 0, 7); C2.fillStyle = '#d99a2b'; C2.fill();
    C2.beginPath(); C2.arc(cx, cy - r * 0.02, r * 0.62, 0, 7); C2.fillStyle = '#ffd873'; C2.fill();
    C2.beginPath(); C2.ellipse(cx, cy + r * 0.30, r * 0.40, r * 0.28, 0, 0, 7); C2.fillStyle = '#fff3d6'; C2.fill();
    C2.beginPath(); C2.moveTo(cx - r * 0.13, cy + r * 0.20); C2.lineTo(cx, cy + r * 0.34); C2.lineTo(cx + r * 0.13, cy + r * 0.20); C2.closePath();
    C2.fillStyle = '#5a3210'; C2.fill();
    C2.strokeStyle = 'rgba(90,50,16,.8)'; C2.lineWidth = r * 0.06; C2.lineCap = 'round';
    [-1, 1].forEach(s2 => { C2.beginPath(); C2.moveTo(cx + s2 * r * 0.08, cy + r * 0.40); C2.lineTo(cx + s2 * r * 0.26, cy + r * 0.36); C2.stroke(); });
    eye(-0.26, -0.18, r * 0.14); eye(0.26, -0.18, r * 0.14);
  } else if (kind === 'bear') {
    C2.fillStyle = '#8a5a3b'; C2.beginPath(); C2.arc(cx, cy, r * 0.92, 0, 7); C2.fill();
    ears('#6f462c', 0.58, r * 0.30, 0.76);
    C2.fillStyle = '#c79a72'; [-1, 1].forEach(s => { C2.beginPath(); C2.arc(cx + s * r * 0.58, cy - r * 0.76, r * 0.14, 0, 7); C2.fill(); });
    muzzle('#d9b28c', 0.42, 0.28); nose('#3a2418', 0.11);
    eye(-0.30, -0.14, r * 0.13); eye(0.30, -0.14, r * 0.13);
  } else if (kind === 'squirrel') {
    C2.fillStyle = '#b85f22';
    C2.beginPath(); C2.ellipse(cx + r * 0.46, cy - r * 0.28, r * 0.50, r * 0.72, 0.35, 0, 7); C2.fill();
    C2.beginPath(); C2.ellipse(cx + r * 0.66, cy - r * 0.92, r * 0.34, r * 0.40, 0.5, 0, 7); C2.fill();
    C2.fillStyle = '#d98a4a';
    C2.beginPath(); C2.ellipse(cx + r * 0.52, cy - r * 0.34, r * 0.26, r * 0.46, 0.35, 0, 7); C2.fill();
    [-1, 1].forEach(s => {
      C2.beginPath();
      C2.moveTo(cx + s * r * 0.22, cy - r * 0.52);
      C2.lineTo(cx + s * r * 0.48, cy - r * 1.08);
      C2.lineTo(cx + s * r * 0.74, cy - r * 0.34);
      C2.closePath(); C2.fillStyle = '#c9702f'; C2.fill();
      C2.beginPath();
      C2.moveTo(cx + s * r * 0.42, cy - r * 0.86);
      C2.lineTo(cx + s * r * 0.48, cy - r * 1.08);
      C2.lineTo(cx + s * r * 0.56, cy - r * 0.78);
      C2.closePath(); C2.fillStyle = '#e08540'; C2.fill();
    });
    C2.beginPath(); C2.arc(cx, cy - r * 0.02, r * 0.76, 0, 7); C2.fillStyle = '#e08540'; C2.fill();
    muzzle('#ffe9d2', 0.36, 0.26); nose('#5a2a12', 0.09);
    C2.fillStyle = '#fff';
    C2.fillRect(cx - r * 0.11, cy + r * 0.36, r * 0.10, r * 0.20);
    C2.fillRect(cx + r * 0.01, cy + r * 0.36, r * 0.10, r * 0.20);
    eye(-0.30, -0.18, r * 0.15); eye(0.30, -0.18, r * 0.15);
  } else if (kind === 'penguin') {
    C2.fillStyle = '#22304a'; C2.beginPath(); C2.arc(cx, cy, r * 0.94, 0, 7); C2.fill();
    C2.beginPath(); C2.ellipse(cx, cy + r * 0.12, r * 0.58, r * 0.66, 0, 0, 7); C2.fillStyle = '#f4f8ff'; C2.fill();
    C2.beginPath(); C2.moveTo(cx, cy + r * 0.10); C2.lineTo(cx - r * 0.16, cy + r * 0.34); C2.lineTo(cx + r * 0.16, cy + r * 0.34); C2.closePath();
    C2.fillStyle = '#ffa726'; C2.fill();
    eye(-0.26, -0.22, r * 0.13); eye(0.26, -0.22, r * 0.13);
  } else if (kind === 'fox') {
    [-1, 1].forEach(s => {
      C2.beginPath();
      C2.moveTo(cx + s * r * 0.16, cy - r * 0.42);
      C2.lineTo(cx + s * r * 0.66, cy - r * 1.16);
      C2.lineTo(cx + s * r * 0.92, cy - r * 0.22);
      C2.closePath(); C2.fillStyle = '#e2701f'; C2.fill();
      C2.beginPath();
      C2.moveTo(cx + s * r * 0.46, cy - r * 0.66);
      C2.lineTo(cx + s * r * 0.66, cy - r * 1.16);
      C2.lineTo(cx + s * r * 0.80, cy - r * 0.50);
      C2.closePath(); C2.fillStyle = '#2a1a12'; C2.fill();
    });
    C2.beginPath(); C2.ellipse(cx, cy + r * 0.06, r * 0.88, r * 0.84, 0, 0, 7); C2.fillStyle = '#e2701f'; C2.fill();
    C2.beginPath();
    C2.moveTo(cx - r * 0.52, cy + r * 0.10);
    C2.lineTo(cx, cy + r * 0.86);
    C2.lineTo(cx + r * 0.52, cy + r * 0.10);
    C2.quadraticCurveTo(cx, cy + r * 0.42, cx - r * 0.52, cy + r * 0.10);
    C2.closePath(); C2.fillStyle = '#fff6ec'; C2.fill();
    C2.beginPath(); C2.arc(cx, cy + r * 0.42, r * 0.12, 0, 7); C2.fillStyle = '#2a1a12'; C2.fill();
    eye(-0.34, -0.18, r * 0.15); eye(0.34, -0.18, r * 0.15);
  } else if (kind === 'frog') {
    C2.fillStyle = '#3fae54'; C2.beginPath(); C2.arc(cx, cy + r * 0.06, r * 0.90, 0, 7); C2.fill();
    [-1, 1].forEach(s => {
      C2.beginPath(); C2.arc(cx + s * r * 0.40, cy - r * 0.56, r * 0.30, 0, 7); C2.fillStyle = '#4bc463'; C2.fill();
      C2.beginPath(); C2.arc(cx + s * r * 0.40, cy - r * 0.56, r * 0.21, 0, 7); C2.fillStyle = '#fff'; C2.fill();
      C2.beginPath(); C2.arc(cx + s * r * 0.40, cy - r * 0.54, r * 0.10, 0, 7); C2.fillStyle = '#12200f'; C2.fill();
    });
    C2.strokeStyle = 'rgba(18,40,16,.75)'; C2.lineWidth = r * 0.08; C2.lineCap = 'round';
    C2.beginPath(); C2.arc(cx, cy + r * 0.22, r * 0.34, 0.15 * Math.PI, 0.85 * Math.PI); C2.stroke();
  } else if (kind === 'owl') {
    C2.fillStyle = '#7a5433'; C2.beginPath(); C2.arc(cx, cy, r * 0.92, 0, 7); C2.fill();
    [-1, 1].forEach(s => {
      C2.beginPath();
      C2.moveTo(cx + s * r * 0.34, cy - r * 0.62);
      C2.lineTo(cx + s * r * 0.62, cy - r * 1.02);
      C2.lineTo(cx + s * r * 0.70, cy - r * 0.52);
      C2.closePath(); C2.fillStyle = '#5e3f26'; C2.fill();
      C2.beginPath(); C2.arc(cx + s * r * 0.32, cy - r * 0.10, r * 0.30, 0, 7); C2.fillStyle = '#f7e2b0'; C2.fill();
      C2.beginPath(); C2.arc(cx + s * r * 0.32, cy - r * 0.10, r * 0.17, 0, 7); C2.fillStyle = '#1a1024'; C2.fill();
      C2.beginPath(); C2.arc(cx + s * r * 0.32 - r * 0.05, cy - r * 0.15, r * 0.05, 0, 7); C2.fillStyle = '#fff'; C2.fill();
    });
    C2.beginPath(); C2.moveTo(cx, cy + r * 0.14); C2.lineTo(cx - r * 0.12, cy + r * 0.36); C2.lineTo(cx + r * 0.12, cy + r * 0.36); C2.closePath();
    C2.fillStyle = '#ffb64d'; C2.fill();
  }
  C2.restore();
}
function glossyToken(cx, cy, r, col, style) {
  const [cr, cg, cb] = col;
  const up = (v) => Math.min(255, v);
  CX.save();
  // contact shadow: wide ambient + tight core
  CX.beginPath(); CX.ellipse(cx, cy + r * 0.95, r * 1.06, r * 0.42, 0, 0, 7);
  CX.fillStyle = 'rgba(0,0,0,.15)'; CX.fill();
  CX.beginPath(); CX.ellipse(cx, cy + r * 0.80, r * 0.76, r * 0.25, 0, 0, 7);
  CX.fillStyle = 'rgba(0,0,0,.32)'; CX.fill();
  // gold base band
  CX.beginPath(); CX.ellipse(cx, cy + r * .72, r * .78, r * .30, 0, 0, 7);
  const gg = CX.createLinearGradient(cx - r, cy, cx + r, cy);
  gg.addColorStop(0, '#8f6710'); gg.addColorStop(.35, '#ffe9a8'); gg.addColorStop(.7, '#d9a72e'); gg.addColorStop(1, '#7d5a0c');
  CX.fillStyle = gg; CX.fill();
  // body
  const g = CX.createRadialGradient(cx - r * .38, cy - r * .48, r * .12, cx, cy + r * .12, r * 1.18);
  g.addColorStop(0, 'rgb(' + up(cr + 118) + ',' + up(cg + 118) + ',' + up(cb + 118) + ')');
  g.addColorStop(.30, 'rgb(' + up(cr + 55) + ',' + up(cg + 55) + ',' + up(cb + 55) + ')');
  g.addColorStop(.62, 'rgb(' + cr + ',' + cg + ',' + cb + ')');
  g.addColorStop(1, 'rgb(' + Math.round(cr * .48) + ',' + Math.round(cg * .48) + ',' + Math.round(cb * .48) + ')');
  CX.beginPath(); CX.arc(cx, cy, r, 0, 7); CX.fillStyle = g; CX.fill();
  // rim light: bright top-left, dark bottom-right
  const rg = CX.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rg.addColorStop(0, 'rgba(255,255,255,.95)');
  rg.addColorStop(.42, 'rgba(255,255,255,.30)');
  rg.addColorStop(.75, 'rgba(0,0,0,.18)');
  rg.addColorStop(1, 'rgba(0,0,0,.34)');
  CX.lineWidth = Math.max(1.6, r * .13); CX.strokeStyle = rg; CX.stroke();
  // inner shadow along the bottom for roundness
  CX.beginPath(); CX.arc(cx, cy, r * .82, 0.15 * Math.PI, 0.85 * Math.PI);
  CX.lineWidth = Math.max(1, r * .10); CX.strokeStyle = 'rgba(0,0,0,.14)'; CX.stroke();
  // specular highlights
  CX.beginPath(); CX.ellipse(cx - r * .33, cy - r * .44, r * .23, r * .13, -0.7, 0, 7);
  CX.fillStyle = 'rgba(255,255,255,.92)'; CX.fill();
  CX.beginPath(); CX.arc(cx - r * .04, cy - r * .56, r * .055, 0, 7);
  CX.fillStyle = 'rgba(255,255,255,.75)'; CX.fill();
  if (style && style !== 'ice') {
    CX.save();
    CX.beginPath(); CX.arc(cx, cy, r * .97, 0, 7); CX.clip();
    if (style === 'tiger') {
      CX.strokeStyle = 'rgba(30,18,6,.72)'; CX.lineWidth = r * .13; CX.lineCap = 'round';
      for (let k = -1; k <= 1; k++) { CX.beginPath(); CX.arc(cx + k * r * .42, cy - r * .1, r * .70, 0.15 * Math.PI, 0.85 * Math.PI); CX.stroke(); }
    } else if (style === 'choc') {
      const dots = [[-.35,-.3,.10],[.2,-.42,.08],[.42,.05,.09],[-.1,.28,.08],[-.45,.28,.07],[.05,-.02,.07]];
      const cs = ['#fff3e0', '#ffd166', '#ff8fa3', '#9be8ff'];
      dots.forEach((d, k) => { CX.beginPath(); CX.arc(cx + d[0] * r, cy + d[1] * r, d[2] * r, 0, 7); CX.fillStyle = cs[k % cs.length]; CX.fill(); });
    } else if (style === 'neon') {
      CX.strokeStyle = 'rgba(120,255,240,.85)'; CX.lineWidth = r * .1;
      CX.beginPath(); CX.arc(cx, cy, r * .62, 0, 7); CX.stroke();
      CX.strokeStyle = 'rgba(255,120,255,.7)'; CX.lineWidth = r * .06;
      CX.beginPath(); CX.arc(cx, cy, r * .38, 0, 7); CX.stroke();
    } else if (style === 'gold') {
      CX.strokeStyle = 'rgba(120,80,10,.35)'; CX.lineWidth = r * .08;
      for (let k = -1; k <= 1; k++) { CX.beginPath(); CX.arc(cx, cy + k * r * .38, r * .8, 1.15 * Math.PI, 1.85 * Math.PI); CX.stroke(); }
    } else if (style === 'emerald') {
      CX.fillStyle = 'rgba(255,255,255,.22)';
      for (let k = 0; k < 5; k++) {
        const a = k * 1.256; CX.beginPath();
        CX.moveTo(cx, cy); CX.lineTo(cx + Math.cos(a) * r * .9, cy + Math.sin(a) * r * .9);
        CX.lineTo(cx + Math.cos(a + .5) * r * .9, cy + Math.sin(a + .5) * r * .9); CX.closePath(); CX.fill();
      }
    } else if (style === 'royal') {
      CX.strokeStyle = 'rgba(255,214,120,.9)'; CX.lineWidth = r * .09;
      CX.beginPath(); CX.arc(cx, cy, r * .66, 0, 7); CX.stroke();
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3;
        CX.beginPath(); CX.arc(cx + Math.cos(a) * r * .66, cy + Math.sin(a) * r * .66, r * .09, 0, 7);
        CX.fillStyle = '#ffe9a8'; CX.fill();
      }
    } else if (style === 'wood') {
      CX.strokeStyle = 'rgba(90,55,20,.32)'; CX.lineWidth = r * .06;
      for (let k = -2; k <= 2; k++) { CX.beginPath(); CX.arc(cx, cy + k * r * .30, r * .85, 1.2 * Math.PI, 1.8 * Math.PI); CX.stroke(); }
    }
    CX.restore();
  }
  CX.restore();
}

function roundRect(x, y, w, h, r) { CX.beginPath(); CX.moveTo(x + r, y); CX.arcTo(x + w, y, x + w, y + h, r); CX.arcTo(x + w, y + h, x, y + h, r); CX.arcTo(x, y + h, x, y, r); CX.arcTo(x, y, x + w, y, r); CX.closePath(); }
function star(cx, cy, r, col) { CX.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? r * .45 : r; CX.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } CX.closePath(); CX.fillStyle = col; CX.fill(); }
const ROLL_AUDIO = new Audio('assets/dice_roll.wav');
ROLL_AUDIO.preload = 'auto';
const SKIN_AUDIO = {};
function skinAudio() {
  const skin = (S.profile && S.profile.diceSkin) || 'ice';
  if (!SKIN_AUDIO[skin]) { const a = new Audio('assets/dice_roll_' + skin + '.wav'); a.preload = 'auto'; SKIN_AUDIO[skin] = a; }
  return SKIN_AUDIO[skin];
}
function rollFx() {
  dieAnimate = true;
  if (DICE_BTN) { DICE_BTN.classList.remove('land'); void DICE_BTN.offsetWidth; DICE_BTN.classList.add('land'); setTimeout(() => DICE_BTN.classList.remove('land'), 460); }
  if (!gameSfxOn()) { if (DICE_BTN) { DICE_BTN.classList.remove('rolling'); void DICE_BTN.offsetWidth; DICE_BTN.classList.add('rolling'); setTimeout(() => DICE_BTN.classList.remove('rolling'), 640); } return; }
  try { const A = skinAudio(); A.currentTime = 0; const pr = A.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
  if (DICE_BTN) { DICE_BTN.classList.remove('rolling'); void DICE_BTN.offsetWidth; DICE_BTN.classList.add('rolling'); setTimeout(() => DICE_BTN.classList.remove('rolling'), 640); }
}
window.__rollFx = rollFx; window.__rollAudio = ROLL_AUDIO;
const CUBE = document.getElementById('cube');
const FACE_IMG = {};
let dieSX = 0, dieSY = 0, dieAnimate = false;
const DIE_LAND = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };
function dieFace(v) {
  const skin = (S.profile && S.profile.diceSkin) || 'ice';
  if (!CUBE) return;
  for (let i = 1; i <= 6; i++) {
    const f = CUBE.querySelector('.f' + i);
    if (!f) continue;
    if (!FACE_IMG[skin + i]) FACE_IMG[skin + i] = 'url(assets/hd_' + skin + '_' + i + '.png)';
    f.style.backgroundImage = FACE_IMG[skin + i];
  }
  const base = DIE_LAND[v] || [0, 0];
  if (dieAnimate) { dieSX += 720; dieSY += 1080; }
  CUBE.style.transition = dieAnimate ? '' : 'none';
  CUBE.style.transform = 'rotateX(' + (dieSX + base[0]) + 'deg) rotateY(' + (dieSY + base[1]) + 'deg)';
  if (!dieAnimate) { void CUBE.offsetWidth; CUBE.style.transition = ''; }
  dieAnimate = false;
}


function myTurnSeat() { return (S.mode === 'online' && typeof S.mySeat === 'number') ? S.mySeat : 0; }
function isMyTurn() { return !!S.game && S.game.turn === myTurnSeat(); }
function syncTurnPrompt() {
  if (!S.game) return;
  if (S.game.winner != null) {
    const won = (S.game.teams ? (S.game.winner % 2) === (myTurnSeat() % 2) : S.game.winner === myTurnSeat());
    promptText(won ? 'اللعبة خلصت — تيمك كسب' : 'اللعبة خلصت — ' + (S.game.teams ? 'التيم التاني كسب' : 'خسرت'));
    return;
  }
  const mine = S.game.turn === myTurnSeat();
  promptText(mine ? 'دورك — اضغط الزهر' : 'دور اللاعب ' + (S.game.turn + 1));
}
function promptText(t){
  const h=$('hint'); if(h) h.textContent=t;
  const p=$('turnPrompt');
  if(p){ p.textContent=t; p.classList.toggle('mine', /دورك|اضغط الزهر|اختار قطعة/.test(t)); }
  if(typeof DICE_BTN!=='undefined' && DICE_BTN) DICE_BTN.classList.toggle('ready', /اضغط الزهر/.test(t));
}

function drawPips(v) {
  if (USE3D) { try { R3.roll(v); } catch (e) {} }
  const btn = DICE_BTN, pips = PIPS;
  if (btn) btn.style.backgroundImage = '';
  if (pips) pips.style.display = 'none';
  dieFace(v);
  const dn = document.getElementById('diceNum'); if (dn) { if (v) { dn.textContent = v; dn.classList.add('on'); } else dn.classList.remove('on'); }
}
window.__die = { face: dieFace };

/* ---------- game flow (bot + online) ---------- */
$('playBtn').onclick = () => startBot();
$('btnFriend').onclick = () => createRoom();
$('btnJoin').onclick = () => joinRoom($('joinCode').value.trim().toUpperCase());
$('btnExit').onclick = () => { clickSfx(); if (S.mode === 'bot' || S.room) askExit(); else go('home'); };
$('btnStart').onclick = () => startOnline();
$('btnLeave').onclick = () => { if (S.roomRef) S.roomRef.remove(); go('home'); };
/* ---------- voice chat: WebRTC, signalling on RTDB, free STUN only ---------- */
const V = { pc: null, stream: null, on: false, peer: null, refs: [] };
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
window.__voice = V;

function micBtn() {
  const b = $('btnMic');
  const muted = !!(V.on && V.muted);
  if (typeof paintMicIcon === 'function') paintMicIcon();
  b.classList.toggle('live', V.on && !muted);
  b.classList.toggle('muted', muted);
  b.setAttribute('aria-pressed', String(!V.on || muted));
  b.setAttribute('aria-label', !V.on ? 'تشغيل المايك' : (muted ? 'إلغاء الكتم' : 'كتم المايك'));
}
$('btnMic').onclick = async () => {
  if (!S.room || S.mode !== 'online') return toast('المايك في الغرف الأونلاين بس');
  if (V.on) {
    V.muted = !V.muted;
    if (V.stream) V.stream.getAudioTracks().forEach(t => { t.enabled = !V.muted; });
    micBtn();
    toast(V.muted ? 'المايك مكتوم — محدش سامعك' : 'المايك رجع شغال');
    return;
  }
  try {
    V.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    return toast('مش قادر أوصل للمايك: ' + (e.name || e));
  }
  V.on = true; V.muted = false; micBtn();
  await startVoice();
};

async function startVoice() {
  const snap = await S.roomRef.child('players').get();
  const players = snap.val() || {};
  const peerUid = Object.keys(players).filter(u => u !== S.uid)[0];
  if (!peerUid) { toast('مستني لاعب تاني يخش عشان الصوت'); V.on = false; micBtn(); V.stream.getTracks().forEach(t => t.stop()); V.stream = null; return; }
  V.peer = peerUid;
  const myNode = S.roomRef.child('voice/' + S.uid);
  const peerNode = S.roomRef.child('voice/' + peerUid);
  await myNode.remove();
  const pc = new RTCPeerConnection(ICE);
  V.pc = pc;
  V.stream.getTracks().forEach(t => pc.addTrack(t, V.stream));
  pc.ontrack = ev => {
    V.remoteStream = ev.streams[0]; vmAttach(ev.streams[0], 'remote');
    let a = document.getElementById('remoteAudio');
    if (!a) { a = document.createElement('audio'); a.id = 'remoteAudio'; a.autoplay = true; document.body.appendChild(a); }
    a.srcObject = ev.streams[0]; a.play().catch(() => {});
  };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') toast('الاتصال الصوتي وقع — جرّب تقفل المايك وتفتحه'); };
  pc.onicecandidate = ev => { if (ev.candidate) myNode.child('cands').push(ev.candidate.toJSON()).catch(() => {}); };
  const candRef = peerNode.child('cands').on('child_added', s => {
    const c = s.val(); if (c) pc.addIceCandidate(c).catch(() => {});
  });
  V.refs.push(() => peerNode.child('cands').off('child_added', candRef));
  const caller = S.uid < peerUid;
  if (caller) {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    myNode.child('offer').set({ type: offer.type, sdp: offer.sdp });
    const h = peerNode.child('answer').on('value', async s => {
      const a = s.val();
      if (a && a.sdp && pc.signalingState === 'have-local-offer') await pc.setRemoteDescription(a).catch(() => {});
    });
    V.refs.push(() => peerNode.child('answer').off('value', h));
  } else {
    const h = peerNode.child('offer').on('value', async s => {
      const o = s.val();
      if (!o || !o.sdp || pc.currentRemoteDescription) return;
      await pc.setRemoteDescription(o).catch(() => {});
      const ans = await pc.createAnswer();
      await pc.setLocalDescription(ans);
      myNode.child('answer').set({ type: ans.type, sdp: ans.sdp });
    });
    V.refs.push(() => peerNode.child('offer').off('value', h));
  }
  toast('المايك شغال — لو الخصم مش سامعك جرّب تقفله وتفتحه');
}

function micOff(msg) {
  V.refs.forEach(f => { try { f(); } catch (e) {} }); V.refs = [];
  if (V.pc) { try { V.pc.close(); } catch (e) {} V.pc = null; }
  if (V.stream) { V.stream.getTracks().forEach(t => t.stop()); V.stream = null; }
  if (S.room && S.uid) S.roomRef.child('voice/' + S.uid).remove().catch(() => {});
  V.on = false; V.muted = false; V.peer = null; micBtn();
  if (msg) toast(msg);
}
window.__micToggle = () => $('btnMic').click();
window.__micOff = micOff;
$('btnStore').onclick = () => { renderStore(); go('store'); };
$('btnProfile').onclick = () => { renderFriends(); go('profile'); };
$('btnQuests').onclick = () => toast('المهام اليومية: العب 3 ماتشات = 150 عملة');
$('btnSaveName').onclick = () => { const n = $('nameInput').value.trim(); if (n) { saveProfile({ name: n }); toast('اتحفظ'); } };

function startBot() {
  S.awarded = false; S.mode = 'bot';
  const tb = document.querySelector('.turnbox'); if (tb) tb.style.display = ''; S.mySeat = 0; S.game = newState(4); S.game.theme = themeOf(); S.dice = null;
  S.game.seats = (MODES[CURMODE] || {}).seats || [0, 1, 2, 3]; S.game.mode = CURMODE;
  setTimeout(() => { if (S.game && S.game.turn === 0 && S.game.winner == null) turnCue(); }, 500);
  S.game.teams = !!((MODES[CURMODE] || {}).teams); rocketCellsFor(S.game);
  drawBoard(S.game, S.game.theme); drawPips(6); go('game');
  $('turnName').textContent = 'أنت'; $('turnLabel').textContent = 'دورك';
  try { R3.glow([]); R3.marks([]); } catch (e) {}
  promptText('دورك — اضغط الزهر');
}
$('diceBtn').onclick = () => { if (!isMyTurn() || S.busy) return; if (S.mode === 'bot') botRoll(); else onlineRoll(); };

function botRoll() {
  const g = S.game; if (S.busy || g.turn !== 0 || g.winner != null) return;
  S.busy = true;
  rollFx();
  let n = 0; const spin = setInterval(() => { drawPips(1 + (n++ % 6)); }, 70);
  setTimeout(() => {
    clearInterval(spin);
    const roll = rollDice(); g.dice = roll; drawPips(roll); landSfx();
    if (roll === 6) bumpDaily('dSixes', 1);
    const moves = legalMoves(g, 0, roll);
    if (!moves.length) {
      const allHome = g.tokens[0].every(t => t === -1);
      toast(allHome ? 'محتاج ٦ عشان تنزّل قطعة من البيت' : 'مفيش حركة بـ ' + roll);
      promptText('مفيش حركة بـ ' + roll + ' — الدور للي بعده');
      S.busy = false; setTimeout(botTurn, 1100); return;
    }
    if (moves.length === 1) { doMove(0, moves[0], roll); }
    else { S.busy = false; promptText('اختار قطعة (' + roll + ')'); highlightMoves(0, moves, roll); CV.onclick = ev => pickToken(ev, moves, roll); }
  }, 500);
}
function pickToken(ev, moves, roll) {
  let x, y;
  if (USE3D) {
    const gp = R3.pick(ev.clientX, ev.clientY); if (!gp) return;
    x = gp[0]; y = gp[1];
  } else {
    const r = CV.getBoundingClientRect();
    const dx0 = (ev.clientX - r.left) / r.width * N, dy0 = (ev.clientY - r.top) / r.height * N;
    const [wpx, wpy] = unWarp(dx0, dy0);
    const [cx2, cy2] = toCanonical(wpx, wpy); x = cx2; y = cy2;
  }
  const g = S.game; let best = null, bd = 1.6;
  for (const i of moves) {
    const pos = g.tokens[0][i];
    let px, py;
    if (pos === -1) { const [gx, gy] = YARD[0][i]; px = gx; py = gy; } else { const c = cellOf(0, i, pos); px = c[0] + .5; py = c[1] + .5; }
    const d = Math.hypot(px - x, py - y);
    if (d < bd) { bd = d; best = i; }
  }
  if (best === null) return;
  CV.onclick = null;
  try { R3.glow([]); R3.marks([]); } catch (e) {}
  doMove(0, best, roll);
}
function doMove(p, i, roll) {
  const prev = S.game;
  const y0 = yardCount(prev);
  const fromPos = (prev.tokens && prev.tokens[p]) ? prev.tokens[p][i] : -1;
  const next = applyMove(prev, p, i, roll);
  const toPos = (next.tokens && next.tokens[p]) ? next.tokens[p][i] : -1;
  const steps = (fromPos >= 0 && toPos > fromPos) ? Math.min(toPos - fromPos, 6) : 0;
  const finish = () => {
    S.game = next;
    drawBoard(S.game, S.game.theme); drawPips(null);
    if (S.game.lastCapture) bumpDaily('dCaps', 1);
    if (yardCount(S.game) > y0) { captureSfx(); fxAtCell(p, i, toPos, '#ff7b7b'); } else moveSfx();
    fxAtCell(p, i, toPos, '#ffd977');
    if (S.game.lastRocket) {
      const ev = S.game.lastRocket;
      if (ev.kind === 'fly') toast('صاروخ! قطعتك طارت لقدام');
      else toast('صاروخ! ضربت قطعة الخصم ورجّعتها');
    }
    if (S.game.winner != null) { endGame(S.game.winner); return; }
    promptText(S.game.turn === myTurnSeat() ? 'دورك — اضغط الزهر' : 'دور اللاعب ' + (S.game.turn + 1));
    S.busy = false;
    if (S.game.turn !== 0) setTimeout(botTurn, 800); else turnCue();
  };
  if (!steps) { finish(); return; }
  let view;
  try { view = JSON.parse(JSON.stringify(prev)); } catch (e) { finish(); return; }
  let k = 0;
  const tick = () => {
    k++;
    view.tokens[p][i] = fromPos + k;
    drawBoard(view, view.theme);
    sfxPlay('piece_move', 0.32);
    if (k < steps) setTimeout(tick, 85);
    else setTimeout(finish, 95);
  };
  setTimeout(tick, 45);
}
function botTurn() {
  const g = S.game; if (!g || g.winner != null || S.mode !== 'bot') return;
  if (g.turn === myTurnSeat()) { drawPips(null); promptText('دورك — اضغط الزهر'); return; }
  S.busy = true;
  const roll = rollDice(); g.dice = roll; drawPips(roll); landSfx();
  const moves = legalMoves(g, g.turn, roll);
  setTimeout(() => {
    if (!moves.length) { g.dice = null; g.turn = (g.turn + 1) % 4; drawPips(null); S.busy = false; return setTimeout(botTurn, 520); }
    const pick = moves[Math.floor(Math.random() * moves.length)];
    doMove(g.turn, pick, roll);
  }, 650);
}
/* ---------- invite quest ---------- */
const INVITE_STEPS = [
  { n: 3, gems: 20, frame: 9, label: 'إطار "الداعي" + 20 جوهرة' },
  { n: 5, gems: 35, label: '35 جوهرة' },
  { n: 7, gems: 50, board: 'invite', label: 'إطار لوحة "دعوات" + 50 جوهرة' },
  { n: 10, gems: 100, label: '100 جوهرة' }
];
const INV = { count: 0, claimed: {} };
async function loadInvites() {
  if (!S.uid) return;
  try {
    const v = (await db.ref('friendreq/' + S.uid).get()).val() || {};
    INV.count = Object.keys(v).filter(k => v[k] && v[k].kind === 'ref').length;
  } catch (e) { INV.count = INV.count || 0; }
  INV.claimed = (S.profile && S.profile.invClaimed) || {};
  renderInviteCard();
}
function renderInviteCard() {
  const box = $('inviteCard'); if (!box || !S.profile) return;
  const code = S.profile.playerId || '...';
  const n = INV.count || 0, pct = Math.min(100, Math.round(n / 10 * 100));
  const steps = INVITE_STEPS.map(st => {
    const done = !!INV.claimed[st.n], ready = n >= st.n && !done;
    const cls = done ? 'ivdone' : ready ? 'ivready' : 'ivlock';
    const act = ready ? ' onclick="claimInvite(' + st.n + ')"' : '';
    return '<div class="ivstep ' + cls + '"' + act + '><b>' + st.n + '</b><span>' + st.label + '</span><i>' + (done ? 'اتاخد ✓' : ready ? 'استلم' : 'مقفول') + '</i></div>';
  }).join('');
  box.innerHTML = '<div class="ivhead"><div><div class="ivttl">ادعي 10 أصحاب</div>'
    + '<div class="sub">كودك: <b class="ivcode">' + code + '</b> <button class="btn sm ghost" style="margin:0 6px;padding:2px 8px" onclick="copyInviteCode()">انسخ</button></div></div>'
    + '<div class="ivnum">' + n + '/10</div></div>'
    + '<div class="cbar"><i style="width:' + pct + '%"></i></div>'
    + '<div class="ivsteps">' + steps + '</div>';
}
function copyInviteCode() {
  const c = (S.profile && S.profile.playerId) || '';
  try { navigator.clipboard.writeText(c); toast('كودك اتنسخ: ' + c); } catch (e) { toast('كودك: ' + c); }
}
function claimInvite(n) {
  const st = INVITE_STEPS.find(x => x.n === n); if (!st) return;
  if ((INV.count || 0) < n) return toast('لسه محتاج ' + (n - INV.count) + ' دعوة');
  if (INV.claimed[n]) return toast('خدت المكافأة دي قبل كده');
  const patch = { gems: (S.profile.gems || 0) + st.gems, invClaimed: Object.assign({}, INV.claimed, { [n]: true }) };
  if (st.frame) patch.frames = Object.assign({}, S.profile.frames || {}, { [st.frame]: true });
  if (st.board) patch.boardFrames = Object.assign({}, S.profile.boardFrames || {}, { [st.board]: true });
  saveProfile(patch);
  INV.claimed = patch.invClaimed;
  rewardPopup(st.gems, 'مكافأة الدعوات', false, 'gems');
  renderInviteCard();
  if (typeof renderStore === 'function') { try { renderStore(); } catch (e) {} }
}
async function applyRefCode() {
  let code = '';
  try { code = (localStorage.getItem('ludo_ref') || '').trim(); } catch (e) {}
  if (!code || !S.uid) return;
  if (S.profile && S.profile.invitedBy) { try { localStorage.removeItem('ludo_ref'); } catch (e) {} return; }
  try {
    const sn = await db.ref('presence').get();
    const all = (sn && sn.val()) || {};
    let inviter = null;
    Object.keys(all).forEach(u => { if (all[u] && String(all[u].id) === code) inviter = u; });
    if (!inviter || inviter === S.uid) { toast('كود الدعوة مش صحيح'); return; }
    await db.ref('friendreq/' + inviter + '/' + S.uid).set({ kind: 'ref', name: S.profile.name || 'لاعب', avatar: S.profile.avatar || 'green', id: S.profile.playerId || '', ts: Date.now() });
    saveProfile({ invitedBy: code });
    toast('اتسجلت دعوتك — أهلاً بيك');
    try { localStorage.removeItem('ludo_ref'); } catch (e) {}
  } catch (e) { toast('مش قادر أسجل الكود دلوقتي'); }
}
window.claimInvite = claimInvite; window.copyInviteCode = copyInviteCode;

function rewardPopup(amount, label, gem, cur) {
  try {
    const el = document.createElement('div');
    el.className = 'rpop';
    el.innerHTML = '<div class="rpopIn">'
      + '<div class="rpopAmt">+' + amount + ' <span class="rpopCur">' + (cur === 'gems' ? 'جوهرة' : 'عملة') + '</span></div>'
      + (gem && cur !== 'gems' ? '<div class="rpopGem">+1 جوهرة</div>' : '')
      + '<div class="rpopLbl">' + (label || '') + '</div></div>';
    document.body.appendChild(el);
    for (let k = 0; k < 8; k++) {
      const c = document.createElement('i');
      c.className = 'rpopCoin';
      c.style.setProperty('--dx', (Math.random() * 220 - 110).toFixed(0) + 'px');
      c.style.setProperty('--dy', (-90 - Math.random() * 120).toFixed(0) + 'px');
      c.style.animationDelay = (0.05 * k) + 's';
      el.appendChild(c);
    }
    setTimeout(() => el.remove(), 2100);
  } catch (e) {}
}
function endGame(w) {
  drawPips(null);
  winSfx();
  const g = S.game || {};
  const me = (S.mySeat || 0);
  const won = g.teams ? (w % 2) === (me % 2) : w === me;
  const st = (typeof STAKE === 'number') ? STAKE : 500;
  let gem = false;
  bumpDaily('dGames', 1); if (won) bumpDaily('dWins', 1);
  if (won) { const gw = gemForWin(); gem = !!(gw && gw.gems); saveProfile(Object.assign({ wins: (S.profile.wins || 0) + 1, coins: (S.profile.coins || 0) + st, games: (S.profile.games || 0) + 1 }, gw)); rewardPopup(st, g.teams ? 'تيمك كسب' : 'كسبت الماتش', gem); }
  else { saveProfile({ games: (S.profile.games || 0) + 1, coins: Math.max(0, (S.profile.coins || 0) - st) }); toast('خسرت المرة دي -' + st + ' عملة'); }
  endScreen(won, st, gem);
}
function levelOf(p) { const e = (p && p.exp) || 0; return { lvl: 1 + Math.floor(e / 100), cur: e % 100, need: 100 }; }
function endScreen(won, st, gem) {
  try {
    const gain = won ? 40 : 15;
    saveProfile({ exp: ((S.profile && S.profile.exp) || 0) + gain });
    const lv = levelOf(S.profile);
    const old = document.getElementById('endBox'); if (old) old.remove();
    const el = document.createElement('div'); el.className = 'endbox'; el.id = 'endBox';
    el.innerHTML = '<div class="endcard">'
      + '<div class="endt ' + (won ? 'win' : 'lose') + '">' + (won ? 'كسبت!' : 'خسرت') + '</div>'
      + '<div class="endr">' + (won ? '+' : '-') + st + ' عملة</div>'
      + (gem ? '<div class="endg">+1 جوهرة</div>' : '')
      + '<div class="endrank"><div class="endrt">المستوى ' + lv.lvl + '</div><div class="endbar"><i style="width:' + lv.cur + '%"></i></div><div class="endrx">+' + gain + ' خبرة · ' + lv.cur + '/' + lv.need + '</div></div>'
      + '<div class="endbtns"><button class="btn gold" id="endAgain">العب تاني</button><button class="btn ghost" id="endHome">الرئيسية</button></div>'
      + '</div>';
    document.body.appendChild(el);
    document.getElementById('endAgain').onclick = () => { el.remove(); startBot(); };
    document.getElementById('endHome').onclick = () => { el.remove(); go('home'); };
  } catch (e) {}
}
function endOnline(won, st, gem, teams) {
  try {
    const old = document.getElementById('endBox'); if (old) old.remove();
    const el = document.createElement('div'); el.className = 'endbox'; el.id = 'endBox';
    const title = won ? (teams ? 'تيمك كسب!' : 'كسبت!') : (teams ? 'التيم التاني كسب' : 'خسرت');
    el.innerHTML = '<div class="endcard">'
      + '<div class="endt ' + (won ? 'win' : 'lose') + '">' + title + '</div>'
      + '<div class="endr">' + (won ? '+' : '-') + st + ' عملة</div>'
      + (gem ? '<div class="endg">+1 جوهرة</div>' : '')
      + '<div class="endbtns"><button class="btn gold" id="endHome">الرئيسية</button></div>'
      + '</div>';
    document.body.appendChild(el);
    document.getElementById('endHome').onclick = () => { el.remove(); try { S.roomRef.off(); } catch (e) {} S.room = null; S.roomRef = null; go('home'); };
  } catch (e) {}
}

/* ---------- online rooms ---------- */
function randCode() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from({ length: 5 }, () => a[Math.floor(Math.random() * a.length)]).join(''); }
function lobbyHTML(ps, mode) {
  const list = Object.values(ps || {}).sort((a, b) => (a.seat || 0) - (b.seat || 0));
  const teams = mode === '2v2';
  return list.map(p => {
    const st = p.seat || 0;
    const tag = teams ? `<span class="ptag2" style="--tc:${st % 2 === 0 ? '#3ddc84' : '#ff6b6b'}">${st % 2 === 0 ? 'التيم الأخضر' : 'التيم الأحمر'}</span>` : '';
    return `<div class="row" style="padding:6px 0"><img class="avatar" style="width:34px;height:34px" src="${ASSET.av[p.avatar] || ASSET.av.red}"><b>${p.name}</b>${tag}</div>`;
  }).join('') + (teams && list.length < 4 ? `<div class="muted" style="font-size:12px;padding-top:4px">محتاج 4 لاعبين: انت + شريكك + خصمين</div>` : '');
}
async function createRoom() {
  const code = randCode();
  S.room = code; S.mode = 'online'; S.mySeat = 0;
  S.roomRef = db.ref('rooms/' + code);
  await S.roomRef.set({ meta: { host: S.uid, created: Date.now(), open: true, mode: CURMODE }, players: { [S.uid]: { name: S.profile.name, avatar: S.profile.avatar, seat: 0 } } });
  $('roomCode').textContent = code; $('lobbyPlayers').innerHTML = '';
  S.roomRef.on('value', snap => {
    const v = snap.val(); if (!v) return;
    const ps = v.players || {};
    $('lobbyPlayers').innerHTML = lobbyHTML(ps, (v.meta && v.meta.mode) || CURMODE);
    if (v.state && !S.game) { S.game = v.state; S.game.theme = S.game.theme || 'palace'; enterOnlineGame(); }
    if (v.state) { S.game = v.state; drawBoard(S.game, S.game.theme); }
  });
  go('lobby');
}
async function joinRoom(code) {
  if (!code) return toast('اكتب الكود');
  const ref = db.ref('rooms/' + code);
  const snap = await ref.get();
  if (!snap.exists()) return toast('الغرفة مش موجودة');
  const v = snap.val(); const ps = v.players || {};
  if (Object.keys(ps).length >= 4) return toast('الغرفة مليانة');
  S.room = code; S.mode = 'online'; S.roomRef = ref;
  const rmode = (v.meta && v.meta.mode) || '4p';
  const taken = Object.values(ps).map(p => (p && p.seat != null) ? p.seat : -1);
  const order = (rmode === '2v2') ? [2, 1, 3] : [1, 2, 3];
  let seat = order.find(x => taken.indexOf(x) < 0);
  if (seat == null) seat = Object.keys(ps).length;
  S.mySeat = seat;
  await ref.child('players/' + S.uid).set({ name: S.profile.name, avatar: S.profile.avatar, seat });
  $('roomCode').textContent = code;
  ref.on('value', s2 => {
    const v2 = s2.val(); if (!v2) return;
    const ps2 = v2.players || {};
    $('lobbyPlayers').innerHTML = lobbyHTML(ps2, (v2.meta && v2.meta.mode) || '4p');
    if (v2.state) { S.game = v2.state; S.game.theme = S.game.theme || 'palace'; if (!$('game').classList.contains('on')) enterOnlineGame(); drawBoard(S.game, S.game.theme); }
  });
  go('lobby');
}

/* ---------- profile photo: pick -> crop/zoom -> 256x256 JPEG in RTDB ---------- */
function avatarSrc(p) { p = p || {}; return p.photo || ASSET.av[p.avatar] || ASSET.av.red; }
const CROP = { img: null, base: 1, scale: 1, x: 0, y: 0, vp: 280 };
function applyCrop() {
  const im = CROP.img, el = $('cropImg'); if (!im || !el) return;
  const w = im.width * CROP.base * CROP.scale, h = im.height * CROP.base * CROP.scale;
  const maxX = Math.max(0, (w - CROP.vp) / 2), maxY = Math.max(0, (h - CROP.vp) / 2);
  CROP.x = Math.max(-maxX, Math.min(maxX, CROP.x));
  CROP.y = Math.max(-maxY, Math.min(maxY, CROP.y));
  el.style.width = w + 'px'; el.style.height = h + 'px';
  el.style.left = (CROP.vp / 2 - w / 2 + CROP.x) + 'px';
  el.style.top = (CROP.vp / 2 - h / 2 + CROP.y) + 'px';
}
function openCropper(file) {
  const url = URL.createObjectURL(file);
  const im = new Image();
  im.onload = () => {
    CROP.img = im; CROP.base = Math.max(CROP.vp / im.width, CROP.vp / im.height);
    CROP.scale = 1; CROP.x = 0; CROP.y = 0;
    $('cropImg').src = url; $('cropZoom').value = 1;
    applyCrop(); $('cropModal').style.display = 'flex';
  };
  im.onerror = () => toast('الصورة مش مقروءة');
  im.src = url;
}
function exportCrop() {
  const im = CROP.img, sc = CROP.base * CROP.scale, out = 256;
  const c = document.createElement('canvas'); c.width = c.height = out;
  const g = c.getContext('2d');
  const sx = im.width / 2 - (CROP.vp / 2 + CROP.x) / sc;
  const sy = im.height / 2 - (CROP.vp / 2 + CROP.y) / sc;
  const sw = CROP.vp / sc;
  g.drawImage(im, sx, sy, sw, sw, 0, 0, out, out);
  return c.toDataURL('image/jpeg', 0.82);
}
$('btnPhoto').onclick = () => $('photoFile').click();
$('photoFile').onchange = e => { const f = e.target.files && e.target.files[0]; if (f) openCropper(f); e.target.value = ''; };
$('cropZoom').oninput = e => { CROP.scale = parseFloat(e.target.value) || 1; applyCrop(); };
$('cropCancel').onclick = () => { $('cropModal').style.display = 'none'; CROP.img = null; };
$('cropSave').onclick = async () => {
  if (!CROP.img) return;
  const data = exportCrop();
  if (data.length > 120000) return toast('الصورة كبيرة — جرّب صورة تانية');
  $('cropModal').style.display = 'none';
  try {
    await db.ref('users/' + S.uid + '/photo').set(data);
    S.profile.photo = data; paintProfile(); renderFriends();
    toast('صورتك اتغيرت');
  } catch (err) { toast('مش قادر أحفظ الصورة: ' + (err.code || err.message)); }
  CROP.img = null;
};
(function cropDrag() {
  const v = $('cropView'); if (!v) return;
  let drag = null;
  v.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; v.setPointerCapture(e.pointerId); });
  v.addEventListener('pointermove', e => {
    if (!drag) return;
    CROP.x += e.clientX - drag.x; CROP.y += e.clientY - drag.y;
    drag = { x: e.clientX, y: e.clientY }; applyCrop();
  });
  v.addEventListener('pointerup', () => { drag = null; });
  v.addEventListener('pointercancel', () => { drag = null; });
})();
/* ---------- friends + invites ---------- */
async function addFriend() {
  if (!S.room) return toast('محتاج تكون في ماتش الأول');
  const ps = (await S.roomRef.child('players').get()).val() || {};
  const opp = Object.keys(ps).find(u => u !== S.uid);
  if (!opp) return toast('مفيش خصم في الغرفة');
  const p = ps[opp] || {};
  await db.ref('friends/' + S.uid + '/' + opp).set({ name: p.name || 'لاعب', avatar: p.avatar || 'green', ts: Date.now() });
  await db.ref('friendreq/' + opp + '/' + S.uid).set({ name: S.profile.name, avatar: S.profile.avatar, ts: Date.now() });
  $('btnAddFriend').style.display = 'none';
  toast('اتبعت طلب صداقة');
}
$('btnAddFriend').onclick = () => addFriend();

async function renderFriends() {
  const box = $('friendList'); if (!box) return;
  const raw = (await db.ref('friends/' + S.uid).get()).val() || {};
  const v = {}; Object.keys(raw).forEach(k => { if (!raw[k] || raw[k].state !== 'out') v[k] = raw[k]; });
  const ids = Object.keys(v);
  if (!ids.length) { box.innerHTML = '<div class="sub">لسه مفيش أصحاب — بعد أي ماتش دوس "أضفه صديق"</div>'; return; }
  box.innerHTML = ids.map(u => `<div class="row" style="padding:6px 0"><img class="avatar" style="width:34px;height:34px" src="${avatarOf(v[u])}"><b class="grow" style="text-align:right">${v[u].name || 'لاعب'}${v[u].id ? '<div class="sub">ID: ' + v[u].id + '</div>' : ''}</b><button class="btn sm" style="margin:0" onclick="inviteFriend('${u}')">دعوة لماتش</button></div>`).join('');
}
async function inviteFriend(uid) {
  const code = randCode();
  const ref = db.ref('rooms/' + code);
  await ref.set({ meta: { host: S.uid, created: Date.now(), open: true },
    players: { [S.uid]: { name: S.profile.name, avatar: S.profile.avatar, seat: 0 } } });
  await db.ref('invites/' + uid + '/' + S.uid).set({ room: code, name: S.profile.name, ts: Date.now() });
  S.room = code; S.mode = 'online'; S.mySeat = 0; S.roomRef = ref;
  $('roomCode').textContent = code;
  ref.on('value', snap => {
    const v = snap.val(); if (!v) return;
    if (v.state) { S.game = v.state; S.game.theme = S.game.theme || 'palace'; if (!$('game').classList.contains('on')) enterOnlineGame(); }
  });
  go('lobby'); toast('بعتنا الدعوة لصاحبك');
}
/* ---------- player IDs, friend search, friend requests ---------- */
function newPlayerId() { return String(Math.floor(100000 + Math.random() * 900000)); }
function publishPresence() {
  if (!S.uid || !S.profile) return;
  const id = S.profile.playerId || '';
  db.ref('presence/' + S.uid).update({ name: S.profile.name || 'لاعب', avatar: S.profile.avatar || 'green', id: id, frame: S.profile.frame || 1, ts: Date.now() }).catch(() => {});
  if (id) db.ref('rooms/_ids/' + id).set({ uid: S.uid, name: S.profile.name || 'لاعب', avatar: S.profile.avatar || 'green', ts: Date.now() }).catch(() => {});
}
function syncUserNode() { publishPresence(); }
async function ensurePlayerId() {
  const p = S.profile || {};
  if (!S.uid) return null;
  if (p.playerId) { publishPresence(); paintIdCard(); return p.playerId; }
  let id = p.owner ? '99' : null;
  if (!id) {
    const sn = await db.ref('presence').get().catch(() => null);
    const taken = {};
    const all = (sn && sn.val()) || {};
    Object.keys(all).forEach(u => { if (all[u] && all[u].id) taken[String(all[u].id)] = 1; });
    for (let i = 0; i < 40; i++) { const c = newPlayerId(); if (!taken[c]) { id = c; break; } }
    if (!id) id = newPlayerId();
  }
  saveProfile({ playerId: id });
  publishPresence();
  paintIdCard();
  return id;
}
function paintIdCard() {
  const el = $('myId'); if (!el) return;
  const p = S.profile || {};
  el.textContent = p.playerId || '...';
  el.className = 'pid' + (p.owner ? ' own' : '');
  const note = $('idNote');
  if (note) note.textContent = p.owner ? 'ID صاحب اللعبة — محجوز ليك لوحدك' : 'ابعت الرقم ده لأصحابك عشان يلاقوك';
}
if ($('btnCopyId')) $('btnCopyId').onclick = () => {
  const v = (S.profile && S.profile.playerId) || '';
  if (!v) return;
  try { navigator.clipboard.writeText(v); toast('اتنسخ: ' + v); } catch (e) { toast('الـ ID: ' + v); }
};
function avatarOf(u) { return (u && u.photo) ? u.photo : (ASSET.av[(u && u.avatar) || 'red'] || ASSET.av.red); }
async function findPlayer() {
  const box = $('findResult'); if (!box) return;
  const raw = (($('findId') || {}).value || '').trim();
  if (!raw) return toast('اكتب الـ ID الأول');
  box.innerHTML = '<div class="sub">بندوّر...</div>';
  let uid = null, u = {};
  const idx = await db.ref('rooms/_ids/' + raw).get().catch(() => null);
  const iv = idx && idx.val();
  if (iv && iv.uid) { uid = iv.uid; u = iv; }
  if (!uid) {
    const sn = await db.ref('presence').get().catch(() => null);
    const all = (sn && sn.val()) || {};
    Object.keys(all).forEach(k => { if (all[k] && String(all[k].id) === raw) { uid = k; u = all[k]; } });
  }
  if (!uid) { box.innerHTML = '<div class="sub">مفيش لاعب بالـ ID ده — اتأكد من الرقم</div>'; return; }
  if (uid === S.uid) { box.innerHTML = '<div class="sub">ده الـ ID بتاعك انت 🙂</div>'; return; }
  const fr = ((await db.ref('friends/' + S.uid + '/' + uid).get().catch(() => null)) || {}).val();
  S.found = { uid: uid, id: raw, name: u.name || 'لاعب', avatar: u.avatar || 'green', photo: '' };
  const state = fr ? (fr.state === 'out' ? 'الطلب اتبعت — مستني الموافقة' : 'صاحبك بالفعل') : '';
  box.innerHTML = '<div class="row" style="padding:8px 0;gap:10px">'
    + '<img class="avatar" style="width:46px;height:46px" src="' + avatarOf(S.found) + '">'
    + '<div class="grow" style="text-align:right"><b>' + S.found.name + '</b><div class="sub">ID: ' + raw + '</div></div>'
    + (state ? '<span class="sub">' + state + '</span>' : '<button class="btn sm" style="margin:0" id="btnSendReq">إضافة صاحب</button>')
    + '</div>';
  const b = $('btnSendReq');
  if (b) b.onclick = () => sendFriendReq();
}
async function sendFriendReq() {
  const f = S.found; if (!f) return;
  await db.ref('friends/' + S.uid + '/' + f.uid).set({ name: f.name, avatar: f.avatar, id: f.id, state: 'out', ts: Date.now() }).catch(() => {});
  await db.ref('friendreq/' + f.uid + '/' + S.uid).set({ name: S.profile.name, avatar: S.profile.avatar, id: S.profile.playerId || '', state: 'req', ts: Date.now() }).catch(() => {});
  toast('اتبعت طلب صداقة لـ ' + f.name);
  findPlayer();
}
if ($('btnFind')) $('btnFind').onclick = () => findPlayer();

function watchSocial() {
  const promoteFriend = async (key, v, ref) => {
    await db.ref('friends/' + S.uid + '/' + key).set({ name: v.name || 'لاعب', avatar: v.avatar || 'green', id: v.id || '', state: 'friend', ts: Date.now() }).catch(() => {});
    await ref.remove().catch(() => {});
    toast('صاحبك قبل طلبك');
    renderFriends();
  };
  db.ref('friendreq/' + S.uid).on('child_added', snap => {
    const u = snap.key, v = snap.val() || {};
    if (v.kind === 'ref') { loadInvites(); return; }
    if (v.state === 'accepted') { promoteFriend(u, v, snap.ref); return; }
    const el = document.createElement('div');
    el.className = 'card';
    el.innerHTML = `<div class="row"><img class="avatar" style="width:36px;height:36px" src="${ASSET.av[v.avatar] || ASSET.av.red}"><div class="grow" style="text-align:right"><b>${v.name || 'لاعب'}</b><div class="sub">عايز يضيفك صاحب</div></div><button class="btn sm gold" style="margin:0">قبول</button></div>`;
    el.querySelector('button').onclick = async () => {
      await db.ref('friends/' + S.uid + '/' + u).set({ name: v.name || 'لاعب', avatar: v.avatar || 'green', id: v.id || '', state: 'friend', ts: Date.now() });
      await db.ref('friendreq/' + u + '/' + S.uid).set({ name: S.profile.name, avatar: S.profile.avatar, id: S.profile.playerId || '', state: 'accepted', ts: Date.now() }).catch(() => {});
      await snap.ref.remove(); el.remove(); toast('بقيتوا أصحاب');
      renderFriends();
    };
    $('reqBox').appendChild(el);
  });
  db.ref('friendreq/' + S.uid).on('child_changed', snap => {
    const v = snap.val() || {};
    if (v.state !== 'accepted') return;
    promoteFriend(snap.key, v, snap.ref);
  });
  db.ref('invites/' + S.uid).on('child_added', snap => {
    const v = snap.val() || {};
    const el = document.createElement('div');
    el.className = 'card';
    el.innerHTML = `<div class="row"><div class="grow" style="text-align:right"><b>${v.name || 'صاحبك'}</b><div class="sub">عزمك على ماتش</div></div><button class="btn sm gold" style="margin:0">انضم</button></div>`;
    el.querySelector('button').onclick = async () => { await snap.ref.remove(); el.remove(); attachRoom(v.room); };
    $('reqBox').appendChild(el);
  });
}

/* ---------- random match (queue lives under rooms/_queue, allowed by current rules) ---------- */
let QLISTEN = null;
function queueRef() { return db.ref('rooms/_queue/' + CURMODE); }
function stopQueue(msg) {
  if (QLISTEN) { queueRef().off('value', QLISTEN); QLISTEN = null; }
  if (QIV) { clearInterval(QIV); QIV = null; }
  if (S.uid) queueRef().child(S.uid).remove().catch(() => {});
  const b = $('btnRandom'); if (b) b.textContent = 'العب مع حد عشوائي';
  const hint = $('qHint'); if (hint) { hint.style.display = 'none'; hint.textContent = ''; }
  if (msg) toast(msg);
}
async function attachRoom(code, seat) {
  const ref = db.ref('rooms/' + code);
  const snap = await ref.get();
  const v = snap.val();
  if (!v) return toast('الغرفة مش موجودة');
  const players = v.players || {};
  if (!players[S.uid] && S.profile) {
    const nextSeat = Object.keys(players).length;
    await ref.child('players/' + S.uid).set({ name: S.profile.name, avatar: S.profile.avatar, frame: S.profile.frame || 1, seat: nextSeat });
    players[S.uid] = { seat: nextSeat };
  }
  S.room = code; S.mode = 'online'; S.roomRef = ref;
  S.mySeat = (seat != null) ? seat : ((v.players && v.players[S.uid]) ? v.players[S.uid].seat : 0);
  S.game = v.state || null;
  if (S.game) { S.game.theme = S.game.theme || 'palace'; enterOnlineGame(); }
  else {
    go('lobby');
    $('roomCode').textContent = code;
    ref.on('value', snap2 => {
      const v2 = snap2.val(); if (!v2 || !v2.state) return;
      if (!$('game').classList.contains('on')) { S.game = v2.state; S.game.theme = S.game.theme || 'palace'; enterOnlineGame(); }
    });
  }
}
let QIV = null, QSTART = 0, QMAX = 16000;
async function randomMatch() {
  if (QLISTEN) return stopQueue('لغيت البحث');
  const b = $('btnRandom'); b.textContent = 'بندور على لاعب... 0 ثانية (إلغاء)';
  const hint = $('qHint'); if (hint) { hint.style.display = 'block'; hint.textContent = 'بندور على لاعب حقيقي — لو مفيش حد كفاية، الطابلة هتبدأ ببوتات بعد 13 ثانية'; }
  QSTART = Date.now();
  if (QIV) clearInterval(QIV);
  QIV = setInterval(() => {
    const sec = Math.floor((Date.now() - QSTART) / 1000);
    const bb = $('btnRandom'); if (bb) bb.textContent = 'بندور على لاعب... ' + sec + ' ثانية (إلغاء)';
    if (Date.now() - QSTART >= QMAX) {
      stopQueue();
      toast('مفيش حد متاح دلوقتي — بنلعب مع بوت');
      startBot();
      return;
    }
    if (Date.now() - QSTART > 6200 && Date.now() - (tryMatchFromQueue.lastCheck || 0) > 900) {
      tryMatchFromQueue.lastCheck = Date.now();
      queueRef().once('value').then(s => tryMatchFromQueue(s.val() || {})).catch(() => {});
    }
  }, 250);
  const me = { name: S.profile.name || 'لاعب', avatar: S.profile.avatar || 'green', frame: S.profile.frame || 1, ts: Date.now() };
  await queueRef().child(S.uid).set(me);
  queueRef().child(S.uid).onDisconnect().remove();
  toast('بندور على لاعب...');
  QLISTEN = queueRef().on('value', snap => { tryMatchFromQueue(snap.val() || {}); });
}

async function tryMatchFromQueue(q) {
    const mine = q[S.uid];
    if (!mine) return;
    if (mine.match) { const code = mine.match; stopQueue(); return attachRoom(code); }
    const mode = MODES[CURMODE] || MODES['4p'];
    const need = mode.seats.length;
    const waiting = Object.keys(q).filter(u => q[u] && !q[u].match)
      .sort((a, b) => (q[a].ts || 0) - (q[b].ts || 0) || (a < b ? -1 : 1));
    const oldestTs = (q[waiting[0]] && q[waiting[0]].ts) || 0;
    const waitedMs = Date.now() - oldestTs;
    const fullTable = waiting.length >= need;
    const partialTable = waitedMs > 12000;
    if (!fullTable && !partialTable) return;
    if (waiting[0] !== S.uid) return;
    const chosen = waiting.slice(0, need);
    const code = randCode();
    const ref = db.ref('rooms/' + code);
    const g = newState(4); g.theme = themeOf(); g.started = Date.now();
    g.seats = mode.seats.slice(); g.teams = !!mode.teams; g.mode = CURMODE; rocketCellsFor(g);
    const players = {};
    const seatMap = mode.teams ? [0, 2, 1, 3] : mode.seats;
    chosen.forEach((u, i) => {
      players[u] = { name: (u === S.uid ? S.profile.name : (q[u].name || 'لاعب')), avatar: (u === S.uid ? S.profile.avatar : (q[u].avatar || 'green')), frame: (u === S.uid ? (S.profile.frame || 1) : (q[u].frame || 1)), seat: seatMap[i] };
    });
    const botSeats = [];
    for (let k = chosen.length; k < need; k++) {
      const bseat = seatMap[k];
      players['bot_' + bseat] = { name: 'بوت ' + (bseat + 1), avatar: ['red', 'green', 'yellow', 'blue'][bseat], frame: 1, seat: bseat, bot: true };
      botSeats.push(bseat);
    }
    g.bots = botSeats; g.host = S.uid;
    await ref.set({ meta: { host: S.uid, created: Date.now(), open: false, mode: CURMODE }, players, state: g });
    for (const u of chosen) if (u !== S.uid) await queueRef().child(u).child('match').set(code);
    stopQueue();
    S.room = code; S.mode = 'online'; S.roomRef = ref; S.mySeat = 0; S.game = g;
    enterOnlineGame();
}
$('btnRandom').onclick = () => randomMatch();
async function startOnline() {
  const snap = await S.roomRef.child('players').get();
  const ps = snap.val() || {};
  const modeKey = (await S.roomRef.child('meta/mode').get()).val() || '4p';
  const mode = MODES[modeKey] || MODES['4p'];
  if (mode.teams && Object.keys(ps).length < 4) return toast('التيم محتاج 4 لاعبين');
  const seats = mode.seats.slice(0, Math.max(2, Object.keys(ps).length));
  const g = newState(4); g.theme = themeOf(); g.started = Date.now(); g.seats = seats; g.teams = !!mode.teams; g.mode = modeKey; rocketCellsFor(g);
  S.roomRef.child('state').set(g);
  S.roomRef.child('meta/open').set(false);
  S.game = g; enterOnlineGame();
}
function winForMe(g) {
  if (g == null || g.winner == null) return false;
  if (g.teams) return (g.winner % 2) === (S.mySeat % 2);
  return g.winner === S.mySeat;
}

let BOTDRV = null;
function driveBots() {
  if (BOTDRV) { clearTimeout(BOTDRV); BOTDRV = null; }
  const g = S.game;
  if (!g || g.winner != null || !g.bots || !g.bots.length) return;
  if (g.host !== S.uid) return;
  if (g.bots.indexOf(g.turn) < 0) return;
  if (S.mode !== 'online' || !S.roomRef) return;
  BOTDRV = setTimeout(() => {
    BOTDRV = null;
    const gg = S.game;
    if (!gg || gg.winner != null || gg.host !== S.uid || !gg.bots || gg.bots.indexOf(gg.turn) < 0) return;
    const seat = gg.turn;
    const roll = rollDice();
    const moves = legalMoves(gg, seat, roll);
    let next;
    if (!moves.length) {
      next = JSON.parse(JSON.stringify(gg));
      next.dice = null;
      const seats = (next.seats && next.seats.length) ? next.seats : [0, 1, 2, 3];
      const idx = seats.indexOf(seat);
      next.turn = seats[(idx + 1) % seats.length];
    } else {
      next = applyMove(gg, seat, moves[0], roll);
    }
    S.roomRef.child('state').set(next).catch(() => {});
  }, 950);
}

function enterOnlineGame() {
  S.awarded = false;
  drawPips(null);
  const tb = document.querySelector('.turnbox'); if (tb) tb.style.display = 'none';
  go('game');
  if (S.roomRef) S.roomRef.child('players').get().then(sn => {
    const v = sn.val() || {}; const bySeat = {};
    Object.values(v).forEach(p => { if (p && p.seat != null) bySeat[p.seat] = p; });
    S.roomPlayers = bySeat;
    if (S.game) renderSeats(S.game);
  }).catch(() => {});
  $('btnAddFriend').style.display = 'inline-block'; drawBoard(S.game, S.game.theme); try { syncTurnPrompt(); } catch (e) {}
  S.roomRef.child('state').on('value', s => {
    const v = s.val(); if (!v) return;
    const prevG = S.game;
    if (prevG) {
      if (v.dice != null && v.dice !== prevG.dice) landSfx();
      if (boardSig(v) !== boardSig(prevG)) { if (yardCount(v) > yardCount(prevG)) captureSfx(); else moveSfx(); }
      if (v.turn === S.mySeat && prevG.turn !== S.mySeat) turnCue();
      if (v.winner != null && prevG.winner == null) { if (winForMe(v)) winSfx(); else loseSfx(); }
    }
    S.game = v; drawBoard(S.game, S.game.theme);
    if (v.turn !== S.mySeat) clearHighlights();
    $('turnName').textContent = S.game.turn === S.mySeat ? 'أنت' : 'لاعب ' + (S.game.turn + 1);
    $('turnLabel').textContent = S.game.turn === S.mySeat ? 'دورك' : 'دور الخصم';
    syncTurnPrompt();
    try { driveBots(); } catch (e) {}
    if (S.game.winner != null && !S.awarded) {
      S.awarded = true;
      const won = winForMe(S.game);
      const st2 = (typeof STAKE === 'number') ? STAKE : 500;
      const gw = won ? gemForWin() : null;
      bumpDaily('dGames', 1); if (won) bumpDaily('dWins', 1);
      if (won) saveProfile(Object.assign({ wins: (S.profile.wins || 0) + 1, coins: (S.profile.coins || 0) + st2, games: (S.profile.games || 0) + 1 }, gw));
      else saveProfile({ games: (S.profile.games || 0) + 1, coins: Math.max(0, (S.profile.coins || 0) - st2) });
      try { clearHighlights(); drawPips(null); CV.onclick = null; } catch (e) {}
      promptText(won ? 'اللعبة خلصت — تيمك كسب' : 'اللعبة خلصت — ' + (S.game.teams ? 'التيم التاني كسب' : 'خسرت'));
      endOnline(won, st2, !!(gw && gw.gems), !!S.game.teams);
      try {
        S.roomRef.child('meta/host').get().then(sn => {
          const host = sn.val();
          const mineHost = host ? host === S.uid : S.mySeat === 0;
          if (mineHost) setTimeout(() => { try { if (S.roomRef) S.roomRef.remove(); } catch (e) {} }, 8000);
        }).catch(() => {});
      } catch (e) {}
    }
  });
  S.roomRef.child('emoji').on('child_added', sn => {
    const v = sn.val(); if (!v || !v.e) return;
    if (+sn.key === S.mySeat) return;
    if (Date.now() - (v.ts || 0) > 6000) return;
    window.__lastEmoji = { seat: +sn.key, p: v };
    showBubble(+sn.key, v);
  });
  S.chatRef = S.roomRef.child('chat').limitToLast(30);
  S.chatRef.on('child_added', s => {
    const m = s.val(); const el = document.createElement('div');
    el.innerHTML = `<b>${m.name}:</b> ${m.text}`; $('chatList').appendChild(el);
    $('chatList').scrollTop = 1e6;
  });
}
function highlightMoves(seat, moves, roll) {
  try {
    if (!USE3D) return;
    R3.glow(moves.map(i => ({ p: seat, i: i })));
    const out = [];
    moves.forEach(i => {
      const from = S.game.tokens[seat][i];
      const np = from === -1 ? 0 : from + roll;
      const startP = from === -1 ? 0 : from + 1;
      for (let st = startP; st < np; st++) { const c = cellOf(seat, i, st); if (c) out.push({ gx: c[0] + 0.5, gy: c[1] + 0.5, small: true }); }
      const cd = cellOf(seat, i, np) || [7, 7];
      out.push({ gx: cd[0] + 0.5, gy: cd[1] + 0.5 });
    });
    R3.marks(out);
    const rings = [];
    moves.forEach(i => { if (S.game.tokens[seat][i] === -1) { const y0 = YARD[seat][i]; rings.push({ gx: y0[0], gy: y0[1] }); } });
    try { R3.glowRings(rings); } catch (e) {}
  } catch (e) {}
}
function clearHighlights() { try { R3.glow([]); R3.marks([]); R3.glowRings([]); } catch (e) {} }
function onlineRoll() {
  const g = S.game; if (!g || g.turn !== S.mySeat || g.winner != null) return toast('مش دورك');
  if (g.dice != null) return;
  rollFx();
  const roll = rollDice(); g.dice = roll; drawPips(roll); landSfx();
  if (roll === 6) bumpDaily('dSixes', 1);
  try { S.roomRef.child('state/dice').set(roll); } catch (e) {}
  const moves = legalMoves(g, S.mySeat, roll);
  if (!moves.length) {
    const seats = (g.seats && g.seats.length) ? g.seats : [0, 1, 2, 3];
    const idx = seats.indexOf(g.turn);
    g.dice = null; g.turn = seats[(idx + 1) % seats.length];
    S.roomRef.child('state').set(g); drawPips(null); clearHighlights(); return toast('مفيش حركة');
  }
  promptText('اختار قطعة (' + roll + ')');
  highlightMoves(S.mySeat, moves, roll);
  CV.onclick = ev => {
    let x, y;
    if (USE3D) {
      const gp = R3.pick(ev.clientX, ev.clientY); if (!gp) return;
      x = gp[0]; y = gp[1];
    } else {
      const r = CV.getBoundingClientRect();
      const dx0 = (ev.clientX - r.left) / r.width * N, dy0 = (ev.clientY - r.top) / r.height * N;
      const [wpx, wpy] = unWarp(dx0, dy0);
      const [cx2, cy2] = toCanonical(wpx, wpy); x = cx2; y = cy2;
    }
    let best = null, bd = 1.7;
    for (const i of moves) {
      const pos = g.tokens[S.mySeat][i]; let px, py;
      if (pos === -1) { const [gx, gy] = YARD[S.mySeat][i]; px = gx; py = gy; } else { const c = cellOf(S.mySeat, i, pos); px = c[0] + .5; py = c[1] + .5; }
      const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = i; }
    }
    if (best === null) return;
    CV.onclick = null;
    clearHighlights();
    const ng = applyMove(g, S.mySeat, best, roll);
    if (ng.lastCapture) bumpDaily('dCaps', 1);
    S.roomRef.child('state').set(ng);
    if (ng.lastRocket) toast(ng.lastRocket.kind === 'fly' ? 'صاروخ! قطعتك طارت لقدام' : 'صاروخ! ضربت قطعة الخصم');

  };
}
$('btnSend').onclick = () => {
  const t = $('chatInput').value.trim(); if (!t || !S.roomRef) return;
  S.roomRef.child('chat').push({ name: S.profile.name, text: t, ts: Date.now() });
  $('chatInput').value = '';
};

/* ---------- store / profile ---------- */
const SKINS = [
  { id: 'ice', name: 'جليد', price: 0 },
  { id: 'wood', name: 'خشب', price: 600 },
  { id: 'choc', name: 'شوكولاتة', price: 800 },
  { id: 'tiger', name: 'نمر', price: 1200 },
  { id: 'gold', name: 'ذهب', price: 1500 },
  { id: 'neon', name: 'نيون', price: 1500 },
  { id: 'emerald', name: 'زمرد', price: 60, cur: 'gems' },
  { id: 'royal', name: 'ملكي', price: 120, cur: 'gems' },
  { id: 'rose', name: 'وردي', price: 900 },
  { id: 'ocean', name: 'محيط', price: 1400 },
  { id: 'lava', name: 'حمم', price: 1800 },
  { id: 'galaxy', name: 'مجرة', price: 75, cur: 'gems' }
];
function ownsSkin(id) { return id === 'ice' || !!(S.profile && S.profile.skins && S.profile.skins[id]); }
function renderDiceStore() {
  const box = $('diceList'); if (!box) return;
  const cur = (S.profile && S.profile.diceSkin) || 'ice';
  box.innerHTML = SKINS.map(k => {
    const owned = ownsSkin(k.id), sel = cur === k.id;
    const tag = sel ? 'مختار' : owned ? 'متاح' : k.price + (k.cur === 'gems' ? ' جوهرة' : ' عملة');
    const setNote = '<div style="font-size:9px;color:#9ee9c6">طقم كامل: زهر + قطع + لوحة</div>';
    return '<div class="mini ' + (sel ? 'sel' : '') + '" onclick="pickSkin(\'' + k.id + '\')" style="position:relative">'
      + '<img src="assets/hd_' + k.id + '_1.png" style="width:100%;height:56px;object-fit:contain;display:block;margin-bottom:4px">'
      + k.name + setNote + '<div style="font-size:11px;color:' + (sel ? '#ffd470' : owned ? '#8ee6a8' : '#c9bce4') + '">' + tag + '</div></div>';
  }).join('');
}
function pickSkin(id) {
  if (!ownsSkin(id)) {
    const k = SKINS.find(x => x.id === id);
    const gems = k.cur === 'gems';
    const bal = gems ? ((S.profile && S.profile.gems) || 0) : ((S.profile && S.profile.coins) || 0);
    if (bal < k.price) return toast('مش معاك كفاية — محتاج ' + k.price + (gems ? ' جوهرة' : ' عملة'));
    const skins = Object.assign({}, (S.profile && S.profile.skins) || {}, { [id]: true });
    saveProfile(gems ? { gems: bal - k.price, skins: skins, diceSkin: id } : { coins: bal - k.price, skins: skins, diceSkin: id });
    toast('اتفتح زهر ' + k.name);
  } else {
    saveProfile({ diceSkin: id });
    toast('الزهر: ' + (SKINS.find(x => x.id === id) || {}).name);
  }
  renderDiceStore(); drawPips((S.game && S.game.dice) || 6);
}
window.pickSkin = pickSkin;
const TITLES = [
  { id: 'beg', name: 'مبتدئ', price: 0 },
  { id: 'lucky', name: 'محظوظ', price: 800 },
  { id: 'fast', name: 'سريع', price: 1200 },
  { id: 'king', name: 'ملك اللودو', price: 2500 },
  { id: 'legend', name: 'أسطورة', price: 90, cur: 'gems' },
  { id: 'sniper', name: 'قناص القطع', price: 1500 },
  { id: 'dice', name: 'ملك الزهر', price: 1800 },
  { id: 'team', name: 'روح الفريق', price: 2200 },
  { id: 'night', name: 'ساهر الليل', price: 35, cur: 'gems' },
  { id: 'sheikh', name: 'شيخ اللودو', price: 120, cur: 'gems' }
];
const QUESTS = [
  { id: 'q1', name: 'العب 3 مباريات', need: 3, stat: 'dGames', frags: 2 },
  { id: 'q2', name: 'اكسب مباراة واحدة', need: 1, stat: 'dWins', frags: 2 },
  { id: 'q3', name: 'العب 6 مباريات', need: 6, stat: 'dGames', frags: 3 },
  { id: 'q4', name: 'اكسب 3 مباريات', need: 3, stat: 'dWins', frags: 4 },
  { id: 'q5', name: 'اكل 5 قطع من الخصم', need: 5, stat: 'dCaps', frags: 3 },
  { id: 'q6', name: 'ارمي 10 ستات', need: 10, stat: 'dSixes', frags: 3 }
];
function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function ensureDaily() {
  const p = S.profile || {};
  if (p.dailyDate === dayKey()) return false;
  saveProfile({ dailyDate: dayKey(), dGames: 0, dWins: 0, dCaps: 0, dSixes: 0, dClaimed: {} });
  return true;
}
function bumpDaily(key, by) {
  try {
    ensureDaily();
    const p = S.profile || {};
    saveProfile({ [key]: ((p[key] || 0) + (by || 1)) });
  } catch (e) {}
}
function msToReset() {
  const n = new Date();
  const m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 0, 0);
  return Math.max(0, m - n);
}
function fmtLeft(ms) {
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), sec = Math.floor((ms % 60000) / 1000);
  return h + ':' + String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
}
function renderTasks() {
  ensureDaily();
  const box = $('taskList'); if (!box) return;
  const claimed = (S.profile && S.profile.dClaimed) || {};
  box.innerHTML = QUESTS.map(q => {
    const p = questDone(q), done = p >= q.need, got = !!claimed[q.id];
    return '<div class="row" style="justify-content:space-between;align-items:center;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.08)">'
      + '<div><div style="font-weight:700">' + q.name + '</div>'
      + '<div class="sub">' + p + '/' + q.need + ' — ' + q.frags + ' أجزاء</div>'
      + '<div style="height:6px;border-radius:4px;background:rgba(255,255,255,.12);margin-top:5px;overflow:hidden"><i style="display:block;height:100%;width:' + Math.round(100 * p / q.need) + '%;background:linear-gradient(90deg,#8ee6a8,#3ddc84)"></i></div></div>'
      + (got ? '<span class="sub">اتاخدت ✓</span>' : done
        ? '<button class="btn sm" onclick="claimQuest(\'' + q.id + '\')">خد الجايزة</button>'
        : '<span class="sub">لسه</span>') + '</div>';
  }).join('');
  const bar = $('fragBar2');
  const frags = (S.profile && S.profile.frags) || 0;
  if (bar) bar.innerHTML = 'أجزاء الجايزة: <b style="color:#ffd470">' + frags + '/' + PRIZE_FRAGS + '</b>';
  const pr = $('prizeBox');
  if (pr) pr.innerHTML = ownsSkin('royal')
    ? '<div class="sub">خدت زهر ملكي ✓</div>'
    : '<div class="row" style="justify-content:space-between;align-items:center"><div><div style="font-weight:700">زهر ملكي</div><div class="sub">' + frags + '/' + PRIZE_FRAGS + ' أجزاء</div></div>'
      + '<button class="btn sm' + (frags >= PRIZE_FRAGS ? '' : ' ghost') + '" onclick="claimPrize();renderTasks()">افتح</button></div>';
  const tm = $('taskTimer');
  if (tm) tm.textContent = 'المهام بتتجدد كل يوم — باقي ' + fmtLeft(msToReset());
}
window.renderTasks = renderTasks;
const PRIZE_FRAGS = 10;
function ownsTitle(id) { return id === 'beg' || !!(S.profile && S.profile.titles && S.profile.titles[id]); }
function renderTitles() {
  const box = $('titleList'); if (!box) return;
  const cur = (S.profile && S.profile.titleId) || 'beg';
  box.innerHTML = TITLES.map(t => {
    const owned = ownsTitle(t.id), sel = cur === t.id;
    const tag = sel ? 'مختار' : owned ? 'متاح' : t.price + (t.cur === 'gems' ? ' جوهرة' : ' عملة');
    return '<div class="mini ' + (sel ? 'sel' : '') + '" onclick="pickTitle(\'' + t.id + '\')">'
      + '<div style="font-weight:800;padding:10px 0">' + t.name + '</div>'
      + '<div style="font-size:11px;color:' + (sel ? '#ffd470' : owned ? '#8ee6a8' : '#c9bce4') + '">' + tag + '</div></div>';
  }).join('');
}
function pickTitle(id) {
  if (id === 'owner') {
    if (!(S.profile && S.profile.owner)) return toast('ده لقب صاحب اللعبة بس');
    saveProfile({ titleId: 'owner' }); renderTitles(); return toast('اللقب: صاحب اللودو');
  }
  if (!ownsTitle(id)) {
    const t = TITLES.find(x => x.id === id);
    const gems = t.cur === 'gems';
    const bal = gems ? ((S.profile && S.profile.gems) || 0) : ((S.profile && S.profile.coins) || 0);
    if (bal < t.price) return toast('مش معاك كفاية — محتاج ' + t.price + (gems ? ' جوهرة' : ' عملة'));
    saveProfile(gems ? { gems: bal - t.price, titles: Object.assign({}, S.profile.titles || {}, { [id]: true }), titleId: id }
                     : { coins: bal - t.price, titles: Object.assign({}, S.profile.titles || {}, { [id]: true }), titleId: id });
    toast('اتفتح لقب ' + t.name);
  } else { saveProfile({ titleId: id }); toast('اللقب: ' + (TITLES.find(x => x.id === id) || {}).name); }
  renderTitles();
}
function questDone(q) { return Math.min(q.need, (S.profile && S.profile[q.stat]) || 0); }
function renderQuests() {
  const bar = $('fragBar'), box = $('questList'); if (!box || !bar) return;
  const frags = (S.profile && S.profile.frags) || 0;
  const hasPrize = ownsSkin('royal');
  bar.innerHTML = 'أجزاء الجايزة: <b style="color:#ffd470">' + frags + '/' + PRIZE_FRAGS + '</b> — '
    + (hasPrize ? 'خدت زهر ملكي' : '<a href="javascript:claimPrize()" style="color:#8ee6a8">افتح زهر ملكي</a>');
  const claimed = (S.profile && S.profile.dClaimed) || {};
  box.innerHTML = QUESTS.map(q => {
    const p = questDone(q), done = p >= q.need, got = !!claimed[q.id];
    return '<div class="row" style="justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid rgba(255,255,255,.08)">'
      + '<div><div style="font-weight:700">' + q.name + '</div><div class="sub">' + p + '/' + q.need + ' — ' + q.frags + ' أجزاء</div></div>'
      + (got ? '<span class="sub">اتاخدت ✓</span>' : done
        ? '<button class="btn sm" onclick="claimQuest(\'' + q.id + '\')">خد الجايزة</button>'
        : '<span class="sub">لسه</span>') + '</div>';
  }).join('');
}
function claimQuest(id) {
  const q = QUESTS.find(x => x.id === id); if (!q) return;
  ensureDaily();
  const claimed = (S.profile && S.profile.dClaimed) || {};
  if (claimed[id]) return toast('خدتها خلاص');
  if (questDone(q) < q.need) return toast('لسه مكمّلتش');
  saveProfile({ frags: ((S.profile.frags) || 0) + q.frags, dClaimed: Object.assign({}, claimed, { [id]: true }) });
  toast('خدت ' + q.frags + ' أجزاء');
  try { renderTasks(); } catch (e) {}
  try { renderQuests(); } catch (e) {}
}
function claimPrize() {
  if (ownsSkin('royal')) return toast('خدت الجايزة خلاص');
  const frags = (S.profile && S.profile.frags) || 0;
  if (frags < PRIZE_FRAGS) return toast('محتاج ' + PRIZE_FRAGS + ' أجزاء');
  saveProfile({ frags: frags - PRIZE_FRAGS, skins: Object.assign({}, S.profile.skins || {}, { royal: true }) });
  toast('اتفتح زهر ملكي!'); renderStore();
}
window.pickTitle = pickTitle; window.claimQuest = claimQuest; window.claimPrize = claimPrize;
const FRAMES = [
  { id: 1, name: 'عادي', price: 0, cur: 'coins' },
  { id: 2, name: 'برونزي', price: 600, cur: 'coins' },
  { id: 3, name: 'فضي', price: 250, cur: 'gems' },
  { id: 4, name: 'ذهبي', price: 500, cur: 'gems' },
  { id: 5, name: 'أسطوري', price: 900, cur: 'gems' },
  { id: 10, name: 'بلاتيني', price: 700 },
  { id: 11, name: 'سماوي', price: 45, cur: 'gems' },
  { id: 12, name: 'عاجي', price: 55, cur: 'gems' }
];
const NAME_STYLES = [
  { id: 'plain', name: 'عادي', price: 0 },
  { id: 'red', name: 'أحمر', price: 400 },
  { id: 'neon', name: 'نيون', price: 1200 },
  { id: 'bronze', name: 'برونزي', price: 40, cur: 'gems' },
  { id: 'gold', name: 'ذهبي', price: 60, cur: 'gems' }
];
const BOARD_FRAMES = [
  { id: 'none', name: 'بدون', price: 0 },
  { id: 'wood', name: 'خشبي', price: 700 },
  { id: 'emerald', name: 'زمردي', price: 35, cur: 'gems' },
  { id: 'gold', name: 'ذهبي', price: 50, cur: 'gems' },
  { id: 'royal', name: 'ملكي', price: 90, cur: 'gems' }
];
function ownsNameStyle(id) { const p = S.profile || {}; return id === 'plain' || !!(p.nameStyles && p.nameStyles[id]) || (p.owner && id !== 'plain'); }
function ownsBoardFrame(id) { const p = S.profile || {}; return id === 'none' || !!(p.boardFrames && p.boardFrames[id]) || !!p.owner; }
function buyNameStyle(id) {
  const it = NAME_STYLES.find(x => x.id === id); if (!it) return;
  if (!ownsNameStyle(id)) {
    const gems = it.cur === 'gems'; const bal = gems ? (S.profile.gems || 0) : (S.profile.coins || 0);
    if (bal < it.price) return toast('مش معاك كفاية — محتاج ' + it.price + (gems ? ' جوهرة' : ' عملة'));
    const map = Object.assign({}, S.profile.nameStyles || {}, { [id]: true });
    saveProfile(gems ? { gems: bal - it.price, nameStyle: id, nameStyles: map } : { coins: bal - it.price, nameStyle: id, nameStyles: map });
    toast('شكل الاسم: ' + it.name);
  } else { saveProfile({ nameStyle: id }); toast('شكل الاسم: ' + it.name); }
  renderStore();
}
function buyBoardFrame(id) {
  const it = BOARD_FRAMES.find(x => x.id === id); if (!it) return;
  if (!ownsBoardFrame(id)) {
    const gems = it.cur === 'gems'; const bal = gems ? (S.profile.gems || 0) : (S.profile.coins || 0);
    if (bal < it.price) return toast('مش معاك كفاية — محتاج ' + it.price + (gems ? ' جوهرة' : ' عملة'));
    const map = Object.assign({}, S.profile.boardFrames || {}, { [id]: true });
    saveProfile(gems ? { gems: bal - it.price, boardFrame: id, boardFrames: map } : { coins: bal - it.price, boardFrame: id, boardFrames: map });
    toast('إطار اللوحة: ' + it.name);
  } else { saveProfile({ boardFrame: id }); toast('إطار اللوحة: ' + it.name); }
  renderStore();
}
window.buyNameStyle = buyNameStyle; window.buyBoardFrame = buyBoardFrame;
function applyNameStyle() {
  const id = (S.profile && S.profile.nameStyle) || 'plain';
  ['myName', 'pName'].forEach(el => {
    const n = $(el); if (!n) return;
    n.className = n.className.replace(/\bns-\S+/g, '').trim() + ' ns-' + id;
  });
}
function applyBoardFrame() {
  const id = (S.profile && S.profile.boardFrame) || 'none';
  const w = $('board'); if (!w) return;
  w.className = w.className.replace(/\bbf-\S+/g, '').trim() + ' bf-' + id;
}
window.applyNameStyle = applyNameStyle; window.applyBoardFrame = applyBoardFrame;
function renderNameStore() {
  const box = $('nameList'); if (!box) return;
  const cur = (S.profile && S.profile.nameStyle) || 'plain';
  box.innerHTML = NAME_STYLES.map(n => {
    const owned = ownsNameStyle(n.id), sel = cur === n.id;
    const tag = sel ? 'مختار' : owned ? 'متاح' : n.price + (n.cur === 'gems' ? ' جوهرة' : ' عملة');
    return '<div class="mini ' + (sel ? 'sel' : '') + '" onclick="buyNameStyle(\'' + n.id + '\')"><div class="ns-' + n.id + '" style="font-weight:900;padding:10px 0">اسمك</div><div style="font-size:11px;color:' + (sel ? '#ffd470' : owned ? '#8ee6a8' : '#c9bce4') + '">' + n.name + ' · ' + tag + '</div></div>';
  }).join('');
}
function renderBoardFrameStore() {
  const box = $('boardFrameList'); if (!box) return;
  const cur = (S.profile && S.profile.boardFrame) || 'none';
  box.innerHTML = BOARD_FRAMES.map(b => {
    const owned = ownsBoardFrame(b.id), sel = cur === b.id;
    const tag = sel ? 'مختار' : owned ? 'متاح' : b.price + (b.cur === 'gems' ? ' جوهرة' : ' عملة');
    return '<div class="mini ' + (sel ? 'sel' : '') + '" onclick="buyBoardFrame(\'' + b.id + '\')"><div class="bfprev bf-' + b.id + '"></div>' + b.name + '<div style="font-size:11px;color:' + (sel ? '#ffd470' : owned ? '#8ee6a8' : '#c9bce4') + '">' + tag + '</div></div>';
  }).join('');
}
/* ---------- equip / customize screen ---------- */
const EQUIP_TABS = [['dice', 'الزهر'], ['pieces', 'القطع'], ['frame', 'الإطار'], ['theme', 'الثيم']];
function equipTab(k) { S.equipTab = k; renderEquip(); }
function renderEquip() {
  const tabs = $('equipTabs'), list = $('equipList'); if (!tabs || !list) return;
  const cur = S.equipTab || 'dice';
  tabs.innerHTML = EQUIP_TABS.map(([k, n]) => '<button class="btn sm ' + (k === cur ? '' : 'ghost') + '" style="margin:0;flex:1" onclick="equipTab(\'' + k + '\')">' + n + '</button>').join('');
  const p = S.profile || {};
  let items = [];
  if (cur === 'dice') {
    items = SKINS.map(k => ({ key: k.id, label: k.name, sub: ownsSkin(k.id) ? (p.diceSkin === k.id ? 'مختار' : 'متاح') : (k.price + (k.cur === 'gems' ? ' جوهرة' : ' عملة')), img: 'assets/hd_' + k.id + '_1.png', on: p.diceSkin === k.id, act: "pickSkin('" + k.id + "')" }));
  } else if (cur === 'pieces') {
    items = [{ key: 'classic', label: 'كلاسيك (من غير حيوان)', sub: (p.pieceStyle === 'classic' ? 'مختار' : 'متاح'), on: p.pieceStyle === 'classic', dot: 1, act: "pickPieces('classic')" }]
      .concat(SKINS.map(k => {
        const owned = ownsSkin(k.id), sel = (p.pieceStyle === k.id) || (!p.pieceStyle && p.diceSkin === k.id && p.pieceStyle !== 'classic');
        return { key: k.id, label: MASCOT_AR[k.id] || k.name, sub: owned ? (sel ? 'مختار' : 'متاح') : 'مع طقم ' + k.name, img: 'assets/animal_' + (MASCOT[k.id] || 'tiger') + '.png', fb: 'assets/hd_' + k.id + '_1.png', on: sel, act: owned ? "pickPieces('" + k.id + "')" : "toast('القطع بتتفتح مع طقم " + k.name + "')" };
      }));
  } else if (cur === 'frame') {
    items = FRAMES.map(f => ({ key: f.id, label: f.name, sub: frameOwned(f.id) ? (p.frame === f.id ? 'مختار' : 'متاح') : (f.price + (f.cur === 'gems' ? ' جوهرة' : ' عملة')), img: 'assets/frame_' + f.id + '.png', on: p.frame === f.id, act: "buyFrame(" + f.id + ")" }));
  } else {
    items = THEMES.filter(t => !t.owner || (S.profile && S.profile.owner)).map(t => ({ key: t.id, label: t.name, sub: themeOf() === t.id ? 'مختار' : ownsTheme(t.id) ? 'متاح' : (t.price + (t.cur === 'gems' ? ' جوهرة' : ' عملة')), img: 'assets/bg_' + t.id + '.jpg', on: themeOf() === t.id, act: "pickTheme('" + t.id + "')" }));
  }
  list.innerHTML = items.map(it => '<div class="mini ' + (it.on ? 'sel' : '') + '" onclick="' + it.act + '">'
    + (it.img ? '<img src="' + it.img + '"' + (it.fb ? ' onerror="this.onerror=null;this.src=\'' + it.fb + '\'"' : '') + ' style="width:100%;height:52px;object-fit:contain;display:block;margin-bottom:4px;border-radius:8px">'
             : '<div style="height:52px;display:grid;place-items:center"><span style="width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 32% 28%,#fff,#c9b8e6 40%,#6b5a92);display:block"></span></div>')
    + it.label + '<div style="font-size:11px;color:' + (it.on ? '#ffd470' : '#c9bce4') + '">' + it.sub + '</div></div>').join('');
}
function pickPieces(id) {
  if (id !== 'classic' && !ownsSkin(id)) return toast('القطع دي مع طقم ' + ((SKINS.find(k => k.id === id) || {}).name || ''));
  saveProfile({ pieceStyle: id });
  toast('القطع: ' + (id === 'classic' ? 'كلاسيك' : (MASCOT_AR[id] || id)));
  renderEquip();
  if (S.game) drawBoard(S.game, S.game.theme);
}
window.equipTab = equipTab; window.pickPieces = pickPieces;

function renderStore() {
  renderEquip();
  renderDiceStore();
  renderTitles();
  renderQuests();
  try { renderTasks(); } catch (e) {}
  renderNameStore();
  renderBoardFrameStore();
  $('frameList').innerHTML = FRAMES.map(f => `<div class="f ${S.profile.frame === f.id ? 'sel' : ''}" onclick="buyFrame(${f.id})">
    <img src="assets/frame_${f.id}.png"><div class="tag">${f.name}${f.price ? '<br>' + f.price + (f.cur === 'gems' ? ' جوهرة' : ' عملة') : ''}</div></div>`).join('');
  $('themeList').innerHTML = THEMES.filter(t => !t.owner || (S.profile && S.profile.owner)).map(t => {
    const sel = themeOf() === t.id, owned = ownsTheme(t.id);
    const tag = sel ? 'مختار' : owned ? 'متاح' : (t.price + (t.cur === 'gems' ? ' جوهرة' : ' عملة'));
    return `<div class="mini${sel ? ' sel' : ''}" onclick="pickTheme('${t.id}')"><img src="assets/bg_${t.id}.jpg" style="width:100%;height:46px;object-fit:cover;border-radius:10px;display:block;margin-bottom:4px">${t.name}<div style="font-size:11px;color:${sel ? '#ffd470' : owned ? '#8ee6a8' : '#c9bce4'}">${tag}</div></div>`;
  }).join('');
}
function frameOwned(id) {
  const p = S.profile || {};
  if (id === 1) return true;
  if (id === 6 || id === 7 || id === 8) return !!(S.profile && S.profile.owner);
  return !!(p.frames && p.frames[id]);
}
function buyFrame(id) {
  const f = FRAMES.find(x => x.id === id);
  if (!f) return;
  if (S.profile.frame === id) return;
  if (f.price && !frameOwned(id)) {
    const bal = f.cur === 'gems' ? S.profile.gems : S.profile.coins;
    if (bal < f.price) return toast('مش معاك كفاية');
    const frames = Object.assign({}, S.profile.frames || {}, { [id]: true });
    saveProfile(f.cur === 'gems' ? { gems: bal - f.price, frame: id, frames: frames } : { coins: bal - f.price, frame: id, frames: frames });
    toast('اتفتح ' + f.name);
  } else { saveProfile({ frame: id }); toast(f.name); }
  renderStore();
}
function pickTheme(k) {
  const t = THEMES.find(x => x.id === k) || { id: k, name: k, price: 0 };
  if (!ownsTheme(k)) {
    const gems = t.cur === 'gems';
    const bal = gems ? ((S.profile && S.profile.gems) || 0) : ((S.profile && S.profile.coins) || 0);
    if (bal < t.price) return toast('مش معاك كفاية — محتاج ' + t.price + (gems ? ' جوهرة' : ' عملة'));
    const themes = Object.assign({}, (S.profile && S.profile.themes) || {}, { [k]: true });
    saveProfile(gems ? { gems: bal - t.price, theme: k, themes: themes } : { coins: bal - t.price, theme: k, themes: themes });
    toast('اتفتح ثيم ' + t.name);
  } else {
    saveProfile({ theme: k });
    toast('الثيم: ' + t.name);
  }
  applyTheme();
  if (S.game) { S.game.theme = k; drawBoard(S.game, k); }
  try { renderStore(); } catch (e) {}
}
$('avatarPick').innerHTML = ['red', 'green', 'yellow', 'blue'].map(c => `<img class="avatar" style="cursor:pointer" src="${ASSET.av[c]}" onclick="setAvatar('${c}')">`).join('');
function setAvatar(c) { saveProfile({ avatar: c }); }
window.go = go; window.buyFrame = buyFrame; window.pickTheme = pickTheme; window.setAvatar = setAvatar;

loadImages().then(() => { drawBoard(newState(4), themeOf()); drawPips(6); try { applyTheme(); } catch (e) {} });


/* ---------- redeem codes + admin ---------- */
$('btnRedeem').onclick = async () => {
  const code = $('redeemCode').value.trim().toUpperCase();
  if (!code) return toast('اكتب الكود');
  const ref = db.ref('codes/' + code);
  const snap = await ref.get();
  if (!snap.exists()) return toast('الكود غلط');
  const c = snap.val();
  if (c.active === false) return toast('الكود متوقف');
  if (c.used && c.used[S.uid]) return toast('استخدمت الكود ده قبل كده');
  const usedCount = c.used ? Object.keys(c.used).length : 0;
  if (c.maxUses && usedCount >= c.maxUses) return toast('الكود خلص');
  await ref.child('used/' + S.uid).set(Date.now());
  saveProfile({ coins: (S.profile.coins || 0) + (c.coins || 0), gems: (S.profile.gems || 0) + (c.gems || 0) });
  toast('اتضاف ' + (c.coins || 0) + ' عملة و ' + (c.gems || 0) + ' جوهرة');
  $('redeemCode').value = '';
};
$('btnAdmin').onclick = () => { go('admin'); adminRefresh(); };
function randCode6() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from({ length: 6 }, () => a[Math.floor(Math.random() * a.length)]).join(''); }
$('btnMakeCode').onclick = async () => {
  const coins = parseInt($('cCoins').value || '0', 10);
  const gems = parseInt($('cGems').value || '0', 10);
  const uses = parseInt($('cUses').value || '1', 10);
  if (!coins && !gems) return toast('حدد عملات أو جواهر');
  const code = ($('cCode').value || randCode6()).trim().toUpperCase();
  await db.ref('codes/' + code).set({ coins, gems, maxUses: uses, active: true, created: Date.now(), by: S.uid });
  toast('الكود: ' + code);
  $('cCoins').value = ''; $('cGems').value = ''; $('cCode').value = '';
  adminRefresh();
};
function adminRefresh() {
  db.ref('presence').on('value', s => $('stOnline').textContent = s.numChildren());
  db.ref('stats/downloads').on('value', s => $('stDownloads').textContent = s.val() || 0);
  db.ref('users').on('value', s => $('stPlayers').textContent = s.numChildren());
  db.ref('codes').limitToLast(20).on('value', s => {
    const v = s.val() || {};
    $('codeList').innerHTML = Object.entries(v).reverse().map(([k, c]) => {
      const used = c.used ? Object.keys(c.used).length : 0;
      return `<div class="row" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08)">
        <b style="letter-spacing:2px">${k}</b><span style="color:#ffd977">${c.coins || 0}🪙 ${c.gems || 0}💎</span>
        <span style="color:#b9a9dc">${used}/${c.maxUses || '∞'}</span></div>`;
    }).join('') || '<div style="color:#b9a9dc">مفيش أكواد</div>';
  });
}

/* ---------- in-game HUD: settings, sound, emoji, voice meters, exit confirm ---------- */
/* drawn SVG icons (emoji glyphs do not render on every device) */
const ICON = {
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6h.09A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  sound: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 4.9a10 10 0 0 1 0 14.2"/>',
  soundOff: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" y1="9" x2="16" y2="15"/><line x1="16" y1="9" x2="22" y2="15"/>',
  mic: '<path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 11v1a7 7 0 0 1-14 0v-1"/><line x1="12" y1="19" x2="12" y2="22"/>',
  micOff: '<path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 11v1a7 7 0 0 1-14 0v-1"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="3" y1="3" x2="21" y2="21"/>',
  smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>',
  chat: '<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7A8.4 8.4 0 0 1 4 11.5 8.5 8.5 0 0 1 12.5 3 8.5 8.5 0 0 1 21 11.5z"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>'
};
function svgIco(path) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="20" height="20" aria-hidden="true">' + path + '</svg>';
}
function paintSoundIcon() {
  const b = $('btnSound'); if (!b) return;
  const anyOn = (SET().sfx !== false) || (SET().game !== false);
  b.innerHTML = svgIco(anyOn ? ICON.sound : ICON.soundOff);
}
function paintMicIcon() {
  const b = $('btnMic'); if (!b) return;
  const live = !!(V.on && !V.muted);
  b.innerHTML = svgIco(live ? ICON.mic : ICON.micOff);
}
function paintIcons() {
  const set = (id, path) => { const el = $(id); if (el) el.innerHTML = svgIco(path); };
  set('btnSettings', ICON.gear); set('btnEmoji', ICON.smile); set('btnQuick', ICON.chat);
  set('btnChatEmoji', ICON.smile);
  const ex = $('btnExit'); if (ex) ex.innerHTML = '<span class="exlbl">خروج</span>' + svgIco(ICON.x);
  paintSoundIcon(); paintMicIcon();
}
window.__paintIcons = paintIcons;

function SET() { return (S.profile && S.profile.settings) || {}; }
function rocketsOn() { return !!SET().rockets; }
function stonesOn() { return !!SET().stones; }
function paintStones() { const b = $('swStones'); if (b) b.classList.toggle('on', stonesOn()); }
function paintRockets() { const b = $('swRockets'); if (b) b.classList.toggle('on', rocketsOn()); }
function rocketCellsFor(g) {
  if (!g) return;
  g.rockets = rocketsOn();
  g.rocketCells = g.rockets ? makeRocketCells() : [];
  g.stones = stonesOn();
}
function sfxOn() { return SET().sfx !== false; }
function gameSfxOn() { return SET().game !== false; }
function voiceOn() { return SET().voice !== false; }
function chatOn() { return SET().chat !== false; }
const CLICK_AUDIO = new Audio('assets/click.wav'); CLICK_AUDIO.preload = 'auto'; CLICK_AUDIO.volume = 0.55;
function clickSfx() { if (!sfxOn()) return; try { CLICK_AUDIO.currentTime = 0; const p = CLICK_AUDIO.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
window.__clickSfx = clickSfx;
/* ---------- game sound set (dice, land, move, capture, turn, win) ---------- */
const SFX = {};
function sfxPlay(name, vol) {
  if (!gameSfxOn()) return;
  let a = SFX[name];
  if (!a) { try { a = new Audio('assets/' + name + '.wav'); a.preload = 'auto'; SFX[name] = a; } catch (e) { return; } }
  try { a.volume = (vol == null ? 1 : vol); a.currentTime = 0; const pr = a.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
}
function skinName() { return (S.profile && S.profile.diceSkin) || 'ice'; }
function landSfx() { sfxPlay('dice_land_' + skinName(), 0.85); }
function moveSfx() { sfxPlay('piece_move', 0.8); }
function captureSfx() { sfxPlay('capture', 0.9); }
function turnCue() { sfxPlay('turn', 0.7); setTimeout(() => sfxPlay('dice_shake', 0.4), 120); }
function winSfx() { sfxPlay('win', 0.8); }
function loseSfx() { sfxPlay('lose', 0.8); }
function yardCount(g) { let n = 0; ((g && g.tokens) || []).forEach(t => t.forEach(pp => { if (pp === -1) n++; })); return n; }
function boardSig(g) { return ((g && g.tokens) || []).map(t => t.join(',')).join('|'); }
window.__sfxPlay = sfxPlay;
function saveSet(patch) {
  const cur = Object.assign({ sfx: true, game: true, voice: true, chat: true }, SET(), patch);
  S.profile.settings = cur; saveProfile({ settings: cur }); paintSettings();
}
function paintSettings() {
  const s = Object.assign({ sfx: true, game: true, voice: true, chat: true }, SET());
  const map = { swSfx: s.sfx, swMusic: s.game, swVoice: s.voice, swChat: s.chat };
  Object.keys(map).forEach(id => { const el = $(id); if (el) el.classList.toggle('on', !!map[id]); });
  if (typeof paintSoundIcon === 'function') paintSoundIcon();
  const gm = $('btnGameMute'); if (gm) gm.classList.toggle('muteoff', !s.game);
  const ra = document.getElementById('remoteAudio'); if (ra) ra.muted = !s.voice;
  const cl = $('chatList'), cb = document.querySelector('.chatbar');
  if (cl) cl.style.display = s.chat ? '' : 'none';
  if (cb) cb.style.display = s.chat ? '' : 'none';
}
window.__paintSettings = paintSettings;
$('btnSettings').onclick = () => { clickSfx(); paintSettings(); go('settings'); };
$('btnSettingsBack').onclick = () => { clickSfx(); go(S.game ? 'game' : 'home'); };
$('swSfx').onclick = () => { const now = !(SET().sfx !== false); saveSet({ sfx: now }); if (now) clickSfx(); };
$('swMusic').onclick = () => { clickSfx(); saveSet({ game: !(SET().game !== false) }); };
$('swVoice').onclick = () => { clickSfx(); saveSet({ voice: !(SET().voice !== false) }); };
$('swChat').onclick = () => { clickSfx(); saveSet({ chat: !(SET().chat !== false) }); };
if ($('btnGameMute')) $('btnGameMute').onclick = () => {
  const now = !(SET().game !== false);
  saveSet({ game: now, sfx: now });
  if (now) clickSfx();
  toast(now ? 'صوت اللعبة رجع شغال' : 'صوت اللعبة مكتوم — المايك لوحده');
};
$('btnSound').onclick = () => {
  const anyOn = (SET().sfx !== false) || (SET().game !== false);
  saveSet({ sfx: !anyOn, game: !anyOn });
  if (!anyOn) clickSfx();
};

/* expressions + quick messages */
const EMOJIS = ['😀', '😂', '😍', '😎', '😭', '😡', '👍', '👏', '🔥', '💪', '🎲', '👑'];
const QUICKS = ['يلا نلعب', 'حظ سعيد', 'استنى شوية', 'أنا فايز', 'برافو', 'معلش'];
function openPanel(kind) {
  const grid = $('panelGrid'); if (!grid) return;
  grid.innerHTML = '';
  const items = kind === 'emoji' ? EMOJIS.map(e => ({ t: e, cls: '' })) : QUICKS.map(q => ({ t: q, cls: 'txt' }));
  items.forEach(it => {
    const b = document.createElement('button');
    b.className = 'pitem ' + it.cls; b.textContent = it.t;
    b.onclick = () => { clickSfx(); sendEmoji(it.t, kind); $('panel').classList.add('hidden'); };
    grid.appendChild(b);
  });
  $('panel').classList.remove('hidden');
}
function togglePanel(kind) {
  const p = $('panel'); if (!p) return;
  if (!p.classList.contains('hidden') && p.dataset.kind === kind) { p.classList.add('hidden'); return; }
  p.dataset.kind = kind; openPanel(kind);
}
$('btnEmoji').onclick = () => { clickSfx(); togglePanel('emoji'); };
$('btnQuick').onclick = () => { clickSfx(); togglePanel('quick'); };
$('btnChatEmoji').onclick = () => { clickSfx(); togglePanel('emoji'); };
function sendEmoji(text, kind) {
  const payload = { e: text, k: kind || 'emoji', ts: Date.now() };
  if (S.mode !== 'bot' && S.roomRef && S.room) { try { S.roomRef.child('emoji/' + S.mySeat).set(payload).catch(() => {}); } catch (e) {} }
  showBubble(S.mySeat, payload);
}
window.__sendEmoji = sendEmoji;
const BUBBLES = {};
function showBubble(seat, p) {
  BUBBLES[seat] = { p: p, until: Date.now() + 2600 };
  paintBubbles();
  setTimeout(() => { const b = BUBBLES[seat]; if (b && b.until <= Date.now()) { delete BUBBLES[seat]; paintBubbles(); } }, 2650);
}
function paintBubbles() {
  document.querySelectorAll('.pcard').forEach(card => {
    const ex = card.querySelector('.pbubble'); if (ex) ex.remove();
    const b = BUBBLES[+card.dataset.seat];
    if (!b || b.until <= Date.now()) return;
    const d = document.createElement('div');
    d.className = 'pbubble' + (b.p.k === 'quick' ? ' txt' : '');
    d.textContent = b.p.e; card.appendChild(d);
  });
}
window.__bubbles = BUBBLES;
window.__showBubble = showBubble;

/* real voice level meters (local mic + remote peer) */
const VM = { ctx: null, local: null, remote: null, timer: null };
function vmAttach(stream, which) {
  try {
    if (!VM.ctx) VM.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (VM.ctx.state === 'suspended') VM.ctx.resume().catch(() => {});
    const src = VM.ctx.createMediaStreamSource(stream);
    const an = VM.ctx.createAnalyser(); an.fftSize = 512; src.connect(an);
    VM[which] = an;
    if (!VM.timer) VM.timer = setInterval(vmTick, 120);
  } catch (e) {}
}
function vmLevel(an) {
  if (!an) return 0;
  const b = new Uint8Array(an.fftSize); an.getByteTimeDomainData(b);
  let sum = 0; for (let i = 0; i < b.length; i++) { const v = (b[i] - 128) / 128; sum += v * v; }
  return Math.min(1, Math.sqrt(sum / b.length) * 4);
}
function vmTick() {
  const lv = vmLevel(VM.local), rv = vmLevel(VM.remote);
  document.querySelectorAll('.pcard').forEach(c => {
    const i = c.querySelector('.pmeter i'); if (!i) return;
    const mine = (+c.dataset.seat === S.mySeat);
    i.style.width = Math.round((mine ? lv : rv) * 100) + '%';
  });
  const pm = document.querySelector('.pcard[data-seat="' + S.mySeat + '"] .pmic');
  if (pm) { pm.className = 'pmic ' + ((V.on && !V.muted) ? '' : 'off'); }
}
window.__vm = VM;

/* exit confirmation */
function askExit() { const b = $('confirmBox'); if (b) b.classList.remove('hidden'); }
function leaveMatch() {
  try { if (S.roomRef) S.roomRef.remove(); } catch (e) {}
  try { if (S.roomRef) S.roomRef.off(); } catch (e) {}
  try { if (S.chatRef) S.chatRef.off(); } catch (e) {}
  try { micOff(); } catch (e) {}
  S.mode = null; S.room = null; S.roomRef = null; S.chatRef = null; S.game = null;
  const b = $('confirmBox'); if (b) b.classList.add('hidden');
  go('home');
}
window.__leaveMatch = leaveMatch; window.__askExit = askExit;
$('btnConfirmNo').onclick = () => { clickSfx(); $('confirmBox').classList.add('hidden'); };
$('btnConfirmYes').onclick = () => { clickSfx(); leaveMatch(); };
$('btnLeaveFromSettings').onclick = () => { clickSfx(); askExit(); };
initPager();
try { renderFriendsBox(); } catch (e) {}
document.addEventListener('click', ev => {
  const p = $('panel');
  if (p && !p.classList.contains('hidden')) {
    if (!p.contains(ev.target) && !['btnEmoji', 'btnQuick', 'btnChatEmoji'].includes(ev.target.id)) p.classList.add('hidden');
  }
}, true);


/* ================= home v2: stake levels, gems, owner perks ================= */
const STAKES = [500, 1000, 2000, 5000];
let STAKE = 500;
function coinsNow() { return (S.profile && S.profile.coins) || 0; }
function renderStakes() {
  const box = $('stakeRow'); if (!box) return;
  const c = coinsNow();
  box.innerHTML = STAKES.map(v => `<button class="stake ${v === STAKE ? 'sel' : ''} ${c < v ? 'lock' : ''}" data-stake="${v}">${v}<span class="cur">عملة</span></button>`).join('');
  box.querySelectorAll('.stake').forEach(b => b.onclick = () => {
    const v = +b.dataset.stake;
    if (coinsNow() < v) return toast('محتاج ' + v + ' عملة عشان تلعب المستوى ده');
    STAKE = v; clickSfx(); renderStakes();
  });
  const h = $('stakeHint'); if (h) h.textContent = 'الكسبان ياخد ' + STAKE;
}
function gemForWin() {
  const p = S.profile || {};
  const day = new Date().toISOString().slice(0, 10);
  const n = (p.gemDay === day) ? (p.gemCount || 0) : 0;
  if (n >= 15) return { gemDay: day, gemCount: n };
  return { gems: (p.gems || 0) + 1, gemDay: day, gemCount: n + 1 };
}
window.__renderStakes = renderStakes;
window.__gemForWin = gemForWin;
if ($('btnMore')) $('btnMore').onclick = () => { clickSfx(); $('moreSheet').classList.remove('hidden'); };
if ($('btnMoreClose')) $('btnMoreClose').onclick = () => $('moreSheet').classList.add('hidden');
if ($('btnSettingsHome')) $('btnSettingsHome').onclick = () => { $('moreSheet').classList.add('hidden'); go('settings'); };
if ($('btnStore')) $('btnStore').onclick = () => { clickSfx(); renderStore(); go('store'); };
if ($('btnProfile')) $('btnProfile').onclick = () => { clickSfx(); renderFriends(); go('profile'); };
if ($('btnQuests')) $('btnQuests').onclick = () => { clickSfx(); ensureDaily(); renderTasks(); go('tasks'); };
renderStakes();


/* ================= owner perks + collection loop ================= */
const OWNER_FRAMES = [{ id: 6, name: 'ذهبي ملكي' }, { id: 7, name: 'ألماس' }, { id: 8, name: 'زمرد' }];
function pickOwnerFrame(id) {
  if (!(S.profile && S.profile.owner)) return;
  saveProfile({ frame: id }); paintProfile(); toast('الإطار اتغير');
}
window.pickOwnerFrame = pickOwnerFrame;
function renderOwnerBox() {
  const box = $('ownerBox'); if (!box) return;
  const on = !!(S.profile && S.profile.owner);
  box.style.display = on ? '' : 'none';
  if (!on) return;
  box.innerHTML = '<div style="font-weight:800;margin-bottom:8px">حاجات صاحب اللعبة — مش في المتجر</div>'
    + '<div class="row" style="flex-wrap:wrap;gap:10px">'
    + OWNER_FRAMES.map(f => '<div class="mini ' + (S.profile.frame === f.id ? 'sel' : '') + '" onclick="pickOwnerFrame(' + f.id + ')"><img src="assets/frame_' + f.id + '.png" style="width:58px;height:58px;border-radius:50%;display:block;margin:0 auto 4px">' + f.name + '</div>').join('')
    + '<div class="mini ' + (S.profile.titleId === 'owner' ? 'sel' : '') + '" onclick="pickTitle(\'owner\')">لقب<br>صاحب اللودو</div>'
    + '</div><div class="sub" style="margin-top:8px">رصيدك مفتوح: تقدر تجيب أي حاجة من غير ما تدفع من جيبك.</div>';
}
function collectibles() {
  const out = [];
  SKINS.forEach(k => out.push({ kind: 'skin', id: k.id, name: 'زهر ' + k.name, price: k.price || 0, cur: k.cur || 'coins', owned: ownsSkin(k.id), img: 'assets/hd_' + k.id + '_1.png' }));
  FRAMES.forEach(f => out.push({ kind: 'frame', id: f.id, name: 'إطار ' + f.name, price: f.price || 0, cur: f.cur || 'coins', owned: frameOwned(f.id), img: 'assets/frame_' + f.id + '.png' }));
  if (S.profile && S.profile.owner) OWNER_FRAMES.forEach(f => out.push({ kind: 'frame', id: f.id, name: 'إطار ' + f.name, price: 0, cur: 'owner', owned: true, img: 'assets/frame_' + f.id + '.png' }));
  TITLES.forEach(t => out.push({ kind: 'title', id: t.id, name: 'لقب ' + t.name, price: t.price || 0, cur: t.cur || 'coins', owned: ownsTitle(t.id), img: '' }));
  NAME_STYLES.forEach(n => out.push({ kind: 'name', id: n.id, name: 'اسم ' + n.name, price: n.price || 0, cur: n.cur || 'coins', owned: ownsNameStyle(n.id), img: '' }));
  BOARD_FRAMES.forEach(b => out.push({ kind: 'bframe', id: b.id, name: 'إطار لوحة ' + b.name, price: b.price || 0, cur: b.cur || 'coins', owned: ownsBoardFrame(b.id), img: '' }));
  return out;
}
function renderCollect() {
  const box = $('collectBox'); if (!box || !S.profile) return;
  const all = collectibles();
  const owned = all.filter(x => x.owned).length;
  const left = all.filter(x => !x.owned && x.price > 0).sort((a, b) => a.price - b.price);
  const next = left[0];
  const bal = c => (c === 'gems' ? (S.profile.gems || 0) : (S.profile.coins || 0));
  let inner = '<div class="secttl">المجموعة الجاية <span class="hintx">جمعت ' + owned + ' من ' + all.length + '</span></div>';
  if (!next) {
    inner += '<div class="sub">جمعت كل حاجة في المتجر 👑</div>';
  } else {
    const b = bal(next.cur), pct = Math.max(3, Math.min(100, Math.round(b / next.price * 100)));
    inner += '<div class="collectrow">'
      + (next.img ? '<img class="cimg" src="' + next.img + '">' : '<div class="cimg ph">🏷</div>')
      + '<div class="cinfo"><b>' + next.name + '</b><i>' + next.price + (next.cur === 'gems' ? ' جوهرة' : ' عملة') + ' · عندك ' + b + '</i>'
      + '<div class="cbar"><span style="width:' + pct + '%"></span></div></div>'
      + '<button class="btn sm gold" id="btnCollectGo" style="margin:0">المتجر</button>'
      + '</div>';
  }
  box.innerHTML = inner;
  const g = $('btnCollectGo'); if (g) g.onclick = () => { clickSfx(); renderStore(); go('store'); };
}
window.renderCollect = renderCollect;
