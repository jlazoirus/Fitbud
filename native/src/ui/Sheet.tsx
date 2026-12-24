import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from './Icon';
import { Text } from './Text';
import { colors, contentMaxWidth, radii, spacing, touchTarget } from './tokens';

type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** Texto breve bajo el título. */
  description?: string;
  children?: ReactNode;
  /** Botones al pie, siempre visibles sobre el área segura. */
  footer?: ReactNode;
  testID?: string;
};

/**
 * Hoja inferior (`.overlay` + `.sheet`). Se cierra con el botón, tocando el fondo o con
 * el gesto/botón "atrás" del sistema. Ocupa como máximo el 88 % del alto.
 */
export function Sheet({
  visible,
  onClose,
  title,
  description,
  children,
  footer,
  testID,
}: SheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
      testID={testID}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          importantForAccessibility="no"
          accessibilityElementsHidden
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              paddingBottom: Math.max(spacing.lg, insets.bottom + spacing.xs),
              paddingLeft: Math.max(spacing.lg, insets.left),
              paddingRight: Math.max(spacing.lg, insets.right),
            },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text variant="title">{title}</Text>
              {description ? (
                <Text variant="caption" tone="muted">
                  {description}
                </Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
            >
              <Icon name="close" size={20} color={colors.muted} />
            </Pressable>
          </View>
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    width: '100%',
    maxWidth: contentMaxWidth,
    maxHeight: '88%',
    alignSelf: 'center',
    backgroundColor: colors.surface2,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.border2,
    paddingTop: spacing.xs,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: -12 },
    elevation: 16,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.border2,
    marginBottom: spacing.xs,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  headerText: { flex: 1, gap: 2, paddingTop: 10 },
  close: {
    width: touchTarget,
    height: touchTarget,
    marginRight: -10,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closePressed: { backgroundColor: colors.surface3 },
  body: { flexGrow: 0 },
  bodyContent: { paddingTop: spacing.sm, gap: spacing.sm },
  footer: { paddingTop: spacing.md, gap: spacing.xs },
});
