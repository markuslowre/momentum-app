import { BlurView } from 'expo-blur';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { select, tap } from '@/components/haptics';
import { Icon } from '@/components/icon';
import { nativeDriver } from '@/components/motion';
import { city, clubList, clubs, formatRand, isLive, mapRegion, todaysEvents, type Club } from '@/data/mock';
import { distanceKm, formatDistance, useMyLocation } from '@/hooks/use-my-location';
import { useStore } from '@/store/app-store';
import { C } from '@/theme';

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

/** On an event day the map opens framed on the clubs and the event's meeting point. */
const openingRegion = todaysEvents.length ? frame([...clubList.map((c) => c.coord), ...todaysEvents.map((e) => e.coord)]) : mapRegion;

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
  // Today's special event takes the spotlight first; otherwise Running Late Club.
  const [selected, setSelected] = useState<string>(todaysEvents[0]?.id ?? 'rlc');
  const me = useMyLocation();
  const { focus: focusParam } = useLocalSearchParams<{ focus?: string }>();

  const visible = clubList.filter((c) => filter === 'all' || (filter === 'run' ? c.kind === 'Run club' : c.kind === 'Gym'));
  const visibleEvents = todaysEvents.filter((e) => filter === 'all' || e.kind === filter);
  const event = visibleEvents.find((e) => e.id === selected);
  const current = event ? clubs[event.club] : (visible.find((c) => c.id === selected) ?? visible[0]);
  const status = current.id === 'rlc' && state.membership ? 'Member' : current.id === 'horizen' && state.passes.length ? 'Pass holder' : 'Certified';
  const tabBar = Platform.OS === 'ios' ? insets.bottom + 58 : 16;
  const currentId = event?.id ?? current.id;

  const where = (id: string) => todaysEvents.find((e) => e.id === id)?.coord ?? clubList.find((c) => c.id === id)?.coord;

  const focus = (id: string) => {
    const coord = where(id);
    if (!coord) return;
    if (id !== currentId) select();
    setSelected(id);
    map.current?.animateToRegion({ ...coord, latitudeDelta: 0.03, longitudeDelta: 0.03 }, 380);
  };

  // Arriving from Today's "special edition" arrow: select that event, then fly to its pin.
  const [arrivedFor, setArrivedFor] = useState<string | undefined>();
  if (focusParam && focusParam !== arrivedFor && todaysEvents.some((e) => e.id === focusParam)) {
    setArrivedFor(focusParam);
    setFilter('all');
    setSelected(focusParam);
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

  // Real distance when we know where you are, the club's listed distance otherwise.
  const away = (c: Club) => (me.coords ? formatDistance(distanceKm(me.coords, c.coord)) : c.distance);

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
        {visibleEvents.map((e) => {
          const on = e.id === currentId;
          return (
            <Marker key={`${e.id}-${on}`} coordinate={e.coord} anchor={{ x: 0.5, y: 0.5 }} onPress={() => focus(e.id)} tracksViewChanges={false} accessibilityLabel={e.title}>
              <EventPin on={on} label={`${clubs[e.club].short} × ${e.partner.toUpperCase()}`} />
            </Marker>
          );
        })}
        {visible.map((c) => {
          const on = c.id === currentId;
          return (
            <Marker key={`${c.id}-${on}`} coordinate={c.coord} anchor={{ x: 0.5, y: 0.5 }} onPress={() => focus(c.id)} tracksViewChanges={false}>
              <View style={[styles.pin, on && styles.pinOn]}>
                <Text style={[styles.pinText, on && styles.pinTextOn]}>{c.short}</Text>
              </View>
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
          <Text style={styles.brand}>EXPLORE</Text>
          <Text style={styles.city}>{city.toUpperCase()}</Text>
        </View>
        <View style={styles.pillRow}>
          <BlurView intensity={40} tint="dark" style={styles.pill}>
            <Icon name={{ ios: 'location.fill', android: 'near_me' }} size={9} />
            <Text style={styles.pillText}>
              {visible.length} {visible.length === 1 ? 'CLUB' : 'CLUBS'}
              {visibleEvents.length ? ` · ${visibleEvents.length} ${visibleEvents.length === 1 ? 'EVENT' : 'EVENTS'} TODAY` : ' NEAR YOU'}
            </Text>
          </BlurView>
          {/* Run / Lift / All, top right */}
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
            eyebrow={`${isLive(event) ? 'Happening now' : 'Today'} · ${clubs[event.club].short} × ${event.partner}`}
            name={event.title.replace(/ (\S+)$/, '\n$1')}
            meta={[`${event.time} · ${formatRand(event.price)}`, event.place, event.after && `${event.after.title} ${event.after.time.split('–')[0]} · ${formatRand(event.after.price)}`, me.coords && `${formatDistance(distanceKm(me.coords, event.coord))} away`]
              .filter(Boolean)
              .join(' · ')}
            label={`Open ${clubs[event.club].name}`}
            onOpen={() => router.push({ pathname: '/explore/[id]', params: { id: event.club } })}
          />
        ) : (
          <Spotlight
            key={current.id}
            eyebrow={`${current.kind} · ${current.area} · ${status}`}
            name={current.name.replace(/ (Club|Gym)$/, '\n$1')}
            meta={`${current.next} · ${away(current)} away`}
            label={`Open ${current.name}`}
            onOpen={() => router.push({ pathname: '/explore/[id]', params: { id: current.id } })}
          />
        )}
      </View>
    </View>
  );
}

/** Eyebrow, thin uppercase name, next line and the white arrow. Rises in on change. */
function Spotlight({ eyebrow, name, meta, label, onOpen }: { eyebrow: string; name: string; meta: string; label: string; onOpen: () => void }) {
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
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <View style={styles.spotRow}>
        <Pressable accessibilityRole="link" onPress={open} style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={2} adjustsFontSizeToFit>
            {name}
          </Text>
        </Pressable>
        <Animated.View style={{ transform: [{ scale: arrowScale }, { rotate: arrowRotate }] }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={open}
            style={({ pressed }) => [styles.arrow, { opacity: pressed ? 0.8 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] }]}>
            <Icon name={{ ios: 'arrow.right', android: 'arrow_forward' }} size={24} color="#000" weight="semibold" />
          </Pressable>
        </Animated.View>
      </View>
      <Text style={styles.meta}>{meta}</Text>
    </Animated.View>
  );
}

