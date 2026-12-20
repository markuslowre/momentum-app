import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { select, tap } from '@/components/haptics';
import { Icon } from '@/components/icon';
import { nativeDriver } from '@/components/motion';
import { ClubLoop, hasFootage } from '@/components/club-loop';
import { type GlowVariant } from '@/components/video-loop';
import { city, clubList, formatRand, goingLabel, isLive, sessions, TODAY, week, type Club, type Session, type SessionKind } from '@/data/mock';
import { useStore } from '@/store/app-store';
import { C, curve } from '@/theme';

type Filter = SessionKind | 'all';

/** Week strip shown Sunday-first, like the concept: S M T W T F S. */
const sundayFirst = [6, 0, 1, 2, 3, 4, 5];
const glows: GlowVariant[] = ['a', 'b'];

type Page = { club: Club; session?: Session; sameDay: boolean };

/** A club's session on the chosen day, else its next one later in the week. */
function pickSession(club: Club, day: number, filter: Filter): Page {
  const mine = sessions.filter((s) => s.club === club.id && (filter === 'all' || s.kind === filter));
  const onDay = mine.find((s) => s.day === day);
  if (onDay) return { club, session: onDay, sameDay: true };
  const later = mine.find((s) => s.day > day) ?? mine[0];
  return { club, session: later, sameDay: false };
}

/** 0 → 1 → 0 as page `i` scrolls in and out; every motion below is built on it. */
function around(scrollY: Animated.Value, i: number, H: number, out: [number, number, number] | [string, string, string]) {
  return scrollY.interpolate({ inputRange: [(i - 1) * H, i * H, (i + 1) * H], outputRange: out as number[], extrapolate: 'clamp' });
}

/**
 * The "M" screen: a vertical feed, one full-screen club per page.
 * Depth comes from layers moving at different speeds:
 *  - one shared light behind everything that cross-fades and drifts between clubs (slowest)
 *  - the page itself
 *  - each line of copy at its own speed, so the text shears apart and re-forms
 *  - a huge ghost monogram that outruns the page (fastest)
 * All of it is driven by the scroll position on the native driver.
 */
