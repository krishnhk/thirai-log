import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  BackHandler,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { INPUT_RESET, SPACE, RADIUS, TYPE, useTheme } from '../theme';
import { useLibrary } from '../hooks/useLibrary';
import { useMovieSearch } from '../hooks/useMovieSearch';
import { filmYear, findByBookingId, markWatchlistWatched, searchableFilms } from '../lib/library';
import {
  resolvePoster,
  saveViewingEntry,
  updateFilmPoster,
  type Companion,
  type ViewingEntry,
} from '../lib/library';
import type { Movie } from '../api/movies';
import {
  formatDate,
  formatInputDate,
  parseInputDate,
  todayInputValue,
  toInputDate,
  yearOf,
  type DateStyle,
} from '../lib/format';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader } from '../components/AppHeader';
import { TheatrePicker } from '../components/TheatrePicker';
import { CompanionPicker } from '../components/CompanionPicker';
import { DatePickerSheet } from '../components/DatePickerSheet';
import { Card } from '../components/Card';
import { Poster } from '../components/Poster';
import { ActionButton } from '../components/ActionButton';
import { SavingOverlay } from '../components/SavingOverlay';
import { confirmAction, holdSaving } from '../lib/ui';
import { TicketImport } from '../components/TicketImport';
import { matchFilms, matchTheatre, type ParsedTicket } from '../lib/ticket';

interface SelectedMovie {
  movieId: string;
  title: string;
  posterPath?: string;
  releaseDate?: string;
}

type Banner = { type: 'success' | 'error'; text: string } | null;

