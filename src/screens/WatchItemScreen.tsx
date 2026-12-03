import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RADIUS, SERIF, SPACE, TYPE, useTheme } from '../theme';
import { useLibrary } from '../hooks/useLibrary';
import {
  mutateAnnualLists,
  resolvePoster,
  type AnnualList,
  type EntryStatus,
  type WatchItem,
} from '../lib/library';
import { confirmAction } from '../lib/ui';
import { Poster } from '../components/Poster';

const STATUSES: EntryStatus[] = ['planned', 'watched', 'skipped'];

interface WatchItemScreenProps {
  /** Film id of the watchlist item. */
  itemId: string;
  /** Watchlist year the item belongs to. */
  year: number;
}

/** One watchlist film: poster, status, move to next year and remove. */
export default function WatchItemScreen({ itemId, year }: WatchItemScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { library, loading, refresh } = useLibrary();
  const [busy, setBusy] = useState(false);
  // The status bar's red block: it slides to the chosen segment (and is placed without a slide the first time).
  const [barW, setBarW] = useState(0);
  const [thumbX] = useState(() => new Animated.Value(0));
  const placed = useRef(false);

  const item: WatchItem | undefined = library.annual
    .find((list) => list.year === year)
    ?.movies.find((movie) => movie.movieId === itemId);

  const segW = barW > 0 ? (barW - 18) / 3 : 0;
  const statusIndex = Math.max(0, STATUSES.indexOf(item?.status ?? 'planned'));
  useEffect(() => {
    if (barW <= 0) return;
    const to = statusIndex * (segW + 4);
    if (!placed.current) {
      placed.current = true;
      thumbX.setValue(to);
      return;
    }
    Animated.timing(thumbX, { toValue: to, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [statusIndex, barW, segW, thumbX]);

  const updateStatus = async (status: EntryStatus) => {
    if (!item) return;
    setBusy(true);
    try {
      await mutateAnnualLists((lists) =>
        lists.map((list) =>
          list.year === year
            ? {
                ...list,
                movies: list.movies.map((entry) =>
                  entry.movieId === item.movieId ? { ...entry, status } : entry
                ),
              }
            : list
        )
      );
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const moveToNextYear = async () => {
    if (!item) return;
    setBusy(true);
    try {
      const targetYear = year + 1;
      const movedItem: WatchItem = { ...item, year: targetYear, status: 'planned' };

      await mutateAnnualLists((lists) => {
        const sourceIndex = lists.findIndex((list) => list.year === year);
        if (sourceIndex < 0) return lists;

        const source = lists[sourceIndex];
        const targetIndex = lists.findIndex((list) => list.year === targetYear);
        const target: AnnualList =
          targetIndex >= 0
            ? lists[targetIndex]
            : { id: `year-${targetYear}`, year: targetYear, title: `${targetYear} Watchlist`, movies: [] };

        let updated = lists.map((list, i) =>
          i === sourceIndex
            ? { ...source, movies: source.movies.filter((m) => m.movieId !== item.movieId) }
            : i === targetIndex
              ? { ...target, movies: [...target.movies, movedItem] }
              : list
        );
        if (targetIndex < 0) {
          updated = [...updated, { ...target, movies: [movedItem] }];
        }
        return updated;
      });

      await refresh();
      router.back();
    } finally {
      setBusy(false);
    }
  };

  const removeMovie = () => {
    if (!item) return;
    confirmAction('Remove film', `Remove “${item.title}” from your ${year} bucket list?`, async () => {
      await mutateAnnualLists((lists) =>
        lists.map((list) =>
          list.year === year
            ? { ...list, movies: list.movies.filter((m) => m.movieId !== item.movieId) }
            : list
        )
      );
      await refresh();
      router.back();
    });
  };

  // A large poster, kept small enough to leave room for the status bar and the buttons on short phones.
  const posterWidth = Math.round(Math.min(width * 0.46, 190));

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <LinearGradient
        colors={[colors.accentSoft, `${colors.background}00`]}
        style={styles.glow}
        pointerEvents="none"
      />
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accentText} />
        </View>
      ) : !item ? (
        <View style={styles.center}>
          <Text style={[styles.missing, { color: colors.textMuted }]}>This film is no longer on the list.</Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.content, { paddingVertical: 20 }]}
        >
          <View style={[styles.posterShadow, { shadowColor: colors.primary }]}>
            {/* The poster is only shown here; it is changed from the film's own edit screen. */}
            <Poster
              uri={resolvePoster(library, item.movieId, item.title) ?? item.posterPath}
              title={item.title}
              width={posterWidth}
              radius={RADIUS.lg}
            />
          </View>

          <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>
          <Text style={[styles.year, { color: colors.textMuted }]}>{item.year || year} bucket list</Text>

          {/* Status: one floating bar, tap a segment to set it. */}
          <View
            style={[styles.statusBar, { backgroundColor: colors.surface, shadowColor: colors.primary }]}
            onLayout={(event) => setBarW(event.nativeEvent.layout.width)}
          >
            {/* The red block slides to the chosen segment instead of jumping. */}
            {barW > 0 ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.thumb,
                  { width: segW, backgroundColor: colors.primary, transform: [{ translateX: thumbX }] },
                ]}
              />
            ) : null}
            {STATUSES.map((status) => {
              const active = item.status === status;
              return (
                <Pressable
                  key={status}
                  onPress={() => updateStatus(status)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Set status to ${status}`}
                  style={styles.segment}
                >
                  <Text style={[styles.segmentText, { color: active ? colors.primaryText : colors.textMuted }]}>
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.actions}>
            <Pressable
              onPress={moveToNextYear}
              accessibilityRole="button"
              style={({ pressed }) => [styles.action, { borderColor: colors.accent }, pressed && { opacity: 0.6 }]}
            >
              <Ionicons name="arrow-forward" size={16} color={colors.accentText} />
              <Text style={[styles.actionLabel, { color: colors.accentText }]}>Move to {year + 1}</Text>
            </Pressable>
            <Pressable
              onPress={removeMovie}
              accessibilityRole="button"
              style={({ pressed }) => [styles.action, { borderColor: colors.rose }, pressed && { opacity: 0.6 }]}
            >
              <Ionicons name="trash-outline" size={17} color={colors.rose} />
              <Text style={[styles.actionLabel, { color: colors.rose }]}>Remove</Text>
            </Pressable>
          </View>
          {/* The space is always there, so the spinner showing up while saving never moves the rest of the screen. */}
          <View style={{ height: 24, marginTop: SPACE.sm, justifyContent: 'center' }}>
            {busy ? <ActivityIndicator color={colors.accentText} /> : null}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  missing: {
    ...TYPE.body,
    textAlign: 'center',
  },
  content: {
    // Fills the space and centres the poster and card, so top and bottom gaps are equal.
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  title: {
    fontFamily: SERIF,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.5,
    textAlign: 'center',
    marginTop: 18,
    width: '100%',
  },
  posterShadow: {
    shadowOpacity: 0.28,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
    borderRadius: RADIUS.xl,
  },
  glow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '55%',
  },
  year: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  statusBar: {
    width: '100%',
    flexDirection: 'row',
    gap: 4,
    padding: 5,
    marginTop: 16,
    borderRadius: RADIUS.pill,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  thumb: {
    position: 'absolute',
    top: 5,
    bottom: 5,
    left: 5,
    borderRadius: RADIUS.pill,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 38,
    borderRadius: RADIUS.pill,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '800',
  },
  actions: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  action: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1.5,
  },
  actionLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
});
