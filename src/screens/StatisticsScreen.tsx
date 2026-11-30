import React, { useMemo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SPACE, NUMBER_FONT, SERIF, TYPE, useTheme } from '../theme';
import { useLibrary } from '../hooks/useLibrary';
import type { ViewingEntry } from '../lib/library';
import { toDate } from '../lib/format';
import { companionStats } from '../lib/stats';
import { AppHeader } from '../components/AppHeader';
import { EmptyState } from '../components/EmptyState';

/**
 * A half circle cut into the left or right edge of the ticket. It is the page colour with a thin outline on its
 * curved side, and it covers the card's own border across its mouth, so the notch reads as a clean bite out of the card.
 */
function SideNotch({ side, r, bg, line }: { side: 'left' | 'right'; r: number; bg: string; line: string }) {
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, height: 2 * r, width: r + 1, overflow: 'hidden', [side]: -1 }}
    >
      <View
        style={{
          position: 'absolute',
          top: 0,
          width: 2 * r,
          height: 2 * r,
          borderRadius: r,
          backgroundColor: bg,
          borderWidth: 1,
          borderColor: line,
          [side]: -r + 0.5,
        }}
      />
    </View>
  );
}

/** The same bite, cut into the top or bottom edge of a stub, centred on the tear line. */
function EndNotch({ side, r, left, bg, line }: { side: 'top' | 'bottom'; r: number; left: number; bg: string; line: string }) {
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left, width: 2 * r, height: r + 1, overflow: 'hidden', [side]: -1 }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          width: 2 * r,
          height: 2 * r,
          borderRadius: r,
          backgroundColor: bg,
          borderWidth: 1,
          borderColor: line,
          [side]: -r + 0.5,
        }}
      />
    </View>
  );
}

