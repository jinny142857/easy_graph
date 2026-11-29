// 사건 6종의 문제 만들기와 오개념 진단
import { esc, rnd, pick, shuffle, decompose, valueOf, iconTotal, minimal, graphHTML, tableHTML, legendHTML, icons } from './graph.js';
import { TYPE_NAMES } from './data.js';

/* ---------- 공통 ---------- */
const LEGENDS = {
  1: [{ u: [10, 1], min: 11, max: 49 }],
  2: [{ u: [10, 1], min: 10, max: 79 }],
  3: [{ u: [10, 1], min: 12, max: 89 }, { u: [5, 1], min: 6, max: 34 }],
  4: [{ u: [100, 10], min: 110, max: 490 }, { u: [50, 10], min: 60, max: 240 }, { u: [10, 5, 1], min: 6, max: 49 }],
  5: [{ u: [100, 10], min: 120, max: 690 }, { u: [50, 10], min: 60, max: 290 }, { u: [10, 5, 1], min: 11, max: 59 }]
};
const isTen = u => u.length === 2 && u[0] === 10 && u[1] === 1;
// 받침 있으면 a, 없으면 b
export const josa = (w, a, b) => { const c = String(w).trim().slice(-1).charCodeAt(0); if (c < 0xac00 || c > 0xd7a3) return w + b; return w + ((c - 0xac00) % 28 ? a : b); };

// 그림그래프의 특징·좋은 점을 묻는 개념 문항(G1에서 섞여 나옴)
const CONCEPTS = [
  { q: '표 대신 그림그래프로 나타내면 좋은 점은 무엇일까요?', a: '어디가 더 많고 적은지 한눈에 비교하기 쉬워요',
    wrong: ['숫자를 세지 않아도 정확한 수를 알 수 있어요', '표보다 더 빨리 만들 수 있어요', '그림을 예쁘게 꾸밀 수 있어요'] },
  { q: '그림그래프를 한눈에 보았을 때 가장 먼저 알 수 있는 것은 무엇인가요?', a: '어느 것이 많고 적은지',
    wrong: ['정확히 몇 개인지 계산한 값', '누가 조사했는지', '언제 조사했는지'] },
  { q: '그림그래프에서 큰 그림과 작은 그림을 다르게 그리는 까닭은 무엇일까요?', a: '그림을 적게 그리고도 큰 수를 나타낼 수 있어서',
    wrong: ['그림을 더 예쁘게 꾸밀 수 있어서', '색을 다르게 칠하기 위해서', '그래프를 더 크게 만들기 위해서'] }
];

function vals(L, n) {
  const step = L.u[L.u.length - 1], lo = Math.ceil(L.min / step), hi = Math.floor(L.max / step), s = new Set();
  let g = 0; while (s.size < n && g++ < 800) s.add(rnd(lo, hi) * step);
  return [...s];
}
function makeSet(bank, lv, n, L) {
  L = L || pick(LEGENDS[lv]);
  const b = pick(bank);
  const names = b.items.slice(0, Math.min(n, b.items.length));
  const values = vals(L, names.length);
  return { title: b.title, itemWord: b.itemWord, qtyWord: b.qtyWord, unitWord: b.unit, emoji: b.emoji, names, values, units: L.u, rows: values.map(v => decompose(v, L.u)) };
}
const g0 = s => ({ title: s.title, itemWord: s.itemWord, qtyWord: s.qtyWord, unitWord: s.unitWord, emoji: s.emoji, names: s.names, units: s.units, rows: s.rows });
const lab = (k, len) => k === 0 ? '큰' : k === len - 1 ? '작은' : '중간';
const unitText = s => s.units.map((u, k) => `${lab(k, s.units.length)} 그림 1개 = ${u}${s.unitWord}`).join(', ');
const numInput = (st, label) => `<label class="lbl" for="ans">${esc(label || '답')}</label><div class="ansrow"><input id="ans" type="text" inputmode="numeric" pattern="[0-9]*" data-f="ans" value="${esc(st.ans ?? '')}" autocomplete="off"><span class="unitw">${esc(st._unit || '')}</span></div>`;
const choices = (st, list) => `<div class="choices">${list.map((t, i) => `<button class="choice ${st.choice === i ? 'on' : ''}" data-act="choice" data-i="${i}">${esc(t)}</button>`).join('')}</div>`;
const numReady = st => st.ans !== undefined && st.ans !== '' && !isNaN(+st.ans);

