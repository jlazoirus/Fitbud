import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Field, type FieldProps } from './Field';
import { Icon } from './Icon';
import { colors, radii, touchTarget } from './tokens';

type PasswordFieldProps = Omit<FieldProps, 'secureTextEntry' | 'accessory'> & {
  /** `new` para crear o cambiar contraseña (sugerencia del gestor de contraseñas). */
  purpose?: 'current' | 'new';
};

/**
 * Contraseña con botón para mostrarla u ocultarla: equivalente de `passwordField()` y
 * `togglePasswordVisibility()` (REQ-113), con las mismas etiquetas.
 */
export function PasswordField({ purpose = 'current', ...field }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <Field
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      autoComplete={purpose === 'new' ? 'new-password' : 'current-password'}
      textContentType={purpose === 'new' ? 'newPassword' : 'password'}
      {...field}
      secureTextEntry={!visible}
      accessory={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          accessibilityState={{ selected: visible }}
          onPress={() => setVisible((v) => !v)}
          hitSlop={4}
          style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
        >
          <Icon name={visible ? 'eyeOff' : 'eye'} size={20} color={colors.muted} />
        </Pressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  toggle: {
    width: touchTarget,
    height: touchTarget,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },
  pressed: { backgroundColor: colors.surface2 },
});
