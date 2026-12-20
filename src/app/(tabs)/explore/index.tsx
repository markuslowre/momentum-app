import { BlurView } from 'expo-blur';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { select, tap } from '@/components/haptics';
import { Icon } from '@/components/icon';
import { nativeDriver } from '@/components/motion';
import { city, clubList, clubs, formatRand, isLive, mapRegion, todaysEvents, type Club, type ClubId } from '@/data/mock';
import { distanceKm, formatDistance, useMyLocation } from '@/hooks/use-my-location';
import { useStore } from '@/store/app-store';
import { C, curve } from '@/theme';

type Filter = 'run' | 'lift' | 'all';
type Coord = { latitude: number; longitude: number };

/**
 * Frames every point with room to spare, nudged so the pins sit in the open
 * upper half of the screen rather than under the club text at the bottom.
 */
function frame(points: Coord[]) {
  const lats = points.map((p) => p.latitude);
  const lons = points.map((p) => p.longitude);
  const latitudeDelta = (Math.max(...lats) - Math.min(...lats)) * 2.2 + 0.012;
  const longitudeDelta = (Math.max(...lons) - Math.min(...lons)) * 1.5 + 0.012;
  const latitude = (Math.max(...lats) + Math.min(...lats)) / 2 - latitudeDelta * 0.16;
  const longitude = (Math.max(...lons) + Math.min(...lons)) / 2;
  return { latitude, longitude, latitudeDelta, longitudeDelta };
}

/** A club's special event today, if it has one. */
const eventFor = (id: ClubId) => todaysEvents.find((e) => e.club === id);

/** Where a club's pin sits today: its event's meeting point, otherwise its home spot. */
const pinAt = (c: Club) => eventFor(c.id)?.coord ?? c.coord;

/** On an event day the map opens framed on wherever the clubs are today. */
const openingRegion = todaysEvents.length ? frame(clubList.map(pinAt)) : mapRegion;

/**
 * Explore: a native map (Apple Maps on iOS, Google Maps on Android, both in
 * Expo Go) dressed in the M page's rules: small letter-spaced chrome, text
 * filters, thin uppercase club names, a white round arrow, monogram pins and
 * soft light at the edges. The map itself is fully desaturated.
 */
