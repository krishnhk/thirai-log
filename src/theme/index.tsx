import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, type TextStyle } from 'react-native';
import { DATA_FILES, readJson, updateJson } from '../lib/storage';

export type ThemeMode = 'light' | 'dark';

/** The two themes you can choose in Settings > Appearance. */
export type ThemeName = 'desk-dark' | 'desk-light';

export interface ThemeColors {
  background: string;
  backgroundAlt: string;
  surface: string;
  /** The bottom colour of a card's soft gradient (the same as `surface` in the flat themes). */
  surfaceFade: string;
  surfaceAlt: string;
  border: string;
  borderSoft: string;
  text: string;
  textMuted: string;
  textDim: string;
  accent: string;
  /** The red for small text and icons: lighter than the fill on dark, darker on light, so it reads at 4.5 to 1. */
  accentText: string;
  accentSoft: string;
  onAccent: string;
  gold: string;
  goldSoft: string;
  coral: string;
  coralSoft: string;
  coralInk: string;
  sage: string;
  sageSoft: string;
  sageInk: string;
  teal: string;
  blue: string;
  rose: string;
  overlay: string;
  nav: string;
  /** The edge of the floating tab bar, stronger than a card border so the bar never blends into the cards. */
  navBorder: string;
  navActive: string;
  navText: string;
  navTextMuted: string;
  primary: string;
  primaryText: string;
  /** Colour of shadows. */
  shadow: string;
  /** The quiet fill for charts: the bars that are not picked. */
  tint: string;
  /** Small icons that sit softly on a card (for example Solo and Group in the Diary). */
  iconSoft: string;
  /** Watchlist status colours. */
  statusPlanned: string;
  statusWatched: string;
  statusSkipped: string;
}

export const SPACE = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 36,
} as const;

export const RADIUS = {
  sm: 8,
  md: 10,
  lg: 14,
  xl: 18,
  pill: 999,
} as const;

/** Editorial serif used for display type and large numbers. */
export const SERIF = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
}) as string;

/** The rounded display face (same as the logo) used for every figure in the app. Loaded in app/_layout. */
export const NUMBER_FONT = 'Righteous_400Regular';

/** One scale for the whole app, so screens stop inventing font sizes. */
export const TYPE = {
  display: { fontFamily: SERIF, fontSize: 30, fontWeight: '700', letterSpacing: -0.8 },
  title: { fontFamily: SERIF, fontSize: 24, fontWeight: '700', letterSpacing: -0.5 },
  heading: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  body: { fontSize: 14, fontWeight: '500', lineHeight: 20 },
  small: { fontSize: 12.5, fontWeight: '500', lineHeight: 18 },
  caption: { fontSize: 12, fontWeight: '600', letterSpacing: 0.1 },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  number: {
    fontFamily: NUMBER_FONT,
    fontSize: 28,
    fontWeight: '400',
    letterSpacing: 0,
    fontVariant: ['tabular-nums'],
  },
} as const;

/** Dark: soft charcoal (not near-black) with slate cards, one red accent for actions and the picked item, quiet borders. */
const DESK_DARK: ThemeColors = {
  background: '#1f2022',
  backgroundAlt: '#34353a',
  surface: '#2d2e33',
  surfaceFade: '#2d2e33',
  surfaceAlt: '#34353a',
  border: '#4a4b52',
  borderSoft: '#3d3e45',
  text: '#f7f7f8',
  textMuted: '#a8a8b0',
  textDim: '#85858e',
  accentText: '#ff6f76',
  accent: '#d63a40',
  accentSoft: 'rgba(214,58,64,0.18)',
  onAccent: '#FFFFFF',
  gold: '#d63a40',
  goldSoft: 'rgba(214,58,64,0.18)',
  coral: '#d63a40',
  coralSoft: '#37383e',
  coralInk: '#f7f7f8',
  sage: '#4fcf8c',
  sageSoft: 'rgba(79,207,140,0.14)',
  sageInk: '#c4efd8',
  teal: '#4fcf8c',
  blue: '#a8a8b0',
  rose: '#ff6b72',
  overlay: 'rgba(0,0,0,0.6)',
  nav: '#34353a',
  navBorder: '#54555d',
  navActive: '#ff4d55',
  navText: '#FFFFFF',
  navTextMuted: '#a8a8b0',
  primary: '#d63a40',
  primaryText: '#FFFFFF',
  shadow: '#000000',
  tint: '#404148',
  iconSoft: '#c9c9d1',
  statusPlanned: '#a8a8b0',
  statusWatched: '#4fcf8c',
  statusSkipped: '#a8a8b0',
};

