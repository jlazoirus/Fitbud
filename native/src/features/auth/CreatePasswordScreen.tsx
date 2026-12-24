import { useRef, useState, type ComponentRef } from 'react';
import { View, type TextInput } from 'react-native';
import { useSession, type PasswordReason, type SessionUser } from '../../data/session';
import { Button, PasswordField, Text } from '../../ui';
import { AuthFrame, authStyles, Message } from './AuthFrame';
import { authErrorMessage, newPasswordErrors, PASSWORD_COPY } from './messages';

export function CreatePasswordScreen({
  reason,
  user,
}: {
  reason: PasswordReason;
  user: SessionUser;
}) {
  const { session } = useSession();
  const copy = PASSWORD_COPY[reason];
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState<ReturnType<typeof newPasswordErrors>>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmationInput = useRef<ComponentRef<typeof TextInput>>(null);

  async function submit() {
    if (busy) return;
    const next = newPasswordErrors(password, confirmation);
    setErrors(next);
    setFailure('');
    if (next.password) return passwordInput.current?.focus();
    if (next.confirmation) return confirmationInput.current?.focus();
    setBusy(true);
    try {
      await session.setPassword(password);
    } catch (error) {
      setFailure(authErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame title={copy.title} body={copy.body}>
      {/* La cuenta a la vista: quien abre un enlace sabe de quién es antes de seguir. */}
      {user.email ? <Text variant="bodyStrong">{user.email}</Text> : null}
      <View style={authStyles.form}>
        <PasswordField
          ref={passwordInput}
          purpose="new"
          label="Nueva contraseña"
          hint="Al menos 8 caracteres."
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          editable={!busy}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => confirmationInput.current?.focus()}
        />
        <PasswordField
          ref={confirmationInput}
          purpose="new"
          label="Confirmar contraseña"
          value={confirmation}
          onChangeText={setConfirmation}
          error={errors.confirmation}
          editable={!busy}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
        />
        {failure ? <Message tone="bad">{failure}</Message> : null}
        <Button
          label={busy ? 'Guardando…' : copy.cta}
          busy={busy}
          fullWidth
          onPress={() => void submit()}
        />
      </View>
      <Button
        label="Cancelar y cerrar sesión"
        variant="ghost"
        fullWidth
        disabled={busy}
        onPress={() => void session.signOut()}
      />
    </AuthFrame>
  );
}
