/** Shared helpers for reading dates, times, amounts and labelled fields out of ticket text. */

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const pad = (n: number) => String(n).padStart(2, '0');

function validDate(y: number, m: number, d: number): string | undefined {
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return undefined;
  const check = new Date(y, m - 1, d);
  if (check.getFullYear() !== y || check.getMonth() !== m - 1 || check.getDate() !== d) return undefined;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Reads a date in the formats tickets use and returns YYYY-MM-DD, or undefined. */
export function parseTicketDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const text = value.trim();

  let m = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]|$)/); // 2026-12-12, 2026-12-12T19:30
  if (m) return validDate(+m[1], +m[2], +m[3]);

  m = text.match(/^(\d{4})(\d{2})(\d{2})(?:\D|$)/); // 20261212
  if (m) return validDate(+m[1], +m[2], +m[3]);

  m = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:\D|$)/); // 12/12/2026 (day first, as in India)
  if (m) return validDate(+m[3], +m[2], +m[1]);

  m = text.match(/(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})[a-z]*[\s,-]+(\d{4})/i); // 12 Dec 2026
  if (m) {
    const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    if (month >= 0) return validDate(+m[3], month + 1, +m[1]);
  }

  m = text.match(/([a-z]{3,9})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i); // Dec 12, 2026
  if (m) {
    const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    if (month >= 0) return validDate(+m[3], month + 1, +m[2]);
  }
  return undefined;
}

/** Reads a time ("19:30", "1930", "7:30 PM", "2026-12-12T19:30") and returns 24 hour HH:MM, or undefined. */
export function parseTicketTime(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const text = value.trim();

  let m = text.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])\.?m\.?/i);
  if (m) {
    let h = +m[1];
    const min = +m[2];
    if (h < 1 || h > 12 || min > 59) return undefined;
    const pm = m[3].toLowerCase() === 'p';
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
    return `${pad(h)}:${pad(min)}`;
  }

  m = text.match(/(?:^|[T\s])(\d{1,2}):(\d{2})(?::\d{2})?(?:\D|$)/);
  if (m && +m[1] <= 23 && +m[2] <= 59) return `${pad(+m[1])}:${m[2]}`;

  m = text.match(/^(\d{2})(\d{2})$/); // 1930
  if (m && +m[1] <= 23 && +m[2] <= 59) return `${m[1]}:${m[2]}`;
  return undefined;
}

/** Reads an amount such as "480", "Rs. 1,250.00" or "₹480". Returns undefined when there is no number. */
export function parseAmount(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const m = value.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
  if (!m) return undefined;
  const n = Number(m[0]);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

/** Lower-cases a field name and drops everything but letters and digits, so "Booking ID" and "booking_id" match. */
export function fieldKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Turns a ticket's text into a flat map of field name to value: JSON, a link's query, or "name: value" pairs. */
export function readFields(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (k: string, v: unknown) => {
    if (v === null || v === undefined || typeof v === 'object') return;
    const key = fieldKey(k);
    const val = String(v).trim();
    if (key && val && !(key in out)) out[key] = val;
  };
  const trimmed = text.trim();

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const walk = (node: unknown) => {
        if (Array.isArray(node)) node.forEach(walk);
        else if (node && typeof node === 'object') {
          for (const [k, v] of Object.entries(node)) {
            if (v && typeof v === 'object') walk(v);
            else put(k, v);
          }
        }
      };
      walk(JSON.parse(trimmed));
      if (Object.keys(out).length) return out;
    } catch {
      // Not JSON after all: fall through to the other readers.
    }
  }

  const query = trimmed.match(/^[a-z][a-z0-9+.-]*:\/\/[^?#]*\?([^#]*)/i);
  if (query) {
    for (const part of query[1].split('&')) {
      const [k, ...rest] = part.split('=');
      try {
        put(decodeURIComponent(k), decodeURIComponent(rest.join('=').replace(/\+/g, ' ')));
      } catch {
        put(k, rest.join('='));
      }
    }
    if (Object.keys(out).length) return out;
  }

  // "Name: value" or "name=value", one per line or separated by | ; & or commas.
  for (const chunk of trimmed.split(/[\r\n|;&]+|,(?=\s*[A-Za-z ]{2,20}\s*[:=])/)) {
    const m = chunk.match(/^\s*([A-Za-z][A-Za-z _.-]{1,30}?)\s*[:=]\s*(.+?)\s*$/);
    if (m) put(m[1], m[2]);
  }
  return out;
}
