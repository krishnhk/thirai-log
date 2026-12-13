import { describe, expect, test } from 'bun:test';
import { parseTicket } from '../index';
import { parseAmount, parseTicketDate, parseTicketTime } from '../fields';
import { matchFilms, matchTheatre } from '../match';
import { isComplete, mergeTickets } from '../merge';

// All sample tickets below are invented. Add real ones (with personal details removed) as they turn up.
describe('parseTicketDate', () => {
  test.each([
    ['2026-12-12', '2026-12-12'],
    ['20261212', '2026-12-12'],
    ['12/12/2026', '2026-12-12'],
    ['5-1-2026', '2026-01-05'],
    ['12 Dec 2026', '2026-12-12'],
    ['Sat, 12th December 2026', '2026-12-12'],
    ['Dec 12, 2026', '2026-12-12'],
    ['2026-12-12T19:30:00', '2026-12-12'],
  ])('%s', (input, expected) => expect(parseTicketDate(input)).toBe(expected));

  test('rejects impossible dates', () => {
    expect(parseTicketDate('31/02/2026')).toBeUndefined();
    expect(parseTicketDate('hello')).toBeUndefined();
    expect(parseTicketDate(undefined)).toBeUndefined();
  });
});

describe('parseTicketTime', () => {
  test.each([
    ['19:30', '19:30'],
    ['7:30 PM', '19:30'],
    ['12:05 AM', '00:05'],
    ['12:05 PM', '12:05'],
    ['1930', '19:30'],
    ['2026-12-12T19:30', '19:30'],
  ])('%s', (input, expected) => expect(parseTicketTime(input)).toBe(expected));

  test('rejects nonsense', () => {
    expect(parseTicketTime('25:00')).toBeUndefined();
    expect(parseTicketTime('soon')).toBeUndefined();
  });
});

describe('parseAmount', () => {
  test('reads common forms', () => {
    expect(parseAmount('480')).toBe(480);
    expect(parseAmount('Rs. 1,250.50')).toBe(1250.5);
    expect(parseAmount('₹480')).toBe(480);
    expect(parseAmount('free')).toBeUndefined();
  });
});

describe('parseTicket', () => {
  test('JSON payload', () => {
    const r = parseTicket(JSON.stringify({ movie: 'Midnight Monsoon', cinema: 'Sample Cinema', screen: 'Screen 3', showDate: '2026-12-12', showTime: '19:30', seats: 'F7,F8', bookingId: 'BK48213X', amount: 480, language: 'Tamil', format: '2D' }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.ticket).toMatchObject({ title: 'Midnight Monsoon', theatre: 'Sample Cinema', screen: 'Screen 3', date: '2026-12-12', time: '19:30', seats: 'F7,F8', bookingId: 'BK48213X', amount: 480, language: 'Tamil', format: '2D' });
    }
  });

  test('link with a query string', () => {
    const r = parseTicket('https://tickets.example.com/v?bookingId=ZX99&movie=Iron+Orchard&theatre=Sample+Cinema&date=12/12/2026&time=7:30+PM');
    expect(r.ok && r.ticket).toMatchObject({ bookingId: 'ZX99', title: 'Iron Orchard', theatre: 'Sample Cinema', date: '2026-12-12', time: '19:30' });
  });

  test('labelled lines', () => {
    const r = parseTicket('Booking ID: AB123\nMovie: Iron Orchard\nTheatre: Sample Cinema\nDate: 12 Dec 2026\nTime: 19:30\nTotal: Rs. 560');
    expect(r.ok && r.ticket).toMatchObject({ bookingId: 'AB123', title: 'Iron Orchard', date: '2026-12-12', amount: 560 });
  });

  test('pipe separated pairs', () => {
    const r = parseTicket('bid=77|film=Iron Orchard|cinema=Sample Cinema|date=2026-12-12');
    expect(r.ok && r.ticket).toMatchObject({ bookingId: '77', title: 'Iron Orchard' });
  });

  test('unrecognised text', () => {
    expect(parseTicket('hello world')).toEqual({ ok: false, reason: 'unrecognised', raw: 'hello world' });
    expect(parseTicket('SC|4821|S3|F7,F8|20261212|1930')).toMatchObject({ ok: false });
  });

  test('empty text', () => {
    expect(parseTicket('   ')).toMatchObject({ ok: false, reason: 'empty' });
  });

  test('keeps the raw text', () => {
    const text = 'Booking ID: AB123\nMovie: Iron Orchard\nDate: 12 Dec 2026';
    const r = parseTicket(text);
    expect(r.ok && r.ticket.raw).toBe(text);
  });
});