// 읽기 오답 진단
function diagRead(ans, value, counts, units) {
  if (ans === value) return null;
  if (ans === iconTotal(counts)) return 'M1';
  if (units.length === 2 && ans === counts[1] * units[0] + counts[0] * units[1]) return 'M3';
  if (!isTen(units)) {
    const assumed = units.length === 3 ? counts[0] * 10 + counts[1] + counts[2] : counts[0] * 10 + counts[1];
    if (ans === assumed) return 'M4';
  }
  return 'M6';
}
// 도장 오답 진단 (한 줄)
function diagRow(row, value, units) {
  const v = valueOf(row, units);
  if (v === value) return minimal(row, units) ? null : 'M5';
  const right = decompose(value, units);
  if (units.length === 2 && row[0] === right[1] && row[1] === right[0]) return 'M3';
  if (!isTen(units) && units.length === 2 && row[0] === Math.floor(value / 10) && row[1] === value % 10) return 'M4';
  return Math.abs(v - value) <= units[0] ? 'M6' : 'M8';
}
const rowsText = s => s.names.map((n, i) => `${n} ${s.values[i]}${s.unitWord} → ${s.rows[i].map((c, k) => `${k === 0 ? '큰' : k === s.units.length - 1 ? '작은' : '중간'} ${c}개`).join(', ')}`).join('\n');

