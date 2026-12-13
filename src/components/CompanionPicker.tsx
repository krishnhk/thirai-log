import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RADIUS, TYPE, useTheme } from '../theme';
import type { Companion } from '../lib/library';

interface CompanionPickerProps {
  /** Nothing is pre-selected: undefined means the question has not been answered. */
  value?: Companion;
  onChange: (value: Companion) => void;
  /** Validation message, shown in red under the options. */
  error?: string | null;
  /** Neutral helper line under the options, for example why nothing is selected. */
  hint?: string | null;
}

const OPTIONS: { value: Companion; label: string; sub: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
  { value: 'alone', label: 'Solo', sub: 'Just me', icon: 'person' },
  { value: 'company', label: 'Group', sub: 'With others', icon: 'people' },
];

/** Required two-option control: "Who did you watch with?" */
export function CompanionPicker({ value, onChange, error, hint }: CompanionPickerProps) {
  const { colors } = useTheme();

  return (
    <View>
      <Text style={[styles.label, { color: colors.text }]}>
        Who did you watch with?<Text style={{ color: colors.rose }}> *</Text>
      </Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {OPTIONS.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, checked: active }}
              accessibilityLabel={option.label}
              style={[
                styles.card,
                {
                  backgroundColor: active ? colors.accentSoft : colors.surface,
                  borderColor: active ? colors.accent : error ? colors.rose : colors.borderSoft,
                },
              ]}
            >
              <View style={[styles.badge, { backgroundColor: active ? colors.accent : colors.surfaceAlt }]}>
                <Ionicons name={option.icon} size={18} color={active ? '#fff' : colors.textMuted} />
              </View>
              <View style={styles.texts}>
                <Text style={[styles.itemLabel, { color: active ? colors.text : colors.textMuted }]} numberOfLines={1}>
                  {option.label}
                </Text>
                <Text style={[styles.sub, { color: active ? colors.accentText : colors.textMuted }]} numberOfLines={1}>
                  {option.sub}
                </Text>
              </View>
              {active ? <Ionicons name="checkmark-circle" size={18} color={colors.accent} /> : <View style={[styles.ring, { borderColor: colors.border }]} />}
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <View style={styles.messageRow} accessibilityRole="alert">
          <Ionicons name="alert-circle" size={13} color={colors.rose} />
          <Text style={[styles.message, { color: colors.rose }]}>{error}</Text>
        </View>
      ) : hint ? (
        <Text style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    ...TYPE.caption,
    fontWeight: '800',
    marginBottom: 6,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  card: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: RADIUS.lg,
    borderWidth: 1.5,
  },
  badge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
    minWidth: 0,
  },
  itemLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  sub: {
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 1,
  },
  ring: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 4,
    marginTop: 6,
  },
  message: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 16,
    fontWeight: '600',
  },
  hint: {
    ...TYPE.small,
    marginTop: 6,
  },
});
