import type { TicketParser } from '../types';
import { labelledParser } from './labelled';
import { printedParser } from './printed';

/** Tried in order; the first parser that detects and reads the text wins. The labelled parser is strict, so words from a screenshot (which also contain "Booking ID: …") fall through to the printed one. */
export const TICKET_PARSERS: TicketParser[] = [labelledParser, printedParser];
