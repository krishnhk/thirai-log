import type { ParsedTicket } from './types';

/**
 * Combines what a QR code said with what the words on the screenshot said. The QR code wins wherever it has a value;
 * the words fill in what the QR code left out.
 */
export function mergeTickets(qr: ParsedTicket | undefined, words: ParsedTicket | undefined): ParsedTicket | undefined {
  if (!qr) return words;
  if (!words) return qr;
  const merged: ParsedTicket = { ...words, source: `${qr.source}+${words.source}`, raw: qr.raw };
  for (const [key, value] of Object.entries(qr)) {
    if (value !== undefined && key !== 'source' && key !== 'raw') (merged as unknown as Record<string, unknown>)[key] = value;
  }
  return merged;
}

/** True when a ticket has enough for the form, so reading the words as well is not needed. */
export function isComplete(ticket: ParsedTicket | undefined): boolean {
  return Boolean(ticket && ticket.title && ticket.date && ticket.theatre);
}
