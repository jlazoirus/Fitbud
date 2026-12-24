import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors } from './tokens';

type MacroRingProps = {
  /** Avance 0..1 (se acota). */
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  /** Contenido centrado: cifra y rótulo. */
  children?: ReactNode;
  /** Lo que se anuncia, p. ej. «Calorías: 1.450 de 2.100». */
  accessibilityLabel: string;
  testID?: string;
};

/** Geometría del anillo; exportada para probarla sin renderizar. */
export function ringGeometry(progress: number, size: number, strokeWidth: number) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const p = Number.isFinite(progress) ? Math.min(Math.max(progress, 0), 1) : 0;
  return { radius, circumference, offset: circumference * (1 - p), progress: p };
}

/** Anillo de progreso (`ring()` de la web): pista + arco redondeado desde las 12. */
export function MacroRing({
  progress,
  size = 128,
  strokeWidth = 12,
  color = colors.accent2,
  trackColor = colors.surface3,
  children,
  accessibilityLabel,
  testID,
}: MacroRingProps) {
  const { radius, circumference, offset, progress: p } = ringGeometry(progress, size, strokeWidth);
  const center = size / 2;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(p * 100) }}
      style={{ width: size, height: size }}
      testID={testID}
    >
      <Svg width={size} height={size} style={styles.rotated}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        {p > 0 ? (
          <Circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={offset}
          />
        ) : null}
      </Svg>
      <View style={styles.center} importantForAccessibility="no-hide-descendants">
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rotated: { transform: [{ rotate: '-90deg' }] },
  center: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
