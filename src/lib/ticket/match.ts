import type { Movie } from '../../api/movies';
import type { Theatre } from '../theatres';

/** Lower case with only letters and digits, so "Mr. Bharaath", "MrBharaath" and "mr bharaath" all compare equal. */
const norm = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');

/** Films in the app's own database that fit a ticket's title: exact matches first, then partial ones. */
export function matchFilms(title: string | undefined, films: Movie[]): Movie[] {
  const key = norm(title ?? '');
  if (!key) return [];
  const exact = films.filter((f) => norm(f.title) === key);
  if (exact.length) return exact;
  return films.filter((f) => {
    const t = norm(f.title);
    return t.length >= 3 && (t.includes(key) || key.includes(t));
  });
}

/** The saved theatre a ticket's venue name points to, when exactly one fits. */
export function matchTheatre(name: string | undefined, theatres: Theatre[]): Theatre | undefined {
  const key = norm(name ?? '');
  if (!key) return undefined;
  const exact = theatres.filter((t) => norm(t.name) === key);
  if (exact.length === 1) return exact[0];
  const partial = theatres.filter((t) => {
    const n = norm(t.name);
    return n.length >= 3 && (n.includes(key) || key.includes(n));
  });
  return partial.length === 1 ? partial[0] : undefined;
}
