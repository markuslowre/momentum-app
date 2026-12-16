import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Animated, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DayBlock, groupByDay } from '@/components/day-block';
import { select, success, tap } from '@/components/haptics';
import { Icon, I } from '@/components/icon';
import { nativeDriver, Reveal, SectionTitle } from '@/components/motion';
import { ClubLoop } from '@/components/club-loop';
import { PhotoViewer } from '@/components/photo-viewer';
import { clubs, formatRand, horizenPasses, sessions, TODAY, type Club, type ClubId } from '@/data/mock';
import { useMembershipTier, useStore } from '@/store/app-store';
import { C, hairline } from '@/theme';

/**
 * Club page in Concept A's structure: the club's "video loop" with nothing
 * over it but back/save, then the club name set huge and thin below it, then an about section and photo gallery,
 * then the club's upcoming events as a day-by-day timeline,
 * passes for gyms, and one primary action. Scroll-linked like the M screen.
 */
export default function ClubPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const club = clubs[(id as ClubId) in clubs ? (id as ClubId) : 'rlc'];
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const tier = useMembershipTier();
  const [scrollY] = useState(() => new Animated.Value(0));
  const [barOn, setBarOn] = useState(false);
  const bottomPad = Platform.OS === 'ios' ? insets.bottom + 90 : 32;
  const heroH = H * 0.55;

  // Only the frosted bar needs JS: it becomes tappable once visible.
  useEffect(() => {
    const sub = scrollY.addListener(({ value }) => setBarOn(value > heroH * 0.6));
    return () => scrollY.removeListener(sub);
  }, [scrollY, heroH]);

  const glowY = scrollY.interpolate({ inputRange: [-200, 0, heroH], outputRange: [-60, 0, heroH * 0.45], extrapolate: 'clamp' });
  const glowScale = scrollY.interpolate({ inputRange: [-200, 0], outputRange: [1.35, 1], extrapolateRight: 'clamp' });
  const glowOpacity = scrollY.interpolate({ inputRange: [0, heroH], outputRange: [1, 0.15], extrapolate: 'clamp' });
  const barOpacity = scrollY.interpolate({ inputRange: [heroH * 0.5, heroH * 0.7], outputRange: [0, 1], extrapolate: 'clamp' });

  // RLC shows only the next two events here; the rest live behind "Full calendar".
  // Wraps to next week when nothing is left this week.
  const upcoming = groupByDay(
    sessions.filter((s) => s.club === club.id),
    TODAY,
  );
  const shown = upcoming.flatMap((d) => d.items).slice(0, club.id === 'rlc' ? PREVIEW_EVENTS : undefined);
  const days = upcoming.map((d) => ({ ...d, items: d.items.filter((s) => shown.includes(s)) })).filter((d) => d.items.length > 0);

  return (
    <View style={styles.root}>
      <Animated.ScrollView
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: nativeDriver })}
        contentContainerStyle={{ paddingBottom: bottomPad }}>
        {/* ---------- Video (nothing drawn over it but the controls) ---------- */}
        <View style={{ height: heroH, overflow: 'hidden' }}>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: glowOpacity, transform: [{ translateY: glowY }, { scale: glowScale }] }]}>
            <ClubLoop clubId={club.id} variant={club.id === 'rlc' ? 'a' : 'b'} clean />
          </Animated.View>
          <TopBar club={club} top={insets.top + 8} />
        </View>

        {/* ---------- Header ---------- */}
        <Hero club={club} />

        {/* ---------- About ---------- */}
        <Reveal scrollY={scrollY} viewport={H}>
          <SectionTitle eyebrow="ABOUT" title="The club" />
        </Reveal>
        <Reveal scrollY={scrollY} viewport={H}>
          <View style={styles.about}>
            {club.description.map((p) => (
              <Text key={p} style={styles.aboutText}>
                {p}
              </Text>
            ))}
            <View style={styles.tags}>
              {club.tags.map((t) => (
                <Text key={t} style={styles.tag}>
                  {t.toUpperCase()}
                </Text>
              ))}
            </View>
          </View>
        </Reveal>

        {/* ---------- Gallery ---------- */}
        {club.gallery.length > 0 && (
          <>
            <Reveal scrollY={scrollY} viewport={H}>
              <SectionTitle eyebrow="GALLERY" title="On the road" />
            </Reveal>
            <Reveal scrollY={scrollY} viewport={H}>
              <Gallery photos={club.gallery} name={club.name} />
            </Reveal>
          </>
        )}

        {/* ---------- This week ---------- */}
        <Reveal scrollY={scrollY} viewport={H}>
          <SectionTitle eyebrow="THIS WEEK" title={club.id === 'rlc' ? 'Upcoming events' : 'Classes'} />
        </Reveal>
        {days.map(({ i, items, nextWeek }) => (
          <Reveal key={i} scrollY={scrollY} viewport={H}>
            <DayBlock day={i} items={items} nextWeek={nextWeek} />
          </Reveal>
        ))}
        {club.id === 'rlc' && (
          <Reveal scrollY={scrollY} viewport={H}>
            <Pressable accessibilityRole="link" onPress={() => router.push('/explore/runs')} style={({ pressed }) => [styles.calendar, pressed && { opacity: 0.6 }]}>
              <Text style={styles.calendarText}>FULL CALENDAR</Text>
              <Icon name={{ ios: 'arrow.right', android: 'arrow_forward' }} size={12} color={C.secondary} weight="semibold" />
            </Pressable>
          </Reveal>
        )}

        {/* ---------- Action ---------- */}
        {club.id === 'rlc' ? (
          <Reveal scrollY={scrollY} viewport={H}>
            <View style={styles.action}>
              {tier ? (
                <PrimaryAction label={`You're ${tier.name} · View pass`} onPress={() => router.navigate('/passport')} />
              ) : (
                <PrimaryAction label="Join the club" onPress={() => router.push('/join')} />
              )}
              <Text style={styles.footnote}>Track+ members book Friday track free. Everyone else pays per session.</Text>
            </View>
          </Reveal>
        ) : (
          <>
            <Reveal scrollY={scrollY} viewport={H}>
              <SectionTitle eyebrow="PASSES" title="Train here" />
            </Reveal>
            <Reveal scrollY={scrollY} viewport={H}>
              <Passes />
            </Reveal>
          </>
        )}
      </Animated.ScrollView>

      {/* Frosted bar with back + club name once the hero has scrolled away. */}
      <Animated.View pointerEvents={barOn ? 'box-none' : 'none'} style={[styles.bar, { opacity: barOpacity }]}>
        <BlurView intensity={60} tint="dark" style={[styles.barInner, { paddingTop: insets.top + 4 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} hitSlop={10} style={styles.barBack}>
            <Icon name={{ ios: 'chevron.left', android: 'arrow_back' }} size={18} weight="semibold" />
          </Pressable>
          <Text style={styles.barTitle} numberOfLines={1}>
            {club.name}
          </Text>
          <View style={styles.barBack} />
        </BlurView>
      </Animated.View>
    </View>
  );
}

