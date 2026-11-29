# easy_graph — 그림그래프 수업 도구 (3학년 2학기 6단원)

초등 3학년 그림그래프 학습 도구. "게임이라기보다 게임 요소를 넣은 학습 도구"가 목표.
Firebase 프로젝트: `class-58766` (웹 설정은 `survey-app/index.html` 상단에 있음, Analytics는 쓰지 않음).

## 폴더
- `survey-app/` — **완성·동작하는 1차 버전**. 실시간 학급 조사 앱(선생님이 조사를 열면 4자리 코드·QR 생성 → 학생이 코드 입력 → 번호 선택+투표(번호당 1회) → 마감 후 바를 정 세기·표·이모지 그림그래프). 익명 로그인 + Firestore. 규칙은 `survey-app/firestore.rules`.
- `detective/` — **작업 중인 2차 버전 「그림그래프 탐정단」**. 아래 "남은 일" 참고.

## 2차 버전 「그림그래프 탐정단」 결정 사항
- 레퍼런스: 사용자가 가진 기존 앱 「그림그래프 우주 보급 작전」(구글 시트 기반). 구조는 그대로 따르되 콘셉트만 **탐정단**으로 바꿈.
- 마스코트: **고양이 탐정 「냥록 반장」**(사냥모자·돋보기, SVG로 직접 그림. 병아리는 쓰지 않음). 말투 끝에 가끔 "~냥".
- 화면 분위기: 탐정 사무소 — 깊은 초록 벽, 코르크 사건 게시판, 마닐라 사건 파일, 흰 수사 서류. 글꼴 Jua(제목) + Gowun Dodum(본문). `detective/css/style.css`에 이미 클래스 정의됨.
- **학급 분리**: 여러 반(여러 선생님)이 같은 사이트를 함께 쓰므로, 모든 데이터는 `detectiveClasses/{classId}` 아래로 분리돼 있다. 들어오면 먼저 반을 고르고(이름 목록, 기기에 기억됨), 그 다음에야 평소 로그인 화면이 나온다. 반마다 선생님 비밀번호가 따로다.
- 흐름(레퍼런스와 같음):
  0. 「반 선택」: 반 이름 목록에서 고르거나(처음 1번만, 이후 기기에 기억) 선생님이 "새 반 만들기".
  1. 로그인 「탐정 신분증」: (반을 고른 뒤) 번호 + 이름(+설정 시 학생 비밀번호 4자리), 그 반 명단과 대조. 오른쪽 아래 「선생님 모드」.
  2. 「사건 게시판」: 사건 파일 6개(G1~G6) 카드 — 각 Lv(1~5)·별(0~3)·관련 차시 표시, 계급(견습 탐정→명탐정), 아래에 냥록 반장 안내 줄. 「내 수사 보고서」·「나가기」.
  3. 사건 진행: 상단(← 게시판, 사건 이름, Lv, 진행 점 n/8, 추리력 게이지=연속 정답, 「탐정 수첩」=힌트). 왼쪽 서류(그래프), 오른쪽 문제·답·피드백.
     - 한 번에 `missionSize`(기본 8)문제, G5는 절반.
     - 수첩 없이 연속 `promoteStreak`(3)번 맞히면 단계↑, 연속 `demoteStreak`(2)번 틀리면 단계↓.
     - 오답이면 오개념(M1~M9)의 학생용 까닭 + 보충 설명 + 정답 풀이를 보여 줌.
     - 별: 정답률 85%↑ 3개, 70%↑ 2개, 50%↑ 1개.
  4. 결과 화면 → 진행 저장.
  5. 「수사 보고서」(인쇄 가능): 총 문제·정답률·미션 수·수첩 사용, 영역별 성취(읽기 G1 / 나타내기 G2·G3·G5 / 해석·추리 G4·G6), 사건별 기록, 잘한 점, 개선 방향(오개념 보고서 문장), 자주 한 실수 표, 최근 기록, 나의 다짐 빈칸.
  6. **최종 미션 「우리 반 현장 조사」** — 선생님은 **켜고 끄기만** 한다. 실제 조사는 **학생이 각자 만든다**: 반 인원이 20명이면 설문이 20개 생기는 구조(선생님이 제목·항목을 입력해 반 전체가 하나에 투표하던 survey-app식 모델이 아님). 켜져 있으면 게시판에 최종 미션 카드가 열림 → (내 조사가 없으면) 제목+항목(2~8개) 정해 내 조사 열기, 동시에 친구들의 열린 조사 목록에서 골라 1회씩 투표 → 내 조사를 마감하면 내 응답으로 바를 정 세기 → 표 채우기(확인/자동) → 이모지 검색으로 그림 고르기 → 단위(10·1 / 5·1 / 10·5·1, 같은 그림을 크기로 구분) → 도장으로 그래프 그리기. 그래프를 바르게 완성하면 미션 기록(game `F`)으로 저장.
  7. 선생님 모드: 진행 현황(학생×사건 Lv·별, 미션 수, 최근 활동, 학생별 보고서 열기) / 최종 미션(켜고 끄기, 학생별 조사 목록에서 하나 열어보기 → 참여 현황(이름 표시)·응답 되돌리기·결과 크게 보기·마감/다시 열기) / 학생 명단 / 사건·탐정 수첩 / 자료 은행 / 오개념 / 설정 / 엑셀.
     - 엑셀: **화면 편집 + 엑셀 올리기·내려받기 둘 다**. SheetJS(cdnjs `xlsx/0.18.5`)를 필요할 때만 불러옴.
     - 내려받기 시트: 설정, 학생명단, 사건, 자료은행, 탐정수첩, 오개념, 진행, 미션기록, 기록(문제 단위).
     - 올리기: 설정·학생명단·사건·자료은행·탐정수첩·오개념만 반영. 옛 시트 이름(행성→사건, 보급상황→자료은행, 힌트편지→탐정수첩)도 받음. 옛 자료은행 `그림` 값이 이모지가 아니면(oxygen 등) 이모지로 바꿔 줌(oxygen🫧 fuel⛽ food📦 crystal💎 paw🐾 ball⚽ water💧 alien👽, 그 밖 🔍).