export default function Explore() {
  const insets = useSafeAreaInsets();
  const map = useRef<MapView>(null);
  const { state } = useStore();
  const [filter, setFilter] = useState<Filter>('all');
  // The club with an event today takes the spotlight first; otherwise Running Late Club.
  const [selected, setSelected] = useState<ClubId>(todaysEvents[0]?.club ?? 'rlc');
  const me = useMyLocation();
  const { focus: focusParam } = useLocalSearchParams<{ focus?: string }>();

  const visible = clubList.filter((c) => filter === 'all' || (filter === 'run' ? c.kind === 'Run club' : c.kind === 'Gym'));
  const current = visible.find((c) => c.id === selected) ?? visible[0];
  const event = eventFor(current.id);
  const liveEvents = todaysEvents.filter((e) => isLive(e) && visible.some((c) => c.id === e.club));
  const status = current.id === 'rlc' && state.membership ? 'Member' : current.id === 'horizen' && state.passes.length ? 'Pass holder' : 'Certified';
  const tabBar = Platform.OS === 'ios' ? insets.bottom + 58 : 16;

  const focus = (id: ClubId) => {
    if (id !== current.id) select();
    setSelected(id);
    map.current?.animateToRegion({ ...pinAt(clubs[id]), latitudeDelta: 0.03, longitudeDelta: 0.03 }, 380);
  };

  // Arriving from Today's "special edition" arrow: select that event's club, then fly to its pin.
  const [arrivedFor, setArrivedFor] = useState<string | undefined>();
  const arriving = todaysEvents.find((e) => e.id === focusParam);
  if (arriving && focusParam !== arrivedFor) {
    setArrivedFor(focusParam);
    setFilter('all');
    setSelected(arriving.club);
  }
  useEffect(() => {
    const coord = todaysEvents.find((e) => e.id === arrivedFor)?.coord;
    if (!coord) return;
    const id = setTimeout(() => map.current?.animateToRegion({ ...coord, latitudeDelta: 0.03, longitudeDelta: 0.03 }, 520), 250);
    return () => clearTimeout(id);
  }, [arrivedFor]);

  // With a real position, "locate" flies to you; without one it frames the clubs.
  const recenter = async () => {
    tap();
    if (me.coords) {
      map.current?.animateToRegion({ ...me.coords, latitudeDelta: 0.03, longitudeDelta: 0.03 }, 420);
      return;
    }
    if (me.status === 'denied') await me.request();
    map.current?.animateToRegion(openingRegion, 420);
  };

  // Real distance to where the club is today when we know where you are, the listed distance otherwise.
  const away = (c: Club) => (me.coords ? formatDistance(distanceKm(me.coords, pinAt(c))) : c.distance);

  return (
    <View style={styles.root}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={openingRegion}
        userInterfaceStyle="dark"
        mapType={Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
        customMapStyle={Platform.OS === 'android' ? darkMapStyle : undefined}
        showsPointsOfInterests={false}
        showsCompass={false}
        showsBuildings={false}
        pitchEnabled={false}
        toolbarEnabled={false}>
        {me.coords && (
          <Marker coordinate={me.coords} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} accessibilityLabel="You">
            <View style={styles.me}>
              <View style={styles.meDot} />
            </View>
          </Marker>
        )}
        {/* One pin per club. It moves to wherever the club meets today, and pulses while that's happening. */}
        {visible.map((c) => {
          const on = c.id === current.id;
          const e = eventFor(c.id);
          const live = !!e && isLive(e);
          return (
            <Marker key={`${c.id}-${on}-${live}`} coordinate={pinAt(c)} anchor={{ x: 0.5, y: 0.5 }} onPress={() => focus(c.id)} tracksViewChanges={false} accessibilityLabel={live ? `${c.name}, happening now` : c.name}>
              <ClubPin label={c.short} on={on} live={live} />
            </Marker>
          );
        })}
      </MapView>

      {/* Strips all colour from Apple Maps so the map is pure greyscale. */}
      {Platform.OS === 'ios' && <View pointerEvents="none" style={styles.grayscale} />}

      {/* Soft light and shade at the edges, like the M page's video loop. */}
      <View pointerEvents="none" style={styles.topShade} />
      <View pointerEvents="none" style={styles.topLight} />
      <View pointerEvents="none" style={styles.bottomShade} />

      {/* ---------- Top chrome (same rules as M) ---------- */}
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + 14 }]}>
        <View style={styles.topRow}>
          {/* Run / Lift / All, top left, same spot as on Today. The tab bar already says Explore. */}
          <View style={styles.filters}>
            {(['run', 'lift', 'all'] as const).map((f) => {
              const on = f === filter;
              return (
                <Pressable
                  key={f}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onPress={() => {
                    if (on) return;
                    select();
                    setFilter(f);
                  }}
                  style={styles.filter}
                  hitSlop={6}>
                  <Text style={[styles.filterText, on && styles.filterOn]}>{f === 'run' ? 'Run' : f === 'lift' ? 'Lift' : 'All'}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.city}>{city.toUpperCase()}</Text>
        </View>
        <View style={styles.pillRow}>
          {/* Clubs near you, right, above the locate button: the two location controls sit together */}
          <BlurView intensity={40} tint="dark" style={styles.pill}>
            <Icon name={{ ios: 'location.fill', android: 'near_me' }} size={9} />
            <FadeText style={styles.pillText} text={nearbyLabel(filter, visible.length, liveEvents.length)} />
          </BlurView>
        </View>
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel="Recenter map" onPress={recenter} style={[styles.locate, { top: insets.top + 112 }]}>
        <BlurView intensity={40} tint="dark" style={styles.locateInner}>
          <Icon name={{ ios: me.coords ? 'location.fill' : 'location', android: 'my_location' }} size={17} />
        </BlurView>
      </Pressable>

      {/* ---------- Selected club, set like an M page ---------- */}
      <View pointerEvents="box-none" style={[styles.bottom, { paddingBottom: tabBar }]}>
        {event ? (
          <Spotlight
            key={event.id}
            eyebrow={`${isLive(event) ? 'Happening now' : 'Today'} · ${current.short} × ${event.partner}`}
            name={event.title.replace(/ (\S+)$/, '\n$1')}
            meta={[`${event.time} · ${formatRand(event.price)}`, event.place, event.after && `${event.after.title} ${event.after.time.split('–')[0]} · ${formatRand(event.after.price)}`, me.coords && `${formatDistance(distanceKm(me.coords, event.coord))} away`]
              .filter(Boolean)
              .join(' · ')}
            label={`Open ${current.name}`}
            alt={current.id === 'horizen'}
            onOpen={() => router.push({ pathname: '/explore/[id]', params: { id: current.id } })}
          />
        ) : (
          <Spotlight
            key={current.id}
            eyebrow={`${current.kind} · ${current.area} · ${status}`}
            name={current.name.replace(/ (Club|Gym)$/, '\n$1')}
            meta={`${current.next} · ${away(current)} away`}
            label={`Open ${current.name}`}
            alt={current.id === 'horizen'}
            onOpen={() => router.push({ pathname: '/explore/[id]', params: { id: current.id } })}
          />
        )}
      </View>
    </View>
  );
}

/**
 * The count pill follows the filter: clubs for All, run clubs for Run, gyms for Lift.
 * "Club" stays the word for the whole set, matching "Your clubs" on Today.
 */
function nearbyLabel(filter: Filter, count: number, live: number) {
  const [one, many] = filter === 'run' ? ['RUN CLUB', 'RUN CLUBS'] : filter === 'lift' ? ['GYM', 'GYMS'] : ['CLUB', 'CLUBS'];
  if (count === 0) return `NO ${many} NEARBY YET`;
  const base = `${count} ${count === 1 ? one : many}`;
  return live ? `${base} · ${live} LIVE NOW` : `${base} NEAR YOU`;
}

/** Text that crossfades when it changes, so a new count reads as a response to your tap. */
function FadeText({ text, style }: { text: string; style: TextStyle }) {
  const [shown, setShown] = useState(text);
  const [o] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (text === shown) return;
    Animated.timing(o, { toValue: 0, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: nativeDriver }).start(({ finished }) => {
      // A newer tap interrupted this fade; its own fade will finish the job.
      if (!finished) return;
      setShown(text);
      Animated.timing(o, { toValue: 1, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: nativeDriver }).start();
    });
  }, [text, shown, o]);
  return <Animated.Text style={[style, { opacity: o }]}>{shown}</Animated.Text>;
}