/** A figure on the lower half of the ticket: a value over a short label, with no box of its own. */
function TicketFigure({ label, value, small }: { label: string; value: string | number; small?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.figure} accessibilityLabel={`${label}: ${value}`} accessible>
      <Text style={[styles.statValue, small && styles.statValueSmall, { color: colors.text }]} numberOfLines={1}>
        {value}
      </Text>
      <Text style={[styles.statLabel, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

/** One figure on a year stub: a small label over the value. */
function StubFigure({
  label,
  value,
  small,
  wide,
}: {
  label: string;
  value: string | number;
  small?: boolean;
  wide?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={wide ? styles.stubFigureWide : styles.stubFigure}>
      <Text style={[styles.stubLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.stubValue, small && styles.stubValueSmall, { color: colors.text }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

export default function StatisticsScreen() {
  const { colors } = useTheme();
  const { library, loading } = useLibrary();

  const stats = useMemo(() => {
    const entries = library.entries;
    const uniqueMap = new Map<string, ViewingEntry>();
    entries.forEach((entry) => {
      if (!uniqueMap.has(entry.movieId)) uniqueMap.set(entry.movieId, entry);
    });

    const filmsByYear: Record<number, Set<string>> = {};
    const visitsByYear: Record<number, number> = {};
    const spentByYear: Record<number, number> = {};
    let spentTotal = 0;
    entries.forEach((entry) => {
      const date = toDate(entry.watchedAt);
      visitsByYear[date.getFullYear()] = (visitsByYear[date.getFullYear()] ?? 0) + 1;
      if (typeof entry.price === 'number') {
        spentByYear[date.getFullYear()] = (spentByYear[date.getFullYear()] ?? 0) + entry.price;
        spentTotal += entry.price;
      }
      (filmsByYear[date.getFullYear()] ??= new Set<string>()).add(entry.movieId || entry.title.toLowerCase());
    });

    return {
      films: uniqueMap.size,
      visits: entries.length,
      yearOverYear: Object.entries(filmsByYear)
        .map(([label, films]) => ({ label, value: films.size }))
        .sort((a, b) => Number(a.label) - Number(b.label)),
      spentTotal,
      spentOverYear: Object.entries(spentByYear)
        .map(([label, value]) => ({ label, value: Math.round(value * 100) / 100 }))
        .sort((a, b) => Number(a.label) - Number(b.label)),
      visitsOverYear: Object.entries(visitsByYear)
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => Number(a.label) - Number(b.label)),
    };
  }, [library]);

  const hasSpend = stats.spentOverYear.length > 0;

  // One row per year, newest first: films, theatre visits and (when entered) the amount spent.
  const yearRows = useMemo(() => {
    const films = new Map(stats.yearOverYear.map((item) => [item.label, item.value]));
    const spent = new Map(stats.spentOverYear.map((item) => [item.label, item.value]));
    return [...stats.visitsOverYear]
      .sort((a, b) => Number(b.label) - Number(a.label))
      .map((item) => ({
        year: item.label,
        films: films.get(item.label) ?? 0,
        visits: item.value,
        spent: spent.get(item.label),
      }));
  }, [stats]);

  // Solo and Group count every year, not only the current one.
  const companion = useMemo(() => companionStats(library.entries), [library.entries]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <AppHeader title="Statistics" subtitle="Your viewing, in numbers." />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: 36,
          width: '100%',
          maxWidth: 720,
          alignSelf: 'center',
        }}
      >
        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accentText} />
          </View>
        ) : stats.visits === 0 ? (
          <View style={styles.emptyWrap}>
            <EmptyState
              icon="stats-chart-outline"
              title="No statistics yet"
              message="Log a few theatre visits and your viewing patterns will come to life here."
            />
          </View>
        ) : (
          <>
            {/* One big ticket: the films and visits on the top half, a tear line, then Solo, Group and Spent. */}
            <View style={[styles.ticket, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {/* The top half is cinema red, like the year end of each stub below. It ends exactly on the tear line. */}
              <View style={[styles.ticketTop, { backgroundColor: colors.accent }]}>
                <View style={styles.hero}>
                  <Text style={[styles.heroLabel, { color: colors.onAccent, opacity: 0.8 }]}>FILMS WATCHED</Text>
                  <Text
                    style={[styles.heroNumber, { color: colors.onAccent }]}
                    accessibilityLabel={`${stats.films} films watched`}
                  >
                    {stats.films}
                  </Text>
                  <Text style={[styles.heroSub, { color: colors.onAccent, opacity: 0.85 }]}>
                    in {stats.visits} theatre {stats.visits === 1 ? 'visit' : 'visits'}
                  </Text>
                </View>
              </View>

              {/* The tear line sits on the edge of the red, with a notch cut into each side at that height. */}
              <View style={styles.tear}>
                <SideNotch side="left" r={9} bg={colors.background} line={colors.border} />
                <View style={styles.dashes}>
                  {Array.from({ length: 26 }, (_, index) => (
                    <View key={index} style={[styles.dash, { backgroundColor: colors.border }]} />
                  ))}
                </View>
                <SideNotch side="right" r={9} bg={colors.background} line={colors.border} />
              </View>

              <View style={styles.trio}>
                <TicketFigure label="SOLO" value={companion.alone.viewings} />
                <TicketFigure label="GROUP" value={companion.company.viewings} />
                {hasSpend ? (
                  <TicketFigure label="SPENT" value={`₹${stats.spentTotal.toLocaleString('en-IN')}`} small />
                ) : null}
              </View>
            </View>
            {companion.unanswered > 0 ? (
              <Text style={[styles.unansweredNote, { color: colors.textMuted }]}>
                {companion.unanswered} {companion.unanswered === 1 ? 'viewing' : 'viewings'}{' '}
                {companion.unanswered === 1 ? 'has' : 'have'} no answer yet.
              </Text>
            ) : null}

            <Text style={[styles.sectionTitle, { color: colors.text }]}>By year</Text>
            {/* One stub per year, newest first: the year on the tear-off end, then movies, visits and spent. */}
            {yearRows.map((row) => (
              <View
                key={row.year}
                style={[styles.stub, { backgroundColor: colors.surface, borderColor: colors.border }]}
                accessible
                accessibilityLabel={`${row.year}: ${row.films} movies, ${row.visits} visits${
                  row.spent !== undefined ? `, ${row.spent.toLocaleString('en-IN')} rupees spent` : ''
                }`}
              >
                <View style={[styles.stubYear, { backgroundColor: colors.accent }]}>
                  <Text style={[styles.stubYearText, { color: colors.onAccent }]}>{row.year}</Text>
                </View>
                <View style={styles.stubCut}>
                  <EndNotch side="top" r={8} left={-7} bg={colors.background} line={colors.border} />
                  <View style={styles.stubDashes}>
                    {Array.from({ length: 5 }, (_, index) => (
                      <View key={index} style={[styles.stubDash, { backgroundColor: colors.border }]} />
                    ))}
                  </View>
                  <EndNotch side="bottom" r={8} left={-7} bg={colors.background} line={colors.border} />
                </View>
                <View style={styles.stubBody}>
                  <StubFigure label="MOVIES" value={row.films} />
                  <StubFigure label="VISITS" value={row.visits} />
                  {hasSpend ? (
                    <StubFigure
                      label="SPENT"
                      value={row.spent !== undefined ? `₹${row.spent.toLocaleString('en-IN')}` : '—'}
                      small
                      wide
                    />
                  ) : null}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loading: {
    paddingTop: SPACE.xxxl,
    alignItems: 'center',
  },
  emptyWrap: {
    paddingHorizontal: 12,
  },
  ticket: {
    marginHorizontal: 12,
    marginTop: 8,
    borderRadius: 22,
    borderWidth: 1,
  },
  ticketTop: {
    borderTopLeftRadius: 21,
    borderTopRightRadius: 21,
  },
  hero: {
    alignItems: 'center',
    paddingTop: 16,
    paddingBottom: 10,
  },
  heroLabel: {
    ...TYPE.eyebrow,
    fontSize: 10,
    letterSpacing: 1.4,
  },
  heroNumber: {
    fontFamily: NUMBER_FONT,
    fontSize: 68,
    lineHeight: 89,
    fontWeight: '400',
    letterSpacing: 0,
    fontVariant: ['tabular-nums'],
  },
  heroSub: {
    fontSize: 13,
    fontWeight: '600',
  },
  tear: {
    height: 18,
    marginTop: -9,
    justifyContent: 'center',
  },
  dashes: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginHorizontal: 20,
  },
  dash: {
    width: 6,
    height: 2,
    borderRadius: 1,
  },
  trio: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 2,
    paddingBottom: 14,
  },
  figure: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: NUMBER_FONT,
    fontSize: 26,
    lineHeight: 34,
    fontWeight: '400',
    letterSpacing: 0,
    fontVariant: ['tabular-nums'],
  },
  statValueSmall: {
    fontSize: 18,
    lineHeight: 30,
  },
  statLabel: {
    ...TYPE.eyebrow,
    fontSize: 9.5,
    letterSpacing: 1,
    marginTop: 2,
  },
  unansweredNote: {
    ...TYPE.small,
    paddingHorizontal: 16,
    marginTop: 8,
  },
  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginHorizontal: 16,
    marginTop: 18,
    marginBottom: 8,
  },
  stub: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginHorizontal: 12,
    marginBottom: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  stubYear: {
    borderTopLeftRadius: 15,
    borderBottomLeftRadius: 15,
    width: 78,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  stubYearText: {
    fontFamily: NUMBER_FONT,
    fontSize: 18,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  stubCut: {
    width: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stubDashes: {
    flex: 1,
    // Starts below the top notch and ends above the bottom one, so no dash pokes into a cut-out.
    paddingVertical: 14,
    justifyContent: 'space-evenly',
    alignItems: 'center',
  },
  stubDash: {
    width: 2,
    height: 5,
    borderRadius: 1,
  },
  stubBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  stubFigure: {
    flex: 1,
    minWidth: 0,
  },
  stubFigureWide: {
    flex: 1.6,
    minWidth: 0,
  },
  stubLabel: {
    ...TYPE.eyebrow,
    fontSize: 9,
    letterSpacing: 1,
  },
  stubValue: {
    fontFamily: NUMBER_FONT,
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
  },
  stubValueSmall: {
    fontSize: 14,
  },
});
