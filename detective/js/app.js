import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, onSnapshot, increment } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { DEFAULT_SETTINGS, DEFAULT_ROSTER, DEFAULT_CASES, DEFAULT_BANK, DEFAULT_MISC, TYPE_NAMES, SURVEY_PRESETS, EMO } from './data.js?v=2';
import { esc, rnd, pick, shuffle, decompose, valueOf, iconTotal, minimal, graphHTML, tableHTML, legendHTML } from './graph.js';
import { makeQuestion, josa } from './games.js';

const firebaseConfig = {
  apiKey: "AIzaSyCuJYEwRbqp2DVHMJ-mRvVbZaAsGTin4u0",
  authDomain: "class-58766.firebaseapp.com",
  projectId: "class-58766",
  storageBucket: "class-58766.firebasestorage.app",
  messagingSenderId: "1045417497771",
  appId: "1:1045417497771:web:7555589b45429a280413ee"
};
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const fs = getFirestore(app);
const $ = s => document.querySelector(s);
// detective의 모든 반별 데이터는 classes/{classId} 아래에 있음(학급 분리). survey-app의 surveys/{code}만 예외(최상위, 손대지 않음).
function cdoc(...p) { return doc(fs, 'detectiveClasses', classId, ...p); }
function ccol(...p) { return collection(fs, 'detectiveClasses', classId, ...p); }

/* ---------- 고정 자료 ---------- */
const UNITS = {
  '10-1': { name: '10명과 1명', u: [10, 1] },
  '5-1': { name: '5명과 1명', u: [5, 1] },
  '10-5-1': { name: '10명, 5명, 1명', u: [10, 5, 1] }
};
const RANKS = [
  { min: 0, name: '견습 탐정' },
  { min: 4, name: '초급 탐정' },
  { min: 8, name: '중급 탐정' },
  { min: 13, name: '고급 탐정' },
  { min: 18, name: '명탐정' }
];
const rankOf = stars => RANKS.slice().reverse().find(r => stars >= r.min).name;
const rankTier = stars => RANKS.reduce((acc, r, i) => stars >= r.min ? i : acc, 0);
const AREA = { 읽기: ['G1'], 나타내기: ['G2', 'G3', 'G5'], '해석·추리': ['G4', 'G6'] };
const greedy = (n, units) => decompose(n, units);
const lsGet = k => { try { return localStorage.getItem(k) } catch (e) { return null } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v) } catch (e) { } };

/* ---------- 상태 ---------- */
let uid = null, authErr = '';
let classId = null, classList = null, classListIn = false; // classes/{classId} 목록과 지금 고른 반
let classUnsubs = []; // 반을 고른 뒤 시작한 onSnapshot 구독들(반을 바꿀 때 한꺼번에 해제)
let view = 'boot'; // boot|home|studentpick|login|tentry|board|mission|result|report|final|teacher
let settings = { ...DEFAULT_SETTINGS }, settingsIn = false;
let roster = null, rosterIn = false; // {num:{name,use,pw}}
let casesArr = DEFAULT_CASES.map(c => ({ ...c })), casesIn = false;
let bankArr = DEFAULT_BANK.map(b => ({ ...b })), bankIn = false;
let miscArr = DEFAULT_MISC.map(m => ({ ...m })), miscIn = false;
let finalOpen = false, liveIn = false; // config/live.open: 최종 미션(개인별 조사) 켜짐 여부
let isTeacher = false, teacherIn = false;
let session = null, sessionIn = false; // {num,name}
let progress = null; // progress/{num} data (own, or viewed student's when teacher)
let unsubProgress = null;
let loginForm = { num: '', name: '', pw: '', err: '', busy: false };
let tlogin = { classMode: 'pick', classPickId: '', newName: '', pw: '', pw2: '', err: '', busy: false };
let run = null; // 사건 수사 진행 상태
let result = null; // 수사 결과(저장 전/후)
let rankUp = { show: false, tier: 0, rank: '' }; // 등급 상승 축하 연출
let report = null, reportFor = null, reportBusy = false;
let teacher = { tab: 'status', rosterEdit: null, caseEdit: null, bankEdit: null, miscEdit: null, settingsEdit: null, saved: '', allProgress: null, excelMsg: '', finOpenNum: null, finOpenSurvey: null, finOpenVotes: null, big: false, delConfirm: '', delBusy: false, delErr: '' };
// 최종 미션: 학생 한 명당 설문 하나(mySurvey, 문서 ID=내 번호) + 친구들의 열린 설문 목록(openList)에 투표
let fin = {
  mySurvey: null, unsubMySurvey: null, myVotes: {}, unsubMyVotes: null,
  openList: [], unsubOpenList: null, votedIn: {},
  draft: { title: '', options: ['', '', ''] }, votingFor: null, choice: null,
  phase: 'create', tbl: {}, tblChecked: false, emoji: '🙂', q: '', units: '10-1', rows: {}, checked: false, done: false, marks: null, unlocked: null, busy: false, err: ''
};

/* ---------- 자료 변환 ---------- */
function bankForGames() {
  return bankArr.map(b => ({ use: b.use, title: b.title, itemWord: b.itemWord, qtyWord: b.qtyWord, items: String(b.items || '').split(',').map(s => s.trim()).filter(Boolean), unit: b.unit, emoji: b.emoji }));
}
function caseById(id) { return casesArr.find(c => c.id === id); }
function miscByCode(code) { return miscArr.find(m => m.code === code); }
// 셀레브레이션(등급 상승/사건 해결)용 꽃가루
function confettiHTML(n = 26) {
  const colors = ['#e2574c', '#f2b84b', '#4caf7d', '#4a90d9', '#b36bd4', '#f2789f'];
  let html = '';
  for (let i = 0; i < n; i++) {
    const left = (Math.random() * 100).toFixed(1);
    const delay = (Math.random() * 0.35).toFixed(2);
    const dur = (1.1 + Math.random() * 0.7).toFixed(2);
    const rot = Math.round(Math.random() * 360);
    html += `<i class="confetti" style="left:${left}%;background:${colors[i % colors.length]};animation-delay:${delay}s;animation-duration:${dur}s;transform:rotate(${rot}deg)"></i>`;
  }
  return html;
}
function myGame(id) {
  const g = (progress && progress.games && progress.games[id]) || {};
  return { ...g, lv: Number.isFinite(g.lv) ? g.lv : settings.startLevel, stars: Number.isFinite(g.stars) ? g.stars : 0 };
}
function myTotalStars() { return casesArr.reduce((a, c) => a + myGame(c.id).stars, 0); }
function rosterLookup(num) { return roster && roster[String(num)]; }
function allLoaded() { return settingsIn && rosterIn && casesIn && bankIn && miscIn && liveIn && teacherIn && sessionIn; }
function classNameOf(id) { const c = classList && classList.find(x => x.id === id); return c ? c.name : ''; }

/* ---------- 반(학급) 선택 ---------- */
function watchClassList() {
  onSnapshot(collection(fs, 'detectiveClasses'), qs => {
    classList = []; qs.forEach(d => classList.push({ id: d.id, name: (d.data() || {}).name || d.id }));
    classListIn = true;
    bootResolveClass();
    render();
  }, () => { classListIn = true; render() });
}
// 로컬에 저장된 반이 아직도 있는 반이면 바로 들어가고, 아니면 반 선택 화면을 보여줌
function bootResolveClass() {
  if (classId || view !== 'boot' || !classList) return;
  const saved = lsGet('classId');
  if (saved && classList.some(c => c.id === saved)) enterClass(saved);
}
// 반에 들어온 뒤(교사/세션 구독이 둘 다 준비된 뒤) 처음 보여줄 화면을 한 번만 정한다
function bootResolveView() {
  if (view !== 'boot' || !teacherIn || !sessionIn) return;
  if (session) go('board'); else if (isTeacher) go('teacher'); else go('login');
}
function enterClass(id) {
  if (classId === id) return;
  stopWatchers();
  classId = id; lsSet('classId', id);
  settingsIn = rosterIn = casesIn = bankIn = miscIn = liveIn = teacherIn = sessionIn = false;
  settings = { ...DEFAULT_SETTINGS }; casesArr = DEFAULT_CASES.map(c => ({ ...c })); bankArr = DEFAULT_BANK.map(b => ({ ...b })); miscArr = DEFAULT_MISC.map(m => ({ ...m }));
  startWatchers();
  render();
}
function leaveClass() {
  stopWatchers();
  classId = null; lsSet('classId', '');
  session = null; isTeacher = false; progress = null; roster = null; run = null; result = null; report = null; reportFor = null;
  teacher = { tab: 'status', rosterEdit: null, caseEdit: null, bankEdit: null, miscEdit: null, settingsEdit: null, saved: '', allProgress: null, excelMsg: '', finOpenNum: null, finOpenSurvey: null, finOpenVotes: null, big: false, delConfirm: '', delBusy: false, delErr: '' };
  go('home');
}

/* ---------- Firestore 구독(고른 반 안에서) ---------- */
function startWatchers() {
  const u1 = onSnapshot(cdoc('config', 'settings'), s => { if (s.exists()) settings = { ...DEFAULT_SETTINGS, ...s.data() }; settingsIn = true; render() }, () => { settingsIn = true; render() });
  const u2 = onSnapshot(cdoc('config', 'cases'), s => { casesArr = s.exists() && s.data().rows ? s.data().rows : DEFAULT_CASES.map(c => ({ ...c })); casesIn = true; render() }, () => { casesIn = true; render() });
  const u3 = onSnapshot(cdoc('config', 'bank'), s => { bankArr = s.exists() && s.data().rows ? s.data().rows : DEFAULT_BANK.map(b => ({ ...b })); bankIn = true; render() }, () => { bankIn = true; render() });
  const u4 = onSnapshot(cdoc('config', 'misc'), s => { miscArr = s.exists() && s.data().rows ? s.data().rows : DEFAULT_MISC.map(m => ({ ...m })); miscIn = true; render() }, () => { miscIn = true; render() });
  const u5 = onSnapshot(cdoc('config', 'live'), s => { finalOpen = s.exists() && !!s.data().open; liveIn = true; render() }, () => { liveIn = true; render() });
  const u6 = onSnapshot(cdoc('teachers', uid), s => {
    const was = isTeacher;
    isTeacher = s.exists();
    teacherIn = true;
    if (isTeacher && !was) watchRoster(); else if (!isTeacher && was) stopRoster();
    if (!isTeacher) rosterIn = true; // 학생은 명단을 못 읽으니(규칙상 선생님만) 읽기를 시도하지 않고 바로 통과시킴
    if (!isTeacher && view === 'teacher') go('board');
    bootResolveView();
    render();
  }, () => { teacherIn = true; rosterIn = true; bootResolveView(); render() });
  const u7 = onSnapshot(cdoc('sessions', uid), s => {
    const was = session;
    session = s.exists() ? { num: String(s.data().num), name: s.data().name } : null;
    sessionIn = true;
    if (session) watchProgress(session.num); else { if (unsubProgress) unsubProgress(); progress = null; }
    if (session && !was && view === 'login') go('board');
    else if (!session && was) go('login');
    bootResolveView();
    render();
  }, () => { sessionIn = true; bootResolveView(); render() });
  classUnsubs.push(u1, u2, u3, u4, u5, u6, u7);
}
function stopWatchers() {
  classUnsubs.forEach(u => { try { u() } catch (e) { } }); classUnsubs = [];
  if (unsubProgress) { unsubProgress(); unsubProgress = null; }
  stopRoster(); stopFinalWatchers();
}
function watchProgress(num) {
  if (unsubProgress) unsubProgress();
  unsubProgress = onSnapshot(cdoc('progress', String(num)), s => { if ((session && session.num === String(num)) || (isTeacher && reportFor === String(num))) { progress = s.exists() ? s.data() : null; render() } }, () => { });
}
let unsubRoster = null;
function watchRoster() {
  if (unsubRoster) return;
  unsubRoster = onSnapshot(cdoc('config', 'roster'), s => { roster = s.exists() ? (s.data().students || {}) : Object.fromEntries(DEFAULT_ROSTER.map(r => [String(r.num), { name: r.name, use: r.use }])); rosterIn = true; render() }, () => { rosterIn = true; render() });
}
function stopRoster() { if (unsubRoster) { unsubRoster(); unsubRoster = null; } roster = null; }
/* 최종 미션: 내 설문 + 내 설문의 응답 + 친구들의 열린 설문 목록 */
function watchMySurvey() {
  if (fin.unsubMySurvey) return;
  fin.unsubMySurvey = onSnapshot(cdoc('surveys', session.num), s => {
    fin.mySurvey = s.exists() ? s.data() : null;
    if (fin.mySurvey) watchMyVotes(); else stopMyVotes();
    render();
  }, () => { });
}
function watchMyVotes() {
  if (fin.unsubMyVotes) return;
  fin.unsubMyVotes = onSnapshot(ccol('surveys', session.num, 'votes'), qs => { const m = {}; qs.forEach(d => { const x = d.data() || {}; m[String(x.num)] = x.choice }); fin.myVotes = m; render() }, () => { });
}
function stopMyVotes() { if (fin.unsubMyVotes) { fin.unsubMyVotes(); fin.unsubMyVotes = null } fin.myVotes = {}; }
function watchOpenSurveys() {
  if (fin.unsubOpenList) return;
  fin.unsubOpenList = onSnapshot(query(ccol('surveys'), where('status', '==', 'open')), qs => {
    fin.openList = []; qs.forEach(d => { if (d.id !== session.num) fin.openList.push({ num: d.id, ...d.data() }) });
    fin.openList.sort((a, b) => +a.num - +b.num);
    checkVotedIn();
    render();
  }, () => { });
}
function checkVotedIn() {
  fin.openList.forEach(s => {
    if (fin.votedIn[s.num] != null) return;
    getDoc(cdoc('surveys', s.num, 'votes', session.num)).then(d => { fin.votedIn[s.num] = d.exists(); render() }).catch(() => { });
  });
}
function stopFinalWatchers() {
  if (fin.unsubMySurvey) { fin.unsubMySurvey(); fin.unsubMySurvey = null }
  if (fin.unsubOpenList) { fin.unsubOpenList(); fin.unsubOpenList = null }
  stopMyVotes();
  fin.mySurvey = null; fin.openList = []; fin.votedIn = {};
}

