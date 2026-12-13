import { TICKET_PARSERS } from './parsers';
import type { TicketParseResult } from './types';

export type { ParsedTicket, TicketParseResult, TicketParser } from './types';
export { matchFilms, matchTheatre } from './match';

/** Reads ticket text (from a QR code or from the words on a screenshot) with the first parser that recognises it. */
export function parseTicket(text: string, today: Date = new Date()): TicketParseResult {
  const raw = (text ?? '').trim();
  if (!raw) return { ok: false, reason: 'empty', raw };
  for (const parser of TICKET_PARSERS) {
    if (!parser.detect(raw)) continue;
    const ticket = parser.parse(raw, today);
    if (ticket) return { ok: true, ticket };
  }
  return { ok: false, reason: 'unrecognised', raw };
}
