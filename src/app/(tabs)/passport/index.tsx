import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Globe, type GlobePoint } from '@/components/globe';
import { success } from '@/components/haptics';
import { Icon, I } from '@/components/icon';
import { QrMock } from '@/components/qr';
import { Button, Group, Row, Screen, Section } from '@/components/ui';
import { clubs, formatRand, horizenPasses, sessions, week } from '@/data/mock';
import { useMembershipTier, useStore } from '@/store/app-store';
import { C, curve, R, T } from '@/theme';

const nextRun = sessions.find((s) => s.id === 'rlc-wed')!;

const addToCalendar = (what: string) => {
  success();
  Alert.alert('Added to Calendar', `${what} was added. (Sample only, nothing was written to your calendar.)`);
};

export default function Passport() {
  const { state, dispatch } = useStore();
  const tier = useMembershipTier();
  const bookings = sessions.filter((s) => state.booked.includes(s.id)).sort((a, b) => a.day - b.day);
  const empty = !tier && state.passes.length === 0;
  // While a finger is on the globe it spins the world instead of scrolling the page.
  const [spinning, setSpinning] = useState(false);

  return (
    <Screen scrollEnabled={!spinning}>
      <World stamped={!empty} onGrab={setSpinning} />

      {empty && (
        <View style={styles.empty}>
          <Icon name={I.ticket} size={48} color={C.tertiary} />
          <Text style={[T.title2, { marginTop: 12 }]}>No Stamps Yet</Text>
          <Text style={[T.subhead, { textAlign: 'center' }]}>Join a club or buy a gym pass. It lives here, ready for check-in.</Text>
          <Button small label="Explore Clubs" style={{ marginTop: 16 }} onPress={() => router.navigate('/explore')} />
        </View>
      )}

      {tier && state.membership && (
        <PassCard
          light
          club={clubs.rlc.name}
          badge={tier.name}
          headline="You're in"
          seed={`rlc-${tier.id}-${state.membership.billing}`}
          lines={[`${tier.name} · ${state.membership.billing === 'monthly' ? 'Monthly' : 'Annual'}`, `Next: ${nextRun.title} · ${nextRun.time}`]}
          onCalendar={() => addToCalendar(nextRun.title)}
        />
      )}

      {state.passes.map((p, i) => {
        const pass = horizenPasses.find((h) => h.id === p.passId)!;
        return (
          <PassCard
            key={`${p.passId}-${i}`}
            club={clubs.horizen.name}
            badge={pass.label}
            headline="You're in"
            seed={`hzn-${p.passId}-${i}`}
            lines={[`${pass.label} pass · ${formatRand(pass.price)}`, `${pass.detail} · starts at first check-in`]}
            onCalendar={() => addToCalendar('Horizen Gym visit')}
          />
        );
      })}

      {bookings.length > 0 && (
        <Section title="Booked">
          <Group>
            {bookings.map((s) => (
              <Row key={s.id} title={s.title} subtitle={`${week[s.day].name} · ${s.time} · ${clubs[s.club].name}`} />
            ))}
          </Group>
        </Section>
      )}

      {tier && (
        <Section title="Manage">
          <Group>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                Alert.alert('Cancel membership?', `You'll lose ${tier.name} access to Running Late Club.`, [
                  { text: 'Keep', style: 'cancel' },
                  { text: 'Cancel Membership', style: 'default', onPress: () => dispatch({ type: 'leave' }) },
                ])
              }
              style={({ pressed }) => [styles.destructive, pressed && { backgroundColor: C.fill }]}>
              <Text style={[T.body, { color: C.destructive }]}>Cancel Membership</Text>
            </Pressable>
          </Group>
        </Section>
      )}
    </Screen>
  );
}

/** Cape Town, placed between Momentum's two clubs (RLC in Clifton, Horizen in Sea Point). */
const CAPE_TOWN: [number, number] = [(clubs.rlc.coord.longitude + clubs.horizen.coord.longitude) / 2, (clubs.rlc.coord.latitude + clubs.horizen.coord.latitude) / 2];

