/* Ludo rules engine - board 15x15, 4 players, 4 tokens each */
const PATH = [
 [1,6],[2,6],[3,6],[4,6],[5,6],
 [6,5],[6,4],[6,3],[6,2],[6,1],[6,0],
 [7,0],
 [8,0],[8,1],[8,2],[8,3],[8,4],[8,5],
 [9,6],[10,6],[11,6],[12,6],[13,6],[14,6],
 [14,7],
 [14,8],[13,8],[12,8],[11,8],[10,8],[9,8],
 [8,9],[8,10],[8,11],[8,12],[8,13],[8,14],
 [7,14],
 [6,14],[6,13],[6,12],[6,11],[6,10],[6,9],
 [5,8],[4,8],[3,8],[2,8],[1,8],[0,8],
 [0,7],
 [0,6]
];
const STARTS = [0, 13, 26, 39];
const COLORS = ['red','green','yellow','blue'];
const HOME_PATH = [
 [[1,7],[2,7],[3,7],[4,7],[5,7]],
 [[7,1],[7,2],[7,3],[7,4],[7,5]],
 [[13,7],[12,7],[11,7],[10,7],[9,7]],
 [[7,13],[7,12],[7,11],[7,10],[7,9]]
];
const SAFE = new Set([0,8,13,21,26,34,39,47]);
const YARD = [
 [[1.6,1.6],[3.4,1.6],[1.6,3.4],[3.4,3.4]],
 [[9.6,1.6],[11.4,1.6],[9.6,3.4],[11.4,3.4]],
 [[9.6,9.6],[11.4,9.6],[9.6,11.4],[11.4,11.4]],
 [[1.6,9.6],[3.4,9.6],[1.6,11.4],[3.4,11.4]]
];
const FINISH = 56;

function newState(n = 4) {
  const tokens = [];
  for (let p = 0; p < 4; p++) tokens.push([-1, -1, -1, -1]);
  return { turn: 0, dice: null, tokens, players: n, winner: null, log: [], six: 0 };
}
function abs(p, steps) { return (STARTS[p] + steps) % 52; }
function cellOf(p, t, pos) {
  if (pos === -1) return null;
  if (pos >= FINISH) return [7, 7];
  if (pos > 50) return HOME_PATH[p][pos - 51];
  return PATH[abs(p, pos)];
}
function legalMoves(st, p, roll) {
  const out = [];
  if (st.turn !== p || st.winner != null) return out;
  const tk = st.tokens[p];
  for (let i = 0; i < 4; i++) {
    const pos = tk[i];
    if (pos >= FINISH) continue;
    if (pos === -1) { if (roll === 6) out.push(i); continue; }
    if (st.stones && roll === 6 && tk.indexOf(-1) >= 0) continue;
    if (pos + roll <= FINISH) out.push(i);
  }
  return out;
}
function applyMove(st, p, i, roll) {
  const s = JSON.parse(JSON.stringify(st));
  const tk = s.tokens[p];
  let captured = false;
  if (tk[i] === -1) tk[i] = 0;
  else tk[i] += roll;
  let pos = tk[i];
  let finished = false;
  if (pos >= 0 && pos <= 50) {
    const a = abs(p, pos);
    if (!SAFE.has(a)) {
      for (let q = 0; q < 4; q++) {
        if (q === p) continue;
        for (let j = 0; j < 4; j++) {
          const op = s.tokens[q][j];
          if (op >= 0 && op <= 50 && abs(q, op) === a) { s.tokens[q][j] = -1; captured = true; }
        }
      }
    }
  }
  s.lastRocket = null;
  if (s.rockets && s.rocketCells && s.rocketCells.length) {
    const ev = rocketTrigger(s, p, i);
    if (ev) { s.lastRocket = ev; pos = tk[i]; captured = captured || ev.kind === 'hit'; }
  }
  if (pos === FINISH) finished = true;
  const allHome = s.tokens[p].every(v => v >= FINISH);
  if (allHome) {
    if (s.teams) {
      const mate = (p + 2) % 4;
      if (s.tokens[mate].every(t => t === FINISH)) s.winner = p;
    } else s.winner = p;
  }
  s.dice = null;
  s.lastCapture = captured;
  const again = roll === 6 || captured || finished;
  if ((!again && !allHome) || (allHome && s.winner == null)) {
    const seats = (s.seats && s.seats.length) ? s.seats : [0, 1, 2, 3];
    const done = q => (s.tokens[q] || []).every(t => t === FINISH);
    let idx = seats.indexOf(s.turn), next = s.turn;
    for (let k = 1; k <= seats.length; k++) {
      const cand = seats[(idx + k) % seats.length];
      if (!done(cand)) { next = cand; break; }
    }
    s.turn = next;
  }
  return s;
}
function makeRocketCells(n) {
  n = n || 8;
  const banned = new Set();
  SAFE.forEach(v => banned.add(v));
  for (let p = 0; p < 4; p++) for (let k = 46; k <= 50; k++) banned.add(abs(p, k));
  const pool = [];
  for (let c = 0; c < 52; c++) if (!banned.has(c)) pool.push(c);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
  return pool.slice(0, n).sort((a, b) => a - b);
}
function rocketTrigger(s, p, i) {
  const tk = s.tokens[p];
  const pos = tk[i];
  if (pos < 0 || pos > 50) return null;
  const a = abs(p, pos);
  if (s.rocketCells.indexOf(a) < 0) return null;
  let victim = null, best = 99;
  for (let q = 0; q < 4; q++) {
    if (q === p) continue;
    if (s.teams && (q % 2) === (p % 2)) continue;
    for (let j = 0; j < 4; j++) {
      const op = s.tokens[q][j];
      if (op >= 0 && op <= 50) {
        const d = (abs(q, op) - a + 52) % 52;
        if (d > 0 && d < best) { best = d; victim = [q, j]; }
      }
    }
  }
  const doHit = victim && Math.random() < 0.5;
  if (doHit) {
    s.tokens[victim[0]][victim[1]] = -1;
    return { kind: 'hit', p: p, seat: victim[0], cell: a };
  }
  const step = 4 + Math.floor(Math.random() * 5);
  tk[i] = Math.min(FINISH, pos + step);
  return { kind: 'fly', p: p, cell: a, to: tk[i] };
}
function rollDice() { return 1 + Math.floor(Math.random() * 6); }
if (typeof module !== 'undefined') module.exports = { PATH, STARTS, COLORS, HOME_PATH, SAFE, YARD, FINISH, newState, legalMoves, applyMove, rollDice, cellOf, abs, makeRocketCells };
