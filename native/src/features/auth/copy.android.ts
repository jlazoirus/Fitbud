// Google Play permite a una app de solo acceso decir dónde se crea la cuenta, sin enlace
// (D-1 y D-4, NAT-H9). El texto va plano: no se convierte en enlace.
import type { NoAccountCopy } from './copy';

export const noAccountCopy: NoAccountCopy = {
  title: 'Inicia sesión con tu cuenta de Evolv',
  lines: [
    'Usa el mismo correo y la misma contraseña de tu cuenta.',
    'Si recibiste un correo de bienvenida o una invitación, ábrelo y crea tu contraseña. Después, vuelve aquí para entrar.',
    'Crea tu cuenta en evolvapp.club.',
  ],
};