/* ---------- G1 목격 기록 판독: 그래프 읽기 ---------- */
function G1(bank, lv) {
  const s = makeSet(bank, lv, lv <= 2 ? 4 : 5);
  const kinds = lv === 1 ? ['read', 'read', 'most']
    : lv === 2 ? ['read', 'most', 'concept']
    : lv === 3 ? ['read', 'most', 'diff', 'concept']
    : lv === 4 ? ['read', 'most', 'diff', 'concept'] : ['diff', 'sum', 'most', 'read', 'concept'];
  const kind = pick(kinds), i = rnd(0, s.names.length - 1);
  let prompt, ans, ready = numReady, right, check;
  const base = { game: 'G1', lv, type: TYPE_NAMES.G1, left: () => graphHTML(g0(s)) };
  if (kind === 'concept') {
    const c = pick(CONCEPTS), opts = shuffle([c.a, ...c.wrong]), correct = opts.indexOf(c.a);
    return { ...base, prompt: c.q, init: () => ({}), right: st => choices(st, opts), ready: st => st.choice != null,
      check: st => st.choice === correct ? { ok: true, explain: c.a } : { ok: false, mis: null, explain: `정답은 "${c.a}"예요.` } };
  }
  if (kind === 'read') {
    prompt = `${s.names[i]}의 ${josa(s.qtyWord, '은', '는')} 몇 ${s.unitWord}인가요?`;
    return { ...base, prompt, init: () => ({ _unit: s.unitWord }), right: st => numInput(st), ready,
      check: st => { const a = +st.ans, m = diagRead(a, s.values[i], s.rows[i], s.units); return { ok: !m, mis: m, explain: `범례: ${unitText(s)}\n${s.names[i]}: ${s.values[i]}${s.unitWord}` }; } };
  }
  if (kind === 'most') {
    const most = Math.random() < .5, target = most ? s.values.indexOf(Math.max(...s.values)) : s.values.indexOf(Math.min(...s.values));
    prompt = `${josa(s.qtyWord, '이', '가')} 가장 ${most ? '많은' : '적은'} ${josa(s.itemWord, '은', '는')} 어디인가요?`;
    return { ...base, prompt, init: () => ({}), right: st => choices(st, s.names), ready: st => st.choice != null,
      check: st => {
        if (st.choice === target) return { ok: true, explain: `${s.names[target]}: ${s.values[target]}${s.unitWord}` };
        const ic = s.rows.map(iconTotal), byIcon = most ? ic.indexOf(Math.max(...ic)) : ic.indexOf(Math.min(...ic));
        const opposite = most ? s.values.indexOf(Math.min(...s.values)) : s.values.indexOf(Math.max(...s.values));
        const m = st.choice === byIcon ? 'M2' : st.choice === opposite ? 'M7' : 'M6';
        return { ok: false, mis: m, explain: s.names.map((n, k) => `${n} ${s.values[k]}${s.unitWord}`).join(', ') };
      } };
  }
  if (kind === 'diff') {
    let a = rnd(0, s.names.length - 1), b; do { b = rnd(0, s.names.length - 1); } while (b === a);
    if (s.values[a] < s.values[b]) [a, b] = [b, a];
    const d = s.values[a] - s.values[b];
    prompt = `${josa(s.names[a], '은', '는')} ${s.names[b]}보다 ${josa(s.qtyWord, '이', '가')} 몇 ${s.unitWord} 더 많은가요?`;
    return { ...base, prompt, init: () => ({ _unit: s.unitWord }), right: st => numInput(st), ready,
      check: st => { const x = +st.ans; if (x === d) return { ok: true, explain: `${s.values[a]} − ${s.values[b]} = ${d}` };
        const m = x === iconTotal(s.rows[a]) - iconTotal(s.rows[b]) ? 'M1' : x === s.values[a] + s.values[b] ? 'M7' : 'M6';
        return { ok: false, mis: m, explain: `${s.names[a]} ${s.values[a]}${s.unitWord}, ${s.names[b]} ${s.values[b]}${s.unitWord}\n${s.values[a]} − ${s.values[b]} = ${d}` }; } };
  }
  // sum
  const tot = s.values.reduce((x, y) => x + y, 0);
  prompt = `${s.itemWord}별 ${josa(s.qtyWord, '을', '를')} 모두 더하면 몇 ${s.unitWord}인가요?`;
  return { ...base, prompt, init: () => ({ _unit: s.unitWord }), right: st => numInput(st), ready,
    check: st => { const x = +st.ans; if (x === tot) return { ok: true, explain: `${s.values.join(' + ')} = ${tot}` };
      const m = x === s.rows.reduce((p, r) => p + iconTotal(r), 0) ? 'M1' : 'M6';
      return { ok: false, mis: m, explain: `${s.values.join(' + ')} = ${tot}` }; } };
}

/* ---------- G2 증거 도장 찍기: 표 → 그래프 (새로 찍기 / 위조범이 바꾼 도장 고치기) ---------- */
function wrongRowFor(r, units) {
  if (units.length === 2 && r[0] !== r[1] && Math.random() < .5) return [r[1], r[0]];
  const k = Math.random() < .5 ? 0 : units.length - 1;
  const w = [...r];
  if (w[k] > 0 && Math.random() < .5) w[k] -= 1; else w[k] += 1;
  return w;
}
function G2(bank, lv) {
  const s = makeSet(bank, lv, lv === 1 ? 3 : lv === 2 ? 4 : 5);
  const kind = lv === 1 ? 'make' : pick(['make', 'make', 'fix']);
  let fixRow = -1, startRows = null;
  if (kind === 'fix') {
    fixRow = rnd(0, s.names.length - 1);
    startRows = s.rows.map((r, i) => i === fixRow ? wrongRowFor(r, s.units) : [...r]);
  }
  return {
    game: 'G2', lv, type: TYPE_NAMES.G2,
    prompt: kind === 'fix'
      ? `위조범이 도장 하나를 몰래 바꿔치기했어요! 표와 다른 줄을 찾아 고치세요.`
      : `표를 보고 그림그래프를 완성하세요. ＋를 눌러 도장을 찍고, −로 지워요.`,
    init: () => ({ rows: startRows ? startRows.map(r => [...r]) : s.names.map(() => s.units.map(() => 0)) }),
    left: st => graphHTML({ ...g0(s), rows: st.rows, stamp: !st.done, marks: st.marks }),
    right: () => tableHTML({ itemWord: s.itemWord, qtyWord: s.qtyWord, unitWord: s.unitWord, names: s.names, values: s.values }) + `<div class="legendbox"><b>범례</b><p>${esc(unitText(s))}</p></div>`,
    ready: st => st.rows.some(r => iconTotal(r) > 0),
    check: st => {
      let mis = null; const marks = {};
      st.rows.forEach((r, i) => { const m = diagRow(r, s.values[i], s.units); marks[i] = m ? 'bad' : 'ok'; if (m && !mis) mis = m; });
      st.marks = marks;
      return { ok: !mis, mis, explain: rowsText(s) };
    }
  };
}

