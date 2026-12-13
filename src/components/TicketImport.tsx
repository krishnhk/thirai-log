import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RADIUS, TYPE, useTheme } from '../theme';
import { ActionButton } from './ActionButton';
import { Poster } from './Poster';
import type { Movie } from '../api/movies';
import { findByBookingId, type ViewingEntry } from '../lib/library';
import { formatDate, formatInputDate } from '../lib/format';
import type { Theatre } from '../lib/theatres';
import { matchFilms, matchTheatre, type ParsedTicket } from '../lib/ticket';
import { readTicketPicture } from '../lib/ticket/read';

type Step = 'choose' | 'camera' | 'reading' | 'preview' | 'problem';
type Problem = { title: string; body: string; retry?: boolean; tips?: string[]; readText?: string };

interface TicketImportProps {
  visible: boolean;
  onClose: () => void;
  /** Called with the ticket details after the user has looked at the preview and chosen to fill the form. */
  onConfirm: (ticket: ParsedTicket) => void;
  /** What the preview checks the ticket against. */
  films: Movie[];
  theatres: Theatre[];
  entries: ViewingEntry[];
}

function ChooseSheet({
  onClose,
  onCamera,
  onScreenshot,
}: {
  onClose: () => void;
  onCamera: () => void;
  onScreenshot: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // 0 = closed, 1 = open. The backdrop fades while only the sheet slides.
  const [progress] = useState(() => new Animated.Value(0));
  const closing = useRef(false);

  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [progress]);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(progress, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => onClose());
  };

  return (
    <View style={styles.overlay}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay, opacity: progress }]} />
      <Pressable style={styles.flex} onPress={close} accessibilityLabel="Close" />
      <Animated.View
        style={[
          styles.sheet,
          {
            backgroundColor: colors.background,
            borderColor: colors.borderSoft,
            paddingBottom: insets.bottom + 28,
            transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [360, 0] }) }],
          },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: colors.border }]} />
        <View style={styles.sheetHead}>
          <View style={[styles.badge, { backgroundColor: colors.accent }]}>
            <Ionicons name="qr-code-outline" size={26} color={colors.onAccent} />
          </View>
          <View style={styles.optionText}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>Import from ticket</Text>
            <Text style={[styles.sheetText, { color: colors.textMuted }]}>Reads the film, date, theatre, seats and price.</Text>
          </View>
        </View>
        <View style={styles.sheetActions}>
          <ActionButton label="Scan ticket" icon="camera-outline" onPress={onCamera} style={styles.sheetButton} />
          <ActionButton label="Upload screenshot" icon="image-outline" variant="outline" onPress={onScreenshot} style={styles.sheetButton} />
        </View>
        <View style={styles.privacy}>
          <Ionicons name="lock-closed-outline" size={14} color={colors.textMuted} />
          <Text style={[styles.privacyText, { color: colors.textMuted }]}>Read on this phone. Nothing is saved yet.</Text>
        </View>
      </Animated.View>
    </View>
  );
}