## 이미 만든 파일 (detective/)
- `js/data.js` — 기본값: 설정, 학생명단 24명(레퍼런스 엑셀의 예시 명단), 사건 6개(제목·이름·차시·설명·수첩 문장), 자료 은행 8종(탐정 소재, 이모지), 오개념 M1~M9(엑셀 원문), 문제 유형 이름, 조사 예시, 이모지 키워드 사전.
- `js/graph.js` — `graphHTML`(그림그래프; `stamp`=도장 ±버튼, `pickRow`=줄 고르기, `hidden`=?로 숨김, `marks`=줄 정오 표시), `tableHTML`(가로 표; 입력칸·합계), `decompose/valueOf/minimal`, `esc` 등.
- `js/games.js` — `makeQuestion(gameId, bank, level)`가 문제 객체를 돌려줌:
  `{ game, lv, type, prompt, init()→st, left(st)→HTML, right(st)→HTML, ready(st)→bool, check(st)→{ok, mis, explain} 또는 {partial:true} }`
  - 앱이 `st`를 바꾸는 약속: 클릭 `data-act` = `choice`(st.choice=i) / `reason`(st.reason=i) / `pickrow`(st.row=r) / `stamp`(st.rows[r][k]+=d, 0 이상) / `card`(st.cards[i] 토글); 입력 `data-f` = `ans`(st.ans) / `tin`(st.tin[k], k는 번호 또는 'sum').
  - 제출 뒤에는 `st.done=true`로 두고 다시 그리면 정오 표시가 나옴. G5는 표가 맞으면 `{partial:true}`를 돌려주고 그래프 단계로 넘어감(이때는 done 아님).
  - 단계별 범례: L1·L2 10/1, L3 10/1·5/1, L4·L5 100/10·50/10·10/5/1.
  - 노드로 6사건×5단계×400문제 생성 시험 통과(오류·undefined 없음).
