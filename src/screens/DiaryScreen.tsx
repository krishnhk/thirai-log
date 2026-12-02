import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { RADIUS, NUMBER_FONT, SPACE, TYPE, useTheme } from '../theme';
import { useLibrary } from '../hooks/useLibrary';
import { resolvePoster, type ViewingEntry } from '../lib/library';
import { MONTH_NAMES, toDate } from '../lib/format';
import { theatreDisplay } from '../lib/theatres';
import { COMPANION_LABELS } from '../lib/stats';
import { AppHeader } from '../components/AppHeader';
import { ActionButton } from '../components/ActionButton';
import { Poster } from '../components/Poster';
import { YearStrip } from '../components/YearStrip';
import { AddPill } from '../components/AddPill';

interface MonthGroup {
  key: string;
  /** 0-based month. */
  month: number;
  entries: ViewingEntry[];
}

interface YearGroup {
  year: number;
  count: number;
  months: MonthGroup[];
}

// Where the list was scrolled to. Kept outside the screen so it survives the screen being rebuilt after a save.
let lastScrollY = 0;
// The year that was open, kept for the same reason, so editing a viewing in 2024 returns to 2024.
let lastPickedYear: number | null = null;

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

/**
 * The diary: every viewing, newest first. Each year is a heading, each month is one card, and
 * each viewing is a row in that card with its day on the left.
 */