/** ThiraiDesk light: white and slate with the slightly deeper red. */
const DESK_LIGHT: ThemeColors = {
  background: '#f7f7f9',
  backgroundAlt: '#ececf0',
  surface: '#ffffff',
  surfaceFade: '#ffffff',
  surfaceAlt: '#f2f2f5',
  border: '#c2c2ca',
  borderSoft: '#d4d4db',
  text: '#18181b',
  textMuted: '#4f4f58',
  textDim: '#75757f',
  accentText: '#b8232c',
  accent: '#d62f38',
  accentSoft: 'rgba(214,47,56,0.09)',
  onAccent: '#FFFFFF',
  gold: '#d62f38',
  goldSoft: 'rgba(214,47,56,0.12)',
  coral: '#d62f38',
  coralSoft: '#eeeef2',
  coralInk: '#18181b',
  sage: '#167a42',
  sageSoft: 'rgba(22,122,66,0.1)',
  sageInk: '#14633a',
  teal: '#167a42',
  blue: '#6b6b75',
  rose: '#c4262e',
  overlay: 'rgba(15,23,42,0.45)',
  nav: '#ffffff',
  navBorder: '#c4c4cc',
  navActive: '#d62f38',
  navText: '#FFFFFF',
  navTextMuted: '#4f4f58',
  primary: '#d62f38',
  primaryText: '#FFFFFF',
  shadow: '#0f172a',
  tint: '#e1e1e7',
  iconSoft: '#5a5a64',
  statusPlanned: '#6b6b75',
  statusWatched: '#167a42',
  statusSkipped: '#6b6b75',
};

interface ThemeDefinition {
  label: string;
  hint: string;
  mode: ThemeMode;
  colors: ThemeColors;
}

export const THEMES: Record<ThemeName, ThemeDefinition> = {
  'desk-dark': { label: 'Dark', hint: 'Charcoal with a red accent', mode: 'dark', colors: DESK_DARK },
  'desk-light': { label: 'Light', hint: 'White and slate with a red accent', mode: 'light', colors: DESK_LIGHT },
};

export const THEME_ORDER: ThemeName[] = ['desk-dark', 'desk-light'];
const DEFAULT_THEME: ThemeName = 'desk-dark';

interface ThemeContextValue {
  mode: ThemeMode;
  colors: ThemeColors;
  name: ThemeName;
  /** Switches the theme and remembers the choice. */
  setTheme: (name: ThemeName) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: THEMES[DEFAULT_THEME].mode,
  colors: THEMES[DEFAULT_THEME].colors,
  name: DEFAULT_THEME,
  setTheme: () => {},
});

function isThemeName(value: unknown): value is ThemeName {
  // An older saved "classic" choice is no longer offered, so it falls back to the default (dark).
  return value === 'desk-dark' || value === 'desk-light';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [name, setName] = useState<ThemeName>(DEFAULT_THEME);

  // The saved choice is applied as soon as it has been read (the splash screen covers the short wait).
  useEffect(() => {
    let active = true;
    readJson<{ theme?: unknown }>(DATA_FILES.settings, {})
      .then((saved) => {
        if (active && isThemeName(saved?.theme)) setName(saved.theme);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setTheme = useCallback((next: ThemeName) => {
    setName(next);
    updateJson<Record<string, unknown>>(DATA_FILES.settings, {}, (current) => ({ ...current, theme: next })).catch(
      () => {
        // The theme still changes for this visit; it just will not be remembered.
      }
    );
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ mode: THEMES[name].mode, colors: THEMES[name].colors, name, setTheme }),
    [name, setTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

// Removes the browser focus outline on text inputs (web preview). No effect on phones.
export const INPUT_RESET = { outlineStyle: 'none', outlineWidth: 0 } as unknown as TextStyle;

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
