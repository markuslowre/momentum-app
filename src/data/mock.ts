/**
 * Mock data for the V0 prototype. Every [PRICE], [TIME], [N] and
 * [MEETING POINT] placeholder in the concept PDF is filled in here with
 * plausible values. Swap this file for real API calls later.
 */

export type ClubId = 'rlc' | 'horizen';
export type Billing = 'monthly' | 'annual';
export type SessionKind = 'run' | 'lift';

export type Club = {
  id: ClubId;
  kind: 'Run club' | 'Gym';
  name: string;
  short: string;
  tagline: string;
  blurb: string;
  /** Longer "about" copy for the club page. One string per paragraph. */
  description: string[];
  /** Photos for the club page gallery (local requires). Empty when we have none. */
  gallery: number[];
  area: string;
  address: string;
  distance: string;
  rating: number;
  reviews: number;
  tags: string[];
  /** Map position. */
  coord: { latitude: number; longitude: number };
  /** One-line hook for the map card. */
  next: string;
};

export const clubs: Record<ClubId, Club> = {
  rlc: {
    id: 'rlc',
    kind: 'Run club',
    name: 'Running Late Club',
    short: 'RLC',
    tagline: 'Rather late than never',
    blurb: "Africa's largest social run club.",
    description: [
      "South Africa's largest running club is built for you — it's a place where everyday athletes find belonging, connection and inspiration to dream bigger.",
      "Meeting at Clifton every week, this electric running club chases the majestic Atlantic coastline as the sun sets and Lion's Head glows gold. So whether you're in Cape Town to start your running journey, stay consistent, chase PBs, or simply want to socialise and explore, the Running Late Club is your certified club of choice.",
    ],
    gallery: [
      require('@/assets/images/clubs/rlc/gallery-1.jpg'),
      require('@/assets/images/clubs/rlc/gallery-2.jpg'),
      require('@/assets/images/clubs/rlc/gallery-3.jpg'),
      require('@/assets/images/clubs/rlc/gallery-4.jpg'),
      require('@/assets/images/clubs/rlc/gallery-5.jpg'),
      require('@/assets/images/clubs/rlc/gallery-6.jpg'),
    ],
    area: 'Clifton',
    address: 'Glen Country Club, Clifton',
    distance: '1.4 km',
    rating: 4.9,
    reviews: 214,
    tags: ['All levels', 'Coastal routes', 'Varying distances', 'Pacers every run'],
    coord: { latitude: -33.9365, longitude: 18.3792 },
    next: 'Next: Wed 6:00 PM',
  },
  horizen: {
    id: 'horizen',
    kind: 'Gym',
    name: 'Horizen Gym',
    short: 'HZN',
    tagline: 'Better than yesterday',
    blurb: 'Boutique strength floor on Main Road.',
    description: [
      'Horizen is a boutique strength gym on Main Road, Sea Point. Racks, platforms and boxing bags, without the crowds of a big-box gym.',
      'Coaches are on the floor during the day, and off-peak passes make it easy to try a couple of weeks before committing.',
    ],
    gallery: [],
    area: 'Sea Point',
    address: '126 Main Road, Sea Point',
    distance: '0.8 km',
    rating: 4.9,
    reviews: 192,
    tags: ['Strength floor', 'Boxing bags', 'Off-peak passes'],
    coord: { latitude: -33.9178, longitude: 18.3866 },
    next: 'Two-week pass · R599',
  },
};

export const clubList = [clubs.rlc, clubs.horizen];

export const city = 'Cape Town';

export const mapRegion = { latitude: -33.9275, longitude: 18.3865, latitudeDelta: 0.042, longitudeDelta: 0.042 };

/**
 * Test override: set to a date like '2026-12-20' and the whole app behaves as
 * if that is today. Leave null to follow the device's real local date.
 */
export const TEST_TODAY: string | null = null;

/** Today as a local date at midnight (TEST_TODAY when set). Read once at launch. */
function startOfToday() {
  if (TEST_TODAY) {
    const [y, m, d] = TEST_TODAY.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

const today = startOfToday();

/** Index into `week` for "today" (0 = Monday … 6 = Sunday). */
export const TODAY = (today.getDay() + 6) % 7;

/** Monday of the current week. */
const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - TODAY);

/**
 * Day of the month for weekday `day` (0 = Monday), `weeksAhead` weeks from
 * this one. Date arithmetic rolls over month and year ends (e.g. Thu 31 → Fri 1).
 */
export function dateOf(day: number, weeksAhead = 0) {
  return new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + weeksAhead * 7 + day).getDate();
}

