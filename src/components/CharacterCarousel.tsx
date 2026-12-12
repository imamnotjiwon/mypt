import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  type LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Character, CHARACTERS } from '../data/characters';
import { useDesignScale, useFrameWidth } from '../hooks/useDesignScale';
import { FloorShadow } from './FloorShadow';

type Props = {
  index: number;
  onIndexChange: (index: number) => void;
};

const BASE_H = 248;
const LOOPED = [...CHARACTERS, ...CHARACTERS];

function Slot({
  character,
  width,
  height,
  shadowW,
}: {
  character: Character;
  width: number;
  height: number;
  shadowW: number;
}) {
  const shadowH = Math.round(shadowW * 0.32);
  const overflow = Math.round(shadowH * 0.28);
  return (
    <View style={[styles.slotInner, { width, height: height + overflow }]}>
      <FloorShadow
        width={shadowW}
        height={shadowH}
        style={[styles.shadow, { bottom: -Math.round(shadowH * 0.16) }]}
      />
      <Image
        source={character.body}
        style={{
          width,
          height,
          marginBottom: overflow,
          zIndex: 2,
          transform: [{ translateX: Math.round(width * (character.nudgeX ?? 0)) }],
        }}
        resizeMode="contain"
      />
    </View>
  );
}

export function CharacterCarousel({ index, onIndexChange }: Props) {
  const listRef = useRef<FlatList<Character>>(null);
  const indexRef = useRef(index);
  const onChangeRef = useRef(onIndexChange);
  const suppress = useRef(false);
  const introPlayed = useRef(false);
  const introRaf = useRef(0);
  const s = useDesignScale();
  const frameW = useFrameWidth();
  const [viewportW, setViewportW] = useState(frameW);

  indexRef.current = index;
  onChangeRef.current = onIndexChange;

  const cellW = Math.round(148 * s);
  const gap = Math.round(36 * s);
  const stride = cellW + gap;
  // 칸 너비는 stride. 패딩을 (화면 - 칸) / 2 로 잡아야 선택된 캐릭터가 가운데에 온다.
  const sidePad = Math.max(0, (viewportW - stride) / 2);
  const strideRef = useRef(stride);
  strideRef.current = stride;

  const scrollTo = useCallback(
    (i: number, animated: boolean) => {
      suppress.current = true;
      listRef.current?.scrollToOffset({ offset: i * stride, animated });
      // release after settle so programmatic scroll doesn't re-fire onIndexChange
      setTimeout(() => {
        suppress.current = false;
      }, animated ? 320 : 48);
    },
    [stride],
  );

  useEffect(() => {
    if (!introPlayed.current) return;
    scrollTo(index, false);
  }, [index, scrollTo]);

  const startIntro = useCallback(() => {
    if (introPlayed.current) return;
    introPlayed.current = true;
    const duration = 2800;
    const timer = setTimeout(() => {
      const t0 = performance.now();
      suppress.current = true;
      const tick = (now: number) => {
        const strideNow = strideRef.current;
        const laps = CHARACTERS.length;
        const t = Math.min(1, (now - t0) / duration);
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        listRef.current?.scrollToOffset({ offset: laps * strideNow * ease, animated: false });
        if (t < 1) {
          introRaf.current = requestAnimationFrame(tick);
          return;
        }
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
        if (indexRef.current !== 0) onChangeRef.current(0);
        setTimeout(() => {
          suppress.current = false;
        }, 48);
      };
      introRaf.current = requestAnimationFrame(tick);
    }, 420);
    introRaf.current = timer as unknown as number;
  }, []);

  useEffect(
    () => () => {
      clearTimeout(introRaf.current);
      cancelAnimationFrame(introRaf.current);
    },
    [],
  );

  const onClipLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0) setViewportW((prev) => (Math.abs(prev - w) > 1 ? w : prev));
    startIntro();
  };

  const commitFromOffset = (x: number) => {
    if (suppress.current) return;
    const n = CHARACTERS.length;
    const raw = Math.round(x / stride);
    const i = Math.max(0, Math.min(n - 1, raw >= n ? raw % n : raw));
    if (raw >= n) scrollTo(i, false);
    if (i !== indexRef.current) onChangeRef.current(i);
  };

  const onScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    commitFromOffset(e.nativeEvent.contentOffset.x);
  };

  return (
    <View style={[styles.clip, Platform.OS === 'web' ? styles.webTouch : null]} onLayout={onClipLayout}>
      <FlatList
        ref={listRef}
        horizontal
        data={LOOPED}
        keyExtractor={(c, i) => `${c.id}-${i}`}
        showsHorizontalScrollIndicator={false}
        bounces
        overScrollMode="never"
        snapToInterval={stride}
        snapToAlignment="start"
        disableIntervalMomentum
        decelerationRate="fast"
        contentContainerStyle={{
          paddingHorizontal: sidePad,
          paddingBottom: 36,
          alignItems: 'flex-end',
        }}
        style={styles.list}
        onMomentumScrollEnd={onScrollEnd}
        onScrollEndDrag={onScrollEnd}
        getItemLayout={(_, i) => ({ length: stride, offset: stride * i, index: i })}
        renderItem={({ item, index: i }) => {
          const h = Math.round(BASE_H * item.bodyScale * s);
          const w = Math.round(h * 0.74);
          const real = i % CHARACTERS.length;
          return (
            <Pressable
              style={{ width: stride, alignItems: 'center', justifyContent: 'flex-end' }}
              onPress={() => {
                if (suppress.current || real === indexRef.current) return;
                onChangeRef.current(real);
                scrollTo(real, true);
              }}
            >
              <Slot character={item} width={w} height={h} shadowW={Math.round(w * 1.05)} />
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    flex: 1,
    overflow: 'hidden',
    marginHorizontal: -24,
  },
  list: {
    flex: 1,
  },
  webTouch: {
    ...(Platform.OS === 'web'
      ? ({ touchAction: 'pan-x', userSelect: 'none', cursor: 'grab' } as object)
      : null),
  },
  slotInner: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  shadow: {
    position: 'absolute',
    zIndex: 1,
  },
});
