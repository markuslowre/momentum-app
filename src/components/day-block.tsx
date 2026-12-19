import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tap } from '@/components/haptics';
import { Icon, I } from '@/components/icon';
import { dateOf, formatRand, goingLabel, TODAY, week, type Session } from '@/data/mock';
import { useStore } from '@/store/app-store';
import { C, hairline } from '@/theme';

/**
 * Days of the week (from `from` onward) that have sessions, with those sessions.
 * If none are left this week, wraps to next week's days, marked `nextWeek`.
 */
export function groupByDay(list: Session[], from = 0) {
  const group = (start: number, nextWeek: boolean) =>
    week.map((d, i) => ({ d, i, nextWeek, items: list.filter((s) => s.day === i) })).filter(({ i, items }) => i >= start && items.length > 0);
  const thisWeek = group(from, false);
  return thisWeek.length > 0 ? thisWeek : group(0, true);
}

/** One day of the timeline: big thin date on the left, its sessions with Book on the right. */
export function DayBlock({ day, items, nextWeek = false }: { day: number; items: Session[]; nextWeek?: boolean }) {
  const { state, dispatch } = useStore();
  const d = week[day];
  return (
    <View style={styles.block}>
      <View style={styles.stamp}>
        <Text style={styles.num}>{nextWeek ? dateOf(day, 1) : d.date}</Text>
        <Text style={styles.name}>{nextWeek ? `NEXT ${d.short.toUpperCase()}` : day === TODAY ? 'TODAY' : d.short.toUpperCase()}</Text>
      </View>
      <View style={{ flex: 1 }}>
        {items.map((s, k) => {
          const booked = state.booked.includes(s.id);
          return (
            <View key={s.id} style={[styles.event, k > 0 && styles.divider]}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.title}>{s.title}</Text>
                <Text style={styles.meta}>
                  {s.time} · {s.note}
                  {s.event ? ` · ${formatRand(s.event.price)}` : ''}
                </Text>
                <Text style={styles.meta}>{[s.place, goingLabel(s, booked)].filter(Boolean).join(' · ')}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  tap();
                  dispatch({ type: 'toggleBooking', sessionId: s.id });
                }}
                hitSlop={6}
                style={({ pressed }) => [styles.capsule, booked && { backgroundColor: C.text }, { opacity: pressed ? 0.75 : 1 }]}>
                {booked ? <Icon name={I.check} size={12} color="#000" weight="bold" /> : null}
                <Text style={[styles.capsuleText, booked && { color: '#000' }]}>{booked ? 'Booked' : 'Book'}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { flexDirection: 'row', gap: 18, paddingHorizontal: 24, paddingVertical: 18, borderTopWidth: hairline, borderTopColor: C.separator },
  stamp: { width: 54 },
  num: { fontSize: 40, lineHeight: 42, fontWeight: '200', color: C.text, letterSpacing: -1 },
  name: { fontSize: 11, fontWeight: '600', color: C.secondary, letterSpacing: 1.6, marginTop: 2 },
  event: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  divider: { marginTop: 12, paddingTop: 18, borderTopWidth: hairline, borderTopColor: C.separator },
  title: { fontSize: 19, color: C.text },
  meta: { fontSize: 14, color: C.secondary },
  capsule: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)' },
  capsuleText: { fontSize: 15, fontWeight: '500', color: C.text },
});