const weekdays = [
  { key: 'mon', short: 'Mon', letter: 'M', name: 'Monday' },
  { key: 'tue', short: 'Tue', letter: 'T', name: 'Tuesday' },
  { key: 'wed', short: 'Wed', letter: 'W', name: 'Wednesday' },
  { key: 'thu', short: 'Thu', letter: 'T', name: 'Thursday' },
  { key: 'fri', short: 'Fri', letter: 'F', name: 'Friday' },
  { key: 'sat', short: 'Sat', letter: 'S', name: 'Saturday' },
  { key: 'sun', short: 'Sun', letter: 'S', name: 'Sunday' },
] as const;

/** The current calendar week, Monday to Sunday, with real dates. */
export const week = weekdays.map((d, i) => ({ ...d, date: dateOf(i) }));

export type Session = {
  id: string;
  club: ClubId;
  kind: SessionKind;
  day: number; // index into `week`
  title: string;
  time: string;
  place: string;
  note: string;
  going: number;
  cap?: number;
  evening?: boolean;
  /** Per-session price for anyone not on Track+. */
  dropIn?: number;
  /** Set on one-off special editions, e.g. a collab with a brand. */
  event?: ClubEvent;
};

/**
 * One-off club events on a real date, such as a collab run with a brand.
 * On its day an event replaces that club's usual session in Today, and it
 * gets its own glowing pin on the Explore map. It only shows in its own week.
 *
 * ✏️  To correct the details, edit the lines marked EDIT below.
 */
export type ClubEvent = {
  id: string;
  club: ClubId;
  kind: SessionKind;
  /** Local date, YYYY-MM-DD. */
  date: string;
  partner: string;
  title: string;
  /** What's included, for the club page's schedule. */
  note: string;
  time: string;
  /** 24-hour local times; the event reads as "happening now" from start to end. */
  start: string;
  end: string;
  place: string;
  area: string;
  /** Where the pin sits on the map: the meeting point. */
  coord: { latitude: number; longitude: number };
  /** Ticket price in rand for the main event. */
  price: number;
  /** An optional second part straight after, such as an afterparty, with its own ticket. */
  after?: { title: string; time: string; price: number };
  evening?: boolean;
};

export const events: ClubEvent[] = [
  {
    id: 'rlc-chimi',
    club: 'rlc',
    kind: 'run',
    date: '2026-12-19',
    partner: 'CHIMI',
    title: 'Late Breakfast Club',
    note: 'Run, coffee, breakfast',
    time: '8:00–9:30 AM',
    start: '08:00',
    end: '11:30', // through the afterparty
    place: 'CHIMI, 69 Shortmarket St',
    area: 'CBD',
    coord: { latitude: -33.9209, longitude: 18.4184 }, // EDIT: nudge if the pin isn't on CHIMI's door
    price: 250,
    after: { title: 'Afterparty', time: '9:30–11:30 AM', price: 50 },
  },
];

/** Index into `week` for a YYYY-MM-DD date, or null when it isn't this week. */
function dayOfDate(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  const diff = Math.round((new Date(y, m - 1, d).getTime() - monday.getTime()) / 86400000);
  return diff >= 0 && diff < 7 ? diff : null;
}

/** This week's events, as sessions on their weekday. */
const eventSessions: Session[] = events.flatMap((e) => {
  const day = dayOfDate(e.date);
  return day === null ? [] : [{ id: e.id, club: e.club, kind: e.kind, day, title: e.title, time: e.time, place: e.place, note: e.note, going: 0, evening: e.evening, event: e }];
});

/** True while today's event is on (start to end, local time). */
export function isLive(e: ClubEvent, now = new Date()) {
  const [y, m, d] = e.date.split('-').map(Number);
  const at = (hhmm: string) => {
    const [h, min] = hhmm.split(':').map(Number);
    return new Date(y, m - 1, d, h, min).getTime();
  };
  return now.getTime() >= at(e.start) && now.getTime() < at(e.end);
}

/** Events happening today, for the map's glowing pins. */
export const todaysEvents = eventSessions.filter((s) => s.day === TODAY).map((s) => s.event!);

/** "48/60 going", or nothing yet for a brand-new event. */
export function goingLabel(s: Session, booked: boolean) {
  const n = s.going + (booked ? 1 : 0);
  return n > 0 ? `${n}${s.cap ? `/${s.cap}` : ''} going` : '';
}

