import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSession } from '../../data/session';
import { Button, Field } from '../../ui';
import { AuthFrame, authStyles, Message } from './AuthFrame';
import { authErrorMessage, emailError } from './messages';

export function ForgotPasswordScreen() {
  const { session } = useSession();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [busy, setBusy] = useState(false);

  const back = (
    <Button
      label="Volver a iniciar sesión"
      variant="ghost"
      fullWidth
      disabled={busy}
      onPress={() => router.dismissTo('/iniciar-sesion')}
    />
  );

  async function submit() {
    if (busy) return;
    const address = email.trim();
    const invalid = emailError(address);
    setError(invalid);
    setFailure('');
    if (invalid) return;
    setBusy(true);
    try {
      await session.requestPasswordReset(address);
      setSentTo(address);
    } catch (cause) {
      setFailure(authErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  if (sentTo) {
    // No confirma si la cuenta existe: solo quien abre el correo lo sabe.
    return (
      <AuthFrame
        title="Revisa tu correo"
        body={`Si ${sentTo} tiene una cuenta, recibirás un enlace para crear una nueva contraseña. Ábrelo en este teléfono.`}
      >
        {back}
      </AuthFrame>
    );
  }

  return (
    <AuthFrame
      title="Recupera tu contraseña"
      body="Escribe el correo de tu cuenta y te enviaremos un enlace para crear una nueva."
    >
      <View style={authStyles.form}>
        <Field
          label="Correo"
          value={email}
          onChangeText={setEmail}
          error={error}
          editable={!busy}
          placeholder="tu@correo.com"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="username"
          keyboardType="email-address"
          returnKeyType="send"
          onSubmitEditing={() => void submit()}
        />
        {failure ? <Message tone="bad">{failure}</Message> : null}
        <Button
          label={busy ? 'Enviando…' : 'Enviar enlace'}
          busy={busy}
          fullWidth
          onPress={() => void submit()}
        />
      </View>
      {back}
    </AuthFrame>
  );
}
