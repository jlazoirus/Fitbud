import { useId, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { Text } from './Text';
import { colors, radii, spacing, typography } from './tokens';

export type FieldProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  label: string;
  /** Ayuda bajo el campo (`.field-note`). */
  hint?: string;
  /** Error de validación (`.field-error`, REQ-398): se anuncia y marca el campo. */
  error?: string;
  /** Contenido a la derecha dentro del campo (p. ej. el botón de `PasswordField`). */
  accessory?: ReactNode;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

/** Campo de texto con etiqueta visible (`.field`). */
export function Field({
  label,
  hint,
  error,
  accessory,
  onFocus,
  onBlur,
  editable = true,
  ref,
  ...input
}: FieldProps) {
  const [focused, setFocused] = useState(false);
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <View style={styles.field}>
      <Text variant="label" tone="muted" nativeID={`${id}-label`}>
        {label}
      </Text>
      <View
        style={[
          styles.box,
          focused && styles.focused,
          error != null && styles.invalid,
          !editable && styles.readOnly,
        ]}
      >
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityLabelledBy={`${id}-label`}
          accessibilityHint={error ?? hint}
          aria-describedby={describedBy}
          aria-invalid={error != null}
          editable={editable}
          placeholderTextColor={colors.muted2}
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          keyboardAppearance="dark"
          maxFontSizeMultiplier={2}
          style={styles.input}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          {...input}
        />
        {accessory}
      </View>
      {error ? (
        <Text
          variant="caption"
          tone="bad"
          nativeID={`${id}-error`}
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="muted" nativeID={`${id}-hint`}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  box: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface3,
    borderWidth: 1,
    borderColor: colors.border2,
    borderRadius: radii.sm,
  },
  focused: { borderColor: colors.accent },
  invalid: { borderColor: colors.bad },
  readOnly: { opacity: 0.6 },
  input: {
    ...typography.body,
    // 16 pt evita el zoom de iOS al enfocar y coincide con los campos del perfil web.
    fontSize: 16,
    flex: 1,
    color: colors.text,
    paddingHorizontal: spacing.sm,
    paddingVertical: 12,
  },
});
