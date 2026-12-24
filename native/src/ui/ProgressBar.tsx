import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { colors, macroColors, radii, spacing } from './tokens';

/** Porcentaje 0..100 acotado, como `pctW()` de la web. */
export function clampPercent(value: number, goal: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(goal) || goal <= 0) return 0;
  return Math.max(0, Math.min(100, (value / goal) * 100));
}

type ProgressBarProps = {
  /** Avance 0..1. */
  progress: number;
  color?: string;
  height?: number;
  /** Etiqueta para lectores de pantalla; sin ella la barra es decorativa. */
  accessibilityLabel?: string;
  testID?: string;
};

/** Barra de progreso (`.bar > i`). */
export function ProgressBar({
  progress,
  color = colors.accent,
  height = 8,
  accessibilityLabel,
  testID,
}: ProgressBarProps) {
  const pct = Math.round(clampPercent(progress, 1));
  return (
    <View
      accessible={accessibilityLabel != null}
      accessibilityRole={accessibilityLabel ? 'progressbar' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityLabel ? { min: 0, max: 100, now: pct } : undefined}
      style={[styles.track, { height }]}
      testID={testID}
    >
      <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
    </View>
  );
}

type MacroMeterProps = {
  label: string;
  value: number;
  goal: number;
  unit?: string;
  color?: string;
  /** Abre la explicación del macro (como `showMacroInfo()` en la web). */
  onPress?: () => void;
  testID?: string;
};

/** Medidor de macro: etiqueta, valor/meta y barra (`macroMeter()`). */
export function MacroMeter({
  label,
  value,
  goal,
  unit = 'g',
  color = macroColors.protein,
  onPress,
  testID,
}: MacroMeterProps) {
  const summary = `${Math.round(value)}/${Math.round(goal)} ${unit}`;
  const body = (
    <>
      <View style={styles.top}>
        <Text variant="label">{label}</Text>
        <Text variant="label" tone="subtle" style={styles.num}>
          {summary}
        </Text>
      </View>
      <ProgressBar progress={goal > 0 ? value / goal : 0} color={color} />
    </>
  );
  const a11yLabel = `${label}: ${Math.round(value)} de ${Math.round(goal)} ${unit === 'g' ? 'gramos' : unit}`;
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={a11yLabel} style={styles.meter} testID={testID}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityHint="Muestra qué es y para qué sirve"
      onPress={onPress}
      style={({ pressed }) => [styles.meter, styles.tappable, pressed && styles.pressed]}
      testID={testID}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    backgroundColor: colors.surface3,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: radii.pill },
  meter: { gap: 5 },
  tappable: { minHeight: 44, justifyContent: 'center', borderRadius: 6 },
  pressed: { opacity: 0.75 },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: spacing.xs,
  },
  num: { fontVariant: ['tabular-nums'] },
});
