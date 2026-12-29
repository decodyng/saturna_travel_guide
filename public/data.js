// Every fact the planner and the chat rely on. Edit this file when BC Ferries
// publishes June 2027 sailings, or when the couple confirms wedding times.
// Shared by the browser (public/app.js) and the server (server.js).

export const TRIP = {
  weddingDate: '2027-06-19', // a Saturday
  // Day 0 is Thursday June 17. All times are minutes from its midnight.
  firstDate: 17,
  days: [
    { key: 'thu', short: 'Thu 17', long: 'Thursday June 17' },
    { key: 'fri', short: 'Fri 18', long: 'Friday June 18' },
    { key: 'sat', short: 'Sat 19', long: 'Saturday June 19' },
    { key: 'sun', short: 'Sun 20', long: 'Sunday June 20' },
    { key: 'mon', short: 'Mon 21', long: 'Monday June 21' },
  ],
  weddingDay: 2,
  // NOT CONFIRMED. The couple's site gives no ceremony time, so this is a guess.
  ceremonyDefault: '15:00',
  ceremonyConfirmed: false,
  // From the couple's site, which gives no exact hours. The cut-offs are guesses.
  dinner: { day: 1, by: '18:00' }, // Friday evening cook-together
  brunch: { day: 3, from: '10:30', until: '13:00' }, // Sunday morning, "likely"
};

// [depart, arrive, how]. `how` is what happens on the way.
const s = (depart, arrive, how = 'non-stop') => ({ depart, arrive, how });

export const TIMETABLES = {
  summer2025: {
    label: 'Summer 2025',
    inText: 'summer 2025',
    detail: 'BC Ferries Southern Gulf Islands summer timetable, June 19 to September 1, 2025',
    url: 'https://www.bcferries.com/web_image/images/h19/hf1/9041650450462.pdf',
    swbToPst: {
      thu: [s('05:00', '06:08'), s('09:10', '10:20'), s('15:30', '16:40'), s('19:50', '21:30', 'stops at Mayne')],
      fri: [s('05:00', '06:08'), s('09:10', '10:20'), s('15:30', '16:40'), s('19:50', '21:30', 'stops at Mayne')],
      sat: [s('06:50', '07:58'), s('10:30', '13:03', 'stops at Mayne and Galiano'), s('14:50', '17:03', 'stops at Galiano'), s('18:45', '19:53')],
    },
    tsaToPst: {
      thu: [s('19:05', '21:30', 'stops at Galiano, change boats at Mayne')],
      fri: [s('19:05', '21:30', 'stops at Galiano, change boats at Mayne')],
      sat: [s('10:50', '13:03', 'change boats at Galiano')],
    },
    pstToSwb: {
      sat: [s('08:05', '09:45', 'stops at Mayne'), s('13:10', '14:18'), s('17:15', '18:25'), s('20:00', '22:15', 'stops at Galiano')],
      sun: [s('07:15', '08:55', 'stops at Mayne'), s('11:50', '13:34', 'stops at Pender'), s('15:40', '17:55', 'stops at Galiano'), s('19:30', '21:58', 'stops at Mayne and Galiano')],
      mon: [s('06:15', '08:00', 'change boats at Mayne'), s('10:30', '13:07', 'change boats at Mayne, stops at Pender'), s('16:40', '18:20', 'change boats at Mayne'), s('22:15', '23:24')],
    },
    pstToTsa: {
      sat: [s('08:05', '10:11', 'change boats at Mayne'), s('20:00', '22:20', 'change boats at Galiano')],
      sun: [s('07:15', '09:55', 'change boats at Mayne, stops at Galiano'), s('15:40', '18:35', 'change boats at Galiano'), s('19:30', '21:55', 'change boats at Mayne')],
      mon: [s('06:15', '09:25', 'change boats at Mayne, stops at Galiano'), s('16:40', '19:13', 'change boats at Mayne')],
    },
  },
  current2027: {
    label: 'Current (to May 6, 2027)',
    inText: 'current',
    detail: 'BC Ferries seasonal timetable in effect until May 6, 2027, read December 29, 2026',
    url: 'https://www.bcferries.com/routes-fares/schedules/seasonal/SWB-PST',
    swbToPst: {
      thu: [s('05:00', '06:10'), s('09:10', '10:20'), s('15:15', '16:25'), s('20:00', '21:57', 'stops at Pender and Mayne')],
      fri: [s('05:00', '06:10'), s('09:10', '10:20'), s('15:10', '16:20'), s('19:30', '21:45', 'stops at Galiano')],
      sat: [s('08:15', '09:45', 'stops at Pender'), s('14:30', '16:35', 'stops at Pender and Mayne'), s('19:25', '20:55', 'stops at Pender')],
    },
    tsaToPst: {
      thu: [s('19:30', '21:57', 'stops at Galiano, change boats at Mayne')],
      fri: [s('19:30', '21:45', 'change boats at Galiano')],
      sat: [s('08:55', '11:50', 'stops at Galiano and Pender, change boats at Mayne')],
    },
    pstToSwb: {
      sat: [s('11:55', '13:00'), s('16:45', '18:17', 'stops at Pender'), s('21:05', '22:15')],
      sun: [s('09:40', '13:17', 'change boats at Mayne, stops at Pender'), s('17:30', '19:10', 'stops at Mayne'), s('21:00', '22:05')],
      mon: [s('06:15', '07:55', 'change boats at Mayne'), s('10:25', '12:30', 'change boats at Mayne, stops at Pender'), s('16:35', '18:43', 'change boats at Mayne'), s('22:05', '23:15')],
    },
    pstToTsa: {
      sat: [s('09:55', '12:12', 'change boats at Mayne')],
      sun: [s('17:30', '20:40', 'change boats at Mayne, stops at Galiano')],
      mon: [s('06:15', '09:15', 'change boats at Mayne, stops at Galiano'), s('16:35', '18:50', 'change boats at Mayne, stops at Galiano')],
    },
  },
};

