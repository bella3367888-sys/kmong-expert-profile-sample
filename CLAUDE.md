# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트 개요

크몽 외주 포트폴리오용으로 만든 **가상의** 1인 전문가·강사("한지호") 원페이지 프로필 정적 웹사이트입니다. 인물·기업명·수치·가격·후기·연락처는 모두 지어낸 것이므로 그대로 두고, 실제 개인정보는 절대 넣지 않습니다. 사이트 문구는 한국어입니다(`lang="ko"`).

## 명령어

빌드 단계, 패키지 매니저, 린터, 테스트가 없습니다. 직접 작성한 파일 3개(`index.html`, `assets/css/style.css`, `assets/js/main.js`)가 전부입니다.

```bash
python3 -m http.server 8000   # 저장소 루트에서 실행 후 http://localhost:8000 접속
```

변경을 확인할 때는 README 스크린샷과 같은 폭인 모바일(390px)과 데스크톱(1440px)에서 페이지를 열어 보고, JavaScript를 끈 상태에서도 내용이 제대로 보이는지 확인합니다.

## 배포

GitHub Pages가 **`gh-pages` 브랜치 루트**(`main`과 내용 동일)에서 https://bella3367888-sys.github.io/kmong-expert-profile-sample/ 로 배포합니다. 루트의 `.nojekyll`은 지우면 안 됩니다. `index.html`의 `og:url`·`og:image`는 이 주소를 기준으로 한 절대 URL입니다.

## 지켜야 할 제약

- **의존성·빌드 도구 없음.** 외부 리소스는 jsDelivr의 Pretendard 웹폰트 하나뿐입니다. npm, 번들러, 프레임워크를 들이지 않습니다.
- **콘텐츠 이미지 없음.** 아이콘과 로고는 `index.html` 맨 위의 인라인 SVG 스프라이트(`<symbol id="i-…">`를 `<use href="#i-…">`로 사용)이고, 프로필 사진은 CSS 아바타입니다. `assets/img/`에는 README·og:image용으로 최적화한 스크린샷만 둡니다. 원본 스크린샷은 `.gitignore`에 들어 있는 `preview/`에 둡니다.
- **점진적 향상.** `<head>`의 인라인 스크립트가 `<html>`에 `js` 클래스를 붙입니다. 등장 전까지 숨기는 스타일은 `.js .reveal`에만 적용되고, `.count` 요소의 HTML에는 최종 수치가 들어 있습니다. `main.js`는 애니메이션을 실제로 돌릴 때만 이 값을 0으로 바꿉니다. 새로 넣는 애니메이션 요소도 JS 없이, `prefers-reduced-motion`에서, `@media print`에서 모두 보여야 합니다.
- **접근성.** 스킵 링크, 시맨틱 섹션, 키보드 포커스 스타일을 유지하고, 내비 토글과 FAQ 버튼에서 `aria-expanded`/`aria-controls`/`aria-label`이 계속 갱신되도록 합니다. FAQ 버튼의 `aria-controls`는 해당 패널의 `id`(`faq-aN`)와 같아야 합니다.

## 구조

- `main.js`는 ES5 IIFE 하나입니다(`var`, `'use strict'`, 모듈·화살표 함수 없음). 파일 상단 주석에 맞춘 번호별 섹션으로 나뉩니다. 상태는 `is-*` 클래스로 표시합니다: `is-scrolled`, `is-open`, `is-in`, `is-active`, `is-show`, `is-locked`.
- **900px** 기준은 CSS와 JS에서 함께 씁니다. CSS는 `min-width:900px`에서 데스크톱 레이아웃으로 바뀌고(모바일 전용 규칙은 `max-width:899px`), JS는 `innerWidth >= 900`이 되면 모바일 드로어를 닫습니다. 하나를 바꾸면 다른 쪽도 바꿉니다.
- 헤더 높이는 실행 중에 `--head-h` CSS 변수에 기록되고, `scroll-padding-top`과 JS 부드러운 스크롤의 위치 보정에 쓰입니다.
- 현재 섹션 메뉴 하이라이트는 섹션 `id`를 가리키는 `.nav > a[href^="#"]` 링크를 따라갑니다. 섹션을 추가하면 같은 대상을 가리키는 내비 링크도 추가합니다.
- `data-sample="<라벨>"`이 붙은 요소는 연결되지 않은 문의 CTA입니다. 클릭하면 이동하지 않고 "샘플 페이지입니다" 토스트를 띄웁니다.
- 히어로 카운트업은 `data-count`와 선택값 `data-decimals`를 읽고, 등장 시차는 `data-delay`(ms)를 읽습니다.

## 코드 스타일

- CSS: 모바일 퍼스트(`min-width` 미디어쿼리), BEM 계열 클래스명(`.block__elem`, `.block--mod`), 한 줄로 몰아 쓰는 선언. 색상과 둥글기는 `:root` 변수(`--ink`, `--slate`, `--accent`, `--gold` 등)를 쓰고 새 hex 값은 만들지 않습니다.
- 코드 주석과 섹션 제목은 한국어로, `/* ── N. 제목 ── */` 배너 형식을 씁니다.
- 커밋 메시지: Conventional Commit 접두어(`feat:`, `fix:`, `style:`, `docs:`, `chore:`) 뒤에 한국어 설명.
- 섹션 구성, 기술 스택, 커스터마이즈 위치가 바뀌면 README의 표도 함께 고칩니다.
