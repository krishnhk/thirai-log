import { Camera } from 'expo-camera';
import { isComplete, mergeTickets } from './merge';
import { OcrUnavailableError, recognizeText } from './ocr';
import { parseTicket } from './index';
import type { ParsedTicket } from './types';

export type ReadResult =
  | { ok: true; ticket: ParsedTicket; usedQr: boolean }
  | { ok: false; reason: 'unavailable' | 'unrecognised' | 'error'; readText?: string; qrText?: string };

/** The text of the first QR code in the picture, if there is one. Never throws: a picture with no QR code is normal. */
async function readQr(uri: string): Promise<string | undefined> {
  try {
    const hits = await Camera.scanFromURLAsync(uri, ['qr']);
    return hits.find((hit) => hit.data?.trim())?.data;
  } catch {
    return undefined;
  }
}

/**
 * Reads a ticket picture. A QR code in the picture comes first: if it holds the ticket details they are used, and the
 * words on the picture are read only to fill in what it left out. With no usable QR code the words are read alone.
 */
export async function readTicketPicture(uri: string): Promise<ReadResult> {
  const qrText = await readQr(uri);
  const qrResult = qrText ? parseTicket(qrText) : undefined;
  const qr = qrResult?.ok ? qrResult.ticket : undefined;
  if (isComplete(qr)) return { ok: true, ticket: qr as ParsedTicket, usedQr: true };

  let wordsText: string | undefined;
  let unavailable = false;
  try {
    wordsText = await recognizeText(uri);
  } catch (error) {
    if (!(error instanceof OcrUnavailableError)) {
      if (qr) return { ok: true, ticket: qr, usedQr: true };
      return { ok: false, reason: 'error' };
    }
    unavailable = true;
  }
  const wordsResult = wordsText ? parseTicket(wordsText) : undefined;
  let words = wordsResult?.ok ? wordsResult.ticket : undefined;

  // Normal reading can skip the bold title beside a poster; a second, sparse pass finds it (browser only).
  if (wordsText && !unavailable && !qr?.title && !words?.title) {
    try {
      const extra = parseTicket(await recognizeText(uri, true));
      if (extra.ok && extra.ticket.title) {
        words = { ...(words ?? extra.ticket), title: extra.ticket.title, language: words?.language ?? extra.ticket.language, format: words?.format ?? extra.ticket.format };
      }
    } catch {
      // The first reading stands.
    }
  }

  let ticket = mergeTickets(qr, words);
  // A QR code that is only an id ("12916600/10000088998949") still identifies the booking when the words did not.
  if (!ticket?.bookingId && qrText && /^[A-Za-z0-9/-]{5,40}$/.test(qrText.trim()) && ticket) {
    ticket = { ...ticket, bookingId: qrText.trim() };
  }
  if (ticket) return { ok: true, ticket, usedQr: Boolean(qr) };
  if (unavailable) return { ok: false, reason: 'unavailable' };
  return { ok: false, reason: 'unrecognised', readText: wordsText?.trim() || undefined, qrText: qrText?.trim() || undefined };
}
