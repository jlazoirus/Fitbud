import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { textTones, typography, type TextTone, type TypographyVariant } from './tokens';

export type TextProps = RNTextProps & {
  variant?: TypographyVariant;
  tone?: TextTone;
  align?: 'left' | 'center' | 'right';
};

/**
 * Texto de Evolv. `display` y `title` se anuncian como encabezado. Respeta el tamaño
 * de letra del sistema; los títulos grandes se limitan para no romper la columna.
 */
export function Text({
  variant = 'body',
  tone = 'default',
  align,
  style,
  accessibilityRole,
  maxFontSizeMultiplier,
  ...rest
}: TextProps) {
  const isHeader = variant === 'display' || variant === 'title';
  const isLarge = variant === 'display' || variant === 'number';
  return (
    <RNText
      accessibilityRole={accessibilityRole ?? (isHeader ? 'header' : undefined)}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? (isLarge ? 1.4 : 2)}
      style={[
        typography[variant],
        { color: textTones[tone] },
        align && { textAlign: align },
        style,
      ]}
      {...rest}
    />
  );
}
