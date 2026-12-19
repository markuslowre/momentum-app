import { useState } from 'react';
import { Text } from 'react-native';

import { Button, Group, Row, Screen, Section, WeekStrip } from '@/components/ui';
import { formatRand, goingLabel, sessions, TODAY, week } from '@/data/mock';
import { useMembershipTier, useStore } from '@/store/app-store';
import { T } from '@/theme';

const runs = sessions.filter((s) => s.club === 'rlc');

/** Running Late Club's upcoming events: runs and track. */
export default function Schedule() {
  const { state, dispatch } = useStore();
  const tier = useMembershipTier();
  const [day, setDay] = useState(TODAY);
  const list = runs.filter((s) => s.day === day);

  return (
    <Screen>
      <Text style={[T.subhead, { paddingHorizontal: 4 }]}>Running Late Club · This week</Text>
      <WeekStrip value={day} onChange={setDay} marked={(i) => runs.some((s) => s.day === i)} />

      <Section title={week[day].name} footer="Track+ members book Friday track free. Everyone else pays per session.">
        <Group>
          {list.map((s) => {
            const booked = state.booked.includes(s.id);
            const price = s.event ? formatRand(s.event.price) : s.dropIn ? (tier?.trackIncluded ? 'Free with Track+' : formatRand(s.dropIn)) : null;
            return (
              <Row
                key={s.id}
                title={`${s.time}  ${s.title}`}
                subtitle={[s.place, s.note, goingLabel(s, booked), price].filter(Boolean).join(' · ')}
                trailing={<Button small tone={booked ? 'secondary' : 'primary'} label={booked ? 'Booked' : 'Book'} onPress={() => dispatch({ type: 'toggleBooking', sessionId: s.id })} />}
              />
            );
          })}
          {list.length === 0 && <Row title="No runs this day" />}
        </Group>
      </Section>
    </Screen>
  );
}