// Tsawwassen <-> Swartz Bay. These odd-hour sailings ran in both directions on
// the days checked; BC Ferries adds more in summer. Crossing is 1h35.
export const MAIN_CROSSING = {
  departures: ['07:00', '09:00', '11:00', '13:00', '15:00', '17:00', '19:00', '21:00'],
  minutes: 95,
};

// Planning allowances, in minutes. Judgement calls, not published figures.
export const ALLOW = {
  exitAirport: { YVR: 75, YYJ: 45 }, // landing to kerb, with customs and bags
  rentalPickup: 30,
  yvrToTsa: { foot: 50, car: 45 },
  yyjToSwb: { foot: 20, car: 15 },
  checkin: { foot: 30, car: 60 },
  connection: 30, // changing ferries at Swartz Bay
  swbToHotel: 15,
  yyjToHotel: 15,
  tsaToHotel: 20,
  yvrToHotel: 35,
  saturnaRide: 20,
  beforeFlight: 120,
  arriveBeforeCeremony: 60,
};

// Canadian dollars, BC Ferries fares effective December 9, 2026.
// `fuel` is the 5% surcharge printed for the Tsawwassen routes.
export const FARES = {
  url: 'https://www.bcferries.com/web_image/he4/h91/9122376548382.pdf',
  fuel: 1.05,
  tsaSwb: { adult: 21.0, car: 89.0 }, // one way, at-terminal
  swbPstReturn: { adult: 13.55, car: 42.85 }, // return fare, paid at Swartz Bay
  tsaPstDirect: { adult: 20.0, car: 75.0 },
  tsaPstThru: { adult: 21.0, car: 89.0 },
  pstTsa: { adult: 10.3, car: 40.7 }, // direct, or thru fare via Swartz Bay
};

// Rough Canadian-dollar allowances, except the lodge (published 2026 rate).
export const COSTS = {
  saturnaRoom: 199, saturnaCleaning: 25,
  midpointRoom: 220,
  yvrTsaTaxi: 80, yyjSwbTaxi: 35,
};

export const AIRPORTS = {
  YVR: { name: 'Vancouver', code: 'YVR' },
  YYJ: { name: 'Victoria', code: 'YYJ' },
};

// Benchmarks found by search on December 29, 2026. US dollars, round trip.
export const FARE_BENCHMARKS = {
  SFO: {
    YVR: { low: 349, high: 648, note: 'seasonal range, FareCompare', url: 'https://www.farecompare.com/flights/San_Francisco-SFO/Vancouver-YVR/market.html' },
    YYJ: { low: 435, high: 700, note: 'typical one-week trip, Google Flights', url: 'https://www.google.com/travel/flights/flights-from-san-francisco-to-victoria.html?gl=US&hl=en-US' },
  },
  NYC: {
    YVR: { low: 503, high: 754, note: '12-month range, Kayak', url: 'https://www.kayak.com/flight-routes/New-York-NYC/Vancouver-Intl-YVR' },
  },
};

export const NOTES = [
  'BC Ferries has not published June 2027 Southern Gulf Islands sailings. The current timetable ends May 6, 2027.',
  'Summer sailings began June 26 in 2024, June 19 in 2025 and June 25 in 2026, so the wedding weekend may still be on the May and June timetable. Check both choices under “Ferry times from” before settling on a Saturday boat.',
  'Connections at Swartz Bay are not guaranteed. If a sailing is full you wait for the next one.',
  'The Swartz Bay to Saturna route takes no bookings; it is first come, first served. Tsawwassen sailings can be booked, and BC Ferries strongly recommends it.',
  'Drivers: Saturna-bound vehicles at the Swartz Bay booth 15 minutes ahead get priority on the weekday mid-afternoon sailing.',
  'Saturna Lodge has seven rooms, CA$179 to CA$199 in its 2026 high season plus a CA$25 cleaning fee, with a free ferry shuttle for overnight guests. Rooms will be scarce on a wedding weekend.',
  'Saturna is hilly with no regular transit. A donation-based Saturna Shuttle has been bookable about 48 hours ahead; confirm it is running.',
  'The last Saturday ferry from Saturna to Swartz Bay left at 8:00 pm in summer 2025 and leaves at 9:05 pm now. Expect to slip out of the party early if you are not staying the night.',
  'Do not count on getting back to Vancouver on Saturday night. Summer 2025 had an 8:00 pm boat, changing at Galiano, but the current timetable has nothing after late afternoon and the couple warn there may be none.',
  'The couple suggest an early Saturday ferry that lands around 10 am. The current timetable has one (8:15 am, arriving 9:45 am). Summer 2025 did not: its Saturday boats arrived at 7:58 am and 1:03 pm.',
  'Friday evening is a cook-together dinner on the island, and Sunday morning is likely to have a casual brunch. Neither has a published time.',
  'Swartz Bay itself has no hotels to speak of; the nearest town is Sidney, about 10 minutes away.',
  'By transit, YVR to Tsawwassen is the Canada Line to Bridgeport and then bus 620, roughly 90 minutes. The planner assumes a taxi or rideshare.',
];