/* ---------- G3 암호 바꾸기: 그래프 ↔ 표 ---------- */
function G3(bank, lv) {
  const s = makeSet(bank, lv, lv <= 2 ? 4 : 5);
  if (lv === 1 || Math.random() < .5) {
    return {
      game: 'G3', lv, type: TYPE_NAMES.G3,
      prompt: `그림그래프를 보고 표를 완성하세요.`,
      init: () => ({ tin: {} }),
      left: () => graphHTML(g0(s)),
      right: st => tableHTML({ itemWord: s.itemWord, qtyWord: s.qtyWord, unitWord: s.unitWord, names: s.names, inputs: { id: 'tin', vals: st.tin, marks: st.marks } }),
      ready: st => s.names.every((_, i) => st.tin[i] !== undefined && st.tin[i] !== ''),
      check: st => {
        let mis = null; const marks = {};
        s.names.forEach((_, i) => { const m = diagRead(+st.tin[i], s.values[i], s.rows[i], s.units); marks[i] = m ? 'bad' : 'ok'; if (m && !mis) mis = m === 'M6' ? 'M8' : m; });
        st.marks = marks;
        return { ok: !mis, mis, explain: `범례: ${unitText(s)}\n` + s.names.map((n, i) => `${n} ${s.values[i]}${s.unitWord}`).join(', ') };
      }
    };
  }
  // 표 → 알맞은 그래프 고르기
  const wrongs = [];
  const r2 = s.rows.map(r => [...r]);
  const swapRow = s.units.length === 2 ? s.rows.findIndex(r => r[0] !== r[1]) : -1;
  if (swapRow >= 0) { const w = s.rows.map(r => [...r]); w[swapRow] = [w[swapRow][1], w[swapRow][0]]; wrongs.push({ rows: w, mis: 'M3' }); }
  const ug = s.rows.findIndex(r => r[0] > 0);
  if (ug >= 0 && s.units.length === 2) { const w = s.rows.map(r => [...r]); w[ug] = [w[ug][0] - 1, w[ug][1] + s.units[0] / s.units[1]]; wrongs.push({ rows: w, mis: 'M5' }); }
  if (!isTen(s.units) && s.units.length === 2) { const w = s.values.map(v => [Math.floor(v / 10), v % 10]); if (w.join('|') !== s.rows.join('|')) wrongs.push({ rows: w, mis: 'M4' }); }
  { const w = s.rows.map(r => [...r]); const k = rnd(0, w.length - 1); w[k][0] += 1; wrongs.push({ rows: w, mis: 'M8' }); }
  const opts = shuffle([{ rows: r2, mis: null }, ...shuffle(wrongs).slice(0, 2)]);
  const labels = ['가', '나', '다'];
  return {
    game: 'G3', lv, type: TYPE_NAMES.G3,
    prompt: `표를 바르게 나타낸 그림그래프를 고르세요.`,
    init: () => ({}),
    left: st => `<div class="opts3">${opts.map((o, i) => `<button class="gopt ${st.choice === i ? 'on' : ''}" data-act="choice" data-i="${i}" aria-label="${labels[i]} 그래프 고르기"><span class="glab">${labels[i]}</span>${graphHTML({ ...g0(s), title: '', rows: o.rows })}</button>`).join('')}</div>`,
    right: () => tableHTML({ itemWord: s.itemWord, qtyWord: s.qtyWord, unitWord: s.unitWord, names: s.names, values: s.values }),
    ready: st => st.choice != null,
    check: st => { const o = opts[st.choice]; const ri = opts.findIndex(x => !x.mis); return { ok: !o.mis, mis: o.mis, explain: `정답은 ${labels[ri]} 그래프예요.\n${rowsText(s)}` }; }
  };
}

