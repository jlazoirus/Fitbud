import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { colors, radii, spacing, touchTarget, type TextTone } from './tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  /** `compact` reduce el relleno, nunca el objetivo táctil de 44 pt. */
  size?: 'regular' | 'compact';
  icon?: IconName;
  disabled?: boolean;
  /** Acción en curso (REQ-382): muestra un indicador y bloquea toques repetidos. */
  busy?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

const VARIANTS: Record<ButtonVariant, { container: ViewStyle; tone: TextTone; iconColor: string }> =
  {
    primary: {
      container: { backgroundColor: colors.accent },
      tone: 'onAccent',
      iconColor: colors.onAccent,
    },
    secondary: {
      container: { backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border2 },
      tone: 'default',
      iconColor: colors.text,
    },
    ghost: {
      container: { backgroundColor: 'transparent' },
      tone: 'accent',
      iconColor: colors.accent,
    },
    danger: {
      container: {
        backgroundColor: colors.badDim,
        borderWidth: 1,
        borderColor: 'rgba(239,68,68,0.32)',
      },
      tone: 'bad',
      iconColor: colors.badText,
    },
  };

/** Botón píldora (`.btn` / `.btn-accent`). Mínimo 44 pt de alto en cualquier tamaño. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'regular',
  icon,
  disabled = false,
  busy = false,
  fullWidth = false,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const v = VARIANTS[variant];
  const inactive = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        size === 'compact' ? styles.compact : styles.regular,
        v.container,
        fullWidth && styles.fullWidth,
        disabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={v.iconColor} />
      ) : icon ? (
        <Icon name={icon} size={18} color={v.iconColor} />
      ) : null}
      <Text variant="button" tone={v.tone} numberOfLines={2} align="center">
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: touchTarget,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
  },
  regular: { minHeight: 48, paddingHorizontal: 20, paddingVertical: 12 },
  compact: { paddingHorizontal: 14, paddingVertical: 8 },
  fullWidth: { alignSelf: 'stretch' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
});
