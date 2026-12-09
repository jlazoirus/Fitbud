import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from './Icon';
import { Text } from './Text';
import { colors, radii, spacing, touchTarget, type TextTone } from './tokens';

export type ChipTone = 'neutral' | 'accent' | 'data' | 'warn';

type ChipProps = {
  label: string;
  /** Con `onPress` la ficha es seleccionable (`.chip-check`). */
  onPress?: () => void;
  selected?: boolean;
  /** Ficha informativa (`.badge`): tipo de día, estado. */
  tone?: ChipTone;
  disabled?: boolean;
  testID?: string;
};

const TONES: Record<ChipTone, { bg: string; tone: TextTone }> = {
  neutral: { bg: colors.surface3, tone: 'muted' },
  accent: { bg: colors.accentDim, tone: 'accent' },
  data: { bg: colors.accent2Dim, tone: 'data' },
  warn: { bg: colors.warnDim, tone: 'warn' },
};

/** Ficha: seleccionable (filtros, opciones múltiples) o informativa (insignia). */
export function Chip({
  label,
  onPress,
  selected = false,
  tone = 'neutral',
  disabled,
  testID,
}: ChipProps) {
  if (!onPress) {
    const t = TONES[tone];
    return (
      <View style={[styles.badge, { backgroundColor: t.bg }]} testID={testID}>
        <Text variant="eyebrow" tone={t.tone} style={styles.badgeText}>
          {label}
        </Text>
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.selected,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {selected ? <Icon name="check" size={16} color={colors.accent} /> : null}
      <Text variant="label" tone={selected ? 'default' : 'muted'}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surface3,
    borderWidth: 1,
    borderColor: colors.border2,
    alignSelf: 'flex-start',
  },
  selected: { backgroundColor: colors.accentDim, borderColor: colors.borderAccent },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  badgeText: { letterSpacing: 0.44 },
});