const film = (id: string, title: string) => ({ id, title }) as never;
describe('matching', () => {
  const films = [film('1', 'Iron Orchard'), film('2', 'Midnight Monsoon'), film('3', 'Midnight Monsoon: Origins')];
  test('exact beats partial', () => {
    expect(matchFilms('midnight monsoon', films).map((f) => f.id)).toEqual(['2']);
  });
  test('ignores spaces and punctuation', () => {
    const list = [film('9', 'Mr. Sample'), film('10', 'Iron Orchard')];
    expect(matchFilms('MrSample', list).map((f) => f.id)).toEqual(['9']);
    expect(matchFilms('iron  orchard', list).map((f) => f.id)).toEqual(['10']);
  });
  test('partial matches', () => {
    expect(matchFilms('Midnight', films).map((f) => f.id)).toEqual(['2', '3']);
    expect(matchFilms('Unknown', films)).toEqual([]);
    expect(matchFilms(undefined, films)).toEqual([]);
  });
  test('theatre match needs one answer', () => {
    const t = (id: string, name: string) => ({ id, name, district: 'X', createdAt: '' });
    expect(matchTheatre('Sample Cinema', [t('a', 'Sample Cinema'), t('b', 'Other')])?.id).toBe('a');
    expect(matchTheatre('Cinema', [t('a', 'Sample Cinema'), t('b', 'Other Cinema')])).toBeUndefined();
  });
});