export default function DiaryScreen() {
  const { colors } = useTheme();
  const { library, loading } = useLibrary();

  // Every year, newest first: each year holds its months, each month holds its viewings.
  const yearGroups = useMemo(() => {
    const sorted = [...library.entries].sort(
      (a, b) => toDate(b.watchedAt).getTime() - toDate(a.watchedAt).getTime()
    );
    const years: YearGroup[] = [];
    sorted.forEach((entry) => {
      const date = toDate(entry.watchedAt);
      const year = date.getFullYear();
      const month = date.getMonth();
      let yearGroup = years[years.length - 1];
      if (!yearGroup || yearGroup.year !== year) {
        yearGroup = { year, count: 0, months: [] };
        years.push(yearGroup);
      }
      yearGroup.count += 1;
      let monthGroup = yearGroup.months[yearGroup.months.length - 1];
      if (!monthGroup || monthGroup.month !== month) {
        monthGroup = { key: `${year}-${month}`, month, entries: [] };
        yearGroup.months.push(monthGroup);
      }
      monthGroup.entries.push(entry);
    });
    return years;
  }, [library.entries]);

  const hasEntries = library.entries.length > 0;

  // One year at a time, with a stepper to move between years. It opens on the latest year with viewings.
  const currentYear = new Date().getFullYear();
  const newestYear = yearGroups[0]?.year ?? currentYear;
  // The arrows step through any year, whether it has viewings or not (an empty year says so): back to 1900 and ten
  // years ahead, the same range as the Bucket list.
  const oldestYear = 1900;
  const upperYear = currentYear + 10;
  const [pickedYear, setPickedYear] = useState<number | null>(lastPickedYear);
  const openYear = Math.min(Math.max(pickedYear ?? newestYear, oldestYear), upperYear);
  const openGroup = yearGroups.find((group) => group.year === openYear);
  const changeYear = (year: number) => {
    lastScrollY = 0;
    lastPickedYear = year;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    setPickedYear(year);
  };

  // Coming back to the Diary (after editing a viewing, for example) can leave the list at the top, because
  // Android resets the scroll offset of a tab that was hidden. So the screen remembers where the list was
  // scrolled to and puts it back every time it is shown again: bottom stays bottom, middle stays middle.
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // True while the position is being put back, so the reset to the top is not remembered as the new position.
  const restoring = useRef(lastScrollY > 0);
  const putBack = useCallback(() => {
    scrollRef.current?.scrollTo({ y: lastScrollY, animated: false });
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (lastScrollY <= 0) return undefined;
      restoring.current = true;
      // A few tries, because the list may not be laid out again at the first moment.
      const timers = [30, 150, 350].map((delay) => setTimeout(putBack, delay));
      timers.push(
        setTimeout(() => {
          restoring.current = false;
        }, 700)
      );
      return () => timers.forEach(clearTimeout);
    }, [putBack])
  );

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!restoring.current) lastScrollY = event.nativeEvent.contentOffset.y;
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <AppHeader title="Diary" subtitle="Every film you have watched, by year." />

      {/* The page header stays put; only the years below scroll. */}
      {hasEntries ? (
        // The same width as the list below and as the Bucket list strip, so the two screens line up on wide screens.
        <View style={styles.stripWrap}>
        <YearStrip
          label="VISITS"
          value={openGroup?.count ?? 0}
          year={openYear}
          canPrev={openYear > oldestYear}
          canNext={openYear < upperYear}
          onPrev={() => changeYear(openYear - 1)}
          onNext={() => changeYear(openYear + 1)}
          accessibilityLabel={`${openGroup?.count ?? 0} visits in ${openYear}`}
        />
        </View>
      ) : null}
      <View style={styles.listWrap}>
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          if (restoring.current) putBack();
        }}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{
          // Clears the Log button and the floating tab bar so the last card can scroll fully into view.
          paddingBottom: 96,
          width: '100%',
          maxWidth: 720,
          alignSelf: 'center',
          flexGrow: 1,
        }}
      >
        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accentText} />
          </View>
        ) : !hasEntries ? (
          // The same empty state as the Bucket list: the logo mark, a line of text and one button to start.
          <View style={styles.bigEmpty}>
            <View style={styles.markBox}>
              <Image
                source={require('../../assets/logo/mark-lid.png')}
                style={[styles.markLayer, { tintColor: colors.accentText, opacity: 0.35 }]}
                resizeMode="contain"
              />
              <Image
                source={require('../../assets/logo/mark-iris.png')}
                style={[styles.markLayer, { tintColor: colors.accentText }]}
                resizeMode="contain"
              />
            </View>
            <Text style={[styles.bigEmptyTitle, { color: colors.text }]}>Your diary is empty</Text>
            <Text style={[styles.bigEmptyText, { color: colors.textMuted }]}>
              Log your first theatre visit and it will live here.
            </Text>
            <ActionButton label="Log your first film" icon="add" onPress={() => router.navigate('/log')} />
          </View>
        ) : (
          [
            <View key="months" style={styles.monthsWrap}>
              {!openGroup ? (
                <View style={styles.noYear}>
                  <Text style={[styles.noYearText, { color: colors.textMuted }]}>
                    No films logged in {openYear}.
                  </Text>
                </View>
              ) : null}
                {(openGroup?.months ?? []).map((monthGroup) => (
                  <View key={monthGroup.key} style={styles.monthShadow}>
                  <View style={[styles.monthBlock, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Text style={[styles.monthName, { color: colors.textMuted }]}>
                      {MONTH_NAMES[monthGroup.month].toUpperCase()}
                    </Text>

                    {monthGroup.entries.map((entry, entryIndex) => {
                      const date = toDate(entry.watchedAt);
                      const place = theatreDisplay(entry, library.theatres);
                      return (
                        <Pressable
                          key={entry.id}
                          style={({ pressed }) => [
                            styles.row,
                            pressed && { backgroundColor: colors.accentSoft },
                          ]}
                          onPress={() =>
                            router.push({ pathname: '/viewing/[entryId]', params: { entryId: entry.id } })
                          }
                          accessible
                          accessibilityLabel={`Open ${entry.title}`}
                        >
                          <View style={styles.dayStub}>
                            <Text style={[styles.dayNumber, { color: colors.text }]}>
                              {date.getDate()}
                            </Text>
                            <Text style={[styles.weekday, { color: colors.textMuted }]}>
                              {WEEKDAYS[date.getDay()]}
                            </Text>
                          </View>

                          <Poster
                            uri={resolvePoster(library, entry.movieId, entry.title)}
                            title={entry.title}
                            width={42}
                            radius={RADIUS.sm}
                          />

                          <View style={styles.body}>
                            <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
                              {entry.title}
                            </Text>
                            {place ? (
                              <View style={styles.line}>
                                {place ? (
                                  <>
                                    <Ionicons name="location-outline" size={13} color={colors.textMuted} />
                                    <Text
                                      style={[styles.lineText, { color: colors.textMuted }]}
                                      numberOfLines={1}
                                    >
                                      {place.name}
                                    </Text>
                                  </>
                                ) : null}
                              </View>
                            ) : null}
                            {entry.notes ? (
                              <Text style={[styles.notes, { color: colors.textDim }]} numberOfLines={1}>
                                {entry.notes}
                              </Text>
                            ) : null}
                          </View>

                          {entry.companion ? (
                            <View accessible accessibilityLabel={COMPANION_LABELS[entry.companion]}>
                              <Ionicons
                                name={entry.companion === 'alone' ? 'person' : 'people'}
                                size={19}
                                color={colors.iconSoft}
                              />
                            </View>
                          ) : null}

                          {/* The line between rows is inset, while the pressed colour runs from edge to edge. */}
                          {entryIndex < monthGroup.entries.length - 1 ? (
                            <View style={[styles.rowDivider, { backgroundColor: colors.border }]} />
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                  </View>
                ))}
            </View>,
          ]
        )}
      </ScrollView>

      </View>

      {hasEntries ? <AddPill label="Log film" onPress={() => router.navigate('/log')} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loading: {
    paddingTop: SPACE.xxl,
    alignItems: 'center',
  },
  bigEmpty: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingTop: 56,
    gap: 6,
  },
  markBox: {
    width: 150,
    height: 120,
    marginBottom: 14,
  },
  markLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  bigEmptyTitle: {
    ...TYPE.heading,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  bigEmptyText: {
    ...TYPE.small,
    textAlign: 'center',
    maxWidth: 260,
    marginBottom: 14,
  },
  stripWrap: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  listWrap: {
    flex: 1,
    // A little room above the tab bar, the same gap as under the pinned strip.
    marginBottom: 10,
  },
  headerLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 8,
  },
  countText: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  yearStepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  yearArrow: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  yearNavText: { minWidth: 48, fontSize: 16, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'] },
  noYear: { paddingVertical: SPACE.xl, alignItems: 'center' },
  noYearText: { fontSize: 14, fontWeight: '600' },
  monthsWrap: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  monthShadow: {
    marginTop: 10,
    borderRadius: 18,
    shadowColor: '#1A2A42',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  monthBlock: {
    // No side padding: each row spans the whole card, so a pressed row is coloured from edge to edge.
    paddingBottom: 2,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  monthName: {
    ...TYPE.eyebrow,
    fontSize: 11,
    letterSpacing: 1.4,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  rowDivider: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  dayStub: {
    width: 30,
    alignItems: 'center',
  },
  dayNumber: {
    fontFamily: NUMBER_FONT,
    fontSize: 22,
    lineHeight: 29,
    fontWeight: '400',
    letterSpacing: 0,
    fontVariant: ['tabular-nums'],
  },
  weekday: {
    fontSize: 9.5,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    minWidth: 0,
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '800',
    letterSpacing: -0.2,
    // Android adds extra space above and below text by default, which widens the gap to the line below.
    includeFontPadding: false,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  lineText: {
    flexShrink: 1,
    fontSize: 12.5,
    lineHeight: 16,
    includeFontPadding: false,
    fontWeight: '500',
    opacity: 0.85,
  },
  notes: {
    fontSize: 11.5,
    lineHeight: 15,
    fontStyle: 'italic',
    marginTop: 2,
  },
});
