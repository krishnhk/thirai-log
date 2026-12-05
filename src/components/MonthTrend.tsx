import React, { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSplashDone } from '../lib/splashGate';
import { useTheme } from '../theme';

interface MonthTrendProps {
  /** One number per month, for example the movies watched. */
  values: number[];
  /**
   * Optional second number per month, stacked on top of the first in a lighter shade (for example repeat visits
   * on top of first-time movies). The bars then show values + extra.
   */
  extra?: number[];
  /** Shade of the stacked part on the bars that are not picked. */
  extraColor?: string;
  /** Shade of the stacked part on the picked bar. */
  extraActiveColor?: string;
  labels: string[];
  selectedIndex: number;
  onSelect: (index: number) => void;
  /** Colour of the bars that are not picked (a light shade of the accent). */
  color: string;
  /** Height of the bar area. */
  height?: number;
  /** Fill the height the parent has left instead of using a fixed height (the bars then scale to it). */
  fill?: boolean;
}

const BAR_WIDTH = 18;
const MIN_BAR = 4;

/**
 * "Rounded bars": one soft pill-shaped bar per month, the picked month in the accent colour. Tap a bar
 * (anywhere in its column) or a month name to pick a month. No axis and no gridlines.
 */
export function MonthTrend({
  values,
  extra,
  extraColor,
  extraActiveColor,
  labels,
  selectedIndex,
  onSelect,
  color,
  height = 92,
  fill,
}: MonthTrendProps) {
  const { colors } = useTheme();
  const totals = values.map((value, index) => value + (extra?.[index] ?? 0));
  const max = Math.max(1, ...totals);

  // When the card first appears the bars rise from nothing to their heights, one after another from January.
  const [grow] = useState(() => values.map(() => new Animated.Value(0)));
  const splashDone = useSplashDone();
  useEffect(() => {
    // Wait for the splash to finish, so the bars rise on a visible screen.
    if (!splashDone) return undefined;
    const animation = Animated.stagger(
      35,
      grow.map((value) =>
        Animated.timing(value, {
          toValue: 1,
          duration: 700,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        })
      )
    );
    animation.start();
    return () => animation.stop();
  }, [grow, splashDone]);

  return (
    <View style={fill ? styles.fillWrap : undefined}>
      <View style={[styles.bars, fill ? styles.barsFill : { height }]}>
        {values.map((value, index) => {
          const active = index === selectedIndex;
          // A share of the bar area, so the bars follow the height the card is given.
          const stacked = extra?.[index] ?? 0;
          const target = Math.round(((value + stacked) / max) * 94);
          const barHeight = (grow[index] ?? new Animated.Value(1)).interpolate({
            inputRange: [0, 1],
            outputRange: ['0%', `${target}%`],
          });
          return (
            <Pressable
              key={`bar-${index}`}
              onPress={() => onSelect(index)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${labels[index]}: ${value}${stacked > 0 ? `, plus ${stacked} repeat` : ''}`}
              style={styles.column}
            >
              <Animated.View
                style={{
                  width: BAR_WIDTH,
                  height: barHeight,
                  minHeight: MIN_BAR,
                  borderRadius: BAR_WIDTH / 2,
                  overflow: 'hidden',
                  backgroundColor: active ? colors.accent : color,
                  opacity: 1,
                }}
              >
                {stacked > 0 ? (
                  <View
                    style={{
                      flex: stacked,
                      backgroundColor: active ? extraActiveColor ?? colors.accent : extraColor ?? color,
                    }}
                  />
                ) : null}
                {stacked > 0 ? <View style={{ flex: Math.max(value, 0.01) }} /> : null}
              </Animated.View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.labels}>
        {labels.map((label, index) => {
          const active = index === selectedIndex;
          return (
            <Pressable
              key={`${label}-${index}`}
              onPress={() => onSelect(index)}
              hitSlop={{ top: 8, bottom: 8 }}
              accessible={false}
              style={styles.labelCell}
            >
              <Text
                style={[
                  styles.label,
                  { color: active ? colors.text : colors.textMuted, fontWeight: active ? '800' : '600' },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fillWrap: {
    flex: 1,
  },
  barsFill: {
    flex: 1,
    minHeight: 48,
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  column: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  labels: {
    flexDirection: 'row',
    marginTop: 4,
  },
  labelCell: {
    flex: 1,
    alignItems: 'center',
  },
  label: {
    fontSize: 10.5,
    lineHeight: 13,
  },
});
