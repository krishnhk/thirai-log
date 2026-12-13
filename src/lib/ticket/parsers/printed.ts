import { parseAmount, parseTicketDate, parseTicketTime } from '../fields';
import type { ParsedTicket, TicketParser } from '../types';

/**
 * Reads the words shown on a booking-confirmed screen, as found by text recognition. Booking apps lay these out
 * in different orders, so every detail is found by what it looks like (a date, a time, "Booking ID: …", a line
 * with "Cinemas" in it) rather than by where it sits.
 */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MON = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const WD = '(sun|mon|tue|wed|thu|fri|sat)[a-z]*';
const DATE_RE = new RegExp(`(?:\\b${WD}\\.?,?\\s*)?\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MON}\\.?(?:,?\\s*(\\d{4}))?(?:,?\\s*${WD})?`, 'i');
// Text recognition often puts stray marks in front of a line, so the language is looked for anywhere in it.
const LANGUAGE_LINE = /\b(tamil|telugu|hindi|malayalam|kannada|english|bengali|marathi)\b/i;
const THEATRE_WORDS = /cinema|theatre|theater|multiplex|\bpvr\b|\binox\b|\bcinepolis\b|\bcarnival\b/i;
const NOT_THEATRE = /cancel|support|booking|offer|refund|policy/i;

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** Picks the year of a date that has none: the matching weekday if one is shown, else the most recent past occurrence. */
function guessYear(day: number, month: number, weekday: number | undefined, today: Date): number | undefined {
  const base = today.getFullYear();
  const candidates = [base, base - 1, base + 1].filter((y) => {
    const d = new Date(y, month, day);
    return d.getMonth() === month && d.getDate() === day && (weekday === undefined || d.getDay() === weekday);
  });
  if (!candidates.length) return undefined;
  const limit = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime();
  const past = candidates.filter((y) => new Date(y, month, day).getTime() <= limit);
  return past.length ? Math.max(...past) : Math.min(...candidates);
}

function findDate(text: string, today: Date): string | undefined {
  const m = text.match(DATE_RE);
  if (m) {
    const day = +m[2];
    const month = MONTHS.indexOf(m[3].slice(0, 3).toLowerCase());
    const wdName = (m[1] ?? m[5])?.slice(0, 3).toLowerCase();
    const weekday = wdName ? WEEKDAYS.indexOf(wdName) : undefined;
    const year = m[4] ? +m[4] : guessYear(day, month, weekday, today);
    if (year !== undefined) {
      const d = new Date(year, month, day);
      if (d.getMonth() === month && d.getDate() === day) return iso(year, month, day);
    }
  }
  const numeric = text.match(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{4}\b|\b\d{4}-\d{2}-\d{2}\b/);
  return numeric ? parseTicketDate(numeric[0]) : undefined;
}

/** "4:45 to 7:34 PM" starts at 4:45 PM; "11:30 to 2:10 PM" starts at 11:30 AM. */
function findTime(text: string): string | undefined {
  const range = text.match(/(\d{1,2}):(\d{2})\s*(?:to|-|–)\s*(\d{1,2}):(\d{2})\s*([ap])\.?m/i);
  if (range) {
    const end = parseTicketTime(`${range[3]}:${range[4]} ${range[5]}m`);
    const same = parseTicketTime(`${range[1]}:${range[2]} ${range[5]}m`);
    const flipped = parseTicketTime(`${range[1]}:${range[2]} ${range[5].toLowerCase() === 'p' ? 'a' : 'p'}m`);
    if (same && end && same <= end) return same;
    return flipped ?? same;
  }
  const single = text.match(/\d{1,2}:\d{2}\s*[ap]\.?m\.?/i);
  return single ? parseTicketTime(single[0]) : undefined;
}