- `css/style.css` — 로그인(.idcard), 게시판(.board .case), 진행(.mtop .mgrid .sheet .qbox .fb), 결과, 보고서(.report), 최종 미션(.paperbox .tabs .opts .emogrid .units .nums), 선생님(.ttabs .et .form2) 스타일.

## 진행 상황
`index.html`·`js/app.js`·`firestore.rules`·`firebase.json`·README는 완성돼 있음(1차로 survey-app식 "선생님이 하나의 조사를 여는" 모델로 구현했다가, 실기기 테스트 중 사용자 피드백으로 **학급 분리**와 **최종 미션을 학생 개인별 조사로** 다시 설계함 — 아래 Firestore 구조가 최신). 남은 건 실제 학생 기기 2~3대 + 선생님 기기 1대로 하는 현장 테스트뿐(브라우저 탭은 같은 프로필이면 로그인 상태를 공유해 "다른 기기" 시뮬레이션이 안 됨 — 진짜 기기로 확인 필요).

## Firestore 구조
detective 데이터는 전부 `detectiveClasses/{classId}` 아래(학급 분리). `classId`는 Firestore auto-id, 사용자에게는 반 이름만 보임. survey-app의 최상위 `surveys/{code}`는 그대로 두고 손대지 않음(완전히 별개).
- `detectiveClasses/{classId}` {name, createdAt} — 반 선택 화면에서 누구나 읽음(공개), 생성은 로그인만 하면 가능(이름만으로 반 뼈대를 만들고, 비밀번호는 바로 아래서 그 반 선생님이 만듦)
- `detectiveClasses/{classId}/config/settings` {appTitle, className, studentPw, missionSize, promoteStreak, demoteStreak, hints, sound, startLevel}
- `detectiveClasses/{classId}/config/roster` {students: {"1": {name, use}}}  ← 규칙에서 번호로 바로 찾도록 맵
- `detectiveClasses/{classId}/config/cases` {rows:[...]}, `.../bank` {rows:[... items는 쉼표 문자열]}, `.../misc` {rows:[...]}, `.../live` {open: true|false} — 최종 미션 켜짐 여부만(설문 포인터 아님)
- `detectiveClasses/{classId}/secret/teacher` {pw} — 아무도 못 읽음. 그 반에서 처음 한 번만 생성 가능, 이후 그 반 선생님만 수정
- `detectiveClasses/{classId}/secret/students` {pw: {"1":"1007"}} — 그 반 선생님만 읽기·쓰기
- `detectiveClasses/{classId}/teachers/{uid}` {pw, at} — 쓰기 규칙: `pw == get(detectiveClasses/{classId}/secret/teacher).pw` 일 때만 → 비밀번호를 서버 규칙으로 확인. 선생님 모드 나가기 = 이 문서 삭제
- `detectiveClasses/{classId}/sessions/{uid}` {num(문자열), name, pw?} — 규칙: 그 반 명단 이름 일치 + use, 학생 비밀번호 설정 시 secret/students와 일치
- `detectiveClasses/{classId}/progress/{num}` {num, name, games:{G1:{lv, stars}}, missions, last} — 본인(세션 번호) 또는 그 반 선생님
- `detectiveClasses/{classId}/missions/{auto}` {num, name, game, startLv, endLv, total, correct, stars, hints, at, items:[{type, lv, ok, mis, hint, sec}]} — 본인 생성, 본인·선생님 읽기
- `detectiveClasses/{classId}/surveys/{num}` {num, name, title, options, status, createdAt} — **문서 ID = 만든 학생의 번호**(학생 1명당 조사 1개, 본인만 생성). `.../votes/{voterNum}` {num, choice, at} — 투표자 본인 번호로 1회 생성(자기 설문엔 투표 불가), 마감 전만, 그 반 선생님(또는 설문 주인)이 삭제 가능

## Firebase 콘솔 준비 (배포 전)
Authentication → 익명 사용 설정 / Firestore 만들기(asia-northeast3) / 규칙 게시 / `firebase deploy`.
