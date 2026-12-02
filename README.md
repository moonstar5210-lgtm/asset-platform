# Road to Rich — 우리 부부 자산관리

Vite + React 프로젝트입니다. `main` 브랜치에 push하면 GitHub Actions가 자동으로 빌드해 GitHub Pages에 배포합니다.

## 폴더 구조

```
index.html                  Vite 진입 파일 (건드릴 일 거의 없음)
vite.config.js              base 경로 (저장소 이름과 같아야 함)
public/logo.png             로고 이미지
src/main.jsx                앱 시작점
src/App.jsx                 화면을 띄우고 기존 동작 코드를 실행
src/config.js               Supabase 연결 설정
src/styles/app.css          전체 스타일
src/legacy/body.html        화면 구조 (사이드바, 각 페이지, 로그인 창)
src/legacy/01-main.js       기존 동작 코드 (데이터, 렌더링, 클라우드 동기화)
src/legacy/02-donut-tooltip.js
src/legacy/03-asset-modal.js
src/legacy/04-debt-modal.js   부채 추가 팝업
.github/workflows/deploy.yml  push 시 자동 배포
```

## 개발

```bash
npm install
npm run dev      # http://localhost:5173/asset-platform/
npm run build    # dist/ 생성
```

## 수정 후 배포

```bash
git add .
git commit -m "수정 내용"
git push
```

## 참고

- 기존 코드는 `src/legacy/`에 그대로 옮겨 두었습니다. 페이지 단위로 React 컴포넌트(`src/pages/…`)로 옮기면서 legacy 쪽을 줄여 나가는 방식으로 이전할 수 있습니다.
- `src/legacy/*.js`를 수정한 뒤에는 개발 서버에서 브라우저를 새로고침해야 반영됩니다.
- 저장소 이름을 `asset-platform`이 아닌 다른 이름으로 만들면 `vite.config.js`의 `base`도 같은 이름으로 바꿔야 합니다.