/* ---------- G4 가짜 그래프를 찾아라: 오류 찾기 ---------- */
const REASONS = [
  { m: 'M3', t: '큰 그림과 작은 그림의 수가 서로 바뀌었어요' },
  { m: 'M5', t: '작은 그림을 큰 그림으로 묶지 않았어요' },
  { m: 'M8', t: '그림을 빠뜨리거나 더 그려서 표의 수와 달라요' },
  { m: 'M4', t: '범례를 보지 않고 10과 1로 그렸어요' }
];
function G4(bank, lv) {
  let s, type, row, w;
  for (let tries = 0; tries < 30; tries++) {
    s = makeSet(bank, lv, lv <= 2 ? 4 : 5);
    const types = lv === 1 ? ['M8'] : lv === 2 ? ['M8', 'M3'] : lv === 3 ? ['M8', 'M3', 'M5'] : ['M8', 'M3', 'M5', 'M4'];
    type = pick(types); w = s.rows.map(r => [...r]); row = rnd(0, w.length - 1);
    const r = w[row];
    if (type === 'M3') { if (s.units.length !== 2 || r[0] === r[1]) continue; w[row] = [r[1], r[0]]; }
    else if (type === 'M5') { if (s.units.length !== 2 || r[0] === 0) continue; w[row] = [r[0] - 1, r[1] + s.units[0] / s.units[1]]; }
    else if (type === 'M4') { if (isTen(s.units) || s.units.length !== 2) continue; const v = s.values[row]; const a = [Math.floor(v / 10), v % 10]; if (a.join() === r.join()) continue; w[row] = a; }
    else { const k = Math.random() < .5 ? 0 : s.units.length - 1; if (r[k] > 0 && Math.random() < .5) r[k] -= 1; else r[k] += 1; }
    break;
  }
  const askReason = lv >= 3;
  const reasons = REASONS.filter(x => lv >= 4 || x.m !== 'M4');
  return {
    game: 'G4', lv, type: TYPE_NAMES.G4,
    prompt: askReason ? `표와 다르게 그린 가짜 줄을 그래프에서 누르고, 무엇이 틀렸는지 고르세요.` : `표와 다르게 그린 가짜 줄을 그래프에서 눌러 고르세요.`,
    init: () => ({}),
    left: st => graphHTML({ ...g0(s), rows: w, pickRow: !st.done, picked: st.row, marks: st.marks }),
    right: st => tableHTML({ itemWord: s.itemWord, qtyWord: s.qtyWord, unitWord: s.unitWord, names: s.names, values: s.values }) +
      `<p class="sel">고른 줄: <b>${st.row != null ? esc(s.names[st.row]) : '아직 안 골랐어요'}</b></p>` +
      (askReason ? `<span class="lbl">무엇이 틀렸나요?</span><div class="choices col">${reasons.map((x, i) => `<button class="choice ${st.reason === i ? 'on' : ''}" data-act="reason" data-i="${i}">${esc(x.t)}</button>`).join('')}</div>` : ''),
    ready: st => st.row != null && (!askReason || st.reason != null),
    check: st => {
      st.marks = { [row]: 'bad' };
      const explain = `가짜 줄은 ${josa(s.names[row], '이에요', '예요')}. 표의 수 ${s.values[row]}${s.unitWord} → ${s.rows[row].map((c, k) => `${lab(k, s.units.length)} 그림 ${c}개`).join(', ')}가 맞아요.\n틀린 까닭: ${REASONS.find(x => x.m === type).t}`;
      if (st.row !== row) return { ok: false, mis: 'M8', explain };
      if (askReason && reasons[st.reason].m !== type) return { ok: false, mis: type, explain };
      return { ok: true, explain };
    }
  };
}