/**
 * The globe at the top of Passport. Cape Town glows, brighter once you hold
 * a membership or pass there (your first stamp). Copy is a first draft.
 */
function World({ stamped, onGrab }: { stamped: boolean; onGrab: (held: boolean) => void }) {
  const { width } = useWindowDimensions();
  const size = Math.min(width - 32, 420);
  const points: GlobePoint[] = [{ id: 'cape-town', coord: CAPE_TOWN, strength: stamped ? 1 : 0.6 }];
  return (
    <View style={styles.world}>
      <Text style={styles.eyebrow}>YOUR WORLD</Text>
      <Globe size={size} points={points} start={[CAPE_TOWN[0], CAPE_TOWN[1]]} onGrab={onGrab} />
      <Text style={styles.worldTitle}>Cape Town is lit</Text>
      <Text style={styles.worldSub}>{stamped ? 'Your first stamp. The world is next.' : 'Your first stamp is waiting. The world is next.'}</Text>
      <Text style={styles.eyebrow}>1 CITY · 2 CLUBS</Text>
    </View>
  );
}

/** Wallet-style pass. `light` renders black on white; otherwise white on grey. */
function PassCard({ club, badge, headline, seed, lines, light, onCalendar }: { club: string; badge: string; headline: string; seed: string; lines: string[]; light?: boolean; onCalendar: () => void }) {
  const fg = light ? '#000' : C.text;
  const sub = light ? 'rgba(0,0,0,0.55)' : C.secondary;
  return (
    <View style={[styles.card, { backgroundColor: light ? C.text : C.surface }]}>
      <View style={styles.cardTop}>
        <Text style={[styles.club, { color: sub }]}>{club.toUpperCase()}</Text>
        <View style={[styles.badge, { backgroundColor: light ? 'rgba(0,0,0,0.08)' : C.fill }]}>
          <Text style={[styles.badgeText, { color: fg }]}>{badge}</Text>
        </View>
      </View>
      <Text style={[styles.headline, { color: fg }]}>{headline}</Text>
      <View style={styles.qr}>
        <QrMock seed={seed} size={176} fg="#000" bg="#fff" />
      </View>
      <View style={{ alignItems: 'center', gap: 3 }}>
        <Text style={[T.headline, { color: fg }]}>{lines[0]}</Text>
        <Text style={[T.subhead, { color: sub, textAlign: 'center' }]}>{lines[1]}</Text>
        <Text style={[T.footnote, { color: sub, marginTop: 6 }]}>Show this at check-in</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={onCalendar} hitSlop={8} style={styles.calendar}>
        <Icon name={I.calendar} size={16} color={fg} />
        <Text style={[T.callout, { color: fg, fontWeight: '600' }]}>Add to Calendar</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', paddingTop: 8, paddingHorizontal: 24, gap: 6 },
  world: { alignItems: 'center', gap: 10, paddingTop: 8 },
  eyebrow: { fontSize: 12, fontWeight: '500', color: C.secondary, letterSpacing: 2.4 },
  worldTitle: { fontSize: 36, lineHeight: 40, fontWeight: '300', color: C.text, letterSpacing: -0.6, textTransform: 'uppercase', textAlign: 'center' },
  worldSub: { fontSize: 15, color: C.secondary, textAlign: 'center' },
  card: { borderRadius: R.xl, ...curve, padding: 20, gap: 4 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  club: { fontSize: 12, fontWeight: '600', letterSpacing: 1.2 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 13, fontWeight: '600' },
  headline: { fontSize: 34, fontWeight: '800', letterSpacing: -0.4, marginTop: 6 },
  qr: { alignItems: 'center', marginVertical: 18 },
  calendar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 14, paddingVertical: 6 },
  destructive: { paddingHorizontal: 16, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
});