export default function LogScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { editEntryId, from } = useLocalSearchParams<{ editEntryId?: string; from?: string }>();
  const { library, loading, refresh } = useLibrary();

  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<SelectedMovie | null>(null);
  const [dateText, setDateText] = useState(todayInputValue());
  const [theatre, setTheatre] = useState('');
  const [theatreId, setTheatreId] = useState<string | undefined>(undefined);
  const [companion, setCompanion] = useState<Companion | undefined>(undefined);
  const [companionError, setCompanionError] = useState(false);
  const [theatreError, setTheatreError] = useState(false);
  // The total price of the viewing, as typed. Optional: empty counts as 0.
  const [priceText, setPriceText] = useState('');
  // True when an entry saved before the question existed is being edited.
  const [unansweredOld, setUnansweredOld] = useState(false);
  // Import from ticket: the sheet, and the details read from the ticket (kept with the viewing when it is saved).
  const [importOpen, setImportOpen] = useState(false);
  const [ticket, setTicket] = useState<ParsedTicket | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const priceFieldRef = useRef<React.ComponentRef<typeof View>>(null);

  // When the amount field is tapped, scroll it up so the number pad does not cover it.
  const showPriceField = () => {
    setTimeout(() => {
      const scroller = scrollRef.current;
      const field = priceFieldRef.current;
      const inner = scroller?.getInnerViewRef?.();
      if (!scroller || !field || !inner) return;
      field.measureLayout(
        inner as never,
        (_x: number, y: number) => scroller.scrollTo({ y: Math.max(0, y - 120), animated: true }),
        () => undefined
      );
    }, 300);
  };
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<Banner>(null);
  const [searchFocused, setSearchFocused] = useState(false);

  // A success message is a brief toast: it goes away on its own.
  useEffect(() => {
    if (banner?.type !== 'success') return undefined;
    const timer = setTimeout(() => setBanner(null), 4500);
    return () => clearTimeout(timer);
  }, [banner]);
  const [calendarOpen, setCalendarOpen] = useState(false);
  // Fixed date style, for example 17 Nov 2026.
  const dateStyle: DateStyle = 'medium';

  const searchable = useMemo(() => searchableFilms(library), [library]);
  const { results } = useMovieSearch(query, searchable);

  // Opening the tab fresh starts with an empty search and no film selected.
  // An edit that arrives through the route (editEntryId) is left alone.
  useFocusEffect(
    useCallback(() => {
      if (!editEntryId) {
        setSelected(null);
        setQuery('');
        setEditingId(null);
        // A fresh Log opens with an empty form, today's date and no answer chosen yet.
        setTheatre('');
        setTheatreId(undefined);
        setCompanion(undefined);
        setPriceText('');
        setTicket(null);
        setBanner(null);
        setCompanionError(false);
    setTheatreError(false);
        setDateText(todayInputValue());
      }
    }, [editEntryId])
  );

  function fillFromEntry(entry: ViewingEntry) {
    setEditingId(entry.id);
    setSelected({
      movieId: entry.movieId,
      title: entry.title,
      posterPath: resolvePoster(library, entry.movieId, entry.title),
    });
    setQuery(entry.title);
    setDateText(toInputDate(entry.watchedAt));
    setTheatre(entry.theatre ?? '');
    setTheatreId(entry.theatreId);
    setCompanion(entry.companion);
    setPriceText(entry.price !== undefined ? String(entry.price) : '');
    setCompanionError(false);
    setTheatreError(false);
    setUnansweredOld(!entry.companion);
    setBanner(null);
  }

  // Pre-fill the form when arriving from Diary or Statistics. Only once per entry,
  // so a background library refresh cannot overwrite what the user is typing.
  useEffect(() => {
    if (!editEntryId || editingId === editEntryId) return;
    const entry = library.entries.find((item) => item.id === editEntryId);
    if (!entry) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fillFromEntry(entry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editEntryId, library, editingId]);

  const resetForm = () => {
    setSelected(null);
    setQuery('');
    setDateText(todayInputValue());
    setTheatre('');
    setTheatreId(undefined);
    setCompanion(undefined);
    setPriceText('');
    setTicket(null);
    setCompanionError(false);
    setTheatreError(false);
    setUnansweredOld(false);
    setEditingId(null);
    router.setParams({ editEntryId: undefined, from: undefined });
  };

  // Editing starts from a viewing page, and that is where it returns to, with the Diary underneath it. The stack is
  // rebuilt (Diary, then the viewing) so the page is shown once and Back from it goes to the Diary.
  const goToViewing = (entryId: string) => {
    if (router.canDismiss()) router.dismissAll();
    router.navigate('/diary');
    router.push({ pathname: '/viewing/[entryId]', params: { entryId } });
  };

  // Editing: discard changes (the saved entry is untouched) and go back to the viewing page.
  const handleCancel = useCallback(() => {
    const id = editEntryId;
    resetForm();
    if (from === 'viewing' && id) goToViewing(id);
  }, [from, editEntryId]);

  // Android back button while editing from a viewing page returns to that page.
  useFocusEffect(
    useCallback(() => {
      if (!editEntryId || from !== 'viewing') return undefined;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        handleCancel();
        return true;
      });
      return () => subscription.remove();
    }, [editEntryId, from, handleCancel])
  );

  // Deletes only this viewing record. The film itself, other viewings of it and the watchlist stay.
  const handleSelect = (movie: Movie) => {
    setSelected({
      movieId: movie.id,
      title: movie.title,
      posterPath: movie.posterPath,
      releaseDate: movie.releaseDate,
    });
    setQuery(movie.title);
    setBanner(null);
  };

  // Films not in the database are added on their own screen, then found by search.
  const addManually = () => {
    const title = query.trim();
    if (!title) return;
    setQuery('');
    router.navigate({ pathname: '/add-movie', params: { title } });
  };

  // Fills the form from a scanned ticket. The user still checks everything and saves; nothing is written here.
  const applyTicket = (t: ParsedTicket) => {
    setImportOpen(false);
    setTicket(t);
    if (t.date) setDateText(t.date);
    if (t.amount !== undefined) setPriceText(String(t.amount));
    // One ticket means a solo visit; more than one means company.
    if (t.tickets !== undefined) {
      setCompanion(t.tickets > 1 ? 'company' : 'alone');
      setCompanionError(false);
    }
    if (t.theatre) {
      const known = matchTheatre(t.theatre, library.theatres);
      setTheatre(known ? known.name : t.theatre);
      setTheatreId(known?.id);
      setTheatreError(false);
    }

    const notes: string[] = [];
    const films = matchFilms(t.title, searchable);
    if (films.length === 1) {
      handleSelect(films[0]);
    } else if (films.length > 1) {
      setSelected(null);
      setQuery(films[0].title);
      notes.push(`Several films match “${t.title}”. Pick the right one.`);
    } else if (t.title) {
      setSelected(null);
      setQuery(t.title);
      notes.push(`“${t.title}” is not in your films yet. Add it, then pick it.`);
    } else {
      notes.push('The ticket does not name the film. Search for it below.');
    }

    const duplicate = t.bookingId ? findByBookingId(library.entries, t.bookingId) : undefined;
    if (duplicate) {
      setBanner({
        type: 'error',
        text: `This ticket is already in your diary: “${duplicate.title}” on ${formatDate(duplicate.watchedAt)}.`,
      });
      return;
    }
    setBanner({
      type: notes.length ? 'error' : 'success',
      text: notes.length
        ? ['Filled in from your ticket.', ...notes, t.tickets === undefined ? 'Check the details, then choose who you watched with and save.' : 'Check the details, then save.'].join(' ')
        : t.tickets === undefined
          ? 'Ticket details added. Choose who you watched with.'
          : 'Ticket details added. Check them, then save.',
    });
  };

  const handleSave = async () => {
    const title = selected?.title?.trim() ?? '';
    if (!title) {
      setBanner({ type: 'error', text: 'Choose a film or type a title to log.' });
      return;
    }
    const parsedDate = parseInputDate(dateText);
    if (!parsedDate) {
      setBanner({ type: 'error', text: 'Enter a valid date (YYYY-MM-DD).' });
      return;
    }

    // A film cannot have been watched before the year it was released (as set in the Film database).
    const film = searchable.find((item) => item.id === selected?.movieId);
    const releaseYear = film ? Number(filmYear(film)) : NaN;
    if (Number.isFinite(releaseYear) && parsedDate.getFullYear() < releaseYear) {
      setBanner({
        type: 'error',
        text: `“${title}” is a ${releaseYear} film, so it cannot be logged with a date before ${releaseYear}.`,
      });
      return;
    }

    if (!theatre.trim()) {
      setTheatreError(true);
      setBanner({ type: 'error', text: 'Choose where you watched it.' });
      return;
    }

    // Price is optional; when something is typed it has to be a number.
    const typedPrice = priceText.replace(/,/g, '').trim();
    // Left empty, the amount is 0.
    const price = typedPrice === '' ? 0 : Number(typedPrice);
    if (!Number.isFinite(price) || price < 0) {
      setBanner({ type: 'error', text: 'Enter the price as a number, for example 250.' });
      return;
    }

    if (!companion) {
      setCompanionError(true);
      setBanner({ type: 'error', text: 'Choose who you watched with.' });
      return;
    }

    let keepSaving = false;
    try {
      setSaving(true);
      const startedAt = Date.now();
      const existing = editingId
        ? library.entries.find((item) => item.id === editingId)
        : undefined;
      const movieId = selected?.movieId ?? `manual-${title.toLowerCase()}`;

      const entry: ViewingEntry = {
        id: existing?.id ?? `${movieId}-${Date.now()}`,
        movieId,
        title,
        watchedAt: parsedDate.toISOString(),
        theatre: theatre.trim() || undefined,
        // Cleared together with the name; saveViewingEntry replaces both fields.
        theatreId: theatre.trim() ? theatreId : undefined,
        companion,
        price,
        status: 'watched',
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        bookingId: ticket?.bookingId ?? existing?.bookingId,
        showTime: ticket?.time ?? existing?.showTime,
        screen: ticket?.screen ?? existing?.screen,
        seats: ticket?.seats ?? existing?.seats,
      };

      await saveViewingEntry(entry);
      await markWatchlistWatched(movieId, title);
      // A poster chosen for a film is stored with the film, so every list shows it.
      if (selected?.posterPath) {
        await updateFilmPoster(movieId, title, selected.posterPath);
      }

      // Keep the saving page up long enough to be seen, even when the save is instant.
      await holdSaving(startedAt);

      const wasEditing = Boolean(editingId);
      const returnToViewing = from === 'viewing' && wasEditing;
      if (returnToViewing) {
        // Leave while the saving page is still showing, and clear the form only once the viewing page is on top,
        // so the edit form never flashes empty (or unsaved) in between.
        await refresh();
        goToViewing(entry.id);
        keepSaving = true;
        setTimeout(() => {
          resetForm();
          setSaving(false);
        }, 600);
        return;
      }
      resetForm();
      await refresh();
      if (!wasEditing) {
        router.push({ pathname: '/viewing/[entryId]', params: { entryId: entry.id, justLogged: '1' } });
        return;
      }
      setBanner({
        type: 'success',
        text: wasEditing ? 'Viewing updated.' : 'Viewing saved to your diary.',
      });
    } catch {
      setBanner({ type: 'error', text: 'Could not save this viewing. Try again.' });
    } finally {
      if (!keepSaving) setSaving(false);
    }
  };

  // The same ticket twice would count one outing twice: ask before saving it again.
  const requestSave = () => {
    const duplicate = !editingId && ticket?.bookingId ? findByBookingId(library.entries, ticket.bookingId) : undefined;
    if (!duplicate) {
      void handleSave();
      return;
    }
    confirmAction(
      'Already in your diary',
      `Booking ${ticket?.bookingId} is saved as “${duplicate.title}” on ${formatDate(duplicate.watchedAt)}. Save it again?`,
      () => void handleSave(),
      'Save anyway',
      { danger: false }
    );
  };

  // Editing a viewing with nothing changed: Update stays disabled.
  const editedEntry = editingId ? library.entries.find((item) => item.id === editingId) : undefined;
  const unchanged =
    editedEntry !== undefined &&
    selected !== null &&
    selected.movieId === editedEntry.movieId &&
    selected.title.trim() === editedEntry.title.trim() &&
    dateText === toInputDate(editedEntry.watchedAt) &&
    theatre.trim() === (editedEntry.theatre ?? '').trim() &&
    theatreId === editedEntry.theatreId &&
    companion === editedEntry.companion &&
    (priceText.replace(/,/g, '').trim() === '' ? 0 : Number(priceText.replace(/,/g, '').trim())) === (editedEntry.price ?? 0) &&
    selected.posterPath === resolvePoster(library, editedEntry.movieId, editedEntry.title);

  const isPicked = selected !== null && query === selected.title;
  const showResults = query.trim().length > 0 && !isPicked;

  return (
    <KeyboardAvoidingView style={[styles.root, { backgroundColor: colors.background }]} behavior="padding">
      {editEntryId ? (
        <View
          style={[
            styles.editHeader,
            { paddingTop: insets.top + 12, backgroundColor: colors.background },
          ]}
        >
          <View style={styles.editHeaderText}>
            <Text style={[styles.title, { color: colors.text }]}>Edit viewing</Text>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              Changes are saved only when you update.
            </Text>
          </View>
        </View>
      ) : (
        <AppHeader title="Log a film" subtitle="Capture the film, the theatre, and how it felt." />
      )}

      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: SPACE.lg,
          width: '100%',
          maxWidth: 720,
          alignSelf: 'center',
        }}
      >
        {banner && banner.type === 'error' ? (
          <View
            style={[
              styles.banner,
              {
                backgroundColor: `${colors.rose}1F`,
                borderColor: `${colors.rose}55`,
              },
            ]}
          >
            <Ionicons
              name="alert-circle"
              size={18}
              color={colors.rose}
            />
            <Text
              style={[
                styles.bannerText,
                { color: colors.rose },
              ]}
            >
              {banner.text}
            </Text>
            <Pressable onPress={() => setBanner(null)} accessibilityRole="button" accessibilityLabel="Dismiss message" hitSlop={10}>
              <Ionicons name="close" size={18} color={colors.rose} />
            </Pressable>
          </View>
        ) : null}

        {editingId && selected ? (
          <Card style={styles.section}>
            <StepLabel step="1" title="The Film" />
            <View style={styles.lockedFilm}>
              <Poster uri={selected.posterPath} title={selected.title} width={104} radius={RADIUS.md} />
              <View style={styles.resultText}>
                <Text style={[styles.lockedTitle, { color: colors.text }]} numberOfLines={4}>
                  {selected.title}
                </Text>
              </View>
            </View>
          </Card>
        ) : (
        <Card style={styles.section}>
          <StepLabel step="1" title="The Film" />
          {selected && isPicked ? (
            <View style={[styles.pickedWrap, { backgroundColor: colors.surfaceAlt, borderColor: `${colors.accent}55` }]}>
              <View style={[styles.pickedAccent, { backgroundColor: colors.accent }]} />
              <View style={styles.pickedCard}>
                <View style={styles.posterShadow}>
                  <Poster uri={selected.posterPath} title={selected.title} width={84} radius={RADIUS.md} />
                </View>
                <View style={styles.pickedBody}>
                  <View style={styles.pickedTop}>
                    <View style={[styles.readyChip, { backgroundColor: colors.accentSoft }]}>
                      <Ionicons name="checkmark-circle" size={13} color={colors.accentText} />
                      <Text style={[styles.pickedEyebrow, { color: colors.accentText }]}>SELECTED</Text>
                    </View>
                  </View>
                  <Text style={[styles.pickedTitle, { color: colors.text }]} numberOfLines={3}>
                    {selected.title}
                  </Text>
                  {selected.releaseDate ? (
                    <Text style={[styles.yearText, { color: colors.textMuted }]}>{yearOf(selected.releaseDate)}</Text>
                  ) : null}
                  <Pressable
                    onPress={() => {
                      setSelected(null);
                      setQuery('');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Change film. ${selected.title} is selected`}
                    style={({ pressed }) => [styles.changeBtn, { borderColor: `${colors.accent}77` }, pressed && { opacity: 0.7 }]}
                  >
                    <Ionicons name="swap-horizontal" size={13} color={colors.accentText} />
                    <Text style={[styles.changeBtnLabel, { color: colors.accentText }]}>Change film</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : (
          <View style={styles.searchLine}>
          <View
            style={[
              styles.searchRow,
              styles.flex,
              {
                backgroundColor: colors.background,
                borderColor: searchFocused ? colors.accent : `${colors.accent}66`,
              },
            ]}
          >
            <Ionicons name="search" size={18} color={colors.accentText} />
            <TextInput
              value={query}
              onChangeText={(text) => {
                setQuery(text);
                if (selected && text !== selected.title) setSelected(null);
                setBanner(null);
              }}
              placeholder="Search films by title…"
              placeholderTextColor={colors.textMuted}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              style={[styles.searchInput, { color: colors.text }]}
              returnKeyType="search"
              autoCorrect={false}
            />
            {query.length > 0 ? (
              <Pressable
                onPress={() => {
                  setQuery('');
                  setSelected(null);
                }}
                accessibilityLabel="Clear search"
                hitSlop={8}
              >
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
          {!editEntryId ? (
            <Pressable
              onPress={() => {
                setBanner(null);
                setImportOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Import from ticket. Scan the QR code or pick a screenshot"
              style={({ pressed }) => [
                styles.importBtn,
                { borderColor: ticket ? colors.accent : `${colors.accent}66`, backgroundColor: colors.background },
                pressed && { opacity: 0.8 },
              ]}
            >
              <Ionicons name="qr-code-outline" size={22} color={colors.accentText} />
            </Pressable>
          ) : null}
          </View>
          )}

          {showResults ? (
            <View style={styles.results}>
              {results.map((movie) => (
                <Pressable
                  key={movie.id}
                  onPress={() => handleSelect(movie)}
                  style={({ pressed }) => [
                    styles.resultRow,
                    { borderColor: colors.borderSoft },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Poster uri={movie.posterPath} title={movie.title} width={34} radius={RADIUS.sm} />
                  <View style={styles.resultText}>
                    <Text style={[styles.resultTitle, { color: colors.text }]} numberOfLines={1}>
                      {movie.title}
                    </Text>
                    {movie.releaseDate ? (
                      <Text style={[styles.resultMeta, { color: colors.textMuted }]}>
                        {yearOf(movie.releaseDate)}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons name="add-circle" size={22} color={colors.accentText} />
                </Pressable>
              ))}

              {results.length === 0 ? (
                <Pressable
                  onPress={addManually}
                  style={({ pressed }) => [styles.manualRow, { borderColor: colors.border }, pressed && { opacity: 0.7 }]}
                >
                  <Ionicons name="add-circle-outline" size={17} color={colors.accentText} />
                  <Text style={[styles.manualText, { color: colors.text }]} numberOfLines={1}>
                    Add “{query.trim()}” manually
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {!showResults && !selected ? (
            <Text style={[styles.hint, { color: colors.textMuted }]}>
              Search films you have logged before, or type a title to add it manually.
            </Text>
          ) : null}
        </Card>
        )}

        <Card style={styles.section}>
          <StepLabel step="2" title="The Viewing" />

          <Field label="Watched on">
            <View style={styles.dateRow}>
              <Pressable
                onPress={() => setCalendarOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`Watched on ${formatInputDate(dateText, dateStyle)}. Open calendar`}
                style={({ pressed }) => [
                  styles.inputRow,
                  styles.flex,
                  { backgroundColor: colors.background, borderColor: colors.border },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Ionicons name="calendar-outline" size={17} color={colors.coralInk} />
                <Text style={[styles.input, styles.dateText, { color: colors.text }]} numberOfLines={1}>
                  {formatInputDate(dateText, dateStyle)}
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
              </Pressable>
              <Pressable
                onPress={() => setDateText(todayInputValue())}
                style={[styles.todayBtn, { borderColor: `${colors.accent}66`, backgroundColor: colors.accentSoft }]}
                accessibilityRole="button"
              >
                <Text style={[styles.todayText, { color: colors.coralInk }]}>Today</Text>
              </Pressable>
            </View>
          </Field>

          <Field label="Theatre" required error={theatreError && !theatre.trim() ? 'Choose where you watched it.' : null}>
            <TheatrePicker
              value={theatre}
              theatreId={theatreId}
              theatres={library.theatres}
              onChange={(next) => {
                setTheatre(next.theatre);
                setTheatreId(next.theatreId);
                setTheatreError(false);
                setBanner(null);
              }}
              onOpen={() => scrollRef.current?.scrollToEnd({ animated: true })}
            />
          </Field>

          <View ref={priceFieldRef} collapsable={false}>
          <Field label="Amount spent" optional>
            <View style={[styles.inputRow, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Text style={[styles.currency, { color: colors.coralInk }]}>₹</Text>
              <TextInput
                value={priceText}
                onChangeText={(text) => {
                  setPriceText(text.replace(/[^0-9.,]/g, ''));
                  setBanner(null);
                }}
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                accessibilityLabel="Amount spent, optional"
                onFocus={showPriceField}
                style={[styles.input, { color: colors.text }]}
              />
            </View>
            <Text style={[styles.priceHint, { color: colors.textMuted }]}>
              {companion === 'company'
                ? 'Everything you paid for the group, in total.'
                : companion === 'alone'
                  ? 'What you paid for your own ticket.'
                  : 'What you paid: just for you, or in total for your group.'}
            </Text>
          </Field>
          </View>

          <View style={styles.field}>
            <CompanionPicker
              value={companion}
              onChange={(value) => {
                setCompanion(value);
                setCompanionError(false);
    setTheatreError(false);
                setBanner(null);
              }}
              error={companionError && !companion ? 'Choose who you watched with.' : null}
              hint={
                unansweredOld && !companion
                  ? 'This viewing was saved before this question existed, so nothing is selected yet.'
                  : null
              }
            />
          </View>

        </Card>

        {loading ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.accentText} />
          </View>
        ) : null}
      </ScrollView>

      {importOpen ? <TicketImport
          visible
          onClose={() => setImportOpen(false)}
          onConfirm={applyTicket}
          films={searchable}
          theatres={library.theatres}
          entries={library.entries}
        /> : null}

      <DatePickerSheet
        visible={calendarOpen}
        value={dateText}
        onSelect={setDateText}
        onClose={() => setCalendarOpen(false)}
      />

      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.background,
            borderTopColor: colors.borderSoft,
            // With the tab bar showing, keep Save clear of the raised Log button; while editing
            // the bar is hidden, so only the safe area is needed.
            paddingBottom: insets.bottom + 14,
          },
        ]}
      >
        {/* The buttons keep the same width as the form above, centred, instead of stretching across a wide window. */}
        <View style={styles.footerInner}>
          {editingId ? (
            <ActionButton label="Cancel" variant="outline" onPress={handleCancel} style={styles.footerCancel} />
          ) : null}
          <ActionButton
            label={editingId ? 'Update viewing' : 'Save to diary'}
            icon="checkmark"
            onPress={requestSave}
            loading={saving}
            disabled={unchanged}
            style={styles.footerSave}
          />
        </View>
      </View>
      {banner && banner.type === 'success' ? (
        <View style={[styles.toastWrap, { bottom: (insets.bottom + 14) + 76 }]} pointerEvents="box-none">
          <View style={[styles.toast, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]} accessibilityLiveRegion="polite">
            <Ionicons name="checkmark-circle" size={18} color={colors.teal} />
            <Text style={[styles.toastText, { color: colors.text }]} numberOfLines={2}>
              {banner.text}
            </Text>
          </View>
        </View>
      ) : null}
      <SavingOverlay visible={saving} />
    </KeyboardAvoidingView>
  );
}

function StepLabel({ step, title }: { step: string; title: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.stepRow}>
      <View style={[styles.stepBadge, { backgroundColor: colors.primary }]}>
        <Text style={[styles.stepNumber, { color: colors.primaryText }]}>{step}</Text>
      </View>
      <Text style={[styles.stepTitle, { color: colors.text }]}>{title}</Text>
    </View>
  );
}

function Field({
  label,
  optional,
  required,
  error,
  children,
}: {
  label: string;
  optional?: boolean;
  required?: boolean;
  error?: string | null;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.text }]}>
        {label}
        {optional ? <Text style={{ color: colors.textMuted, fontWeight: '500' }}>  (optional)</Text> : null}
        {required ? <Text style={{ color: colors.rose }}> *</Text> : null}
      </Text>
      {children}
      {error ? <Text style={[styles.fieldError, { color: colors.rose }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  searchLine: { flexDirection: 'row', alignItems: 'stretch', gap: SPACE.sm },
  importBtn: {
    width: 50,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
  },
  editHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  editHeaderText: {
    flex: 1,
  },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1A2A42',
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  fieldError: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },
  lockedFilm: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    paddingTop: SPACE.xs,
  },
  pickedWrap: { borderRadius: RADIUS.lg, borderWidth: 1, overflow: 'hidden' },
  pickedAccent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  pickedCard: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingLeft: 18, paddingRight: 14 },
  posterShadow: { shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  pickedBody: { flex: 1, minWidth: 0, gap: 4 },
  pickedTop: { flexDirection: 'row' },
  readyChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  changeBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, alignSelf: 'flex-start', height: 28, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1 },
  changeBtnLabel: { ...TYPE.caption, fontSize: 12, fontWeight: '700' },
  pickedEyebrow: { ...TYPE.eyebrow },
  pickedTitle: { ...TYPE.title, fontSize: 21, lineHeight: 26 },
  yearText: { ...TYPE.caption },
  lockedTitle: {
    ...TYPE.title,
    fontSize: 22,
    lineHeight: 27,
  },
  title: {
    ...TYPE.title,
    fontSize: 24,
    lineHeight: 29,
  },
  subtitle: {
    ...TYPE.small,
    marginTop: 2,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    marginHorizontal: 12,
    marginBottom: 10,
    paddingHorizontal: SPACE.md,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 420,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 24,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  toastText: { ...TYPE.small, fontWeight: '700', flexShrink: 1 },
  bannerText: {
    ...TYPE.small,
    fontWeight: '700',
    flex: 1,
  },
  section: {
    marginHorizontal: 12,
    marginBottom: 10,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    marginBottom: 10,
  },
  stepBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumber: {
    fontSize: 12,
    fontWeight: '800',
  },
  stepTitle: {
    ...TYPE.heading,
    fontSize: 15,
    fontWeight: '800',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingHorizontal: SPACE.md,
    minHeight: 50,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
  },
  searchInput: {
    ...TYPE.body,
    ...INPUT_RESET,
    flex: 1,
    padding: 0,
  },
  results: {
    marginTop: SPACE.sm,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    paddingVertical: SPACE.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  resultText: {
    flex: 1,
  },
  resultTitle: {
    ...TYPE.small,
    fontWeight: '700',
  },
  resultMeta: {
    ...TYPE.caption,
    marginTop: 2,
  },
  spinner: {
    marginTop: SPACE.sm,
    alignSelf: 'flex-start',
  },
  searchingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    marginTop: SPACE.sm,
  },
  hint: {
    ...TYPE.caption,
    lineHeight: 17,
    marginTop: SPACE.sm,
  },
  manualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    marginTop: SPACE.sm,
    paddingVertical: 12,
    paddingHorizontal: SPACE.md,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderStyle: 'dashed',
  },
  manualText: {
    ...TYPE.small,
    fontWeight: '700',
    flex: 1,
  },
  selectedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    marginTop: SPACE.md,
    padding: SPACE.md,
    borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  selectedText: {
    flex: 1,
  },
  selectedTitle: {
    ...TYPE.body,
    fontWeight: '800',
  },
  selectedMeta: {
    ...TYPE.caption,
    marginTop: 2,
  },
  posterHint: {
    ...TYPE.caption,
    fontWeight: '700',
    marginTop: 6,
  },
  field: {
    marginBottom: SPACE.md,
  },
  fieldLabel: {
    ...TYPE.caption,
    fontWeight: '800',
    marginBottom: 6,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
  },
  flex: {
    flex: 1,
  },
  dateText: {
    padding: 0,
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingHorizontal: SPACE.md,
    height: 46,
    borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: {
    ...TYPE.body,
    ...INPUT_RESET,
    flex: 1,
    padding: 0,
  },
  priceHint: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 6,
  },
  currency: {
    fontSize: 17,
    fontWeight: '800',
  },
  todayBtn: {
    height: 46,
    paddingHorizontal: SPACE.lg,
    borderRadius: RADIUS.lg,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayText: {
    ...TYPE.small,
    fontWeight: '800',
  },
  loading: {
    paddingTop: SPACE.xl,
    alignItems: 'center',
  },
  footer: {
    paddingHorizontal: 12,
    paddingTop: SPACE.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerInner: {
    flexDirection: 'row',
    gap: SPACE.sm,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  footerCancel: {
    flex: 0.4,
  },
  footerSave: {
    flex: 1,
  },
});
