---
name: mypt-motion-design
description: MYPT 졸업작품 2D 모션그래픽 광고 전문 지침. 파스텔 팔레트, 햄스터/캐릭터 애니메이션, bounce·spring·overshoot, 장면 위계·리듬, 타이포·전환, 과한 장식 금지. MYPT 프로모·광고·모션·캐릭터 연출을 만들거나 수정할 때 사용.
---

# MYPT Motion Design

MYPT 모바일 피트니스 앱의 **30초급 2D 모션그래픽 광고**를 설계·구현할 때 이 스킬을 따른다. 목표는 “귀엽지만 유치하지 않은” 브랜드 광고 완성도다.

## When to use

- MYPT 광고/프로모/모션 장면 기획·수정
- 캐릭터(햄스터·수달 등) 등장·리액션·점프
- 파스텔 플레이트, 타이포 팝, 카드 bounce, SoftWipe 전환
- Remotion/GSAP/Lottie로 연출을 코드화할 때 (엔진 세부는 `remotion-video-production` 스킬)

## Visual system (locked)

### Palette (pastel plates)

| Token | Hex | Use |
|-------|-----|-----|
| Sky | `#BFE8F8` | 설문·가벼운 장면 |
| Mint | `#BDE8D1` | 기록·상점·성장 |
| Yellow | `#FFF0A8` | 코인·보상 |
| Coral | `#FFD3C8` | 퀘스트·축하 |
| Cream | `#FFF9EF` | 인트로·아웃로·여백 |
| Ink | `#2C3A4A` | 본문/헤드라인 |
| SoftInk | `#5A6B7A` | 서브카피 |

금지: 퍼플 글로우, 네온 메쉬, 진한 다크 SaaS 그라데이션, 크림+테라코타+세리프 AI 슬롭 조합.

### Shapes & deco

- 둥근 원·소프트 블롭·별·구름·작은 도트만 사용.
- 장면당 장식은 **소수(대략 4–8개)** — 배경이 주인공을 이기면 안 된다.
- Lottie는 별/반짝임/체크 등 **짧은 벡터 악센트**에만 (본편 스토리텔링 대체 금지).

### Typography

- 헤드라인: Pretendard ExtraBold, tracking 약 `-0.03em`~`-0.04em`, line-height ≈ `1.15`.
- 카피는 기획안에 적힌 **한글 문구를 임의 변경하지 않는다**.
- 한 장면에 헤드라인 1개 + 필요 시 짧은 서브 1개. 카드 더미·통계 스트립 금지.

## Story rhythm (default 30s @ 30fps)

| Scene | Time | Plate | Focus |
|-------|------|-------|-------|
| Intro | 0–4s | Cream | 캐릭터 + 브랜드 톤 |
| Survey | 4–8s | Sky | 폰 UI + 목표 설정 |
| Workout | 8–12s | Mint | 기록/진행 바 |
| Quest | 12–17s | Coral | 퀘스트 카드 + 달성 |
| Reward | 17–21s | Yellow | 코인 gather |
| Customize | 21–26s | Mint | 상점 + 꾸미기 |
| Outro | 26–30s | Cream | 로고 + 슬로건 hold |

장면마다 **한 가지 핵심 동작**만 강조한다. 동시에 모든 요소를 움직이지 말 것.

## Motion vocabulary

수치를 형용사 대신 사용한다 (Remotion `spring` / GSAP ease).

| Feel | Remotion spring (대략) | Notes |
|------|------------------------|-------|
| Bounce pop | damping `10–12`, stiffness `180–220`, mass `0.65` | 카드·아이콘 등장 |
| Soft settle | damping `16–18`, stiffness `140–160` | 타이포·카피 |
| Snappy UI | damping `14`, stiffness `200` | 체크·버튼 |
| Overshoot | scale `0 → 1.08 → 1.0` in 12–20f | 로고·코인 |

- **Ease**: Remotion `Easing.bezier(0.16, 1, 0.3, 1)` 또는 GSAP `power3.out` / `back.out(1.4)`.
- **Stagger**: 아이템당 4–8 프레임.
- **Hold**: 카피 가독을 위해 등장 후 최소 ~20프레임 유지.
- Opacity만의 느린 1.5초 페이드 남발 금지. clip/scale/translate로 등장.

## Character rules

1. 앱 실에셋만 사용 (`ready-hamster.png` 등). 생성형으로 얼굴·비율을 바꾸지 않는다.
2. 장면 간 **동일 스케일 기준**을 유지 (예: 풀샷 높이 340–420px, 폰 옆 반응샷 240–280px).
3. Idle = 작은 bob (`sin(frame/10)*6~10px`). Jump는 퀘스트 달성 등 **이벤트에만**.
4. 없는 의상 합성을 만들지 않는다. 꾸미기는 상점 UI + 아이템 플로팅으로 표현.

## Layout hierarchy

1. 브랜드/캐릭터 또는 폰 UI (주)
2. 메인 카피 (부)
3. 아이콘·별·파티클 (장식)

여백을 존중한다. 첫 뷰포트에 대시보드·통계·일정·주소 블록을 넣지 않는다.

## Transitions

- SoftWipe / color plate wipe / 짧은 scale cover (12–18f).
- **매 장면 동일 전환 금지** — 목적에 맞게 2–3종만 섞는다.
- 전환 중 카피가 잘리지 않게 safe margin ≥ 80px.

## Anti-patterns

- 유아용 과다 반짝이·이모지 폭격
- 퍼플 글로우 / 멀티레이어 네온 섀도
- 한 화면에 카드 6장 이상
- 실제에 없는 앱 화면·기능 창작
- 캐릭터 매 컷마다 다른 비율

## Handoff checklist

- [ ] 팔레트가 위 토큰만 쓰는가
- [ ] 카피가 기획안과 일치하는가
- [ ] 캐릭터 에셋·스케일이 일관적인가
- [ ] 장면당 주인공이 하나인가
- [ ] bounce/spring이 남발되지 않았는가
- [ ] 전환이 리듬을 돕는가 (소음이 아닌가)

관련 스킬: `remotion-video-production` (프레임·렌더), `premium-frontend-design` (UI·토큰·아이콘).
