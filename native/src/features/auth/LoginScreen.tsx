import { useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { View, type TextInput } from 'react-native';
import { useSession } from '../../data/session';
import { Button, Field, PasswordField } from '../../ui';
import { AuthFrame, authStyles, Message } from './AuthFrame';
import { authErrorMessage, emailError, NOTICES } from './messages';

export function LoginScreen() {
  const { state, session } = useSession();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const [noticeSeen, setNoticeSeen] = useState(false);
  const emailInput = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const noticeId = state.status === 'signed_out' && !noticeSeen ? state.notice : undefined;
  const notice = noticeId ? NOTICES[noticeId] : undefined;

  async function submit() {
    if (busy) return;
    const address = email.trim();
    const next = {
      email: emailError(address),
      password: password ? undefined : 'Escribe tu contraseña',
    };
    setErrors(next);
    setFailure('');
    setNoticeSeen(true);
    if (next.email) return emailInput.current?.focus();
    if (next.password) return passwordInput.current?.focus();
    setBusy(true);
    try {
      await session.signIn(address, password);
    } catch (error) {
      setFailure(authErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame title="Inicia sesión para continuar" testID="login">
      {notice ? <Message tone={notice.tone}>{notice.text}</Message> : null}
      {noticeId === 'link_offline' ? (
        <Button
          label="Reintentar"
          variant="secondary"
          fullWidth
          onPress={() => void session.retryLink()}
        />
      ) : null}
      <View style={authStyles.form}>
        <Field
          ref={emailInput}
          label="Correo"
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          editable={!busy}
          placeholder="tu@correo.com"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="username"
          keyboardType="email-address"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => passwordInput.current?.focus()}
        />
        <PasswordField
          ref={passwordInput}
          label="Contraseña"
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          editable={!busy}
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
        />
        {failure ? <Message tone="bad">{failure}</Message> : null}
        <Button
          label={busy ? 'Iniciando sesión…' : 'Entrar'}
          busy={busy}
          fullWidth
          onPress={() => void submit()}
        />
      </View>
      <View style={authStyles.actions}>
        <Button
          label="Olvidé mi contraseña"
          variant="ghost"
          fullWidth
          disabled={busy}
          onPress={() => router.push('/olvide-contrasena')}
        />
        <Button
          label="No tengo cuenta"
          variant="ghost"
          fullWidth
          disabled={busy}
          onPress={() => router.push('/sin-cuenta')}
        />
      </View>
    </AuthFrame>
  );
}
