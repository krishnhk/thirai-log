import { expect, test } from 'bun:test';
import { parseTicket } from '../index';

// Sparse text recognition of an M-Ticket screen: the title and language sit on their own lines.
test('reads the title from sparse recognition output', () => {
  const text = ['5:03', 'SHARE YOUR TICKET', 'Scene', 'Tamil, 2D', 'Sun, 04 Oct | 10:00 AM', 'Kamala Cinemas: Sample Town', 'Tap for support, details & more actions', '4 Ticket(s)', 'SCREEN 2', 'DIAMOND - E11, E12, E13, E14', 'BOOKING ID: AB1CDEF', 'Total Amount', '883.04'].join('\n');
  const r = parseTicket(text, new Date(2026, 11, 13));
  expect(r.ok && r.ticket.title).toBe('Scene');
  expect(r.ok && r.ticket.theatre).toBe('Kamala Cinemas: Sample Town');
  expect(r.ok && r.ticket.tickets).toBe(4);
});
