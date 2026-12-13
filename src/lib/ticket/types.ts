/** What was read from one ticket. Every detail is optional: tickets differ in what they carry. */
export interface ParsedTicket {
  /** Which parser understood the ticket. */
  source: string;
  title?: string;
  theatre?: string;
  screen?: string;
  /** Show date as YYYY-MM-DD. */
  date?: string;
  /** Show time, 24 hour, HH:MM. */
  time?: string;
  seats?: string;
  /** How many tickets were bought. More than one means the viewing was with company. */
  tickets?: number;
  language?: string;
  format?: string;
  /** Total paid, in rupees. */
  amount?: number;
  bookingId?: string;
  /** The text exactly as it was in the QR code. */
  raw: string;
}

/** One parser per ticket source. Add a file in `parsers/` and list it in `parsers/index.ts`. */
export interface TicketParser {
  id: string;
  /** Cheap check: does this text look like it came from this source? */
  detect(text: string): boolean;
  /** Reads the details, or null when the text turns out not to be a ticket after all. */
  parse(text: string, today?: Date): ParsedTicket | null;
}

export type TicketParseResult =
  | { ok: true; ticket: ParsedTicket }
  | { ok: false; reason: 'empty' | 'unrecognised'; raw: string };
