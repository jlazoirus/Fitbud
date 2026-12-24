import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { colors, contentMaxWidth, spacing } from './tokens';

type ScreenProps = {
  children: ReactNode;
  /** Por defecto la pantalla se desplaza; `false` para listas virtualizadas propias. */
  scroll?: boolean;
  /**
   * Bordes con área segura. Bajo la barra de pestañas se omite `bottom`: la barra
   * ya lo respeta (equivale a `--tabs-clearance` de la web).
   */
  edges?: Edge[];
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Contenedor de pantalla: fondo carbón, áreas seguras y la misma columna centrada de
 * 560 pt de la web (`#app`), para tablets y pantallas anchas.
 */
export function Screen({
  children,
  scroll = true,
  edges = ['top', 'right', 'bottom', 'left'],
  contentStyle,
  testID,
}: ScreenProps) {
  return (
    <SafeAreaView edges={edges} style={styles.screen} testID={testID}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.column, contentStyle]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentInsetAdjustmentBehavior="never"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.column, styles.fill, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
  column: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
});
