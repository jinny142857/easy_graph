# 그림그래프 교실

조사 정하기 → 학생 참여(번호당 1회) → 바를 정(正) 세기·표 만들기 → 이모지 그림그래프 그리기

## 구조
- **선생님**: 첫 화면 → 선생님 화면 → 새 조사 만들기 → 4자리 조사 코드와 QR이 생김 → 참여 현황 실시간 확인 → 마감 → 결과·표·그림그래프를 화면에 띄워 함께 정리
- **학생**: 사이트 접속(또는 QR) → 조사 코드 4자리 입력 → 내 번호 누르기 + 항목 고르기 → 제출
  → 내 화면(참여 완료) → 선생님이 마감하면 자기 기기에서 표 채우기·그림그래프 그리기
- 이미 응답한 번호는 서버 규칙으로 막혀서 다시 응답할 수 없음. 잘못 누른 경우 선생님이 참여 현황에서 그 번호를 되돌리면 됨.
- 선생님 권한은 조사를 만든 기기(브라우저)에 묶여 있음(익명 로그인).

## Firebase 설정 (처음 한 번)
1. Firebase 콘솔 → **Authentication** → 시작하기 → 로그인 방법 → **익명** 사용 설정
2. **Firestore Database** → 데이터베이스 만들기(서울 asia-northeast3 권장)
3. Firestore → 규칙 탭에 `firestore.rules` 내용을 붙여 넣고 게시
   (또는 CLI: `firebase deploy --only firestore:rules`)
4. 배포: 이 폴더에서
   ```
   npm i -g firebase-tools
   firebase login
   firebase use class-58766
   firebase deploy
   ```
   → `https://class-58766.web.app` 으로 접속

## 데이터
- `surveys/{코드}`: title, options[], classSize, status(open/closed), owner(uid), createdAt
- `surveys/{코드}/votes/{번호}`: num, choice(항목 순서), uid, at