// Wording modelled on real booking screens; names, ids and amounts are changed.
describe('printed tickets (text read from a screenshot)', () => {
  const today = new Date(2026, 11, 13);
  const dark = ['Scene', 'Tamil | 2D | UA16+', 'Date and time', '14 Nov, Sat from 4:45 to 7:34 PM (approx)', 'Seat details', 'SCREEN1', '1 ticket, ELITE-H20', 'Address', 'Kamala Cinemas 4K RGB Laser Dolby, Vadapalani,', 'Chennai', 'Booking code: ABCDWXYZ', 'Booking ID: 12345678/10000012345678', 'Order details', 'Total bill ₹185.40', 'Incl. taxes & fees'].join('\n');
  const light = ['Booking confirmed', 'Scene', 'Tamil | 2D | Action, Crime, Thriller', 'Booking Id: 12345678/10000012345678', 'Booking Code: ABCDWXYZ', 'Sat, 14 Nov 2026 | 4:45 PM', 'SCREEN1', '1 tickets', 'ELITE-H20', 'Kamala Cinemas 4K RGB Laser Dolby, Vadapalani, Chennai', 'Order details', 'Total bill ₹185.40'].join('\n');
  const popup = ['Mr Sample (U)', 'Tamil, 2D', 'Sat, 12 Dec | 11:20 PM', 'GK Cinemas RGB + Laser SRL 4D: Porur', 'Tap to hide details', '1 Ticket(s)', 'SCREEN 1 SRL 4D', 'SIGNATUR - E12', 'BOOKING ID: WW3DT5C', 'Cancellation unavailable : cut-off time of 4 hrs before showtime has passed', 'Total Amount', '₹ 185.40', 'Ticket(s) price (1)'].join('\n');

  test('dark layout: year guessed, start time from a range', () => {
    const r = parseTicket(dark, today);
    expect(r.ok && r.ticket).toMatchObject({ title: 'Scene', language: 'Tamil', format: '2D', date: '2026-11-14', time: '16:45', screen: 'SCREEN1', tickets: 1, bookingId: '12345678/10000012345678', amount: 185.4 });
    expect(r.ok && r.ticket.theatre).toContain('Kamala Cinemas');
  });
  test('light layout with the year shown', () => {
    const r = parseTicket(light, today);
    expect(r.ok && r.ticket).toMatchObject({ title: 'Scene', date: '2026-11-14', time: '16:45', tickets: 1, amount: 185.4 });
    expect(r.ok && r.ticket.theatre).toContain('Kamala Cinemas');
  });
  test('popup layout: certificate dropped, venue from the cinema line, amount on the next line', () => {
    const r = parseTicket(popup, today);
    expect(r.ok && r.ticket).toMatchObject({ title: 'Mr Sample', date: '2026-12-12', time: '23:20', bookingId: 'WW3DT5C', amount: 185.4, tickets: 1 });
    expect(r.ok && r.ticket.theatre).toContain('GK Cinemas');
  });
  test('more than one ticket', () => {
    const r = parseTicket(dark.replace('1 ticket, ELITE-H20', '2 tickets, ELITE-H20, H21'), today);
    expect(r.ok && r.ticket.tickets).toBe(2);
  });
  test('a date with no year and a weekday picks the year that fits', () => {
    const r = parseTicket(popup.replace('Sat, 12 Dec', 'Fri, 12 Dec'), today);
    expect(r.ok && r.ticket.date).toBe('2025-12-12');
  });

  // What text recognition actually returned for real screens (ids and amounts changed): stray marks, a missing "Address" label,
  // the rupee sign read as a digit.
  test('noisy dark-layout output', () => {
    const noisy = ['11:16 @ 2B % Sul O66%', '¢< Booking Confirmed o', 'Scene', 'Tamil | 2D | UA16+', 'mn', '14 Nov, Sat from 4:45 to 7:34 PM (approx)', 'SCREENT1', '1ticket, ELITE-H20', 'Kamala Cinemas 4K RGB Laser Dolby, Vadapalani, ©', 'Chennai', 'Booking code: ABCDWXYZ', 'Booking ID: 12345678/10000012345678', 'Order details', 'EB Total bill 185.40 >', 'Incl. taxes & fees'].join('\n');
    const r = parseTicket(noisy, today);
    expect(r.ok && r.ticket).toMatchObject({ title: 'Scene', date: '2026-11-14', time: '16:45', tickets: 1, amount: 185.4, bookingId: '12345678/10000012345678' });
    expect(r.ok && r.ticket.theatre).toBe('Kamala Cinemas 4K RGB Laser Dolby, Vadapalani');
  });
  test('noisy light-layout output', () => {
    const noisy = ['Booking confirmed', 'SCENE', 'J Scene', '2] Tamil | 2D | Action, Crime, Thriller', 'Booking Id: 12345678/10000012345678', 'Booking Code: ABCDWXYZ', 'Sat, 14 Nov 2026 | 4:45 PM', 'SCREEN1', '1tickets', 'ELITE-H20', 'Kamala Cinemas 4K RGB Laser Dolby, Vadapalani,', 'Chennai'].join('\n');
    const r = parseTicket(noisy, today);
    expect(r.ok && r.ticket).toMatchObject({ title: 'Scene', date: '2026-11-14', time: '16:45', tickets: 1, seats: 'ELITE-H20' });
  });
  test('noisy popup output: title behind stray marks, rupee sign read as a 3', () => {
    const noisy = ['€ © . “8 MrSample (U)', 'pose Eg Tamil, 2D -', 'Sat, 12 Dec | 11:20 PM', 'GK Cinemas RGB + Laser SRL 4D: Porur', 'Tap to hide details', '1 Ticket(s)', 'SCREEN 1 SRL 4D', 'SIGNATUR - E12', 'BOOKING ID: WW3DT5C', 'Total Amount 3185.40', 'Ticket(s) price (1) ¥ 150.00', 'Convenience fee ¥ 35.40'].join('\n');
    const r = parseTicket(noisy, today);
    expect(r.ok && r.ticket).toMatchObject({ title: 'MrSample', date: '2026-12-12', time: '23:20', tickets: 1, amount: 185.4, bookingId: 'WW3DT5C' });
  });
  test('marks in front of the theatre name are dropped', () => {
    const noisy = ['Mr Sample (U)', 'Tamil, 2D', 'Sat, 12 Dec | 11:20 PM', '[45 oi ! GK Cinemas RGB + Laser SRL 4D: Porur', '1 Ticket(s)', 'BOOKING ID: WW3DT5C'].join('\n');
    const r = parseTicket(noisy, today);
    expect(r.ok && r.ticket.theatre).toBe('GK Cinemas RGB + Laser SRL 4D: Porur');
  });
  test.each([
    ['[45 oi ! GK Cinemas RGB + Laser SRL 4D: Porur', 'GK Cinemas RGB + Laser SRL 4D: Porur'],
    ['© Kamala Cinemas 4K RGB Laser Dolby, Vadapalani, ©', 'Kamala Cinemas 4K RGB Laser Dolby, Vadapalani'],
    ['x7 | Sri Sample Cinemas, Chennai', 'Sri Sample Cinemas, Chennai'],
    ['Sample Theatre', 'Sample Theatre'],
  ])('theatre name cleaned: %s', (line, expected) => {
    const text = ['Mr Sample (U)', 'Tamil, 2D', 'Sat, 12 Dec | 11:20 PM', line, '1 Ticket(s)', 'BOOKING ID: WW3DT5C'].join('\n');
    const r = parseTicket(text, today);
    expect(r.ok && r.ticket.theatre).toBe(expected);
  });
});

describe('merging a QR code with the words on the picture', () => {
  const qr = { source: 'labelled', title: 'Scene', date: '2026-11-14', bookingId: 'QR1', raw: 'qr' };
  const words = { source: 'printed', title: 'Sceen', theatre: 'Sample Cinemas', date: '2026-11-15', time: '16:45', bookingId: 'W1', amount: 185.4, raw: 'words' };
  test('the QR code wins where it has a value, the words fill the rest', () => {
    expect(mergeTickets(qr, words)).toMatchObject({ title: 'Scene', date: '2026-11-14', bookingId: 'QR1', theatre: 'Sample Cinemas', time: '16:45', amount: 185.4, raw: 'qr' });
  });
  test('either side alone is used as it is', () => {
    expect(mergeTickets(undefined, words)).toBe(words);
    expect(mergeTickets(qr, undefined)).toBe(qr);
  });
  test('complete needs film, date and theatre', () => {
    expect(isComplete(qr)).toBe(false);
    expect(isComplete(mergeTickets(qr, words))).toBe(true);
  });
});