/**
 * The selected club as a card, in the same style as the "Your clubs" cards on Today:
 * eyebrow, thin uppercase name, next line and the white arrow. Rises in on change.
 */
function Spotlight({ eyebrow, name, meta, label, alt, onOpen }: { eyebrow: string; name: string; meta: string; label: string; alt?: boolean; onOpen: () => void }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver }).start();
  }, [t]);
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  const arrowScale = t.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  const arrowRotate = t.interpolate({ inputRange: [0, 1], outputRange: ['-120deg', '0deg'] });

  const open = () => {
    tap();
    onOpen();
  };

  return (
    <Animated.View style={[styles.spot, { opacity: t, transform: [{ translateY }] }]}>
      <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={open} style={({ pressed }) => [styles.card, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}>
        <View pointerEvents="none" style={[styles.cardGlow, alt && styles.cardGlowAlt]} />
        <Text style={styles.cardEyebrow} numberOfLines={1}>
          {eyebrow}
        </Text>
        <Text style={styles.cardName} numberOfLines={2} adjustsFontSizeToFit>
          {name}
        </Text>
        <View style={styles.cardFoot}>
          <Text style={styles.cardMeta} numberOfLines={3}>
            {meta}
          </Text>
          <Animated.View style={[styles.cardArrow, { transform: [{ scale: arrowScale }, { rotate: arrowRotate }] }]}>
            <Icon name={{ ios: 'arrow.right', android: 'arrow_forward' }} size={16} color="#000" weight="semibold" />
          </Animated.View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/**
 * A club's round monogram pin, white when selected. While the club is meeting
 * right now, light pops out of it in rings, so "live" needs no extra words.
 */
function ClubPin({ label, on, live }: { label: string; on: boolean; live: boolean }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!live) return;
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: nativeDriver }));
    loop.start();
    return () => loop.stop();
  }, [t, live]);
  const size = on ? PIN + 14 : PIN;
  // Two rings half a beat apart, each easing out as it grows and fades.
  const ring = (offset: number) => {
    const p = Animated.modulo(Animated.add(t, offset), 1);
    return {
      opacity: p.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.7, 0] }),
      transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1], easing: Easing.out(Easing.cubic) }) }],
    };
  };
  return (
    // Room for the rings only while live, so a quiet pin keeps a pin-sized tap target.
    <View style={[styles.pinWrap, live && { width: size * 2.4, height: size * 2.4 }]}>
      {live && (
        <>
          <View pointerEvents="none" style={[styles.liveGlow, { width: size * 1.9, height: size * 1.9, borderRadius: size }]} />
          <Animated.View pointerEvents="none" style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }, ring(0)]} />
          <Animated.View pointerEvents="none" style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }, ring(0.5)]} />
        </>
      )}
      <View style={[styles.pin, on && styles.pinOn, live && !on && styles.pinLive]}>
        <Text style={[styles.pinText, on && styles.pinTextOn]}>{label}</Text>
      </View>
    </View>
  );
}