/** "16:45" shown as "4:45 PM". */
function time12(value?: string): string | undefined {
  const m = value?.match(/^(\d{2}):(\d{2})$/);
  if (!m) return undefined;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`;
}

function money(value?: number): string | undefined {
  if (value === undefined) return undefined;
  return `₹${Number.isInteger(value) ? value : value.toFixed(2)}`;
}

function Detail({ label, value, flex }: { label: string; value?: string; flex?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={flex ? styles.detailHalf : undefined}>
      <Text style={[styles.detailLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.detailValue, { color: value ? colors.text : colors.textMuted }]}>{value ?? '—'}</Text>
    </View>
  );
}

function Chip({ text, tone, icon }: { text: string; tone: 'good' | 'warn'; icon: React.ComponentProps<typeof Ionicons>['name'] }) {
  const { colors } = useTheme();
  const color = tone === 'good' ? colors.teal : colors.rose;
  return (
    <View style={[styles.chip, { backgroundColor: `${color}1F` }]}>
      <Ionicons name={icon} size={13} color={color} />
      <Text style={[styles.chipText, { color }]}>{text}</Text>
    </View>
  );
}

/** The picture being read, with a bar sweeping over it. */
function ScanningPicture({ uri }: { uri: string | null }) {
  const { colors } = useTheme();
  const [sweep] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(sweep, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [sweep]);
  return (
    <View style={[styles.scanFrame, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      {uri ? <Image source={{ uri }} style={styles.scanImage} resizeMode="cover" accessibilityLabel="The picture being read" /> : null}
      <View style={styles.scanDim} />
      <Animated.View
        style={[
          styles.scanBar,
          { backgroundColor: colors.accent, transform: [{ translateY: sweep.interpolate({ inputRange: [0, 1], outputRange: [0, 326] }) }] },
        ]}
      />
    </View>
  );
}

/** Take or pick a picture of a ticket, read the words on it, and show what was found before anything touches the form. */
export function TicketImport({ visible, onClose, onConfirm, films, theatres, entries }: TicketImportProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>('choose');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [ticket, setTicket] = useState<ParsedTicket | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [showRead, setShowRead] = useState(false);
  const [pictureUri, setPictureUri] = useState<string | null>(null);
  // Each read gets a number; a read that was cancelled (or replaced) finishes quietly without changing the screen.
  const readId = useRef(0);

  /** Reads one picture and moves to the preview, or to a message saying what went wrong. */
  const readPicture = async (uri: string) => {
    const id = ++readId.current;
    setPictureUri(uri);
    setStep('reading');
    try {
      const result = await readTicketPicture(uri);
      if (id !== readId.current) return;
      if (result.ok) {
        setTicket(result.ticket);
        setStep('preview');
      } else if (result.reason === 'unavailable') {
        setProblem({
          title: 'Reading text needs the phone app',
          body: 'Reading a ticket picture works in the installed app on Android. It is not available in Expo Go. You can fill the form in by hand.',
        });
        setStep('problem');
      } else if (result.reason === 'error') {
        setProblem({ title: 'Could not read that picture', body: 'The picture could not be opened or read. Try another one.', retry: true });
        setStep('problem');
      } else if (result.qrText && /^[A-Za-z0-9/-]{5,40}$/.test(result.qrText) && !result.readText?.trim()) {
        setProblem({
          title: 'This QR only holds a booking ID',
          body: `The QR code reads ${result.qrText}. Tickets do not store the film, date or theatre in the code, so they cannot be filled from it alone. Upload the full booking screen as well, with the QR visible.`,
          retry: true,
        });
        setStep('problem');
      } else {
        setProblem({
          title: 'No ticket details found',
          body: 'The words in this picture did not look like a booking confirmation.',
          tips: [
            'Use the confirmation screen that shows the film, date, theatre and booking ID',
            'Make sure all of it is visible, not cut off or covered',
            'A sharp, well-lit picture reads best',
          ],
          readText: result.readText,
          retry: true,
        });
        setStep('problem');
      }
    } catch {
      if (id !== readId.current) return;
      setProblem({ title: 'Could not read that picture', body: 'The picture could not be opened or read. Try another one.', retry: true });
      setStep('problem');
    }
  };

  const startCamera = async () => {
    setProblem(null);
    const current = permission?.granted ? permission : await requestPermission();
    if (current.granted) {
      setStep('camera');
      return;
    }
    setProblem({
      title: 'Camera access is off',
      body: current.canAskAgain
        ? 'The camera is needed to photograph a ticket. You can allow it, or pick a screenshot instead.'
        : 'Turn the camera on for this app in your phone settings, or pick a screenshot instead.',
    });
    setStep('problem');
  };

  const takePhoto = async () => {
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 0.9 });
      if (photo?.uri) await readPicture(photo.uri);
    } catch {
      setProblem({ title: 'Could not take the photo', body: 'Try again, or pick a screenshot instead.', retry: true });
      setStep('problem');
    }
  };

  const pickScreenshot = async () => {
    setProblem(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (result.canceled || !result.assets?.length) return;
      await readPicture(result.assets[0].uri);
    } catch {
      setProblem({ title: 'Could not open that picture', body: 'Try another screenshot.', retry: true });
      setStep('problem');
    }
  };

  if (step === 'choose') {
    return (
      <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
        <ChooseSheet onClose={onClose} onCamera={() => void startCamera()} onScreenshot={() => void pickScreenshot()} />
      </Modal>
    );
  }

  const cameraOff = problem?.title === 'Camera access is off';
  const filmMatches = ticket ? matchFilms(ticket.title, films) : [];
  const theatreMatch = ticket ? matchTheatre(ticket.theatre, theatres) : undefined;
  // When the film is in your list, show it the way you saved it.
  const shownTitle = filmMatches.length === 1 ? filmMatches[0].title : ticket?.title;
  const duplicate = ticket?.bookingId ? findByBookingId(entries, ticket.bookingId) : undefined;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        {step === 'camera' ? (
          <LinearGradient pointerEvents="none" colors={[colors.accentSoft, colors.background]} style={styles.glow} />
        ) : null}
        {step === 'camera' ? null : (
        <View style={styles.top}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={styles.close}>
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
          <Text style={[styles.heading, { color: colors.text }]}>{step === 'preview' ? 'Check the ticket' : 'Import from ticket'}</Text>
        </View>
        )}

        {step === 'camera' ? (
          <View style={[styles.body, styles.cameraBody, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.cameraIntro}>
              <Text style={[styles.cameraTitle, { color: colors.text }]}>Scan your ticket</Text>
              <Text style={[styles.cameraSub, { color: colors.textMuted }]}>
                Fit the film, date, theatre and booking ID inside the frame.
              </Text>
            </View>
            <View style={[styles.viewfinder, { borderColor: colors.borderSoft }]}>
              <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
              <View style={styles.guide} pointerEvents="none">
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />
              </View>
            </View>
            <Pressable
              onPress={() => void takePhoto()}
              accessibilityRole="button"
              accessibilityLabel="Take photo"
              style={({ pressed }) => [styles.shutterOuter, styles.shutterAlone, { borderColor: colors.accent }, pressed && { opacity: 0.8 }]}
            >
              <View style={[styles.shutterInner, { backgroundColor: colors.accent }]} />
            </Pressable>
            <ActionButton
              label="Upload a screenshot instead"
              icon="image-outline"
              variant="ghost"
              onPress={() => void pickScreenshot()}
              style={styles.galleryLink}
            />
          </View>
        ) : step === 'preview' && ticket ? (
          <View style={[styles.body, { paddingBottom: insets.bottom + 20 }]}>
            <ScrollView contentContainerStyle={styles.previewScroll} showsVerticalScrollIndicator={false}>
              {duplicate ? (
                <View style={[styles.dupe, { backgroundColor: `${colors.rose}1F`, borderColor: `${colors.rose}55` }]}>
                  <Ionicons name="alert-circle" size={18} color={colors.rose} />
                  <Text style={[styles.dupeText, { color: colors.rose }]}>
                    Already in your diary: “{duplicate.title}” on {formatDate(duplicate.watchedAt)}.
                  </Text>
                </View>
              ) : null}
              <View style={[styles.previewCard, { backgroundColor: colors.surface, borderColor: colors.borderSoft }]}>
                <View style={styles.ticketTop}>
                  <Poster uri={filmMatches[0]?.posterPath} title={shownTitle ?? 'Film'} width={68} radius={RADIUS.md} />
                  <View style={styles.flex}>
                    <Text style={[styles.ticketTitle, { color: shownTitle ? colors.text : colors.textMuted }]} numberOfLines={3}>
                      {shownTitle ?? 'Film not found'}
                    </Text>
                    {[ticket.language, ticket.format].filter(Boolean).length ? (
                      <Text style={[styles.ticketMeta, { color: colors.textMuted }]}>{[ticket.language, ticket.format].filter(Boolean).join(' · ')}</Text>
                    ) : null}
                    {ticket.title ? (
                      filmMatches.length ? (
                        <Chip text="In your films" tone="good" icon="checkmark-circle" />
                      ) : (
                        <Chip text="Not in your films yet" tone="warn" icon="add-circle" />
                      )
                    ) : null}
                  </View>
                </View>

                <View style={styles.tear}>
                  <View style={[styles.notch, styles.notchLeft, { backgroundColor: colors.background }]} />
                  <View style={[styles.tearLine, { borderColor: colors.border }]} />
                  <View style={[styles.notch, styles.notchRight, { backgroundColor: colors.background }]} />
                </View>

                <View style={styles.ticketBody}>
                  <View style={styles.detailRow}>
                    <Detail flex label="Date" value={ticket.date ? formatInputDate(ticket.date, 'medium') : undefined} />
                    <Detail flex label="Time" value={time12(ticket.time)} />
                  </View>
                  <View>
                    <Detail label="Theatre" value={ticket.theatre} />
                    {ticket.theatre ? (
                      theatreMatch ? (
                        <Chip text={`Matches ${theatreMatch.name}`} tone="good" icon="checkmark-circle" />
                      ) : (
                        <Chip text="New theatre, saved as typed" tone="warn" icon="information-circle" />
                      )
                    ) : null}
                  </View>
                  <View style={styles.detailRow}>
                    <Detail flex label="Screen" value={ticket.screen} />
                    <Detail flex label="Seats" value={ticket.seats} />
                  </View>
                </View>

                <View style={[styles.ticketFoot, { borderTopColor: colors.borderSoft }]}>
                  <View style={styles.flex}>
                    <Text style={[styles.detailLabel, { color: colors.textMuted }]}>Watched</Text>
                    <View style={styles.whoRow}>
                      {ticket.tickets === undefined ? (
                        <Text style={[styles.detailValue, { color: colors.textMuted }]}>—</Text>
                      ) : (
                        <>
                          <Ionicons name={ticket.tickets > 1 ? 'people-outline' : 'person-outline'} size={18} color={colors.accentText} />
                          <Text style={[styles.detailValue, { color: colors.text }]}>
                            {ticket.tickets > 1 ? `Group · ${ticket.tickets} tickets` : 'Solo · 1 ticket'}
                          </Text>
                        </>
                      )}
                    </View>
                  </View>
                  <View style={styles.amountBox}>
                    <Text style={[styles.detailLabel, { color: colors.textMuted, textAlign: 'right' }]}>Amount</Text>
                    <Text style={[styles.amount, { color: money(ticket.amount) ? colors.text : colors.textMuted }]}>{money(ticket.amount) ?? '—'}</Text>
                  </View>
                </View>

                <Text style={[styles.bookingLine, { color: colors.textMuted, backgroundColor: colors.surfaceAlt }]} selectable>
                  Booking ID  {ticket.bookingId ?? '—'}
                </Text>
              </View>
              <Text style={[styles.text, { color: colors.textMuted }]}>
                A dash means it was not found and stays empty. You can change anything in the form before saving.
              </Text>
            </ScrollView>
            <View style={styles.actions}>
              <ActionButton label="Fill the form" icon="checkmark" onPress={() => onConfirm(ticket)} />
              <ActionButton label="Try another picture" variant="outline" onPress={() => setStep('choose')} />
            </View>
          </View>
        ) : (
          <View style={[styles.body, { paddingBottom: insets.bottom + 20 }]}>
            {step === 'reading' ? (
              <View style={styles.center}>
                <ScanningPicture uri={pictureUri} />
                <Text style={[styles.title, { color: colors.text }]}>Reading your ticket</Text>
                <Text style={[styles.text, { color: colors.textMuted }]}>
                  Looking for the film, date, theatre, seats and price. This happens on your device.
                </Text>
                <View style={styles.actions}>
                  <ActionButton
                    label="Cancel"
                    variant="ghost"
                    onPress={() => {
                      readId.current += 1;
                      setStep('choose');
                    }}
                  />
                </View>
              </View>
            ) : (
              <>
                <ScrollView contentContainerStyle={styles.problemScroll} showsVerticalScrollIndicator={false}>
                  <View style={[styles.problemIcon, { backgroundColor: colors.accentSoft }]}>
                    <Ionicons name="alert-circle-outline" size={30} color={colors.accentText} />
                  </View>
                  <Text style={[styles.problemTitle, { color: colors.text }]}>{problem?.title}</Text>
                  <Text style={[styles.problemBody, { color: colors.textMuted }]}>{problem?.body}</Text>
                  {problem?.tips ? (
                    <View style={[styles.tips, { backgroundColor: colors.surface, borderColor: colors.borderSoft }]}>
                      <Text style={[styles.tipsHead, { color: colors.textMuted }]}>TRY THIS</Text>
                      {problem.tips.map((tip) => (
                        <View key={tip} style={styles.tipRow}>
                          <Ionicons name="checkmark-circle" size={18} color={colors.accentText} />
                          <Text style={[styles.tipText, { color: colors.text }]}>{tip}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  {problem?.readText ? (
                    <View style={styles.readBlock}>
                      <Pressable onPress={() => setShowRead((v) => !v)} accessibilityRole="button" style={styles.readToggle}>
                        <Text style={[styles.readToggleText, { color: colors.accentText }]}>
                          {showRead ? 'Hide what was read' : 'See what was read'}
                        </Text>
                        <Ionicons name={showRead ? 'chevron-up' : 'chevron-down'} size={16} color={colors.accentText} />
                      </Pressable>
                      {showRead ? (
                        <Text selectable style={[styles.readText, { color: colors.textMuted, backgroundColor: colors.surface, borderColor: colors.borderSoft }]}>
                          {problem.readText}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </ScrollView>
                <View style={styles.actions}>
                  {cameraOff && permission?.canAskAgain === false ? (
                    <ActionButton label="Open settings" icon="settings-outline" onPress={() => void Linking.openSettings()} />
                  ) : cameraOff ? (
                    <ActionButton label="Allow camera" icon="camera-outline" onPress={() => void startCamera()} />
                  ) : null}
                  {problem?.retry || cameraOff ? (
                    <ActionButton
                      label={problem?.retry ? 'Try another picture' : 'Upload screenshot'}
                      icon="image-outline"
                      variant={cameraOff ? 'outline' : 'primary'}
                      onPress={() => void pickScreenshot()}
                    />
                  ) : null}
                  {problem?.retry ? (
                    <ActionButton label="Scan ticket" icon="camera-outline" variant="outline" onPress={() => void startCamera()} />
                  ) : null}
                </View>
              </>
            )}
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  flex: { flex: 1 },
  sheet: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 18,
  },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: 6 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { ...TYPE.title, fontSize: 20 },
  sheetText: { ...TYPE.small, marginTop: 2 },
  sheetActions: { gap: 12, marginTop: 8 },
  sheetButton: { minHeight: 56 },
  privacy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  privacyText: { ...TYPE.small },
  optionText: { flex: 1 },
  root: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heading: { ...TYPE.title, flex: 1 },
  body: { flex: 1, paddingHorizontal: 20 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16 },
  iconCircle: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  title: { ...TYPE.title, textAlign: 'center' },
  text: { ...TYPE.body, textAlign: 'center', lineHeight: 22 },
  actions: { alignSelf: 'stretch', gap: 10, marginTop: 8 },
  problemScroll: { paddingTop: 12, paddingBottom: 16, gap: 14 },
  problemIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  problemTitle: { ...TYPE.title },
  problemBody: { ...TYPE.body, lineHeight: 22 },
  tips: { borderRadius: RADIUS.lg, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 10 },
  tipsHead: { ...TYPE.eyebrow },
  tipRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  tipText: { ...TYPE.body, flex: 1, lineHeight: 20 },
  readBlock: { gap: 8 },
  readToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  readToggleText: { ...TYPE.heading, fontSize: 14 },
  readText: { ...TYPE.small, borderRadius: RADIUS.md, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  scanFrame: { width: 260, height: 340, borderRadius: RADIUS.lg, borderWidth: 1, overflow: 'hidden' },
  scanImage: { ...StyleSheet.absoluteFill },
  scanDim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.35)' },
  scanBar: { position: 'absolute', left: 0, right: 0, top: 4, height: 3, shadowColor: '#ff6f76', shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 }, elevation: 4 },
  previewScroll: { gap: 12, paddingBottom: 12 },
  previewCard: { borderRadius: RADIUS.xl, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  ticketTop: { flexDirection: 'row', gap: 14, padding: 16, alignItems: 'center' },
  ticketTitle: { ...TYPE.title, fontSize: 22, lineHeight: 27 },
  ticketMeta: { ...TYPE.body, marginTop: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, marginTop: 8 },
  chipText: { ...TYPE.caption },
  tear: { height: 20, justifyContent: 'center' },
  tearLine: { marginHorizontal: 14, borderTopWidth: 1.5, borderStyle: 'dashed' },
  notch: { position: 'absolute', width: 20, height: 20, borderRadius: 10, top: 0 },
  notchLeft: { left: -10 },
  notchRight: { right: -10 },
  ticketBody: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 14, gap: 14 },
  detailRow: { flexDirection: 'row', gap: 12 },
  detailHalf: { flex: 1 },
  detailLabel: { ...TYPE.caption },
  detailValue: { ...TYPE.heading, marginTop: 2 },
  ticketFoot: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
  whoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  amountBox: { alignItems: 'flex-end' },
  amount: { ...TYPE.title, fontSize: 24 },
  bookingLine: { ...TYPE.small, paddingHorizontal: 16, paddingVertical: 10, textAlign: 'center' },
  dupe: { flexDirection: 'row', gap: 8, alignItems: 'center', padding: 12, borderRadius: RADIUS.md, borderWidth: 1 },
  dupeText: { ...TYPE.small, fontWeight: '700', flex: 1 },
  cameraBody: { justifyContent: 'center' },
  viewfinder: { width: '100%', maxWidth: 360, aspectRatio: 3 / 4, maxHeight: 380, alignSelf: 'center', borderRadius: RADIUS.xl, borderWidth: 1, overflow: 'hidden', backgroundColor: '#0b0b0d' },
  guide: { ...StyleSheet.absoluteFill, margin: 22 },
  corner: { position: 'absolute', width: 34, height: 34, borderColor: '#fff' },
  cornerTL: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 12 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 12 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 12 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 12 },
  cameraIntro: { alignSelf: 'stretch', gap: 4, marginBottom: 18 },
  cameraTitle: { ...TYPE.title, fontSize: 22, textAlign: 'center' },
  cameraSub: { ...TYPE.body, textAlign: 'center' },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 380 },
  shutterAlone: { alignSelf: 'center', marginTop: 24 },
  galleryLink: { alignSelf: 'center', marginTop: 12 },
  shutterOuter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 58, height: 58, borderRadius: 29 },
});