/* ---------- G5 현장 조사 기록: 자료 세기 → 표 → 그래프 ---------- */
function G5(bank, lv) {
  const b = pick(bank);
  const n = lv === 1 ? 3 : lv === 2 ? 4 : lv === 3 ? 4 : 5, N = [12, 16, 20, 26, 32][lv - 1];
  const names = b.items.slice(0, n);
  const counts = names.map(() => 1); for (let k = n; k < N; k++) counts[rnd(0, n - 1)]++;
  const cards = shuffle(counts.flatMap((c, i) => Array(c).fill(i)));
  const withGraph = lv >= 3, units = [5, 1];
  const s = { title: b.title, itemWord: b.itemWord, qtyWord: b.qtyWord, unitWord: b.unit, emoji: b.emoji, names, values: counts, units, rows: counts.map(v => decompose(v, units)) };
  const dot = i => `<span class="cd c${i}"></span>`;
  return {
    game: 'G5', lv, type: TYPE_NAMES.G5,
    prompt: withGraph ? `탐문 기록 카드를 하나씩 눌러 ✓하며 세어 표를 완성하고, 그림그래프로 나타내세요.` : `탐문 기록 카드를 하나씩 눌러 ✓하며 세어 표를 완성하세요.`,
    init: () => ({ tin: {}, cards: {}, phase: 'table', rows: names.map(() => units.map(() => 0)) }),
    left: st => `<div class="cardsbox"><p class="mute sm">탐문 기록 카드 ${cards.length}장 · ✓ ${Object.values(st.cards).filter(Boolean).length}장</p><div class="cards">${cards.map((c, i) => `<button class="rc ${st.cards[i] ? 'on' : ''}" data-act="card" data-i="${i}">${dot(c)}${esc(names[c])}</button>`).join('')}</div></div>` +
      (st.phase === 'graph' ? graphHTML({ ...g0(s), rows: st.rows, stamp: !st.done, marks: st.gmarks }) : ''),
    right: st => (st.phase === 'graph' ? '<p class="okline">표 완성! 이제 범례를 보고 그래프에 도장을 찍어요.</p>' : '') +
      (st.phase === 'table' ? tableHTML({ itemWord: s.itemWord, qtyWord: s.qtyWord, unitWord: s.unitWord, names, inputs: { id: 'tin', vals: st.tin, marks: st.marks }, sum: 'input' }) : tableHTML({ itemWord: s.itemWord, qtyWord: s.qtyWord, unitWord: s.unitWord, names, values: counts, sum: cards.length })) +
      (withGraph ? `<div class="legendbox"><b>범례</b><p>${esc(unitText(s))}</p></div>` : ''),
    ready: st => st.phase === 'table' ? names.every((_, i) => st.tin[i] !== undefined && st.tin[i] !== '') && st.tin.sum !== undefined && st.tin.sum !== '' : st.rows.some(r => iconTotal(r) > 0),
    check: st => {
      if (st.phase === 'table') {
        const marks = {}; let bad = false;
        names.forEach((_, i) => { const ok = +st.tin[i] === counts[i]; marks[i] = ok ? 'ok' : 'bad'; if (!ok) bad = true; });
        const sumOk = +st.tin.sum === cards.length; marks.sum = sumOk ? 'ok' : 'bad';
        st.marks = marks;
        if (bad || !sumOk) return { ok: false, mis: 'M6', explain: names.map((nm, i) => `${nm} ${counts[i]}`).join(', ') + ` · 합계 ${cards.length}` };
        if (withGraph) { st.phase = 'graph'; return { partial: true }; }
        return { ok: true, explain: `합계 ${cards.length}장이 카드 수와 같아요.` };
      }
      let mis = null; const gm = {};
      st.rows.forEach((r, i) => { const m = diagRow(r, counts[i], units); gm[i] = m ? 'bad' : 'ok'; if (m && !mis) mis = m; });
      st.gmarks = gm;
      return { ok: !mis, mis, explain: rowsText(s) };
    }
  };
}