const fill = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;
const PIN = 44;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  grayscale: { ...fill, backgroundColor: '#000', mixBlendMode: 'saturation' },
  topShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 220, backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.4) 55%, rgba(0,0,0,0) 100%)' },
  topLight: { position: 'absolute', top: -80, left: -60, right: -60, height: 360, backgroundImage: 'radial-gradient(ellipse farthest-side at 55% 20%, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.04) 45%, rgba(255,255,255,0) 100%)' },
  bottomShade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: '35%', backgroundImage: 'linear-gradient(to top, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.85) 45%, rgba(0,0,0,0) 100%)' },

  // Top chrome
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 24 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  city: { fontSize: 13, color: C.secondary, letterSpacing: 2.4 },
  pillRow: { marginTop: 12, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 14, height: 30, borderRadius: 15, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.06)' },
  pillText: { fontSize: 11, fontWeight: '500', color: 'rgba(255,255,255,0.85)', letterSpacing: 1.8 },
  locate: { position: 'absolute', right: 24, width: 44, height: 44, borderRadius: 22, overflow: 'hidden' },
  locateInner: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)' },

  // Pins: monograms, white when selected
  me: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  meDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: C.text, borderWidth: 2.5, borderColor: '#000' },
  pin: { width: PIN, height: PIN, borderRadius: PIN / 2, backgroundColor: '#141414', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  pinOn: { width: PIN + 14, height: PIN + 14, borderRadius: (PIN + 14) / 2, backgroundColor: C.text, shadowColor: '#FFFFFF', shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } },
  pinText: { fontSize: 11, fontWeight: '600', color: C.text, letterSpacing: 1 },
  pinTextOn: { fontSize: 13, color: '#000' },
  pinWrap: { alignItems: 'center', justifyContent: 'center' },
  pinLive: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)', shadowColor: '#FFFFFF', shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } },
  ring: { position: 'absolute', borderWidth: 1.5, borderColor: '#FFFFFF' },
  liveGlow: { position: 'absolute', backgroundImage: 'radial-gradient(circle closest-side, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 55%, rgba(255,255,255,0) 100%)' },

  // Bottom
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  spot: { paddingHorizontal: 24, paddingBottom: 14 },
  // Same card as "Your clubs" on Today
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
  cardName: { marginTop: 26, fontSize: 36, lineHeight: 38, fontWeight: '300', color: C.text, letterSpacing: -0.8, textTransform: 'uppercase' },
  cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginTop: 14 },
  cardMeta: { flex: 1, fontSize: 15, lineHeight: 20, color: C.secondary },
  cardArrow: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.text, alignItems: 'center', justifyContent: 'center' },
  filters: { flexDirection: 'row', gap: 2, marginLeft: -8 },
  filter: { paddingHorizontal: 8, paddingVertical: 6 },
  filterText: { fontSize: 16, color: C.tertiary },
  filterOn: { color: C.text, fontWeight: '600', textShadowColor: 'rgba(255,255,255,0.6)', textShadowRadius: 14 },
});

/** Black-and-white Google Maps style for Android (iOS desaturates Apple Maps instead). */
const darkMapStyle = [
  { stylers: [{ saturation: -100 }] },
  { elementType: 'geometry', stylers: [{ color: '#1a1a1a' }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8a8a8a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1a1a1a' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'landscape.natural', elementType: 'geometry', stylers: [{ color: '#141414' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2e2e2e' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#3a3a3a' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#000000' }] },
];
