import { parseAmount, parseTicketDate, parseTicketTime, readFields } from '../fields';
import type { ParsedTicket, TicketParser } from '../types';

/**
 * Reads tickets whose QR holds labelled details: JSON, a link with a query string, or "Name: value" lines.
 * Labels are matched loosely (case, spaces and underscores are ignored) against the names below.
 * When a ticket source uses a different layout, add a parser beside this one rather than changing it.
 */
const ALIASES = {
  title: ['movie', 'moviename', 'movietitle', 'film', 'filmname', 'title', 'eventname', 'show'],
  theatre: ['theatre', 'theater', 'theatrename', 'cinema', 'cinemaname', 'venue', 'venuename', 'multiplex'],
  screen: ['screen', 'screenname', 'screenno', 'audi', 'audiname', 'auditorium'],
  date: ['date', 'showdate', 'moviedate', 'eventdate', 'showdt'],
  time: ['time', 'showtime', 'showtm', 'starttime', 'movietime'],
  dateTime: ['datetime', 'showdatetime', 'showstart', 'startdatetime'],
  seats: ['seats', 'seat', 'seatno', 'seatnumbers', 'seatinfo'],
  language: ['language', 'lang', 'movielanguage'],
  format: ['format', 'screenformat', 'experience', 'moviformat', 'dimension'],
  amount: ['amount', 'totalamount', 'amountpaid', 'grandtotal', 'total', 'price', 'ticketprice', 'netamount'],
  bookingId: ['bookingid', 'bookingno', 'bookingnumber', 'bookingref', 'bookingreference', 'bid', 'transid', 'transactionid', 'orderid', 'ticketid', 'confirmationcode', 'confirmationid', 'pnr'],
} as const;

function pick(fields: Record<string, string>, names: readonly string[]): string | undefined {
  for (const name of names) if (fields[name]) return fields[name];
  return undefined;
}

export const labelledParser: TicketParser = {
  id: 'labelled',
  detect(text) {
    return Object.keys(readFields(text)).length >= 2;
  },
  parse(text) {
    const fields = readFields(text);
    const dateTime = pick(fields, ALIASES.dateTime);
    const ticket: ParsedTicket = {
      source: 'labelled',
      title: pick(fields, ALIASES.title),
      theatre: pick(fields, ALIASES.theatre),
      screen: pick(fields, ALIASES.screen),
      date: parseTicketDate(pick(fields, ALIASES.date)) ?? parseTicketDate(dateTime),
      time: parseTicketTime(pick(fields, ALIASES.time)) ?? parseTicketTime(dateTime),
      seats: pick(fields, ALIASES.seats),
      language: pick(fields, ALIASES.language),
      format: pick(fields, ALIASES.format),
      amount: parseAmount(pick(fields, ALIASES.amount)),
      bookingId: pick(fields, ALIASES.bookingId),
      raw: text,
    };
    // Needs the film or theatre plus at least one other detail, so a lone "Booking ID: …" line is left to other parsers.
    const known = [ticket.bookingId, ticket.title, ticket.theatre, ticket.date, ticket.amount].filter((v) => v !== undefined).length;
    const meaningful = (ticket.title || ticket.theatre) && known >= 2;
    return meaningful ? ticket : null;
  },
};