/* ---------- G6 미궁 사건: 조건 추리 ---------- */
function G6(bank, lv) {
  const L = lv === 3 ? pick(LEGENDS[3]) : lv >= 4 ? pick(LEGENDS[lv].filter(x => x.u.length === 2)) : LEGENDS[1][0];
  const n = lv === 1 ? 3 : 4;
  let s, hidden, conds, target, answer;
  for (let t = 0; t < 40; t++) {
    s = makeSet(bank, lv, n, L);
    const tot = s.values.reduce((a, c) => a + c, 0), U = s.unitWord;
    if (lv === 1 || lv === 3) { const h = rnd(0, n - 1); hidden = [h]; target = h; answer = s.values[h];
      conds = [`${s.itemWord}별 ${josa(s.qtyWord, '을', '를')} 모두 더하면 ${tot}${U}예요.`]; break; }
    if (lv === 2) { const h = rnd(0, n - 1); let o; do { o = rnd(0, n - 1); } while (o === h); const d = s.values[h] - s.values[o]; if (d === 0) continue;
      hidden = [h]; target = h; answer = s.values[h];
      conds = [`${josa(s.names[h], '은', '는')} ${s.names[o]}보다 ${Math.abs(d)}${U} ${d > 0 ? '더 많아요' : '더 적어요'}.`]; break; }
    // 두 곳이 숨겨짐: 합계 + 차이
    const a = rnd(0, n - 1); let b; do { b = rnd(0, n - 1); } while (b === a);
    const d = s.values[a] - s.values[b]; if (d <= 0) continue;
    hidden = [a, b]; target = Math.random() < .5 ? a : b; answer = s.values[target];
    conds = [`${s.itemWord}별 ${josa(s.qtyWord, '을', '를')} 모두 더하면 ${tot}${U}예요.`, `${josa(s.names[a], '은', '는')} ${s.names[b]}보다 ${d}${U} 더 많아요.`];
    break;
  }
  const known = s.values.map((v, i) => hidden.includes(i) ? null : v);
  return {
    game: 'G6', lv, type: TYPE_NAMES.G6,
    prompt: `숨겨진 ${s.names[target]}의 ${josa(s.qtyWord, '은', '는')} 몇 ${s.unitWord}인가요?`,
    init: () => ({ _unit: s.unitWord }),
    left: () => graphHTML({ ...g0(s), hidden }),
    right: st => `<div class="conds"><b>단서</b><ul>${conds.map(c => `<li>${esc(c)}</li>`).join('')}</ul></div>` + numInput(st),
    ready: numReady,
    check: st => {
      const x = +st.ans;
      const knownSum = known.reduce((p, v) => p + (v || 0), 0);
      const exp = hidden.length === 1 && conds[0].includes('모두')
        ? `보이는 수의 합: ${known.filter(v => v != null).join(' + ')} = ${knownSum}\n${s.values.reduce((a, c) => a + c, 0)} − ${knownSum} = ${answer}`
        : `정답: ${s.names[target]} ${answer}${s.unitWord}\n` + s.names.map((nm, i) => `${nm} ${s.values[i]}`).join(', ');
      if (x === answer) return { ok: true, explain: exp };
      // 보이는 그림을 개수로만 센 경우
      const iconSum = s.rows.reduce((p, r, i) => p + (hidden.includes(i) ? 0 : iconTotal(r)), 0);
      const tot = s.values.reduce((a, c) => a + c, 0);
      const m = hidden.length === 1 && x === tot - iconSum ? 'M1' : 'M9';
      return { ok: false, mis: m, explain: exp };
    }
  };
}

const MAKERS = { G1, G2, G3, G4, G5, G6 };
export function makeQuestion(game, bank, lv) {
  const usable = bank.filter(b => b.use && b.items.length >= 3);
  const B = usable.length ? usable : [{ title: '탐정별 모은 단서 수', itemWord: '탐정', qtyWord: '단서 수', items: ['냥록', '멍순', '토리', '부엉', '다람'], unit: '개', emoji: '🔍' }];
  return MAKERS[game](B, Math.max(1, Math.min(5, lv)));
}