const regularSessions: Session[] = [
  { id: 'rlc-mon', club: 'rlc', kind: 'run', day: 0, title: 'Recovery jog', time: '6:00 AM', place: 'Sea Point Promenade', note: 'Easy pace', going: 64 },
  { id: 'hzn-mon', club: 'horizen', kind: 'lift', day: 0, title: 'Strength floor', time: '7:00 AM', place: 'Horizen Gym', note: 'Coached', going: 14, cap: 18 },
  { id: 'rlc-tue', club: 'rlc', kind: 'run', day: 1, title: 'Tempo intervals', time: '5:45 PM', place: 'Green Point Park', note: 'Intermediate', going: 88, evening: true },
  { id: 'hzn-tue', club: 'horizen', kind: 'lift', day: 1, title: 'Hybrid conditioning', time: '6:30 PM', place: 'Horizen Gym', note: 'All levels', going: 16, cap: 20, evening: true },
  { id: 'rlc-wed', club: 'rlc', kind: 'run', day: 2, title: 'Wednesday social run', time: '6:00 PM', place: 'Glen Country Club', note: 'All paces', going: 312, evening: true },
  { id: 'hzn-wed', club: 'horizen', kind: 'lift', day: 2, title: 'Open floor', time: '10:00 AM', place: 'Horizen Gym', note: 'Off-peak', going: 9 },
  { id: 'rlc-thu', club: 'rlc', kind: 'run', day: 3, title: 'Signal Hill repeats', time: '6:00 AM', place: 'Signal Hill Road', note: 'Hills', going: 41 },
  { id: 'hzn-thu', club: 'horizen', kind: 'lift', day: 3, title: 'Boxing & bags', time: '6:00 PM', place: 'Horizen Gym', note: 'All levels', going: 12, cap: 16, evening: true },
  { id: 'rlc-fri', club: 'rlc', kind: 'run', day: 4, title: 'Friday track', time: '5:30 PM', place: 'Green Point Athletics Track', note: 'Capped', going: 48, cap: 60, evening: true, dropIn: 60 },
  { id: 'rlc-sat', club: 'rlc', kind: 'run', day: 5, title: 'Saturday long run', time: '7:00 AM', place: 'Mouille Point Lighthouse', note: '10–21 km', going: 156 },
  { id: 'hzn-sat', club: 'horizen', kind: 'lift', day: 5, title: 'Weekend strength', time: '9:00 AM', place: 'Horizen Gym', note: 'Coached', going: 15, cap: 18 },
  { id: 'rlc-sun', club: 'rlc', kind: 'run', day: 6, title: 'Coffee run', time: '8:00 AM', place: 'Camps Bay Beachfront', note: 'Chatty pace', going: 97 },
];

/** The week's sessions. A club's special event replaces its usual session that day. */
export const sessions: Session[] = [
  ...regularSessions.filter((s) => !eventSessions.some((e) => e.club === s.club && e.day === s.day)),
  ...eventSessions,
];

export type Tier = {
  id: string;
  name: string;
  /** Monthly price in rand (0 = free). */
  monthly: number;
  /** Per-month price when billed annually. */
  annual: number;
  description: string;
  trackIncluded: boolean;
};

export const tiers: Tier[] = [
  { id: 'social', name: 'Social', monthly: 0, annual: 0, description: 'Wednesday social runs. Turn up, run, meet the crew.', trackIncluded: false },
  { id: 'member', name: 'Member', monthly: 250, annual: 210, description: 'Every social run, Friday track and member pricing on events.', trackIncluded: false },
  { id: 'track', name: 'Track+', monthly: 450, annual: 375, description: 'Everything in Member, plus priority on capped track sessions.', trackIncluded: true },
];

export type Pass = {
  id: string;
  label: string;
  /** Short label for CTAs, e.g. "two-week pass". */
  cta: string;
  price: number;
  detail: string;
  exclusive?: boolean;
};

export const horizenPasses: Pass[] = [
  { id: 'two-week', label: 'Two weeks', cta: 'two-week pass', price: 599, detail: 'Full access for 14 days', exclusive: true },
  { id: 'day', label: 'Day', cta: 'day pass', price: 120, detail: 'One visit' },
  { id: 'week', label: 'Week', cta: 'week pass', price: 380, detail: '7 days' },
  { id: 'month', label: 'Month', cta: 'month pass', price: 990, detail: '30 days' },
  { id: 'holiday', label: 'Holiday', cta: 'holiday pass', price: 750, detail: '21 days' },
];

export function formatRand(n: number) {
  if (n === 0) return 'Free';
  return `R${n.toLocaleString('en-ZA').replace(/ |,/g, ' ')}`;
}

/** "Free" or "R250/mo" for the chosen billing period. */
export function tierPrice(t: Tier, billing: Billing) {
  const n = billing === 'monthly' ? t.monthly : t.annual;
  return n === 0 ? 'Free' : `${formatRand(n)}/mo`;
}
