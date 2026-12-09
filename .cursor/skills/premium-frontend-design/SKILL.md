---
name: premium-frontend-design
description: MYPT 광고·UI용 프리미엄 그래픽/프론트 디자인 지침. 여백·정렬·타이포 체계, 디자인 토큰, SVG·Lucide 아이콘 통일, 템플릿/AI 슬롭 방지. 앱 UI 목업·아이콘·토큰·레이아웃을 다듬을 때 사용.
---

# Premium Frontend Design

MYPT 광고 속 **폰 UI 목업**과 주변 그래픽이 실제 제품처럼 보이도록, 템플릿/AI 슬롭이 아닌 **의도된 디자인 시스템**으로 구성한다.

## When to use

- Remotion 장면 안 Phone/카드/버튼/칩 레이아웃
- Lucide·커스텀 SVG 아이콘 스타일 통일
- 색·radius·spacing 토큰 정리
- “있어 보이는” 뻔한 SaaS/AI 랜딩 톤을 걷어낼 때

## Design tokens (align with app + pastel ad)

앱 `src/theme.ts`의 navy/teal과 광고 파스텔을 **장면 역할로 분리**한다.

| Context | Tokens |
|---------|--------|
| Ad plates | Sky / Mint / Yellow / Coral / Cream (`mypt-motion-design`) |
| In-phone UI | Cream surface, Ink text, MintDeep CTA, soft shadow |
| App chrome (accurate) | navy `#194373`, teal `#33A1C3`, sky cards — 실제 스크린 재현 시 우선 |

```ts
// Prefer named tokens over magic hex in JSX
radius: { phone: 46, card: 16, chip: 14, pill: 999 }
space: 8-grid (8, 12, 16, 24, 32, 48…)
shadow: soft only — y:8–28, opacity ≤ 0.18, no neon stack
```

## Layout & spacing

1. **8px 그리드**로 패딩·갭을 맞춘다.
2. 폰 목업 내부: 상단 Dynamic Island 여유, 좌우 14–18px, 섹션 갭 10–18px.
3. 16:9 캔버스 safe margin ≥ **80px** (텍스트·로고가 가장자리에 붙지 않게).
4. 정렬: 스플릿 레이아웃은 축을 공유 (폰 중심선 ↔ 카피 블록).
5. 한 섹션 = 한 헤드라인. 카드 더미로 정보를 때우지 말 것.

## Typography scale (1080p canvas)

| Role | Size | Weight |
|------|------|--------|
| Hero copy | 44–52 | 800 |
| Scene title | 36–48 | 800 |
| UI title (in phone) | 18–22 | 800 |
| UI body | 12–14 | 500–600 |
| Badge / meta | 12–18 | 700, optional +tracking |

Pretendard만 사용. Inter/Roboto/Arial 기본 스택 금지. `fontWeight` 숫자와 로드된 face가 일치하는지 확인.

## Icons & SVG

- **Lucide React**를 운동/알림/코인/설정 등 UI 아이콘의 기본 세트로 쓴다.
- strokeWidth **2–2.5**, rounded caps, 색은 Ink 또는 플레이트 대비색 하나.
- 같은 장면에 Lucide + 다른 아이콘셋 + 이모지를 섞지 않는다.
- 앱 실물 PNG 아이콘(`exercise-*.png`, `coin-icon.png`)이 브랜드 고증에 필요하면 Lucide와 **역할로 분리** (예: 폰 안=앱 에셋, 장식 링=Lucide).
- 장식 별/반짝이는 Lottie·SVG로 통일; 사진 텍스처 별 금지.

## Phone UI fidelity

1. 실제 MYPT 플로우만: 설문 → 기록 → 퀘스트 → 코인 → 상점.
2. 없는 화면을 꾸며내지 않는다.
3. 상점 아이템은 `assets/shop/*` 실파일. 햄스터 전용 의상 합성이 없으면 플로팅 아이템으로 표현.
4. CTA 버튼은 둥근 사각형 + 단색/약한 그라데이션 하나. 글래스모피즘 남발 금지.

## Anti-AI-slop (hard)

금지 기본값:

- 퍼플→블루 메쉬 그라데이션, 글로우 orb
- 모든 박스에 `border-radius: 16px` 복붙
- 센터 정렬 Inter + “Unlock seamless …” 카피
- 과도한 `backdrop-filter: blur`
- 이모지 아이콘으로 기능 표현
- 카드 그리드 대시보드형 히어로

대체:

- 솔리드 파스텔 플레이트 + 1–2 soft circle
- concentric radius (`inner ≈ outer − padding`)
- 구체적 한글 카피(기획안)
- hairline 또는 soft single shadow

## Quality bar

졸업작품 광고 = **브랜드 키노트 슬라이드** 수준.

- 대비: 크림/파스텔 위 Ink 텍스트 (WCAG에 가깝게)
- 시각적 위계가 3m 떨어져도 읽힘
- 아이콘 광학 정렬 (박스 중앙)
- 컴포넌트 간 간격이 들쭉날쭉하지 않음

## Checklist

- [ ] hex가 토큰으로 설명되는가
- [ ] 아이콘 stroke·크기 통일
- [ ] 폰 UI 여백이 8-grid인가
- [ ] 슬롭 패턴 없는가
- [ ] 실제 앱 기능만 담았는가

관련 스킬: `mypt-motion-design` (모션·캐릭터), `remotion-video-production` (프레임·렌더).
