import { StyleSheet, View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { Text } from './Text';
import { colors, fontFamilies } from './tokens';

/**
 * Marca Evolv (REQ-180/189): tres chevrons ascendentes lima sobre carbón. Mismo dibujo
 * que `brandMark()` de la web y los íconos de la app.
 */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 512 512"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Rect width={512} height={512} rx={112} fill={colors.surface2} />
      <G
        transform="translate(0 35)"
        fill="none"
        stroke={colors.accent}
        strokeWidth={46}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M146 352 L256 262 L366 352" strokeOpacity={0.35} />
        <Path d="M146 266 L256 176 L366 266" strokeOpacity={0.65} />
        <Path d="M146 180 L256 90 L366 180" />
      </G>
    </Svg>
  );
}

/** Marca + nombre en minúsculas con la «v» final en lima (`brandWordmark()`). */
export function BrandLockup({ size = 28 }: { size?: number }) {
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel="Evolv">
      <BrandMark size={size} />
      <Text style={[styles.word, { fontSize: size * 0.72, lineHeight: size }]}>
        evol<Text style={[styles.word, styles.v, { fontSize: size * 0.72 }]}>v</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  word: { fontFamily: fontFamilies.display, color: colors.text, letterSpacing: -0.5 },
  v: { color: colors.accent },
});