/**
 * A live event's pin: a capsule ("RLC × CHIMI") with light pulsing out from it,
 * so it reads as happening now next to the still club pins.
 */
function EventPin({ on, label }: { on: boolean; label: string }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 2200, easing: Easing.out(Easing.quad), useNativeDriver: nativeDriver }));
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <View style={styles.eventWrap}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.eventPulse,
          { opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }), transform: [{ scaleX: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }, { scaleY: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }] },
        ]}
      />
      <View style={[styles.eventPin, on && styles.eventPinOn]}>
        <View style={[styles.eventDot, on && { backgroundColor: '#000' }]} />
        <Text style={[styles.eventText, on && { color: '#000' }]}>{label}</Text>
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
  bottomShade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: '55%', backgroundImage: 'linear-gradient(to top, rgba(0,0,0,0.96) 0%, rgba(0,0,0,0.85) 45%, rgba(0,0,0,0) 100%)' },

  // Top chrome
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 24 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { fontSize: 15, fontWeight: '600', color: C.text, letterSpacing: 2.4 },
  city: { fontSize: 13, color: C.secondary, letterSpacing: 2.4 },
  pillRow: { marginTop: 22, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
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
  eventWrap: { padding: 22, alignItems: 'center', justifyContent: 'center' },
  eventPulse: { position: 'absolute', top: 22, bottom: 22, left: 22, right: 22, borderRadius: 999, borderWidth: 1.5, borderColor: '#FFFFFF' },
  eventPin: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: '#141414', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', shadowColor: '#FFFFFF', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 0 } },
  eventPinOn: { height: 42, paddingHorizontal: 16, borderRadius: 21, backgroundColor: C.text, borderColor: C.text, shadowOpacity: 0.55, shadowRadius: 18 },
  eventDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.text },
  eventText: { fontSize: 12, fontWeight: '600', color: C.text, letterSpacing: 1.2 },

  // Bottom
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  spot: { paddingHorizontal: 24, paddingBottom: 22 },
  eyebrow: { fontSize: 16, color: C.secondary, marginBottom: 8 },
  spotRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  name: { fontSize: 44, lineHeight: 46, fontWeight: '300', color: C.text, letterSpacing: -0.9, textTransform: 'uppercase' },
  arrow: { width: 72, height: 72, borderRadius: 36, backgroundColor: C.text, alignItems: 'center', justifyContent: 'center' },
  meta: { fontSize: 16, color: C.secondary, marginTop: 10 },
  filters: { flexDirection: 'row', gap: 2, marginRight: -8 },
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