/* ---------- 화면 전환 ---------- */
function go(v) { view = v; window.scrollTo({ top: 0 }); render() }

/* ========== 화면: 반 선택 ========== */
function vHome() {
  return `<div class="login"><div class="wrap" style="text-align:center">
  <div class="hero" style="justify-content:center"><img class="cat xl" src="img/cat-pose-confident.png" alt="냥록 반장">
    <div><h1>그림그래프 탐정단</h1><p>누구신가요?</p></div></div>
  <div class="row" style="justify-content:center;gap:16px;margin-top:18px;flex-wrap:wrap">
    <button class="btn pri wide" style="max-width:260px" data-act="gohome-student">학생이에요</button>
    <button class="btn sec wide" style="max-width:260px" data-act="gohome-teacher">선생님이에요</button>
  </div>
  </div></div>`;
}
function vStudentPick() {
  const list = (classList || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return `<div class="login"><div class="wrap">
  <div class="hero"><img class="cat xl" src="img/cat-pose-confident.png" alt="냥록 반장">
    <div><h1>반 선택</h1><p>우리 반을 골라 주세요.</p></div></div>
  <div class="idcard"><div class="l"><p class="tag">반 선택</p><h2>어느 반인가요?</h2><p>목록에 없으면 선생님께 반을 만들어 달라고 하세요.</p><span class="stamp">접수중</span></div>
  <div class="r">
  ${list.length ? `<div class="classlist">${list.map(c => `<button class="btn sec wide" style="margin-bottom:8px" data-act="pickclass" data-c="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>` : `<p class="mute">아직 만들어진 반이 없어요.</p>`}
  </div></div>
  <div class="row" style="justify-content:center;margin-top:10px"><button class="btn ghost sm" data-act="gohome">처음으로</button></div>
  </div></div>`;
}

/* ========== 화면: 로그인 ========== */
function vLogin() {
  const f = loginForm;
  return `<div class="login"><div class="wrap">
  <div class="hero"><img class="cat xl" src="img/cat-pose-confident.png" alt="냥록 반장">
    <div><span class="chip">${esc(settings.className || classNameOf(classId))}</span><h1>${esc(settings.appTitle)}</h1><p>번호와 이름으로 탐정 신분증을 만들어 수사를 시작하라냥!</p></div></div>
  <div class="idcard"><div class="l"><p class="tag">탐정 신분증</p><h2>신분 확인</h2><p>번호·이름이 명단과 같아야 들어갈 수 있어요.${settings.studentPw ? ' 비밀번호도 확인해요.' : ''}</p><span class="stamp">접수중</span></div>
  <div class="r">
    <div class="field"><label for="f-num">번호</label><input id="f-num" data-f="num" type="text" inputmode="numeric" pattern="[0-9]*" value="${esc(f.num)}" placeholder="예: 7"></div>
    <div class="field"><label for="f-name">이름</label><input id="f-name" data-f="name" value="${esc(f.name)}" placeholder="이름"></div>
    ${settings.studentPw ? `<div class="field"><label for="f-pw">비밀번호</label><input id="f-pw" data-f="pw" inputmode="numeric" maxlength="4" value="${esc(f.pw)}" placeholder="숫자 4개"></div>` : ''}
    <p class="err">${esc(f.err)}</p>
    <button class="btn pri wide" data-act="login" ${f.busy ? 'disabled' : ''}>탐정 사무소 들어가기</button>
  </div></div>
  <p class="notice" style="text-align:center">명단에 없거나 선생님이 꺼 두었다면 들어갈 수 없어요. 선생님께 물어보라냥.</p>
  </div>
  <div class="row" style="justify-content:center;margin-top:10px"><button class="btn ghost sm" data-act="leaveclass">다른 반으로</button></div>
  </div></div>`;
}

/* ========== 화면: 선생님 모드 들어가기(반 고르기/만들기 + 비밀번호 한 화면) ========== */
function vTEntry() {
  const t = tlogin;
  const isNew = t.classMode === 'new';
  const list = (classList || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return `<div class="login"><div class="wrap" style="max-width:560px">
  <div class="hero"><img class="cat" src="img/cat-pose-confident.png" alt="냥록 반장"><h2>선생님 모드</h2></div>
  <div class="idcard" style="max-width:560px"><div class="r" style="grid-column:1/-1">
  <nav class="tabs"><button class="${!isNew ? 'on' : ''}" data-act="tclassmode" data-m="pick">우리 반 로그인</button><button class="${isNew ? 'on' : ''}" data-act="tclassmode" data-m="new">새 반 만들기</button></nav>
  ${isNew
      ? `<div class="field"><label for="t-newname">반 이름</label><input id="t-newname" data-f="tnewname" value="${esc(t.newName)}" placeholder="예: 3학년 2반"></div>`
      : (list.length
        ? `<div class="field"><label>반 선택</label><div class="classlist">${list.map(c => `<button class="btn sec wide ${t.classPickId === c.id ? 'on' : ''}" style="margin-bottom:6px" data-act="tpickclass" data-c="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div></div>`
        : `<p class="mute">아직 만들어진 반이 없어요. "새 반 만들기"를 눌러 주세요.</p>`)}
  <div class="field"><label for="t-pw">비밀번호</label><input id="t-pw" data-f="tpw" type="password" value="${esc(t.pw)}"></div>
  ${isNew ? `<div class="field"><label for="t-pw2">한번 더</label><input id="t-pw2" data-f="tpw2" type="password" value="${esc(t.pw2)}"></div>` : ''}
  <p class="err">${esc(t.err)}</p>
  <div class="row"><button class="btn pri" data-act="tsubmit" ${t.busy ? 'disabled' : ''}>${isNew ? '반 만들고 들어가기' : '들어가기'}</button><button class="btn ghost" data-act="gohome">처음으로</button></div>
  </div></div>
  </div></div>`;
}

/* ========== 화면: 사건 게시판 ========== */
function vBoard() {
  const stars = myTotalStars(), rank = rankOf(stars), tier = rankTier(stars);
  const open = casesArr.slice().sort((a, b) => a.order - b.order);
  return `<div class="wrap"><div class="bar"><div class="who"><img class="cat sm" src="img/cat-tier${tier}.png" alt="냥록 반장"><div><b>${esc(session.name)} 탐정 (${esc(session.num)}번)</b><span class="rankrow"><img class="rankbadge" src="img/badge-tier${tier}.png" alt="">${esc(rank)}</span></div></div>
  <div class="acts"><button class="btn ghost" data-act="report-self">내 수사 보고서</button><button class="btn ghost" data-act="logout">나가기</button></div></div>
  <div class="board"><h2>사건 게시판</h2><p class="sub">카드를 눌러 사건을 맡아라냥!</p>
  <div class="cases">
  ${open.map(c => { const g = myGame(c.id), locked = !c.open; return `<button class="case ${locked ? 'locked' : ''}" data-act="${locked ? '' : 'startcase'}" data-c="${c.id}" ${locked ? 'disabled' : ''}>
    ${g.codeSolved ? `<img class="casesolved" src="img/stamp-caseclosed.png" alt="사건 해결">` : ''}
    <p class="no">사건 ${esc(c.id)}</p><h3>${esc(c.title)}</h3><p class="nm">${esc(c.name)}</p><p class="ds">${esc(c.desc)}</p>
    <div class="meta"><span class="lv">Lv.${g.lv}</span><span class="stars">${'★'.repeat(g.stars)}<i>${'★'.repeat(3 - g.stars)}</i></span><span class="les">${esc(c.lessons)}</span></div></button>`; }).join('')}
  ${finalOpen ? `<button class="case final" data-act="startfinal"><span class="badge">최종 미션</span><h3 style="margin-top:8px">우리 반 현장 조사</h3><p class="ds">실시간 조사에 참여하고 그림그래프로 완성해요.</p></button>` : ''}
  </div>
  <div class="captain"><img class="cat sm" src="img/cat-pose-thinking.png" alt="냥록 반장"><p><b>냥록 반장</b>: ${esc((() => { const o = open.filter(c => c.open); return o.length ? pick(o).hint : '사건 파일을 하나 골라 수사를 시작하라냥.'; })())}</p></div>
  </div></div>`;
}

/* ========== 화면: 사건 진행(미션) ========== */
function dotsHTML() {
  return `<span class="dots">${Array.from({ length: run.size }, (_, i) => { const it = run.items[i]; const cls = it ? (it.ok ? 'ok' : 'bad') : (i === run.idx ? 'now' : ''); return `<i class="${cls}"></i>`; }).join('')}</span>`;
}
// 범인 추격전: chaseGap(0=잡음~100=처음 거리)만큼 괴도를 트랙 오른쪽에 배치
function chaseHTML() {
  const gap = run.chaseGap, caught = gap <= 0;
  const thiefLeft = (14 + gap * 0.8).toFixed(1);
  const bgDur = (1.0 + (gap / 100) * 1.6).toFixed(2); // 추격이 잘 될수록(gap↓) 배경이 더 빨리 흘러 달리는 속도감을 줌
  const fx = run.feedback ? (run.feedback.ok ? 'boost' : 'stumble') : '';
  const paused = run.feedback && !run.feedback.ok ? ' paused' : '';
  const tier = rankTier(myTotalStars());
  const catPose = run.feedback && !run.feedback.ok ? `cat-fall-tier${tier}.png` : `cat-run-tier${tier}.png`;
  const farTrack = Array(8).fill('<img src="img/chase-far.png" alt="">').join('');
  const roadTrack = Array(12).fill('<img src="img/chase-road.png" alt="">').join('');
  return `<div class="chase${caught ? ' caught' : ''}">
  <p class="chase-label">${caught ? '🚨 거의 다 따라잡았어요! 계속 추격!' : '🏃 범인을 쫓는 중...'}</p>
  <div class="chase-scene${paused}" style="--bgdur:${bgDur}s">
  <div class="chase-far"><div class="scroll-track">${farTrack}</div></div>
  <div class="chase-road"><div class="scroll-track">${roadTrack}</div></div>
  <span class="chase-runner chase-cat ${fx}"><img src="img/${catPose}" alt="냥록 반장"></span>
  <span class="chase-runner chase-thief" style="left:${thiefLeft}%"><img src="img/thief-${caught ? 'caught' : 'run'}.png" alt="괴도"></span>
  </div>
  </div>`;
}
function vMission() {
  const c = caseById(run.game);
  const gaugePct = Math.min(100, Math.round(run.noHintStreak / settings.promoteStreak * 100));
  const q = run.q, st = run.st;
  const fb = run.feedback;
  let fbHTML = '';
  if (fb) {
    const mis = fb.mis && miscByCode(fb.mis);
    fbHTML = `<div class="fb ${fb.ok ? 'ok' : 'bad'}"><h3>${fb.ok ? '정답이에요!' : '다시 살펴봐요'}</h3>
    ${!fb.ok && mis ? `<p>${esc(mis.why)}</p><p style="margin-top:6px"><b>${esc(mis.fix)}</b></p>` : ''}
    ${fb.explain ? `<pre>${esc(fb.explain)}</pre>` : ''}
    ${run.promoted ? `<p class="lvchg up">🎉 연속 정답! Lv.${run.lv}로 업그레이드!</p>` : ''}
    ${run.demoted ? `<p class="lvchg">다시 Lv.${run.lv}에서 연습해요.</p>` : ''}
    <div class="row"><button class="btn pri" data-act="next">다음</button></div></div>`;
  }
  return `<div class="wrap">
  <div class="mtop"><button class="btn ghost" data-act="toboard">← 게시판</button>
  <div class="ttl"><b>${esc(c.name)}</b><small>사건 ${esc(c.id)} · ${esc(q.type)}</small></div>
  <span class="pill">Lv.${run.lv}</span><span class="pill">${run.idx + 1}/${run.size} ${dotsHTML()}</span>
  <span class="pill"><img class="gaugeicon" src="img/icon-loading-magnifier.png" alt="">추리력 <span class="gauge"><i style="width:${gaugePct}%"></i></span></span>
  ${settings.hints && run.modalOpen ? `<button class="btn gold" data-act="hint"><img src="img/icon-notebook-hint.png" alt="" style="height:20px;width:auto">탐정 수첩</button>` : ''}
  </div>
  ${chaseHTML()}
  ${run.modalOpen ? `<div class="qmodal-backdrop"><div class="qmodal">
  <div class="sheet">${q.left(st)}</div>
  <div class="qbox"><span class="tag">문제</span><p class="prompt">${esc(q.prompt)}</p>
  ${run.hintOpen ? `<div class="hintbox"><img class="cat sm" src="img/cat-pose-thinking.png" alt="냥록 반장"><p>${esc(c.hint)}</p></div>` : ''}
  ${q.right(st)}
  ${fbHTML || `<div class="row"><button class="btn pri wide" data-act="submit" ${q.ready(st) ? '' : 'disabled'}>확인하기</button></div>`}
  </div>
  </div></div>` : ''}
  </div>`;
}

/* ========== 화면: 결과 ========== */
function vResult() {
  const r = result, c = caseById(r.game);
  const misCodes = [...new Set(r.items.filter(i => i.mis).map(i => i.mis))];
  return `<div class="wrap"><div class="result">
  ${rankUp.show
    ? `<div class="celebrate">${confettiHTML()}<img class="cat xl rankup-anim" src="img/cat-tier${rankUp.tier}.png" alt="냥록 반장"><div class="rankup-badge"><p class="rankup-txt">🎉 ${esc(rankUp.rank)}${josa(rankUp.rank, '으로', '로')} 업그레이드!</p></div></div>`
    : r.justSolved
      ? `<div class="celebrate">${confettiHTML()}<img class="cat xl rankup-anim" src="img/cat-pose-master.png" alt="냥록 반장"><div class="rankup-badge solved"><p class="rankup-txt">🔓 사건 완전 해결!</p></div></div>`
      : `<img class="cat xl" src="img/cat-pose-thumbsup.png" alt="냥록 반장">`}
  <img class="casestamp" src="img/stamp-caseclosed.png" alt="사건 종결">
  <h2>${esc(c.name)} 수사 완료!</h2>
  <p class="chaseresult">${r.caught ? '🚨 범인을 끝까지 쫓아가 잡았어요!' : '🏃 범인이 간발의 차로 도망쳤어요. 다음엔 꼭 잡아봐요!'}</p>
  <div class="bigstars">${'★'.repeat(r.stars)}<i>${'★'.repeat(3 - r.stars)}</i></div>
  <div class="kv"><div><b>${r.correct}/${r.total}</b>정답</div><div><b>${Math.round(r.correct / r.total * 100)}%</b>정답률</div><div><b>${r.hints}</b>수첩 사용</div></div>
  ${misCodes.length ? `<div class="mislist">${misCodes.map(code => { const m = miscByCode(code); return `<div>${m ? esc(m.report) : ''}</div>` }).join('')}</div>` : ''}
  <div class="subrow"><button class="btn sec" data-act="toboard">게시판으로</button><button class="btn pri" data-act="report-self">보고서 보기</button></div>
  </div></div>`;
}

/* ========== 화면: 수사 보고서 ========== */
function vReport() {
  if (!report) return `<div class="wrap"><p class="mute" style="padding:40px 0">${reportBusy ? '보고서를 만드는 중이에요…' : '불러오는 중이에요…'}</p></div>`;
  const r = report;
  const barHTML = (label, pct) => `<div><b>${label}</b><div class="meter"><i style="width:${Math.round(pct)}%"></i></div><p class="sm mute">${Math.round(pct)}%</p></div>`;
  return `<div class="wrap"><div class="row between noprint" style="margin-top:14px"><button class="btn ghost" data-act="${isTeacher && reportFor !== (session && session.num) ? 'teacher' : 'toboard'}">← 뒤로</button><button class="btn sec" data-act="print">인쇄하기</button></div>
  <div class="report">
  <img class="report-clip" src="img/report-paperclip.png" alt="">
  <div class="rhead"><img class="cat" src="img/cat-tier${r.rankTier}.png" alt="냥록 반장"><div><h2><img class="report-logo" src="img/report-logo.png" alt="">수사 보고서</h2><p class="mute">${esc(r.name)} 탐정 (${esc(r.num)}번) · ${esc(settings.className)}</p></div><div class="rank"><img class="rankbadge" src="img/badge-tier${r.rankTier}.png" alt="">${esc(r.rank)}</div></div>
  <div class="stat4"><div><b>${r.totalQ}</b>총 문제</div><div><b>${r.accuracy}%</b>정답률</div><div><b>${r.missions}</b>미션 수</div><div><b>${r.hints}</b>수첩 사용</div></div>
  <h3>영역별 성취</h3><div class="bars">${Object.entries(AREA).map(([label, games]) => barHTML(label, r.area[label] || 0)).join('')}</div>
  <h3>사건별 기록</h3><table class="rt"><thead><tr><th>사건</th><th>Lv</th><th>별</th><th>문제</th><th>정답률</th></tr></thead><tbody>
  ${casesArr.map(c => { const g = r.byCase[c.id] || { lv: settings.startLevel, stars: 0, total: 0, correct: 0 }; return `<tr><td>${esc(c.name)}</td><td class="n">${g.lv}</td><td class="n">${'★'.repeat(g.stars)}</td><td class="n">${g.total}</td><td class="n">${g.total ? Math.round(g.correct / g.total * 100) : 0}%</td></tr>`; }).join('')}
  </tbody></table>
  <h3>잘한 점</h3><ul class="goodlist">${r.good.length ? r.good.map(g => `<li>${esc(g)}</li>`).join('') : '<li>꾸준히 수사를 이어가고 있어요.</li>'}</ul>
  <h3>개선 방향</h3><ul class="goodlist">${r.weak.length ? r.weak.map(w => `<li>${esc(w)}</li>`).join('') : '<li>특별히 자주 틀린 부분은 없어요.</li>'}</ul>
  <h3>자주 한 실수</h3>${r.misTop.length ? `<table class="rt"><thead><tr><th>오개념</th><th>횟수</th></tr></thead><tbody>${r.misTop.map(m => `<tr><td>${esc(m.name)}</td><td class="n">${m.n}</td></tr>`).join('')}</tbody></table>` : '<p class="note">기록된 실수가 아직 없어요.</p>'}
  <h3>최근 기록</h3><table class="rt"><thead><tr><th>날짜</th><th>사건</th><th>결과</th></tr></thead><tbody>${r.recent.map(m => `<tr><td>${esc(m.date)}</td><td>${esc(m.name)}</td><td class="n">${m.correct}/${m.total} · ★${m.stars}</td></tr>`).join('')}</tbody></table>
  <h3>나의 다짐</h3><div class="lines"></div><div class="lines"></div>
  </div></div>`;
}
async function loadReport(num) {
  reportBusy = true; report = null; render();
  const who = rosterLookup(num);
  const [psnap, msnap] = await Promise.all([getDoc(cdoc('progress', num)), getDocs(query(ccol('missions'), where('num', '==', num)))]);
  const prog = psnap.exists() ? psnap.data() : {};
  const missions = msnap.docs.map(d => d.data()).sort((a, b) => (b.at || 0) - (a.at || 0));
  const byCase = {};
  casesArr.forEach(c => { const g = (prog.games && prog.games[c.id]) || { lv: settings.startLevel, stars: 0 }; byCase[c.id] = { lv: g.lv || settings.startLevel, stars: Number.isFinite(g.stars) ? g.stars : 0, total: 0, correct: 0 } });
  let totalQ = 0, totalCorrect = 0, hints = 0;
  const misCount = {};
  missions.forEach(m => {
    totalQ += m.total || 0; totalCorrect += m.correct || 0; hints += m.hints || 0;
    if (byCase[m.game]) { byCase[m.game].total += m.total || 0; byCase[m.game].correct += m.correct || 0; }
    (m.items || []).forEach(it => { if (it.mis) misCount[it.mis] = (misCount[it.mis] || 0) + 1; });
  });
  const area = {};
  Object.entries(AREA).forEach(([label, games]) => {
    let t = 0, c = 0; games.forEach(g => { t += byCase[g] ? byCase[g].total : 0; c += byCase[g] ? byCase[g].correct : 0; });
    area[label] = t ? c / t * 100 : 0;
  });
  const good = [], weak = [];
  casesArr.forEach(c => { const b = byCase[c.id]; if (b.total >= 4 && b.correct / b.total >= .85) good.push(`${c.name}에서 높은 정답률을 보였어요.`); });
  if (byCase.G1 && byCase.G1.total && byCase.G1.correct / byCase.G1.total >= .9) good.push('그림그래프를 정확하게 읽어요.');
  const misTop = Object.entries(misCount).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([code, n]) => ({ name: (miscByCode(code) || {}).name || code, n }));
  misTop.slice(0, 3).forEach(m => { const full = miscArr.find(x => x.name === m.name); if (full) weak.push(full.report); });
  const recent = missions.slice(0, 8).map(m => ({ date: m.at ? new Date(m.at).toLocaleDateString('ko-KR') : '', name: (caseById(m.game) || { name: TYPE_NAMES[m.game] || m.game }).name, correct: m.correct || 0, total: m.total || 0, stars: m.stars || 0 }));
  const totalStars = Object.values(byCase).reduce((a, b) => a + b.stars, 0);
  report = { num, name: (who && who.name) || (prog.name) || num, rank: rankOf(totalStars), rankTier: rankTier(totalStars), totalQ, accuracy: totalQ ? Math.round(totalCorrect / totalQ * 100) : 0, missions: missions.length, hints, byCase, area, good, weak, misTop, recent };
  reportBusy = false; render();
}

/* ========== 화면: 최종 미션(우리 반 현장 조사) ========== */
function finCounts() { const s = fin.mySurvey; return s ? s.options.map((_, i) => Object.values(fin.myVotes).filter(c => c === i).length) : []; }
function finTotal() { return Object.keys(fin.myVotes).length; }
const TALLY = ['', '一', '丅', '下', '止'];
function tallyMark(k) { return k ? ('正 '.repeat(Math.floor(k / 5)) + TALLY[k % 5]) : '없음'; }
function finItemWord() { const t = (fin.mySurvey && fin.mySurvey.title) || ''; const m = t.match(/좋아하는\s*(\S+)$|싶은\s*(\S+)$|의\s*(\S+)$/); return (m && (m[1] || m[2] || m[3])) || '항목' }
function emoMatches(q) {
  q = q.trim(); if (!q) return [];
  const toks = q.split(/\s+/), out = [];
  for (const [e, k] of EMO) { const ws = k.split(' '); if (toks.some(t => ws.some(w => w.includes(t) || (t.includes(w) && w.length > 1)))) out.push(e) }
  if (/\p{Extended_Pictographic}/u.test(q)) out.unshift(...[...q.matchAll(/\p{Extended_Pictographic}️?/gu)].map(m => m[0]));
  return [...new Set(out)].slice(0, 40);
}
function emoSuggest() {
  const base = fin.mySurvey ? [...fin.mySurvey.options, finItemWord()] : [], out = [];
  base.forEach(w => emoMatches(w).slice(0, 3).forEach(e => out.push(e)));
  return [...new Set([...out, '🙂', '😀', '👍', '⭐'])].slice(0, 24);
}
function finBar() { return `<div class="bar"><button class="btn ghost" data-act="toboard">← 게시판</button><b class="jua">최종 미션: 우리 반 현장 조사</b></div>`; }
function vFriendList() {
  if (fin.votingFor) return '';
  if (!fin.openList.length) return `<div class="paperbox"><h3>친구들의 조사</h3><p class="mute">아직 열려 있는 친구의 조사가 없어요.</p></div>`;
  return `<div class="paperbox"><h3>친구들의 조사에 참여하기</h3><div class="friendlist">
  ${fin.openList.map(s => `<div class="frow"><span class="fn">${esc(s.name)}(${esc(s.num)}번)</span><span class="ft">${esc(s.title)}</span>${fin.votedIn[s.num] ? `<span class="mute sm">참여함</span>` : `<button class="btn sec sm" data-act="finvotepick" data-n="${esc(s.num)}">참여하기</button>`}</div>`).join('')}
  </div></div>`;
}
function vFinal() {
  if (fin.votingFor) return vFinVote();
  if (!fin.mySurvey) return vFinCreate();
  if (fin.mySurvey.status === 'open') return vFinMine();
  if (fin.phase === 'create') fin.phase = 'tally';
  return vFinSteps(fin.mySurvey);
}
function vFinCreate() {
  const d = fin.draft;
  return `<div class="wrap">${finBar()}
  <div class="paperbox"><h3>내 조사 만들기</h3><p class="mute">제목과 항목을 정해서 친구들에게 물어볼 조사를 만들어요.</p>
  <span class="lbl">예시로 시작하기</span><div class="chips">${SURVEY_PRESETS.map((p, i) => `<button class="chipb" data-act="finpreset" data-i="${i}">${esc(p.t.replace(/^우리 반 친구들(이|의) /, ''))}</button>`).join('')}</div>
  <label class="lbl" for="fd-title">조사 제목</label><input id="fd-title" data-f="fdtitle" value="${esc(d.title)}" placeholder="예: 내가 좋아하는 과일">
  <span class="lbl">항목 (2~8개)</span>${d.options.map((o, i) => `<div class="optrow"><input data-f="fdopt" data-i="${i}" value="${esc(o)}" placeholder="항목 ${i + 1}"><button class="x" data-act="fddelopt" data-i="${i}">✕</button></div>`).join('')}
  ${d.options.length < 8 ? `<button class="btn ghost" data-act="fdaddopt">+ 항목 추가</button>` : ''}
  <p class="err">${esc(fin.err)}</p>
  <div class="row"><button class="btn pri" data-act="fincreate" ${fin.busy ? 'disabled' : ''}>조사 열기</button></div></div>
  ${vFriendList()}
  </div>`;
}
function vFinMine() {
  const s = fin.mySurvey, c = finCounts();
  return `<div class="wrap">${finBar()}
  <div class="paperbox"><h3>${esc(s.title)}</h3><p class="mute">내 조사가 열려 있어요. 친구들이 투표할 수 있어요. 지금까지 ${finTotal()}명 참여.</p>
  <div class="tally">${s.options.map((o, i) => `<div class="trow"><span class="tl">${esc(o)}</span><span class="tm">${tallyMark(c[i])}</span></div>`).join('')}</div>
  <div class="row"><button class="btn pri" data-act="finclosemine">마감하고 그래프 만들기</button></div></div>
  ${vFriendList()}
  </div>`;
}
function vFinVote() {
  const s = fin.openList.find(x => x.num === fin.votingFor);
  if (!s) { fin.votingFor = null; return vFinal(); }
  return `<div class="wrap">${finBar()}
  <div class="paperbox"><h3>${esc(s.title)}</h3><p class="mute">${esc(s.name)}(${esc(s.num)}번)의 조사예요. 하나만 골라 제출해요.</p>
  <div class="opts">${s.options.map((o, i) => `<button class="opt ${fin.choice === i ? 'on' : ''}" data-act="finchoice" data-i="${i}">${esc(o)}</button>`).join('')}</div>
  <p class="err">${esc(fin.err)}</p>
  <div class="row"><button class="btn pri wide" data-act="finvotesubmit" ${fin.choice != null && !fin.busy ? '' : 'disabled'}>제출하기</button><button class="btn ghost" data-act="finvotecancel">뒤로</button></div></div></div>`;
}
function vFinSteps(s) {
  const c = finCounts(), n = finTotal(), itemWord = finItemWord();
  const tabs = ['tally', 'table', 'pick', 'graph'];
  const labels = { tally: '세어 보기', table: '표 만들기', pick: '그림 고르기', graph: '그래프 그리기' };
  const nav = `<nav class="tabs">${tabs.map(t => `<button class="${fin.phase === t ? 'on' : ''}" data-act="fintab" data-t="${t}" ${tabs.indexOf(t) > tabs.indexOf(fin.phase) && !fin.unlocked?.[t] ? 'disabled' : ''}>${labels[t]}</button>`).join('')}</nav>`;
  let body = '';
  if (fin.phase === 'tally') {
    body = `<div class="paperbox"><h3>${esc(s.title)}</h3><p class="mute">모은 자료를 세어 봐요. (${n}명 참여)</p>
    <div class="tally">${s.options.map((o, i) => `<div class="trow"><span class="tl">${esc(o)}</span><span class="tm">${tallyMark(c[i])}</span></div>`).join('')}</div>
    <div class="row"><button class="btn pri" data-act="fingo" data-t="table">표 만들러 가기</button><button class="btn ghost" data-act="finreopenmine">참여자 더 모으기(다시 열기)</button></div></div>`;
  } else if (fin.phase === 'table') {
    const sum = c.reduce((a, b) => a + b, 0);
    body = `<div class="paperbox"><h3>표로 정리하기</h3>${tableHTML({ itemWord, qtyWord: '학생 수', unitWord: '명', names: s.options, inputs: { id: 'fintin', vals: fin.tbl, marks: fin.tblMarks }, sum: 'input' })}
    ${fin.tblChecked ? `<p class="fb ${fin.tblOk ? 'ok' : 'bad'}" style="padding:10px 14px">${fin.tblOk ? '표를 바르게 완성했어요!' : '다시 세어 봐요. 틀린 칸이 있어요.'}</p>` : ''}
    <div class="row"><button class="btn pri" data-act="fintcheck">확인하기</button><button class="btn ghost" data-act="fintauto">자동으로 채우기</button>${fin.tblOk ? `<button class="btn sec" data-act="fingo" data-t="pick">그림 고르러 가기</button>` : ''}</div></div>`;
  } else if (fin.phase === 'pick') {
    body = `<div class="paperbox"><h3>그래프에 나타낼 그림 고르기</h3>
    <label class="lbl" for="fin-q">키워드로 찾기</label><input id="fin-q" data-f="finq" value="${esc(fin.q)}" placeholder="예: 사람, 사과, 별">
    <div class="emogrid" id="finemogrid">${(fin.q.trim() ? emoMatches(fin.q) : emoSuggest()).map(e => `<button class="emo ${fin.emoji === e ? 'on' : ''}" data-act="finemo" data-e="${esc(e)}">${esc(e)}</button>`).join('')}</div></div>
    <div class="paperbox"><h3>단위 정하기</h3><div class="units">${Object.entries(UNITS).map(([k, o]) => `<button class="unit ${fin.units === k ? 'on' : ''}" data-act="finunit" data-u="${k}"><b class="jua">${esc(o.name)}</b><span class="eg">${o.u.map(v => `<span>${esc(fin.emoji)} ${v}명</span>`).join(' · ')}</span></button>`).join('')}</div>
    <div class="row"><button class="btn pri" data-act="fingo" data-t="graph">그래프 그리러 가기</button></div></div>`;
  } else {
    const units = UNITS[fin.units].u;
    body = `<div class="paperbox"><h3>그림그래프 그리기</h3>${graphHTML({ title: s.title, itemWord, qtyWord: '학생 수', unitWord: '명', names: s.options, rows: fin.rows, units, emoji: fin.emoji, stamp: !fin.done, marks: fin.marks })}
    ${fin.checked ? `<p class="fb ${fin.done ? 'ok' : 'bad'}" style="padding:10px 14px">${fin.done ? '완성했어요! 우리 반 현장 조사 미션 성공이에요.' : '수가 맞지 않는 줄이 있어요. 다시 찍어 봐요.'}</p>` : ''}
    <div class="row">${!fin.done ? `<button class="btn pri" data-act="fingcheck">확인하기</button>` : ''}<button class="btn ghost" data-act="toboard">${fin.done ? '게시판으로' : '나가기'}</button></div></div>`;
  }
  return `<div class="wrap">${finBar()}${nav}${body}${vFriendList()}</div>`;
}

/* ========== 화면: 선생님 모드 ========== */
function ttabsHTML() {
  const tabs = [['status', '진행 현황'], ['final', '최종 미션'], ['roster', '학생 명단'], ['cases', '사건·탐정 수첩'], ['bank', '자료 은행'], ['misc', '오개념'], ['settings', '설정'], ['excel', '엑셀']];
  return `<nav class="ttabs">${tabs.map(([k, l]) => `<button class="${teacher.tab === k ? 'on' : ''}" data-act="ttab" data-t="${k}">${l}</button>`).join('')}</nav>`;
}
function vTeacher() {
  const body = {
    status: vTStatus, final: vTFinal, roster: vTRoster, cases: vTCases, bank: vTBank, misc: vTMisc, settings: vTSettings, excel: vTExcel
  }[teacher.tab]();
  return `<div class="wrap"><div class="bar"><div class="who"><img class="cat sm" src="img/cat-pose-confident.png" alt="냥록 반장"><b>선생님 모드</b></div><button class="btn ghost" data-act="tlogout">나가기</button></div>
  ${ttabsHTML()}<div class="paperbox">${body}</div></div>`;
}
function vTStatus() {
  if (!teacher.allProgress) { loadAllProgress(); return `<p>불러오는 중이에요…</p>`; }
  const nums = Object.keys(roster || {}).sort((a, b) => +a - +b);
  return `<h3>학생별 진행 현황</h3><div class="scroll"><table class="et pt"><thead><tr><th>번호</th><th>이름</th>${casesArr.map(c => `<th>${esc(c.id)}</th>`).join('')}<th>미션 수</th><th>최근</th><th></th></tr></thead><tbody>
  ${nums.map(num => { const st = roster[num]; const p = teacher.allProgress[num] || {}; const g = c => (p.games && p.games[c]) || { lv: settings.startLevel, stars: 0 };
    return `<tr><td class="c">${esc(num)}</td><td>${esc(st.name)}${st.use === false ? ' <span class="mute sm">(미사용)</span>' : ''}</td>${casesArr.map(c => `<td class="c">${g(c.id).lv}·${'★'.repeat(g(c.id).stars)}</td>`).join('')}<td class="c">${p.missions || 0}</td><td class="sm">${p.last ? new Date(p.last).toLocaleDateString('ko-KR') : '-'}</td><td><button class="btn ghost sm" data-act="topenreport" data-n="${num}">보고서</button></td></tr>`; }).join('')}
  </tbody></table></div>`;
}
async function loadAllProgress() {
  const qs = await getDocs(ccol('progress'));
  const m = {}; qs.forEach(d => m[d.id] = d.data());
  teacher.allProgress = m; render();
}
function vTFinal() {
  if (!teacher.finSurveys) { loadFinSurveys(); return `<h3>최종 미션: 우리 반 현장 조사</h3><p>불러오는 중이에요…</p>`; }
  const nums = Object.keys(roster || {}).sort((a, b) => +a - +b);
  if (teacher.finOpenNum) return vTFinOne();
  return `<h3>최종 미션: 우리 반 현장 조사</h3>
  <p class="mute">학생이 각자 자기 조사를 만들어요(반 전체가 한 설문에 참여하는 게 아니에요). 여기서는 켜고 끄기, 학생별 조사 확인만 해요.</p>
  <div class="row"><button class="btn pri" data-act="fintoggle">${finalOpen ? '최종 미션 끄기' : '최종 미션 켜기'}</button><span class="mute" style="margin-left:8px">${finalOpen ? '지금 켜져 있어요' : '지금 꺼져 있어요'}</span></div>
  <h3 style="margin-top:18px">학생별 조사</h3><div class="scroll"><table class="et pt"><thead><tr><th>번호</th><th>이름</th><th>제목</th><th>상태</th><th></th></tr></thead><tbody>
  ${nums.map(num => { const s = teacher.finSurveys[num]; return `<tr><td class="c">${esc(num)}</td><td>${esc(roster[num].name)}</td><td>${s ? esc(s.title) : '<span class="mute">아직 없음</span>'}</td><td>${s ? (s.status === 'open' ? '진행 중' : '마감') : ''}</td><td>${s ? `<button class="btn ghost sm" data-act="finopenone" data-n="${num}">열어보기</button>` : ''}</td></tr>`; }).join('')}
  </tbody></table></div>`;
}
async function loadFinSurveys() {
  const qs = await getDocs(ccol('surveys'));
  const m = {}; qs.forEach(d => m[d.id] = d.data());
  teacher.finSurveys = m; render();
}
async function openFinOne(num) {
  teacher.finOpenNum = num; teacher.finOpenSurvey = null; teacher.finOpenVotes = {}; teacher.big = false; render();
  const [ssnap, vqs] = await Promise.all([getDoc(cdoc('surveys', num)), getDocs(ccol('surveys', num, 'votes'))]);
  teacher.finOpenSurvey = ssnap.exists() ? ssnap.data() : null;
  const m = {}; vqs.forEach(d => { const x = d.data() || {}; m[String(x.num)] = x.choice }); teacher.finOpenVotes = m;
  render();
}
function vTFinOne() {
  const s = teacher.finOpenSurvey;
  if (!s) return `<p>불러오는 중이에요…</p>`;
  const nums = Object.keys(roster || {}).sort((a, b) => +a - +b);
  const c = s.options.map((_, i) => Object.values(teacher.finOpenVotes).filter(v => v === i).length);
  return `<div class="row"><button class="btn ghost" data-act="finbackstatus">← 목록으로</button></div>
  <p class="status ${s.status}" style="margin-top:10px">${s.status === 'open' ? '진행 중' : '마감'}</p><p class="jua" style="font-size:20px;margin:6px 0">${esc(s.title)}</p><p class="mute">${esc(Object.keys(teacher.finOpenVotes).length)}명 참여</p>
  <div class="row">${s.status === 'open' ? `<button class="btn pri" data-act="finclose">마감하기</button>` : `<button class="btn" data-act="finreopen">다시 열기</button>`}<button class="btn sec" data-act="finbig">${teacher.big ? '참여 현황 보기' : '결과 크게 보기'}</button></div>
  ${teacher.big
      ? graphHTML({ title: s.title, itemWord: '항목', qtyWord: '학생 수', unitWord: '명', names: s.options, rows: c.map(v => decompose(v, UNITS['10-1'].u)), units: UNITS['10-1'].u, emoji: '🙂' })
      : `<h3 style="margin-top:18px">참여 현황</h3><div class="scroll"><table class="et pt"><thead><tr><th>번호</th><th>이름</th><th>고른 것</th><th></th></tr></thead><tbody>
  ${nums.map(num => { const v = teacher.finOpenVotes[num]; return `<tr><td class="c">${esc(num)}</td><td>${esc(roster[num].name)}</td><td>${v != null ? esc(s.options[v]) : '<span class="mute">아직</span>'}</td><td>${v != null ? `<button class="btn ghost sm" data-act="finundo" data-n="${num}">되돌리기</button>` : ''}</td></tr>`; }).join('')}
  </tbody></table></div>`}`;
}

function vTRoster() {
  if (!teacher.rosterEdit) { loadRosterEdit(); return `<p>불러오는 중이에요…</p>`; }
  const rows = teacher.rosterEdit;
  return `<h3>학생 명단</h3><div class="scroll"><table class="et"><thead><tr><th>번호</th><th>이름</th><th>비밀번호</th><th>사용</th><th></th></tr></thead><tbody>
  ${rows.map((r, i) => `<tr><td><input data-f="rnum" data-i="${i}" value="${esc(r.num)}"></td><td><input data-f="rname" data-i="${i}" value="${esc(r.name)}"></td><td><input data-f="rpw" data-i="${i}" value="${esc(r.pw || '')}" maxlength="4"></td><td class="c"><input type="checkbox" data-f="ruse" data-i="${i}" ${r.use !== false ? 'checked' : ''}></td><td><button class="x" data-act="rdel" data-i="${i}">✕</button></td></tr>`).join('')}
  </tbody></table></div><div class="row"><button class="btn ghost" data-act="radd">+ 학생 추가</button><button class="btn pri" data-act="rsave">명단 저장</button>${teacher.saved === 'roster' ? '<span class="saved">저장했어요</span>' : ''}</div>
  <div style="margin-top:20px;border-top:1px solid #e1e6e3;padding-top:14px">
  <p class="mute">학생이 많으면 엑셀로 한 번에 채우는 게 편해요. 양식을 내려받아 번호·이름(비밀번호는 쓸 때만)을 채운 뒤 다시 올리면 명단 전체가 반영돼요.</p>
  <div class="row"><button class="btn sec" data-act="rxdown">엑셀 양식 내려받기</button></div>
  <div class="drop" style="margin-top:10px"><input type="file" id="rxfile" accept=".xlsx,.xls" style="max-width:320px;margin:10px auto"></div>
  <p class="${/실패|오류/.test(teacher.excelMsg) ? 'err' : 'note'}">${esc(teacher.excelMsg)}</p>
  </div>`;
}
async function loadRosterEdit() {
  let pwMap = {};
  try { const snap = await getDoc(cdoc('secret', 'students')); if (snap.exists()) pwMap = snap.data().pw || {}; } catch (e) { }
  // roster(실시간 구독 캐시)는 방금 올린 엑셀 쓰기가 아직 반영 안 됐을 수 있어 매번 직접 다시 읽는다
  let rosterData = roster || {};
  try { const rsnap = await getDoc(cdoc('config', 'roster')); if (rsnap.exists()) rosterData = rsnap.data().students || {}; } catch (e) { }
  const defaultPw = Object.fromEntries(DEFAULT_ROSTER.map(r => [String(r.num), r.pw]));
  teacher.rosterEdit = Object.keys(rosterData).sort((a, b) => +a - +b).map(n => ({ num: n, name: rosterData[n].name, use: rosterData[n].use, pw: pwMap[n] ?? defaultPw[n] ?? '' }));
  render();
}
function vTCases() {
  const rows = teacher.caseEdit || (teacher.caseEdit = casesArr.map(c => ({ ...c })));
  return `<h3>사건·탐정 수첩</h3>${rows.map((c, i) => `<div class="form2" style="border-bottom:1px solid #e1e6e3;padding-bottom:12px;margin-bottom:12px">
  <label>${esc(c.id)} 열기</label><input type="checkbox" data-f="copen" data-i="${i}" ${c.open ? 'checked' : ''}>
  <label>이름</label><input data-f="cname" data-i="${i}" value="${esc(c.name)}">
  <label>설명</label><input data-f="cdesc" data-i="${i}" value="${esc(c.desc)}">
  <label>관련 차시</label><input data-f="clessons" data-i="${i}" value="${esc(c.lessons)}">
  <label>탐정 수첩(힌트)</label><textarea data-f="chint" data-i="${i}">${esc(c.hint)}</textarea>
  </div>`).join('')}<div class="row"><button class="btn pri" data-act="csave">저장</button>${teacher.saved === 'cases' ? '<span class="saved">저장했어요</span>' : ''}</div>`;
}
function vTBank() {
  const rows = teacher.bankEdit || (teacher.bankEdit = bankArr.map(b => ({ ...b })));
  return `<h3>자료 은행</h3><div class="scroll"><table class="et"><thead><tr><th>사용</th><th>제목</th><th>항목어</th><th>수량어</th><th>항목들(쉼표)</th><th>단위</th><th>그림</th><th></th></tr></thead><tbody>
  ${rows.map((b, i) => `<tr><td class="c"><input type="checkbox" data-f="buse" data-i="${i}" ${b.use ? 'checked' : ''}></td><td><input data-f="btitle" data-i="${i}" value="${esc(b.title)}"></td><td><input data-f="bitem" data-i="${i}" value="${esc(b.itemWord)}"></td><td><input data-f="bqty" data-i="${i}" value="${esc(b.qtyWord)}"></td><td><input data-f="bitems" data-i="${i}" value="${esc(b.items)}"></td><td><input data-f="bunit" data-i="${i}" value="${esc(b.unit)}"></td><td><input data-f="bemoji" data-i="${i}" value="${esc(b.emoji)}"></td><td><button class="x" data-act="bdel" data-i="${i}">✕</button></td></tr>`).join('')}
  </tbody></table></div><div class="row"><button class="btn ghost" data-act="badd">+ 자료 추가</button><button class="btn pri" data-act="bsave">저장</button>${teacher.saved === 'bank' ? '<span class="saved">저장했어요</span>' : ''}</div>`;
}
function vTMisc() {
  const rows = teacher.miscEdit || (teacher.miscEdit = miscArr.map(m => ({ ...m })));
  return `<h3>오개념</h3>${rows.map((m, i) => `<div class="form2" style="border-bottom:1px solid #e1e6e3;padding-bottom:12px;margin-bottom:12px">
  <label>${esc(m.code)} 이름</label><input data-f="mname" data-i="${i}" value="${esc(m.name)}">
  <label>학생용 까닭</label><textarea data-f="mwhy" data-i="${i}">${esc(m.why)}</textarea>
  <label>보충 설명</label><textarea data-f="mfix" data-i="${i}">${esc(m.fix)}</textarea>
  <label>보고서 문장</label><textarea data-f="mreport" data-i="${i}">${esc(m.report)}</textarea>
  </div>`).join('')}<div class="row"><button class="btn pri" data-act="msave">저장</button>${teacher.saved === 'misc' ? '<span class="saved">저장했어요</span>' : ''}</div>`;
}
function vTSettings() {
  const s = teacher.settingsEdit || (teacher.settingsEdit = { ...settings });
  return `<h3>설정</h3><div class="form2">
  <label>교실 이름</label><input data-f="sappTitle" value="${esc(s.appTitle)}">
  <label>반 이름</label><input data-f="sclassName" value="${esc(s.className)}">
  <label>학생 비밀번호 사용</label><input type="checkbox" data-f="sstudentPw" ${s.studentPw ? 'checked' : ''}>
  <label>한 번에 풀 문제 수</label><input type="number" min="4" max="20" data-f="smissionSize" value="${s.missionSize}">
  <label>단계 올리기 기준(연속)</label><input type="number" min="1" max="10" data-f="spromoteStreak" value="${s.promoteStreak}">
  <label>단계 내리기 기준(연속)</label><input type="number" min="1" max="10" data-f="sdemoteStreak" value="${s.demoteStreak}">
  <label>탐정 수첩 사용</label><input type="checkbox" data-f="shints" ${s.hints ? 'checked' : ''}>
  <label>소리</label><input type="checkbox" data-f="ssound" ${s.sound ? 'checked' : ''}>
  <label>시작 단계</label><input type="number" min="1" max="5" data-f="sstartLevel" value="${s.startLevel}">
  </div><div class="row"><button class="btn pri" data-act="ssave">설정 저장</button>${teacher.saved === 'settings' ? '<span class="saved">저장했어요</span>' : ''}</div>
  <div style="margin-top:28px;border-top:1px solid #e1e6e3;padding-top:14px">
  <h3 style="color:#b3261e">반 삭제</h3>
  <p class="mute">이 반의 학생 명단·진행 상황·설문을 포함한 모든 데이터가 완전히 사라지고 되돌릴 수 없어요. 지우려면 반 이름 <b>${esc(classNameOf(classId))}</b>을(를) 아래에 그대로 입력하세요.</p>
  <div class="form2"><label>반 이름 확인</label><input data-f="delconfirm" value="${esc(teacher.delConfirm)}" placeholder="${esc(classNameOf(classId))}"></div>
  <p class="err">${esc(teacher.delErr)}</p>
  <button class="btn" style="background:#b3261e;color:#fff" data-act="classdel" ${teacher.delConfirm === classNameOf(classId) && !teacher.delBusy ? '' : 'disabled'}>${teacher.delBusy ? '지우는 중…' : '반 영구 삭제'}</button>
  </div>`;
}
function vTExcel() {
  return `<h3>엑셀</h3><p class="mute">화면에서 바로 편집할 수도 있고, 엑셀로 내려받아 고친 다음 다시 올릴 수도 있어요.</p>
  <div class="row"><button class="btn sec" data-act="xdown">엑셀로 내려받기</button></div>
  <div class="drop" style="margin-top:14px"><p class="mute">설정·학생명단·사건·자료은행·탐정수첩·오개념 시트를 담은 엑셀 파일을 골라 주세요.</p>
  <input type="file" id="xfile" accept=".xlsx,.xls" style="max-width:320px;margin:10px auto"></div>
  <p class="${/실패|오류/.test(teacher.excelMsg) ? 'err' : 'note'}" style="margin-top:10px">${esc(teacher.excelMsg)}</p>`;
}

/* ---------- render ---------- */
function render() {
  const a = document.activeElement, fid = a && a.id ? a.id : null; let ss = null; try { ss = a.selectionStart } catch (e) { }
  let html;
  if (authErr) html = `<div class="login"><div class="wrap"><div class="notice"><h2>연결하지 못했어요</h2><p class="err">${esc(authErr)}</p></div></div></div>`;
  else if (!uid || !classListIn) html = `<div class="login"><div class="wrap" style="text-align:center"><img class="cat xl loading-spin" src="img/icon-loading-magnifier.png" alt=""><p class="mute">사무소 문을 여는 중이에요…</p></div></div>`;
  else if (view === 'studentpick') html = vStudentPick();
  else if (view === 'tentry') html = vTEntry();
  else if (view === 'home') html = vHome();
  else if (!classId) html = vHome();
  else if (!allLoaded()) html = `<div class="login"><div class="wrap" style="text-align:center"><img class="cat xl loading-spin" src="img/icon-loading-magnifier.png" alt=""><p class="mute">사무소 문을 여는 중이에요…</p></div></div>`;
  else if (view === 'login') html = vLogin();
  else if (view === 'mission') html = vMission();
  else if (view === 'result') html = vResult();
  else if (view === 'report') html = vReport();
  else if (view === 'final') html = vFinal();
  else if (view === 'teacher') html = vTeacher();
  else html = session ? vBoard() : vLogin();
  $('#app').innerHTML = html;
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus(); try { if (ss != null) el.setSelectionRange(ss, ss) } catch (e) { } } }
}

/* ---------- 미션 진행 로직 ---------- */
function startCase(id) {
  const g = myGame(id);
  const size = id === 'G5' ? Math.max(1, Math.round(settings.missionSize / 2)) : settings.missionSize;
  run = { game: id, size, lv: g.lv, startLv: g.lv, idx: 0, noHintStreak: 0, wrongStreak: 0, correct: 0, hintsUsed: 0, items: [], hintOpen: false, feedback: null, promoted: false, demoted: false, chaseGap: 100, modalOpen: true };
  rankUp = { show: false, tier: 0, rank: '' };
  nextQuestion(); go('mission');
}
function nextQuestion() {
  run.q = makeQuestion(run.game, bankForGames(), run.lv);
  run.st = run.q.init();
  run.hintOpen = false; run.feedback = null; run.promoted = false; run.demoted = false; run.qStart = Date.now();
}
function submitAnswer() {
  const r = run.q.check(run.st);
  if (r.partial) { render(); return; }
  if (run.hintOpen) run.hintsUsed++;
  run.items.push({ type: run.q.type, lv: run.lv, ok: r.ok, mis: r.mis || null, hint: run.hintOpen, sec: Math.round((Date.now() - run.qStart) / 1000) });
  if (r.ok) { run.correct++; if (!run.hintOpen) { run.noHintStreak++; run.wrongStreak = 0; if (run.noHintStreak >= settings.promoteStreak && run.lv < 5) { run.lv++; run.noHintStreak = 0; run.promoted = true; } } else run.noHintStreak = 0; }
  else { run.wrongStreak++; run.noHintStreak = 0; if (run.wrongStreak >= settings.demoteStreak && run.lv > 1) { run.lv--; run.wrongStreak = 0; run.demoted = true; } }
  // 범인 추격전: 맞히면 성큼 다가가고, 틀리면 조금 멀어짐(0=잡음, 100=처음 거리)
  run.chaseGap = Math.max(0, Math.min(100, run.chaseGap + (r.ok ? -14 : 8)));
  run.st.done = true; run.feedback = r; render();
}
function nextStep() {
  // 문제 모달을 닫아서 추격 장면이 보이게 하고(정답이면 질주, 오답이면 넘어짐), 잠깐 뒤 다음 문제를 염
  run.modalOpen = false; render();
  setTimeout(() => {
    if (run !== null) {
      run.idx++;
      if (run.idx >= run.size) finishMission();
      else { nextQuestion(); run.modalOpen = true; render(); }
    }
  }, 900);
}
async function finishMission() {
  const accuracy = run.correct / run.size;
  const stars = accuracy >= .85 ? 3 : accuracy >= .70 ? 2 : accuracy >= .50 ? 1 : 0;
  const prevG = myGame(run.game);
  const justSolved = stars === 3 && !prevG.codeSolved;
  const caught = run.chaseGap <= 0;
  result = { game: run.game, total: run.size, correct: run.correct, hints: run.hintsUsed, stars, startLv: run.startLv, endLv: run.lv, items: run.items, justSolved, caught };
  const oldTier = rankTier(myTotalStars());
  go('result');
  try {
    await addDoc(ccol('missions'), { num: session.num, name: session.name, game: run.game, startLv: run.startLv, endLv: run.lv, total: run.size, correct: run.correct, stars, hints: run.hintsUsed, at: Date.now(), items: run.items });
    const newStars = Math.max(prevG.stars, stars);
    const newSolved = prevG.codeSolved || stars === 3;
    // 등급 상승 연출 판단용 추정치일 뿐, 실제 저장은 바로 아래에서 사건의 lv·stars 칸만 따로 건드림
    const estGames = { ...(progress && progress.games), [run.game]: { lv: run.lv, stars: newStars } };
    const newTotal = casesArr.reduce((a, c) => a + ((estGames[c.id] && estGames[c.id].stars) || 0), 0);
    const newTier = rankTier(newTotal);
    if (newTier > oldTier) { rankUp = { show: true, tier: newTier, rank: rankOf(newTotal) }; render(); }
    // setDoc(...,{merge:true})는 점(.)이 든 키를 "중첩 경로"가 아니라 글자 그대로의 필드 이름으로 취급하므로,
    // 문서가 반드시 있게 만든 뒤 updateDoc으로 games.사건.lv 같은 중첩 경로를 안전하게 갱신함
    await setDoc(cdoc('progress', session.num), { num: session.num, name: session.name }, { merge: true });
    await updateDoc(cdoc('progress', session.num), {
      [`games.${run.game}.lv`]: run.lv, [`games.${run.game}.stars`]: newStars, [`games.${run.game}.codeSolved`]: newSolved,
      missions: increment(1), last: Date.now()
    });
  } catch (e) { }
}

/* ---------- 최종 미션 로직(학생 개인별 조사) ---------- */
function startFinal() {
  fin.choice = null; fin.err = ''; fin.tbl = {}; fin.tblChecked = false; fin.q = ''; fin.rows = {}; fin.checked = false; fin.done = false; fin.marks = null; fin.unlocked = null;
  fin.phase = 'create'; fin.votingFor = null; fin.draft = { title: '', options: ['', '', ''] };
  watchMySurvey(); watchOpenSurveys(); go('final');
}
async function createMySurvey() {
  const d = fin.draft, opts = d.options.map(o => o.trim()).filter(Boolean);
  if (!d.title.trim() || opts.length < 2) { fin.err = '제목과 항목 2개 이상이 필요해요.'; render(); return; }
  fin.busy = true; fin.err = ''; render();
  try { await setDoc(cdoc('surveys', session.num), { num: session.num, name: session.name, title: d.title.trim(), options: opts, status: 'open', createdAt: Date.now() }); fin.busy = false; }
  catch (e) { fin.busy = false; fin.err = '만들지 못했어요. 다시 시도해 주세요.'; }
  render();
}
async function closeMySurvey() {
  try { await updateDoc(cdoc('surveys', session.num), { status: 'closed' }); } catch (e) { }
}
async function reopenMySurvey() {
  try { await updateDoc(cdoc('surveys', session.num), { status: 'open' }); } catch (e) { }
}
async function finVoteSubmit() {
  if (fin.choice == null || fin.busy || !fin.votingFor) return;
  fin.busy = true; render();
  try {
    await setDoc(cdoc('surveys', fin.votingFor, 'votes', session.num), { num: session.num, choice: fin.choice, at: Date.now() });
    fin.votedIn[fin.votingFor] = true; fin.votingFor = null; fin.choice = null; fin.busy = false;
  } catch (e) { fin.busy = false; fin.err = '이미 참여했거나 조사가 마감되었어요.'; }
  render();
}
function finTableCheck(auto) {
  const c = finCounts(), sum = c.reduce((a, b) => a + b, 0);
  if (auto) { c.forEach((v, i) => fin.tbl[i] = String(v)); fin.tbl.sum = String(sum); }
  const marks = {}; let ok = true;
  fin.mySurvey.options.forEach((_, i) => { const good = +fin.tbl[i] === c[i]; marks[i] = good ? 'ok' : 'bad'; if (!good) ok = false; });
  const sumOk = +fin.tbl.sum === sum; marks.sum = sumOk ? 'ok' : 'bad'; if (!sumOk) ok = false;
  fin.tblMarks = marks; fin.tblChecked = true; fin.tblOk = ok;
}
function finGraphCheck() {
  const c = finCounts(), units = UNITS[fin.units].u;
  const marks = {}; let ok = true;
  fin.mySurvey.options.forEach((_, i) => { const r = fin.rows[i] || []; const good = valueOf(r, units) === c[i] && minimal(r, units); marks[i] = good ? 'ok' : 'bad'; if (!good) ok = false; });
  fin.marks = marks; fin.checked = true;
  if (ok) { fin.done = true; saveFinalMission(); }
}
async function saveFinalMission() {
  try {
    await addDoc(ccol('missions'), { num: session.num, name: session.name, game: 'F', startLv: 0, endLv: 0, total: 1, correct: 1, stars: 0, hints: 0, at: Date.now(), items: [] });
    await setDoc(cdoc('progress', session.num), { num: session.num, name: session.name, missions: increment(1), last: Date.now() }, { merge: true });
  } catch (e) { }
}

/* ---------- 동작(이벤트) ---------- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b || b.disabled) return;
  const act = b.dataset.act, i = +b.dataset.i;
  switch (act) {
    case 'gohome': go('home'); break;
    case 'gohome-student': go('studentpick'); break;
    case 'gohome-teacher': tlogin = { classMode: 'pick', classPickId: '', newName: '', pw: '', pw2: '', err: '', busy: false }; go('tentry'); break;
    case 'tclassmode': tlogin.classMode = b.dataset.m; tlogin.err = ''; render(); break;
    case 'tpickclass': tlogin.classPickId = b.dataset.c; render(); break;
    case 'tsubmit': await teacherSubmit(); break;
    case 'login': await studentLogin(); break;
    case 'logout': try { await deleteDoc(cdoc('sessions', uid)) } catch (e) { } go('login'); break;
    case 'tlogout': try { await deleteDoc(cdoc('teachers', uid)) } catch (e) { } go(session ? 'board' : 'login'); break;
    case 'pickclass': enterClass(b.dataset.c); go('login'); break;
    case 'leaveclass': leaveClass(); break;
    case 'toboard': stopFinalWatchers(); run = null; result = null; go('board'); break;
    case 'startcase': startCase(b.dataset.c); break;
    case 'startfinal': startFinal(); break;
    case 'hint': run.hintOpen = !run.hintOpen; render(); break;
    case 'submit': submitAnswer(); break;
    case 'next': nextStep(); break;
    case 'report-self': reportFor = session.num; go('report'); loadReport(session.num); break;
    case 'print': window.print(); break;
    case 'fintab': if (!b.disabled) { fin.phase = b.dataset.t; render(); } break;
    case 'fingo': fin.phase = b.dataset.t; fin.unlocked = { ...(fin.unlocked || {}), [b.dataset.t]: true }; render(); break;
    case 'finchoice': fin.choice = i; render(); break;
    case 'finpreset': { const p = SURVEY_PRESETS[i]; fin.draft.title = p.t; fin.draft.options = [...p.o]; render(); break; }
    case 'fdaddopt': if (fin.draft.options.length < 8) fin.draft.options.push(''); render(); break;
    case 'fddelopt': if (fin.draft.options.length > 2) fin.draft.options.splice(i, 1); render(); break;
    case 'fincreate': await createMySurvey(); break;
    case 'finclosemine': await closeMySurvey(); break;
    case 'finreopenmine': await reopenMySurvey(); break;
    case 'finvotepick': fin.votingFor = b.dataset.n; fin.choice = null; fin.err = ''; render(); break;
    case 'finvotecancel': fin.votingFor = null; render(); break;
    case 'finvotesubmit': await finVoteSubmit(); break;
    case 'fintcheck': finTableCheck(false); render(); break;
    case 'fintauto': finTableCheck(true); render(); break;
    case 'finemo': fin.emoji = b.dataset.e; render(); break;
    case 'finunit': if (fin.units !== b.dataset.u) { fin.units = b.dataset.u; fin.rows = {}; fin.checked = false; } render(); break;
    case 'fingcheck': finGraphCheck(); render(); break;
    case 'stamp': {
      const r = +b.dataset.r, k = +b.dataset.k, d = +b.dataset.d;
      if (run && !run.st.done) { run.st.rows[r][k] = Math.max(0, (run.st.rows[r][k] || 0) + d); }
      else if (view === 'final') { const row = fin.rows[r] = fin.rows[r] || UNITS[fin.units].u.map(() => 0); row[k] = Math.max(0, row[k] + d); fin.checked = false; }
      render(); break;
    }
    case 'pickrow': if (run) { run.st.row = +b.dataset.r; render(); } break;
    case 'choice': if (run) { run.st.choice = i; render(); } break;
    case 'reason': if (run) { run.st.reason = i; render(); } break;
    case 'card': if (run) { run.st.cards[i] = !run.st.cards[i]; render(); } break;
    case 'teacher': go('teacher'); break;
    case 'ttab': teacher.tab = b.dataset.t; teacher.saved = ''; if (b.dataset.t === 'final') { teacher.finSurveys = null; teacher.finOpenNum = null; } render(); break;
    case 'topenreport': reportFor = b.dataset.n; go('report'); loadReport(b.dataset.n); break;
    case 'radd': teacher.rosterEdit.push({ num: '', name: '', pw: '', use: true }); render(); break;
    case 'rdel': teacher.rosterEdit.splice(i, 1); render(); break;
    case 'rsave': await saveRoster(); break;
    case 'csave': await saveCases(); break;
    case 'badd': teacher.bankEdit.push({ use: true, title: '', itemWord: '', qtyWord: '', items: '', unit: '', emoji: '' }); render(); break;
    case 'bdel': teacher.bankEdit.splice(i, 1); render(); break;
    case 'bsave': await saveBank(); break;
    case 'msave': await saveMisc(); break;
    case 'ssave': await saveSettings(); break;
    case 'fintoggle': await setDoc(cdoc('config', 'live'), { open: !finalOpen }, { merge: true }); break;
    case 'finopenone': await openFinOne(b.dataset.n); break;
    case 'finbackstatus': teacher.finOpenNum = null; teacher.finSurveys = null; render(); break;
    case 'finclose': await updateDoc(cdoc('surveys', teacher.finOpenNum), { status: 'closed' }); await openFinOne(teacher.finOpenNum); break;
    case 'finreopen': await updateDoc(cdoc('surveys', teacher.finOpenNum), { status: 'open' }); await openFinOne(teacher.finOpenNum); break;
    case 'finundo': try { await deleteDoc(cdoc('surveys', teacher.finOpenNum, 'votes', b.dataset.n)) } catch (e) { } await openFinOne(teacher.finOpenNum); break;
    case 'finbig': teacher.big = !teacher.big; render(); break;
    case 'xdown': await excelDownload(); break;
    case 'rxdown': await rosterExcelDownload(); break;
    case 'classdel': await deleteClass(); break;
  }
});
document.addEventListener('input', ev => {
  const t = ev.target, f = t.dataset && t.dataset.f; if (!f) return;
  const i = t.dataset.i != null ? +t.dataset.i : null;
  if (f === 'num') { t.value = t.value.replace(/\D/g, ''); loginForm.num = t.value; }
  else if (f === 'name') loginForm.name = t.value;
  else if (f === 'pw') loginForm.pw = t.value;
  else if (f === 'tpw') tlogin.pw = t.value;
  else if (f === 'tpw2') tlogin.pw2 = t.value;
  else if (f === 'ans') { t.value = t.value.replace(/\D/g, ''); run.st.ans = t.value; render(); }
  else if (f === 'tin') { if (run) { run.st.tin = run.st.tin || {}; run.st.tin[t.dataset.k] = t.value; render(); } else if (view === 'final') { fin.tbl[t.dataset.k] = t.value; fin.tblChecked = false; render(); } }
  else if (f === 'finq') { fin.q = t.value; const g = $('#finemogrid'); if (g) g.innerHTML = (fin.q.trim() ? emoMatches(fin.q) : emoSuggest()).map(e => `<button class="emo ${fin.emoji === e ? 'on' : ''}" data-act="finemo" data-e="${esc(e)}">${esc(e)}</button>`).join(''); }
  else if (f === 'fdtitle') fin.draft.title = t.value;
  else if (f === 'fdopt') fin.draft.options[i] = t.value;
  else if (f === 'tnewname') tlogin.newName = t.value;
  else if (f === 'rnum') { teacher.rosterEdit[i].num = t.value; }
  else if (f === 'rname') teacher.rosterEdit[i].name = t.value;
  else if (f === 'rpw') teacher.rosterEdit[i].pw = t.value;
  else if (f === 'ruse') teacher.rosterEdit[i].use = t.checked;
  else if (f === 'copen') teacher.caseEdit[i].open = t.checked;
  else if (f === 'cname') teacher.caseEdit[i].name = t.value;
  else if (f === 'cdesc') teacher.caseEdit[i].desc = t.value;
  else if (f === 'clessons') teacher.caseEdit[i].lessons = t.value;
  else if (f === 'chint') teacher.caseEdit[i].hint = t.value;
  else if (f === 'buse') teacher.bankEdit[i].use = t.checked;
  else if (f === 'btitle') teacher.bankEdit[i].title = t.value;
  else if (f === 'bitem') teacher.bankEdit[i].itemWord = t.value;
  else if (f === 'bqty') teacher.bankEdit[i].qtyWord = t.value;
  else if (f === 'bitems') teacher.bankEdit[i].items = t.value;
  else if (f === 'bunit') teacher.bankEdit[i].unit = t.value;
  else if (f === 'bemoji') teacher.bankEdit[i].emoji = t.value;
  else if (f === 'mname') teacher.miscEdit[i].name = t.value;
  else if (f === 'mwhy') teacher.miscEdit[i].why = t.value;
  else if (f === 'mfix') teacher.miscEdit[i].fix = t.value;
  else if (f === 'mreport') teacher.miscEdit[i].report = t.value;
  else if (f === 'delconfirm') { teacher.delConfirm = t.value; render(); }
  else if (f.startsWith('s')) { const k = f.slice(1); teacher.settingsEdit[k] = t.type === 'checkbox' ? t.checked : (t.type === 'number' ? +t.value : t.value); }
});
document.addEventListener('change', ev => {
  if (ev.target.id === 'xfile' || ev.target.id === 'rxfile') excelUpload(ev.target.files[0]);
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Enter' && run && ev.target.dataset && ev.target.dataset.f === 'ans' && run.q.ready(run.st) && !run.feedback) submitAnswer();
});

/* ---------- 로그인/선생님 제출 ---------- */
async function studentLogin() {
  const f = loginForm, num = String(+f.num || '');
  if (!num || !f.name.trim()) { f.err = '번호와 이름을 모두 써 주세요.'; render(); return; }
  if (settings.studentPw && !/^\d{4}$/.test(f.pw)) { f.err = '비밀번호 숫자 4개를 써 주세요.'; render(); return; }
  f.busy = true; f.err = ''; render();
  try {
    const data = { num, name: f.name.trim() };
    if (settings.studentPw) data.pw = f.pw;
    await setDoc(cdoc('sessions', uid), data);
    f.busy = false;
  } catch (e) { f.busy = false; f.err = '번호·이름(또는 비밀번호)이 명단과 달라요. 다시 확인해 주세요.'; render(); }
}
async function teacherSubmit() {
  const t = tlogin;
  if (!t.pw || t.pw.length < 4) { t.err = '비밀번호를 4자 이상 써 주세요.'; render(); return; }
  if (t.classMode === 'new') {
    const name = t.newName.trim();
    if (!name) { t.err = '반 이름을 써 주세요.'; render(); return; }
    if (t.pw !== t.pw2) { t.err = '비밀번호가 서로 달라요.'; render(); return; }
    t.busy = true; t.err = ''; render();
    try {
      const ref = await addDoc(collection(fs, 'detectiveClasses'), { name, createdAt: Date.now() });
      enterClass(ref.id);
      await setDoc(cdoc('secret', 'teacher'), { pw: t.pw });
      await setDoc(cdoc('teachers', uid), { pw: t.pw, at: Date.now() });
      await setDoc(cdoc('config', 'settings'), { ...DEFAULT_SETTINGS, className: name });
      t.busy = false; go('teacher');
    } catch (e) { t.busy = false; t.err = '반을 만들지 못했어요. 다시 시도해 주세요.'; render(); }
  } else {
    if (!t.classPickId) { t.err = '반을 골라 주세요.'; render(); return; }
    t.busy = true; t.err = ''; render();
    try {
      await setDoc(doc(fs, 'detectiveClasses', t.classPickId, 'teachers', uid), { pw: t.pw, at: Date.now() });
      enterClass(t.classPickId);
      t.busy = false; go('teacher');
    } catch (e) { t.busy = false; t.err = '비밀번호가 달라요.'; render(); }
  }
}

/* ---------- 선생님 저장 ---------- */
async function saveRoster() {
  const students = {}, pwMap = {};
  teacher.rosterEdit.forEach(r => { if (r.num) { const n = String(+r.num); students[n] = { name: r.name, use: r.use !== false }; if (r.pw) pwMap[n] = r.pw; } });
  await setDoc(cdoc('config', 'roster'), { students });
  await setDoc(cdoc('secret', 'students'), { pw: pwMap });
  teacher.saved = 'roster'; render();
}
async function saveCases() { await setDoc(cdoc('config', 'cases'), { rows: teacher.caseEdit }); teacher.saved = 'cases'; render(); }
async function saveBank() { await setDoc(cdoc('config', 'bank'), { rows: teacher.bankEdit }); teacher.saved = 'bank'; render(); }
async function saveMisc() { await setDoc(cdoc('config', 'misc'), { rows: teacher.miscEdit }); teacher.saved = 'misc'; render(); }
async function saveSettings() {
  await setDoc(cdoc('config', 'settings'), teacher.settingsEdit);
  if (teacher.settingsEdit.className && teacher.settingsEdit.className !== classNameOf(classId)) {
    try { await updateDoc(doc(fs, 'detectiveClasses', classId), { name: teacher.settingsEdit.className }); } catch (e) { }
  }
  teacher.saved = 'settings'; render();
}
async function deleteClass() {
  if (teacher.delConfirm !== classNameOf(classId) || teacher.delBusy) return;
  teacher.delBusy = true; teacher.delErr = ''; render();
  try {
    // teachers는 맨 마지막에 지운다: 그 전에 지우면 isTeacher()가 꺼져서 나머지(반 문서 포함) 삭제 권한이 막힘
    for (const name of ['config', 'secret', 'sessions', 'progress', 'missions', 'surveys']) {
      const snap = await getDocs(ccol(name));
      for (const d of snap.docs) {
        if (name === 'surveys') {
          const vsnap = await getDocs(collection(d.ref, 'votes'));
          for (const v of vsnap.docs) await deleteDoc(v.ref);
        }
        await deleteDoc(d.ref);
      }
    }
    await deleteDoc(doc(fs, 'detectiveClasses', classId));
    const tsnap = await getDocs(ccol('teachers'));
    for (const d of tsnap.docs) await deleteDoc(d.ref);
    teacher.delBusy = false;
    leaveClass();
  } catch (e) { console.error('deleteClass', e); teacher.delBusy = false; teacher.delErr = '삭제하지 못했어요. 다시 시도해 주세요.'; render(); }
}

/* ---------- 엑셀 ---------- */
async function loadXLSX() {
  if (window.XLSX) return window.XLSX;
  await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  return window.XLSX;
}
async function rosterSheet(XLSX) {
  const pwSnap = await getDoc(cdoc('secret', 'students')).catch(() => null);
  const pwMap = (pwSnap && pwSnap.exists() && pwSnap.data().pw) || {};
  const rows = Object.entries(roster || {}).map(([num, r]) => ({ num, name: r.name, pw: pwMap[num] || '', use: r.use !== false }));
  // 명단이 비어 있어도(새 반) 양식 칸(열 이름)은 보이게: 빈 배열이면 json_to_sheet가 헤더까지 생략해 버림
  return rows.length
    ? XLSX.utils.json_to_sheet(rows, { header: ['num', 'name', 'pw', 'use'] })
    : XLSX.utils.aoa_to_sheet([['num', 'name', 'pw', 'use']]);
}
async function rosterExcelDownload() {
  teacher.excelMsg = '엑셀을 만드는 중이에요…'; render();
  try {
    const XLSX = await loadXLSX();
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, await rosterSheet(XLSX), '학생명단');
    XLSX.writeFile(wb, `${settings.appTitle}_학생명단.xlsx`);
    teacher.excelMsg = '내려받기 완료!';
  } catch (e) { teacher.excelMsg = '내려받기에 실패했어요: ' + (e && e.message || e); }
  render();
}
async function excelDownload() {
  teacher.excelMsg = '엑셀을 만드는 중이에요…'; render();
  try {
    const XLSX = await loadXLSX();
    const wb = XLSX.utils.book_new();
    const addSheet = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), name);
    addSheet('설정', [settings]);
    XLSX.utils.book_append_sheet(wb, await rosterSheet(XLSX), '학생명단');
    addSheet('사건', casesArr.map(c => ({ id: c.id, order: c.order, title: c.title, name: c.name, lessons: c.lessons, open: c.open, desc: c.desc })));
    addSheet('자료은행', bankArr);
    addSheet('탐정수첩', casesArr.map(c => ({ id: c.id, hint: c.hint })));
    addSheet('오개념', miscArr);
    const [psnap, msnap] = await Promise.all([getDocs(ccol('progress')), getDocs(ccol('missions'))]);
    const progRows = []; psnap.forEach(d => { const p = d.data(); Object.entries(p.games || {}).forEach(([g, v]) => progRows.push({ num: p.num, name: p.name, game: g, lv: v.lv, stars: v.stars })); });
    addSheet('진행', progRows);
    const missionRows = [], itemRows = [];
    msnap.forEach(d => { const m = d.data(); missionRows.push({ num: m.num, name: m.name, game: m.game, startLv: m.startLv, endLv: m.endLv, total: m.total, correct: m.correct, stars: m.stars, hints: m.hints, at: m.at ? new Date(m.at).toLocaleString('ko-KR') : '' });
      (m.items || []).forEach(it => itemRows.push({ num: m.num, game: m.game, type: it.type, lv: it.lv, ok: it.ok, mis: it.mis || '', hint: it.hint, sec: it.sec })); });
    addSheet('미션기록', missionRows);
    addSheet('기록', itemRows);
    XLSX.writeFile(wb, `${settings.appTitle}_${settings.className}.xlsx`);
    teacher.excelMsg = '내려받기 완료!';
  } catch (e) { teacher.excelMsg = '내려받기에 실패했어요: ' + (e && e.message || e); }
  render();
}
function sheetRows(wb, ...names) { for (const n of names) if (wb.Sheets[n]) return window.XLSX.utils.sheet_to_json(wb.Sheets[n]); return null; }
// 엑셀 앱에 따라 머리글이 Num/NAME처럼 대소문자가 바뀌어 저장되는 경우가 있어 키를 소문자로 맞춰서 읽음
function lowerKeys(r) { const o = {}; for (const k in r) o[String(k).trim().toLowerCase()] = r[k]; return o; }
const BANK_EMOJI_FIX = { oxygen: '🫧', fuel: '⛽', food: '📦', crystal: '💎', paw: '🐾', ball: '⚽', water: '💧', alien: '👽' };
async function excelUpload(file) {
  if (!file) return;
  teacher.excelMsg = '엑셀을 읽는 중이에요…'; render();
  try {
    const XLSX = await loadXLSX();
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const sRows = sheetRows(wb, '설정');
    if (sRows && sRows[0]) await setDoc(cdoc('config', 'settings'), { ...DEFAULT_SETTINGS, ...sRows[0] });
    const rRows = sheetRows(wb, '학생명단');
    let rosterCount = null;
    if (rRows) {
      const students = {}, pwMap = {};
      rRows.map(lowerKeys).forEach(r => { if (r.num != null && String(r.num).trim() !== '') { const n = String(r.num).trim(); students[n] = { name: String(r.name || ''), use: r.use !== false && r.use !== 'FALSE' && r.use !== 0 }; if (r.pw) pwMap[n] = String(r.pw); } });
      await setDoc(cdoc('config', 'roster'), { students });
      await setDoc(cdoc('secret', 'students'), { pw: pwMap });
      rosterCount = Object.keys(students).length;
    }
    const cRows = sheetRows(wb, '사건', '행성');
    const hRows = sheetRows(wb, '탐정수첩', '힌트편지');
    if (cRows || hRows) {
      const base = (cRows || casesArr).map(r => { const old = casesArr.find(c => c.id === r.id) || {}; return { id: r.id, order: +r.order || old.order, title: r.title || old.title, name: r.name || old.name, lessons: r.lessons || old.lessons, open: r.open !== false && r.open !== 'FALSE', desc: r.desc || old.desc, hint: old.hint }; });
      if (hRows) hRows.forEach(h => { const c = base.find(x => x.id === h.id); if (c) c.hint = h.hint || c.hint; });
      await setDoc(cdoc('config', 'cases'), { rows: base });
    }
    const bRows = sheetRows(wb, '자료은행', '보급상황');
    if (bRows) {
      const rows = bRows.map(r => { let emoji = r.emoji || r.그림 || ''; if (emoji && BANK_EMOJI_FIX[emoji]) emoji = BANK_EMOJI_FIX[emoji]; return { use: r.use !== false && r.use !== 'FALSE', title: r.title || '', itemWord: r.itemWord || r.itemword || '', qtyWord: r.qtyWord || r.qtyword || '', items: r.items || '', unit: r.unit || '', emoji: emoji || '🔍' }; });
      await setDoc(cdoc('config', 'bank'), { rows });
    }
    const mRows = sheetRows(wb, '오개념');
    if (mRows) await setDoc(cdoc('config', 'misc'), { rows: mRows.map(r => ({ code: r.code, name: r.name, why: r.why, fix: r.fix, report: r.report })) });
    teacher.excelMsg = rRows && rosterCount === 0
      ? '학생명단 시트를 찾았지만 번호가 채워진 줄이 없어요. 머리글(num/name/pw/use) 줄은 그대로 두고 그 아래 줄부터 채워서 다시 올려 주세요.'
      : rRows ? `올리기 완료! 학생 ${rosterCount}명 포함, 반영된 시트를 적용했어요.`
      : '올리기 완료! 반영된 시트를 적용했어요.';
    teacher.rosterEdit = teacher.caseEdit = teacher.bankEdit = teacher.miscEdit = teacher.settingsEdit = null;
  } catch (e) { teacher.excelMsg = '올리기에 실패했어요: ' + (e && e.message || e); }
  render();
}

/* ---------- 시작 ---------- */
onAuthStateChanged(auth, u => { if (!u) return; uid = u.uid; bootResolveClass(); render(); });
watchClassList();
signInAnonymously(auth).catch(e => {
  authErr = e && (e.code === 'auth/operation-not-allowed' || e.code === 'auth/admin-restricted-operation')
    ? 'Firebase 콘솔 → Authentication → 로그인 방법에서 "익명"을 사용 설정해 주세요.'
    : '인터넷 연결을 확인하고 새로고침해 주세요. (' + (e && e.code || '오류') + ')';
  render();
});
render();
