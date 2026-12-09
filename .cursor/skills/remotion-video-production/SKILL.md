---
name: remotion-video-production
description: Remotion으로 MYPT/프로모 MP4를 프레임 정확하게 제작하는 지침. 1920×1080 30fps, Composition·Scene 분리, 오디오 싱크, 렌더 최적화, 프리뷰·MP4 출력, 프레임 누락 방지. Remotion 렌더·씬 타이밍·오디오·CLI 작업 시 사용.
---

# Remotion Video Production

코드로 **결정적(deterministic)** 영상을 만든다. 모든 모션은 `frame`에서 파생한다. `setTimeout`, 비시드 `Math.random()`, CSS infinite 키프레임으로 타이밍을 맡기지 않는다.

## Specs (MYPT default)

| Item | Value |
|------|-------|
| Resolution | `1920 × 1080` |
| FPS | `30` |
| Duration (ad) | `900` frames = **30s** (변경 시 `DURATION`과 `BEATS`를 함께 수정) |
| Codec out | H.264 MP4, `--crf=18` 권장 |
| Entry | `src/index.ts` → `Root` → `<Composition id="MyptPromo" … />` |

## Project layout

```
src/
  Root.tsx / Composition.tsx   # register compositions only
  MyptPromo.tsx                # Sequence timeline + Audio + wipes
  theme.ts                     # WIDTH HEIGHT FPS DURATION + tokens
  motion.ts / lib/gsapFrame.ts # pure helpers (no hooks named use* for map)
  scenes/*.tsx                 # one scene = one file
  components/                  # Phone, Deco, Icons, LottieClip
public/                        # staticFile assets, bed.m4a, sfx/, lottie/
```

규칙: `Composition` 등록과 Scene UI를 한 파일에 섞지 않는다.

## Frame math

```
frame = round(seconds * fps)
```

`MyptPromo`의 `BEATS` 테이블이 단일 진실 공급원이다.

```ts
const BEATS = {
  intro: { from: 0, dur: 120 },
  survey: { from: 120, dur: 120 },
  // …
};
```

- Scene 내부 로컬 시간: `useCurrentFrame()` (Sequence 안이면 이미 로컬).
- 글로벌 큐(SFX): 부모에서 `Sequence from={globalFrame}`.

## Animation engines (allowed)

1. **Remotion** `spring` / `interpolate` / `Easing` — 기본.
2. **GSAP** — 이징·타임라인 *progress*만. 반드시 `tl.progress(frame / (n-1))` 또는 `gsap.parseEase(...)(t)`로 프레임에 묶는다. DOM 사이드이펙트 애니메이션을 렌더 중 `play()` 하지 말 것.
3. **Lottie** — `@remotion/lottie`로 프레임 시크. `@lottiefiles/dotlottie-react`는 스튜디오/웹 프리뷰 보조; **헤드리스 MP4 렌더는 `@remotion/lottie` + JSON**을 우선.
4. **Lucide React** — SVG 아이콘. 매 프레임 새 랜덤 아이콘 금지.

## Audio sync

- BGM: `public/bed.m4a` + `<Audio volume={…} />`.
- SFX: 짧은 wav를 `Sequence`로 장면 이벤트에 맞춤 (pop/tap/ding/coin/boing/logo).
- Whoosh/임팩트는 비주얼 피크보다 **0–2프레임 앞**에 배치.
- YouTube/저작권 음원 리핑 금지. 원작 신스 또는 라이선스 확인된 에셋만.

## Fonts & assets

- Pretendard는 `delayRender`/`continueRender`로 로드 (`loadFonts.ts`).
- 이미지는 `staticFile("…")` + `<Img />` (Remotion `Img`).
- 경로 깨지면 렌더가 검게 나감 — `public/` 동기화 확인.

## Preview & render

```bash
npm install
npx remotion browser ensure
npm run dev          # studio preview
npx remotion render MyptPromo out/mypt-motion-promo.mp4 --codec=h264 --crf=18 --concurrency=4
```

스틸 검수:

```bash
npx remotion still MyptPromo out/still.png --frame=150
```

출력 검수: `ffprobe`로 `width/height/nb_frames/duration` 확인. 30s면 video frames ≈ 900.

## Optimization

- Animate `transform` / `opacity` / `clip-path` only.
- 무거운 blur 매 프레임 금지.
- `concurrency`는 CPU에 맞게 2–4.
- 큰 PNG는 필요 해상도로; 불필요한 4K 배경 금지.

## Error prevention

| Risk | Fix |
|------|-----|
| Font flash / hang | `delayRender` until FontFace loaded |
| Missing asset | fail fast; verify `staticFile` paths before full render |
| Non-determinism | no unseeded random; no wall-clock animation |
| Hooks in `.map` | spring helpers must be pure functions, not `use*` |
| Scene overlap | BEATS `from+dur`가 다음 `from`과 맞물리는지 표로 검증 |
| Audio desync | SFX `from`을 BEATS와 같은 상수에서 파생 |

## QA checklist before delivery

- [ ] Composition `width/height/fps/durationInFrames` 일치
- [ ] Studio scrub 시 깜빡임·점프 없음
- [ ] `ffprobe` duration ≈ 기획 길이
- [ ] 카피·safe margin·오디오 피크 확인
- [ ] 소스(`internal/mypt-motion-src` 또는 작업 폴더)와 MP4 경로 문서화

관련 스킬: `mypt-motion-design` (연출), `premium-frontend-design` (UI·토큰).