/* ---------- Hero ---------- */

function TopBar({ club, top }: { club: Club; top: number }) {
  const { state, dispatch } = useStore();
  const saved = state.saved.includes(club.id);
  return (
    <View style={[styles.topBar, { paddingTop: top }]}>
      <Glass label="Back" onPress={() => router.back()}>
        <Icon name={{ ios: 'chevron.left', android: 'arrow_back' }} size={18} weight="semibold" />
      </Glass>
      <Glass
        label={saved ? 'Remove from saved' : 'Save'}
        active={saved}
        onPress={() => {
          select();
          dispatch({ type: 'toggleSaved', clubId: club.id });
        }}>
        <Icon name={{ ios: saved ? 'bookmark.fill' : 'bookmark', android: 'bookmark' }} size={17} color={saved ? '#000' : C.text} />
      </Glass>
    </View>
  );
}

/** Round frosted-glass control; white when active. */
function Glass({ children, onPress, label, active }: { children: ReactNode; onPress: () => void; label: string; active?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => [styles.glass, { opacity: pressed ? 0.7 : 1 }]}>
      {active ? <View style={[styles.glassInner, { backgroundColor: C.text }]}>{children}</View> : <BlurView intensity={40} tint="dark" style={styles.glassInner}>{children}</BlurView>}
    </Pressable>
  );
}

function Hero({ club }: { club: Club }) {
  const running = sessions.filter((s) => s.club === club.id).reduce((n, s) => n + s.going, 0);
  return (
    <View style={styles.hero}>
      <Text style={styles.eyebrow}>{club.name}</Text>
      <Text style={styles.name} adjustsFontSizeToFit numberOfLines={3}>
        {club.blurb.replace(/\.$/, '')}
      </Text>
      <View style={styles.social}>
        <View style={{ flexDirection: 'row' }}>
          {['#E5E5E5', '#8A8A8A', '#3A3A3A'].map((c, i) => (
            <View key={c} style={[styles.avatar, { backgroundColor: c, marginLeft: i ? -12 : 0 }]} />
          ))}
        </View>
        <Text style={styles.socialText}>
          {running.toLocaleString('en-ZA')} {club.id === 'rlc' ? 'running' : 'training'} this week
        </Text>
      </View>
      <Text style={styles.facts}>
        ★ {club.rating.toFixed(1)} · {club.reviews} reviews · {club.address}
      </Text>
    </View>
  );
}

/* ---------- Body ---------- */

/** Horizontal strip of tall photos that snaps one card at a time. Tap one to view it full screen. */
function Gallery({ photos, name }: { photos: number[]; name: string }) {
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState<number | null>(null);
  const cardW = Math.round(width * 0.68);
  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        snapToInterval={cardW + GAP}
        snapToAlignment="start"
        contentContainerStyle={styles.gallery}>
        {photos.map((src, i) => (
          <Pressable
            key={i}
            accessibilityRole="imagebutton"
            accessibilityLabel={`View ${name} photo ${i + 1} of ${photos.length}`}
            onPress={() => {
              tap();
              setOpen(i);
            }}
            style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            <Image source={src} contentFit="cover" transition={200} style={[styles.photo, { width: cardW, height: Math.round(cardW * 1.25) }]} />
          </Pressable>
        ))}
      </ScrollView>
      <PhotoViewer photos={photos} index={open} name={name} onClose={() => setOpen(null)} />
    </>
  );
}

function PrimaryAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.primary, { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
      <Text style={styles.primaryText}>{label}</Text>
      <Icon name={{ ios: 'arrow.right', android: 'arrow_forward' }} size={17} color="#000" weight="semibold" />
    </Pressable>
  );
}

function Passes() {
  const { dispatch } = useStore();
  const [selected, setSelected] = useState(horizenPasses[0].id);
  const pass = horizenPasses.find((p) => p.id === selected)!;

  const buy = () => {
    Alert.alert(`Buy ${pass.cta}?`, `${formatRand(pass.price)} · ${pass.detail}. Sample purchase, no payment is taken.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Buy',
        onPress: () => {
          success();
          dispatch({ type: 'buyPass', passId: pass.id });
          router.navigate('/passport');
        },
      },
    ]);
  };

  return (
    <View style={{ paddingHorizontal: 24 }}>
      {horizenPasses.map((p) => {
        const on = p.id === selected;
        return (
          <Pressable
            key={p.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => {
              if (!on) select();
              setSelected(p.id);
            }}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
            <View style={{ flex: 1, gap: 4 }}>
              {p.exclusive ? <Text style={styles.only}>ONLY ON MOMENTUM</Text> : null}
              <Text style={[styles.rowTitle, p.exclusive && styles.rowTitleLarge]}>{p.label}</Text>
              <Text style={styles.rowMeta}>
                {p.detail}
                {p.exclusive ? '' : ' · off-peak'}
              </Text>
            </View>
            <Text style={styles.price}>{formatRand(p.price)}</Text>
            <View style={[styles.check, on ? { backgroundColor: C.text } : { backgroundColor: 'rgba(255,255,255,0.12)' }]}>{on && <Icon name={I.check} size={12} color="#000" weight="bold" />}</View>
          </Pressable>
        );
      })}
      <Text style={styles.footnote}>Off-peak passes run 10am–4pm.</Text>
      <View style={{ marginTop: 28 }}>
        <PrimaryAction label={`Buy ${pass.cta}`} onPress={buy} />
      </View>
    </View>
  );
}

const GLASS = 52;
const PREVIEW_EVENTS = 2;
const GAP = 12;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, gap: 10 },
  glass: { width: GLASS, height: GLASS, borderRadius: GLASS / 2, overflow: 'hidden' },
  glassInner: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  hero: { paddingHorizontal: 24, paddingTop: 28, paddingBottom: 8 },
  eyebrow: { fontSize: 17, color: C.secondary, marginBottom: 8 },
  name: { fontSize: 56, lineHeight: 58, fontWeight: '300', color: C.text, letterSpacing: -1.2, textTransform: 'uppercase' },
  social: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 },
  avatar: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: C.bg },
  socialText: { fontSize: 16, color: C.secondary },
  facts: { fontSize: 13, color: C.tertiary, marginTop: 14 },
  about: { paddingHorizontal: 24, gap: 14 },
  aboutText: { fontSize: 18, lineHeight: 27, color: C.secondary },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  tag: { fontSize: 11, fontWeight: '500', color: C.text, letterSpacing: 1.6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14, borderWidth: hairline, borderColor: C.separator, overflow: 'hidden' },
  gallery: { paddingHorizontal: 24, gap: GAP },
  photo: { borderRadius: 20, borderCurve: 'continuous', backgroundColor: C.surface },
  calendar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, marginHorizontal: 24, paddingVertical: 18, borderTopWidth: hairline, borderTopColor: C.separator },
  calendarText: { fontSize: 13, fontWeight: '500', color: C.secondary, letterSpacing: 2.4 },
  action: { paddingHorizontal: 24, marginTop: 24, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 18, borderTopWidth: hairline, borderTopColor: C.separator },
  rowTitle: { fontSize: 19, color: C.text },
  rowTitleLarge: { fontSize: 26, fontWeight: '300', textTransform: 'uppercase', letterSpacing: -0.4 },
  rowMeta: { fontSize: 15, color: C.secondary },
  only: { fontSize: 11, fontWeight: '600', color: C.secondary, letterSpacing: 2 },
  price: { fontSize: 17, color: C.text },
  check: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  footnote: { fontSize: 14, color: C.secondary, marginTop: 4 },
  primary: {
    height: 58,
    borderRadius: 29,
    backgroundColor: C.text,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#FFFFFF',
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
  },
  primaryText: { fontSize: 18, fontWeight: '600', color: '#000' },
  bar: { position: 'absolute', top: 0, left: 0, right: 0 },
  barInner: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10, backgroundColor: 'rgba(0,0,0,0.35)' },
  barBack: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center' },
  barTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '600', color: C.text },
});
