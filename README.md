# 한지호 · 1인 전문가 원페이지 프로필 (샘플)

크몽 외주 포트폴리오용으로 제작한 **원페이지 프로필 웹사이트 샘플**입니다.
1인 전문가·강사·컨설턴트가 자신의 서비스와 경력을 한 장으로 소개하는 형식을 보여줍니다.

> ⚠️ **본 페이지는 데모용 가상 프로필입니다.** 등장하는 인물(한지호), 기업명, 실적 수치,
> 가격, 후기, 연락처는 모두 예시이며 실존 인물·기업과 무관합니다. 실제 개인정보는 포함되어 있지 않습니다.

## 미리보기

- 라이브: https://bella3367888-sys.github.io/kmong-expert-profile-sample/
- GitHub Pages로 배포됩니다.

### 데스크톱 (1440px)

![데스크톱 히어로 섹션](assets/img/desktop-hero.jpg)

![제공 서비스 섹션](assets/img/desktop-services.jpg)

### 모바일 (390px)

<p align="center">
  <img src="assets/img/mobile-hero.jpg" alt="모바일 히어로" width="300">
  <img src="assets/img/mobile-contact.jpg" alt="모바일 문의 섹션" width="300">
</p>

## 구성

| 섹션 | 내용 |
| --- | --- |
| Hero | 직함 배지, 한 줄 가치 제안, 핵심 지표 3종(강의 120회+ / 자문 45곳 / 만족도 4.9), CTA 2개, 프로필 카드 |
| About | 전문가 소개, 일하는 방식 3원칙, 주요 경력 타임라인 |
| Services | 기업 출강 / 1:1 컨설팅 / 맞춤 커리큘럼 설계 — 구성·소요시간·가격대 예시 |
| Process | 문의 → 진단·제안 → 진행 → 산출물 4단계 |
| Reviews | 수강생·기업 후기 3건, 만족도 요약 |
| FAQ | 6문항 아코디언 |
| Contact | 크몽 메시지 / 이메일 / 일정 안내 CTA |

## 기술 포인트

- **의존성 없음** — 빌드 도구 없이 정적 파일 3개(`index.html`, `style.css`, `main.js`)로 동작
- **한국어 웹폰트** — Pretendard (jsDelivr CDN)
- **모바일 퍼스트 반응형** — 360px ~ 1440px+ 대응, 900px 기준 데스크톱 레이아웃 전환
- **이미지 0장** — 모든 아이콘과 로고는 인라인 SVG 스프라이트, 프로필은 CSS 아바타 (깨진 이미지 없음)
- **인터랙션** — 스크롤 등장 애니메이션, 숫자 카운트업, FAQ 아코디언, 모바일 드로어 메뉴,
  현재 섹션 메뉴 하이라이트, 맨 위로 버튼, 부드러운 앵커 이동
- **접근성** — 시맨틱 마크업, `aria-expanded`/`aria-controls`, 스킵 링크, 키보드 포커스 스타일,
  `prefers-reduced-motion` 대응
- **인쇄 대응** — `@media print`에서 내비게이션·애니메이션 제거

## 폴더 구조

```
.
├── index.html
├── assets
│   ├── css
│   │   └── style.css
│   ├── js
│   │   └── main.js
│   └── img            # README용 미리보기 이미지
├── .nojekyll
└── README.md
```

## 배포 방식

GitHub Pages가 **`gh-pages` 브랜치 루트**에서 배포됩니다(`main`과 내용 동일).
`main`에서 바로 배포되도록 바꾸려면 저장소 **Settings → Pages → Source**를
`Deploy from a branch` → `main` / `/ (root)` 로 바꾸면 됩니다.
이후에는 `main`에 푸시할 때마다 자동으로 다시 배포됩니다.

## 로컬에서 보기

```bash
# 저장소 루트에서
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000 접속
```

## 커스터마이즈 가이드

- **이름·직함**: `index.html`의 `.brand__text`, `.profile-card__name`, `<title>`, `meta` 태그
- **색상**: `assets/css/style.css` 상단 `:root` 변수
  (`--ink` 네이비, `--slate` 보조 텍스트, `--accent` 포인트 컬러, `--gold` 별점)
- **지표 수치**: `.stats`의 `data-count` 값 (카운트업 애니메이션에 사용)
- **가격·서비스**: `.svc` 카드 내부 텍스트
- **FAQ**: `.faq__item` 블록 복사·수정 (`aria-controls`와 패널 `id`를 함께 맞춰야 합니다)

---

제작: 2026 · 포트폴리오 샘플

## 부록: news-writer 폴더

`news-writer/`는 이 프로필 샘플과 별개인 **기사 작성 도우미** 프로그램입니다. 사용법은 [news-writer/README.md](news-writer/README.md)를 보세요.
