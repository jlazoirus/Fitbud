import type { PasswordReason, SessionNotice } from '../../data/session';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Mismas validaciones y textos que `authEmailError()` y `finishPasswordRecovery()`.
export function emailError(email: string): string | undefined {
  if (!email) return 'Escribe tu correo';
  return EMAIL.test(email) ? undefined : 'Revisa el formato del correo';
}

export function newPasswordErrors(
  password: string,
  confirmation: string,
): { password?: string; confirmation?: string } {
  const errors: { password?: string; confirmation?: string } = {};
  if (password.length < 8) {
    errors.password = password ? 'Usa al menos 8 caracteres.' : 'Escribe tu nueva contraseña';
  }
  if (password !== confirmation) {
    errors.confirmation = confirmation
      ? 'Las contraseñas no coinciden.'
      : 'Repite tu nueva contraseña';
  }
  return errors;
}

const BY_CODE: Record<string, string> = {
  invalid_credentials: 'El correo o la contraseña no coinciden. Revísalos e intenta de nuevo.',
  email_not_confirmed:
    'Falta confirmar tu correo. Abre el mensaje que te enviamos y vuelve a entrar.',
  user_banned: 'Tu cuenta está desactivada.',
  over_request_rate_limit: 'Hiciste varios intentos seguidos. Espera un minuto y prueba de nuevo.',
  over_email_send_rate_limit: 'Ya pediste un correo hace poco. Intenta de nuevo en un minuto.',
  same_password: 'Usa una contraseña distinta de la anterior.',
  weak_password: 'Esa contraseña es fácil de adivinar. Prueba con una más larga.',
  remote_config_unavailable: 'No pudimos conectar. Revisa tu internet e intenta de nuevo.',
};

/** Texto para la persona; nunca el mensaje original del servidor (REQ-167). */
export function authErrorMessage(error: unknown): string {
  const { name, code } = (error ?? {}) as { name?: string; code?: string };
  if (name === 'AuthRetryableFetchError') return BY_CODE.remote_config_unavailable!;
  return (
    (code && Object.hasOwn(BY_CODE, code) ? BY_CODE[code] : undefined) ??
    'No pudimos completar la acción. Intenta de nuevo.'
  );
}

export const NOTICES: Record<SessionNotice, { text: string; tone: 'good' | 'bad' }> = {
  recovery_link_invalid: {
    text: 'El enlace para cambiar tu contraseña ya se usó o expiró. Pide uno nuevo con «Olvidé mi contraseña».',
    tone: 'bad',
  },
  invite_link_invalid: {
    text: 'El enlace de invitación ya se usó o expiró. Si ya creaste tu contraseña, inicia sesión; si no, pide una nueva con «Olvidé mi contraseña».',
    tone: 'bad',
  },
  link_offline: {
    text: 'No pudimos abrir el enlace sin conexión. Revisa tu internet e intenta de nuevo.',
    tone: 'bad',
  },
  password_updated: {
    text: 'Contraseña actualizada. Inicia sesión con la nueva.',
    tone: 'good',
  },
  session_ended: { text: 'Tu sesión terminó. Vuelve a entrar para continuar.', tone: 'bad' },
};

export const PASSWORD_COPY: Record<PasswordReason, { title: string; body: string; cta: string }> = {
  recovery: {
    title: 'Crea una contraseña nueva',
    body: 'Define una nueva contraseña para tu cuenta.',
    cta: 'Actualizar contraseña',
  },
  invite: {
    title: 'Activa tu cuenta',
    body: 'Crea tu contraseña para activar la cuenta.',
    cta: 'Activar cuenta',
  },
  first_login: {
    title: 'Te damos la bienvenida',
    body: 'Crea tu propia contraseña para terminar de activar tu cuenta.',
    cta: 'Guardar y entrar',
  },
};