export default function Today() {
  const insets = useSafeAreaInsets();
  const { height: windowH, width } = useWindowDimensions();
  const [measuredH, setMeasuredH] = useState(0);
  const H = measuredH || windowH;
  const { state } = useStore();
  const scroller = useRef<ScrollViewInstance>(null);
  const [day, setDay] = useState(TODAY);
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(0);
  const [scrollY] = useState(() => new Animated.Value(0));

  const pages = clubList
    .filter((c) => filter === 'all' || (filter === 'run' ? c.kind === 'Run club' : c.kind === 'Gym'))
    .map((c) => pickSession(c, day, filter));
  const total = pages.length + 1; // + Your clubs
  const next = pages[page + 1];
  const tabBar = Platform.OS === 'ios' ? insets.bottom + 58 : 16;

  // Follow the scroll continuously: the pinned labels switch and you feel a
  // tick the moment the next club takes over, not only after a snap.
  useEffect(() => {
    let last = 0;
    const id = scrollY.addListener(({ value }) => {
      const p = Math.max(0, Math.round(value / H));
      if (p !== last) {
        last = p;
        select();
        setPage(p);
      }
    });
    return () => scrollY.removeListener(id);
  }, [scrollY, H]);

  const reset = (fn: () => void) => {
    select();
    fn();
    setPage(0);
    scroller.current?.scrollTo({ y: 0, animated: false });
  };

  return (
    <View style={styles.root} onLayout={(e) => setMeasuredH(e.nativeEvent.layout.height)}>
      {/* ---------- Shared light (behind the feed) ---------- */}
      {[...pages.map((_, i) => glows[i % glows.length]), 'c' as GlowVariant].map((variant, i) => (
        <Animated.View
          key={`${variant}-${i}`}
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: around(scrollY, i, H, [0, 1, 0]),
              transform: [
                { translateY: around(scrollY, i, H, [H * 0.22, 0, -H * 0.22]) },
                {
                  scale:
                    i === 0
                      ? scrollY.interpolate({ inputRange: [-200, 0, H], outputRange: [1.35, 1, 0.85], extrapolate: 'clamp' })
                      : around(scrollY, i, H, [1.3, 1, 0.85]),
                },
              ],
            },
          ]}>
          <ClubLoop clubId={pages[i]?.club.id} variant={variant} />
        </Animated.View>
      ))}

      <Animated.ScrollView
        ref={scroller}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: nativeDriver })}>
        {pages.map((p, i) => (
          <ClubPage key={p.club.id} page={p} index={i} count={pages.length} H={H} day={day} scrollY={scrollY} booked={!!p.session && state.booked.includes(p.session.id)} bottom={tabBar + 44} />
        ))}
        <ClubsPage index={pages.length} H={H} width={width} scrollY={scrollY} bottom={tabBar + 44} />
      </Animated.ScrollView>

      {/* ---------- Pinned top ---------- */}
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + 14 }]}>
        {/* Run / Lift / All first: it decides what the week below shows */}
        <View style={styles.topRow}>
          <View style={styles.filters}>
            {(['run', 'lift', 'all'] as const).map((f) => {
              const on = f === filter;
              return (
                <Pressable key={f} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => !on && reset(() => setFilter(f))} style={styles.filter} hitSlop={6}>
                  <Text style={[styles.filterText, on && styles.filterOn]}>{f === 'run' ? 'Run' : f === 'lift' ? 'Lift' : 'All'}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.city}>{city.toUpperCase()}</Text>
        </View>
        <View style={styles.weekRow}>
          <View style={styles.days}>
            {sundayFirst.map((d) => {
              const on = d === day;
              return (
                <Pressable key={d} accessibilityRole="tab" accessibilityLabel={week[d].name} accessibilityState={{ selected: on }} hitSlop={8} onPress={() => !on && reset(() => setDay(d))} style={styles.day}>
                  <Text style={[styles.dayText, on && { color: C.text, fontWeight: '600' }]}>{week[d].letter}</Text>
                  <View style={[styles.dayLine, on && { backgroundColor: C.text }]} />
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* ---------- Pinned right: progress that stretches with your finger ---------- */}
      <View pointerEvents="none" style={[styles.progress, { top: H / 2 - total * 17 }]}>
        {Array.from({ length: total }).map((_, i) => (
          <Animated.View key={i} style={[styles.tick, { opacity: around(scrollY, i, H, [0.3, 1, 0.3]), transform: [{ scaleY: around(scrollY, i, H, [0.38, 1, 0.38]) }] }]} />
        ))}
      </View>

      {/* ---------- Pinned bottom ---------- */}
      <View pointerEvents="box-none" style={[styles.bottom, { paddingBottom: tabBar }]}>
        {page < pages.length ? (
          <Pressable accessibilityRole="button" onPress={() => scroller.current?.scrollTo({ y: (page + 1) * H, animated: true })} style={styles.nextRow} hitSlop={8}>
            <NextHint label={`NEXT · ${next ? next.club.name.toUpperCase() : 'YOUR CLUBS'}`} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/* ---------- Pages ---------- */

/** Per-layer motion for page `i`. Bigger travel = closer to you. */
function layers(scrollY: Animated.Value, i: number, H: number) {
  const prev = (i - 1) * H;
  const here = i * H;
  const after = (i + 1) * H;
  const fade = (inset: number, outset: number) =>
    scrollY.interpolate({ inputRange: [prev + H * inset, here, after - H * outset], outputRange: [0, 1, 0], extrapolate: 'clamp' });
  return {
    ghostY: around(scrollY, i, H, [H * 0.55, 0, -H * 0.55]),
    ghostOpacity: around(scrollY, i, H, [0, 1, 0]),
    eyebrowY: around(scrollY, i, H, [H * 0.55, 0, -H * 0.42]),
    eyebrowOpacity: fade(0.2, 0.25),
    titleY: around(scrollY, i, H, [H * 0.38, 0, -H * 0.28]),
    titleOpacity: fade(0.1, 0.15),
    titleScale: around(scrollY, i, H, [0.9, 1, 1.04]),
    metaY: around(scrollY, i, H, [H * 0.24, 0, -H * 0.14]),
    metaOpacity: fade(0.25, 0.3),
    arrowScale: around(scrollY, i, H, [0.35, 1, 0.35]),
    arrowRotate: around(scrollY, i, H, ['-140deg', '0deg', '140deg']),
  };
}

function ClubPage({ page, index, count, H, day, scrollY, booked, bottom }: { page: Page; index: number; count: number; H: number; day: number; scrollY: Animated.Value; booked: boolean; bottom: number }) {
  const m = layers(scrollY, index, H);
  const { club, session: s, sameDay } = page;
  const when = !s ? week[day].name : sameDay ? (day === TODAY ? (s.evening ? 'Tonight' : 'Today') : week[day].name) : `Next ${week[s.day].name}`;
  const special = s?.event;
  const open = () => {
    tap();
    // A special event opens the map at its meeting point; a normal session opens the club.
    if (special) router.navigate({ pathname: '/explore', params: { focus: special.id } });
    else router.push({ pathname: '/explore/[id]', params: { id: club.id } });
  };

  return (
    <View style={{ height: H }}>
      {/* Ghost monogram: the deepest-feeling layer, it outruns the page. Not needed over real footage. */}
      {!hasFootage(club.id) && (
        <Animated.Text numberOfLines={1} style={[styles.ghost, { top: H * 0.2, opacity: m.ghostOpacity, transform: [{ translateY: m.ghostY }] }]}>
          {club.short}
        </Animated.Text>
      )}

      <View style={{ flex: 1 }} />
      <View style={[styles.hero, { paddingBottom: bottom }]}>
        <Animated.View style={{ opacity: m.eyebrowOpacity, transform: [{ translateY: m.eyebrowY }] }}>
          <View style={styles.indexRow}>
            <Text style={[styles.index, { marginBottom: 0 }]}>
              {String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
            </Text>
            {special ? <SpecialTag live={isLive(special)} /> : null}
          </View>
          <Text style={styles.eyebrow}>
            {when} · {club.name}
            {special ? ` × ${special.partner}` : ''}
          </Text>
        </Animated.View>
        <View style={styles.heroRow}>
          <Animated.Text
            numberOfLines={3}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={[styles.title, { flex: 1, opacity: m.titleOpacity, transform: [{ translateY: m.titleY }, { scale: m.titleScale }] }]}>
            {s ? s.title : 'Rest day'}
          </Animated.Text>
          <Animated.View style={{ transform: [{ translateY: m.titleY }, { scale: m.arrowScale }, { rotate: m.arrowRotate }] }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={special ? `Show ${special.title} on the map` : `Open ${club.name}`}
              onPress={open}
              style={({ pressed }) => [styles.arrow, { opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
              <Icon name={{ ios: 'arrow.right', android: 'arrow_forward' }} size={26} color="#000" weight="semibold" />
            </Pressable>
          </Animated.View>
        </View>
        <Animated.Text style={[styles.meta, { opacity: m.metaOpacity, transform: [{ translateY: m.metaY }] }]}>
          {s ? [s.time, s.place, special && formatRand(special.price), goingLabel(s, booked), booked && 'Booked'].filter(Boolean).join(' · ') : 'Nothing on this week for this filter.'}
        </Animated.Text>
        {special?.after ? (
          <Animated.Text style={[styles.metaAfter, { opacity: m.metaOpacity, transform: [{ translateY: m.metaY }] }]}>
            Then {special.after.title.toLowerCase()} · {special.after.time} · {formatRand(special.after.price)}
          </Animated.Text>
        ) : null}
      </View>
    </View>
  );
}

/** Closing page: your clubs as big swipeable cards, gliding in like the clubs above. */
function ClubsPage({ index, H, width, scrollY, bottom }: { index: number; H: number; width: number; scrollY: Animated.Value; bottom: number }) {
  const m = layers(scrollY, index, H);
  const cardW = width * 0.78;
  return (
    <View style={{ height: H }}>
      <Animated.Text numberOfLines={1} style={[styles.ghost, { top: H * 0.2, opacity: m.ghostOpacity, transform: [{ translateY: m.ghostY }] }]}>
        CPT
      </Animated.Text>
      <View style={{ flex: 1 }} />
      <View style={{ paddingBottom: bottom }}>
        <Animated.View style={[styles.hero, { opacity: m.eyebrowOpacity, transform: [{ translateY: m.eyebrowY }] }]}>
          <Text style={styles.eyebrow}>Near you · {city}</Text>
        </Animated.View>
        <Animated.Text style={[styles.title, styles.hero, { opacity: m.titleOpacity, transform: [{ translateY: m.titleY }, { scale: m.titleScale }] }]}>Your clubs</Animated.Text>
        <Animated.View style={{ marginTop: 22, opacity: m.metaOpacity, transform: [{ translateY: m.metaY }] }}>
          <Animated.ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + 12}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}>
            {clubList.map((c) => (
              <ClubCard key={c.id} club={c} width={cardW} height={Math.min(340, H * 0.4)} />
            ))}
          </Animated.ScrollView>
        </Animated.View>
      </View>
    </View>
  );
}

function ClubCard({ club, width, height }: { club: Club; width: number; height: number }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => {
        tap();
        router.push({ pathname: '/explore/[id]', params: { id: club.id } });
      }}
      style={({ pressed }) => [styles.card, { width, height, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      <View style={[styles.cardGlow, club.id === 'horizen' && styles.cardGlowAlt]} />
      <Text style={styles.cardEyebrow}>
        {club.kind} · {club.area}
      </Text>
      <View style={{ flex: 1 }} />
      <Text style={styles.cardName}>{club.name.replace(/ (Club|Gym)$/, '\n$1')}</Text>
      <View style={styles.cardFoot}>
        <Text style={styles.cardNext}>{club.next}</Text>
        <View style={styles.cardArrow}>
          <Icon name={{ ios: 'arrow.right', android: 'arrow_forward' }} size={16} color="#000" weight="semibold" />
        </View>
      </View>
    </Pressable>
  );
}

/** "● HAPPENING NOW" while the event is on, "● SPECIAL EDITION" otherwise. The dot breathes. */
function SpecialTag({ live }: { live: boolean }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: nativeDriver }),
        Animated.timing(t, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: nativeDriver }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <View style={styles.special}>
      <Animated.View style={[styles.specialDot, { opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }]} />
      <Text style={styles.specialText}>{live ? 'HAPPENING NOW' : 'SPECIAL EDITION'}</Text>
    </View>
  );
}

/** "NEXT · HORIZEN GYM ⌄", gently bobbing. */
function NextHint({ label }: { label: string }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: nativeDriver }),
        Animated.timing(t, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: nativeDriver }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [0, 4] });
  return (
    <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, transform: [{ translateY }] }}>
      <Text style={styles.nextText}>{label}</Text>
      <Icon name={{ ios: 'chevron.down', android: 'expand_more' }} size={11} color={C.secondary} weight="semibold" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },

  // Pinned chrome
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 24 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  weekRow: { marginTop: 12 },
  days: { flexDirection: 'row', gap: 18 },
  day: { alignItems: 'center' },
  dayText: { fontSize: 15, color: C.tertiary, fontWeight: '400' },
  dayLine: { height: 2, width: 14, marginTop: 6, backgroundColor: 'transparent', borderRadius: 1 },
  city: { fontSize: 13, color: C.secondary, letterSpacing: 2.4 },
  progress: { position: 'absolute', right: 10, gap: 8, alignItems: 'center' },
  tick: { width: 3, height: 26, borderRadius: 2, backgroundColor: C.text },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  nextRow: { paddingHorizontal: 24, paddingBottom: 16, alignSelf: 'flex-start' },
  nextText: { fontSize: 11, fontWeight: '600', color: C.secondary, letterSpacing: 2 },
  filters: { flexDirection: 'row', gap: 2, marginLeft: -8 },
  filter: { paddingHorizontal: 8, paddingVertical: 6 },
  filterText: { fontSize: 16, color: C.tertiary },
  filterOn: { color: C.text, fontWeight: '600', textShadowColor: 'rgba(255,255,255,0.6)', textShadowRadius: 14 },

  // Page
  ghost: { position: 'absolute', left: -12, right: -40, fontSize: 230, lineHeight: 240, fontWeight: '100', color: 'rgba(255,255,255,0.07)', letterSpacing: -14 },
  hero: { paddingHorizontal: 24 },
  index: { fontSize: 12, fontWeight: '600', color: C.tertiary, letterSpacing: 2, marginBottom: 8 },
  indexRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  special: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 24, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  specialDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.text, shadowColor: '#FFFFFF', shadowOpacity: 0.9, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  specialText: { fontSize: 10, fontWeight: '600', color: C.text, letterSpacing: 1.8 },
  eyebrow: { fontSize: 17, color: C.secondary, marginBottom: 10 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  title: { fontSize: 50, lineHeight: 52, fontWeight: '300', color: C.text, letterSpacing: -1, textTransform: 'uppercase' },
  arrow: { width: 84, height: 84, borderRadius: 42, backgroundColor: C.text, alignItems: 'center', justifyContent: 'center' },
  meta: { fontSize: 17, color: C.secondary, marginTop: 12 },
  metaAfter: { fontSize: 15, color: C.tertiary, marginTop: 4 },

  // Your clubs
  card: { borderRadius: 28, ...curve, overflow: 'hidden', backgroundColor: '#0E0E0E', padding: 22 },
  cardGlow: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundImage: 'radial-gradient(ellipse farthest-side at 70% 20%, rgba(255,255,255,0.32) 0%, rgba(255,255,255,0.08) 45%, rgba(255,255,255,0) 100%)',
  },
  cardGlowAlt: {
    backgroundImage: 'radial-gradient(ellipse farthest-side at 25% 35%, rgba(255,255,255,0.26) 0%, rgba(255,255,255,0.06) 45%, rgba(255,255,255,0) 100%)',
  },
  cardEyebrow: { fontSize: 15, color: C.secondary },
  cardName: { fontSize: 36, lineHeight: 38, fontWeight: '300', color: C.text, letterSpacing: -0.8, textTransform: 'uppercase' },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  cardNext: { fontSize: 15, color: C.secondary },
  cardArrow: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.text, alignItems: 'center', justifyContent: 'center' },
});