function findBookingId(text: string): string | undefined {
  const id = text.match(/booking\s*id\s*[:#-]?\s*([A-Z0-9][A-Z0-9/-]{3,})/i);
  if (id) return id[1];
  const code = text.match(/booking\s*(?:code|ref\w*)\s*[:#-]?\s*([A-Z0-9][A-Z0-9/-]{3,})/i);
  return code?.[1];
}

/** Drops stray marks in front of a title and a trailing certificate: "€ © J Mr Sample (U)" becomes "Mr Sample". */
function cleanTitle(line: string): string | undefined {
  const words = line.replace(/\s*\((?:u|ua|a|s)[0-9+]*\)\s*$/i, '').trim().split(/\s+/);
  while (words.length > 1 && !/[A-Za-z]{2,}/.test(words[0])) words.shift();
  const title = words.join(' ').replace(/[^\w)!?'.]+$/, '').trim();
  return title || undefined;
}

/**
 * The amount after "Total". Text recognition often reads the rupee sign as a digit ("₹185.40" as "3185.40"), so a
 * figure with one extra leading digit is corrected when the rest of the bill adds up without it.
 */
function findAmount(text: string): number | undefined {
  const m = text.match(/total\s*(?:bill|amount|paid)?[^\d\n]{0,8}\n?[^\d\n]{0,4}(\d[\d,]*(?:\.\d{1,2})?)/i);
  if (!m) return undefined;
  const raw = m[1].replace(/,/g, '');
  const others = (text.match(/\d+\.\d{2}/g) ?? []).map(Number).filter((n) => n !== Number(raw));
  const stripped = Number(raw.slice(1));
  if (/^\d{4,}\.\d{2}$/.test(raw) && Number.isFinite(stripped)) {
    const sum = others.reduce((a, b) => a + b, 0);
    if (others.some((n) => Math.abs(n - stripped) < 0.005) || (others.length >= 2 && Math.abs(sum - stripped) < 0.015)) return stripped;
  }
  return parseAmount(raw);
}

/**
 * Marks recognised from nearby artwork can land in front of the name ("[45 oi ! GK Cinemas"). The name is taken to start
 * at the run of capitalised words that ends at the word "Cinemas" (or Theatre, Multiplex…), so "GK Cinemas" stays and the
 * marks go. Lines with no such word are left alone, apart from leading symbols.
 */
function trimToName(line: string): string {
  const words = line.split(/\s+/);
  const key = words.findIndex((w) => THEATRE_WORDS.test(w));
  if (key > 0) {
    let start = key;
    while (start > 0 && /^[A-Z][A-Za-z.&']*$/.test(words[start - 1])) start -= 1;
    return words.slice(start).join(' ');
  }
  while (words.length > 1 && !/[A-Za-z0-9]/.test(words[0])) words.shift();
  return words.join(' ');
}

export function parsePrinted(text: string, today: Date = new Date()): ParsedTicket | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // Film and language: the film name is the line just above "Tamil | 2D", or the line ending in a certificate like "(U)".
  let title: string | undefined;
  let language: string | undefined;
  let format: string | undefined;
  const langIndex = lines.findIndex((l) => LANGUAGE_LINE.test(l) && (/[|,]/.test(l) || /\b(2d|3d|imax|4dx)\b/i.test(l)));
  if (langIndex >= 0) {
    language = lines[langIndex].match(LANGUAGE_LINE)![1];
    language = language[0].toUpperCase() + language.slice(1).toLowerCase();
    format = lines[langIndex].match(/\b(2D|3D|IMAX|4DX|MX4D|ICE)\b/i)?.[1]?.toUpperCase();
  }
  const certified = lines.find((l) => /\s\((?:u|ua|a|s)[0-9+]*\)\s*$/i.test(l));
  const titleLine = certified ?? (langIndex > 0 ? lines[langIndex - 1] : undefined);
  if (titleLine) title = cleanTitle(titleLine);

  // Theatre: the line under "Address", or the first line that names a cinema.
  let theatre: string | undefined;
  const addressAt = lines.findIndex((l) => /^address\b/i.test(l));
  if (addressAt >= 0 && lines[addressAt + 1]) theatre = lines[addressAt + 1];
  else theatre = lines.find((l) => THEATRE_WORDS.test(l) && !NOT_THEATRE.test(l));
  theatre = theatre?.replace(/(?:[\s,]+[^\w\s,]{1,2})*[\s,]*$/, '');
  if (theatre) theatre = trimToName(theatre);
  theatre = theatre?.slice(0, 100) || undefined;

  // Screen and seats.
  const screen = lines.find((l) => /^(screen|audi)\s*[\w -]{0,20}$/i.test(l));
  const ticketLine = lines.find((l) => /\b\d+\s*tickets?\b/i.test(l));
  const tickets = ticketLine ? Number(ticketLine.match(/(\d+)\s*tickets?/i)![1]) : undefined;
  let seats = ticketLine?.match(/\d+\s*tickets?(?:\(s\))?\s*[,:]\s*(.+)$/i)?.[1];
  if (!seats) seats = lines.find((l) => /^[A-Z]{2,12}\s*-\s*[A-Z]{1,2}\d{1,3}(?:\s*,\s*[A-Z]{0,2}\d{1,3})*$/i.test(l));
  const seatCount = seats ? seats.split(/[,&]/).filter((s) => s.trim()).length : undefined;

  const ticket: ParsedTicket = {
    source: 'printed',
    title,
    theatre,
    screen,
    date: findDate(text, today),
    time: findTime(text),
    seats,
    tickets: tickets ?? seatCount,
    language,
    format,
    amount: findAmount(text),
    bookingId: findBookingId(text),
    raw: text,
  };

  const found = [ticket.title, ticket.theatre, ticket.date, ticket.bookingId].filter(Boolean).length;
  const hasWhat = Boolean(ticket.title || ticket.theatre);
  return found >= 2 && (hasWhat || ticket.bookingId) && (ticket.date || ticket.bookingId) ? ticket : null;
}

export const printedParser: TicketParser = {
  id: 'printed',
  detect: (text) => /booking|ticket/i.test(text) && text.split(/\r?\n/).length >= 4,
  parse: (text, today) => parsePrinted(text, today),
};
