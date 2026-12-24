// Textos de la pantalla para quien no tiene cuenta (D-1, NAT-H9). Este archivo es el de
// iOS y el de la vista web: sin enlaces ni indicaciones de dónde crear la cuenta.
// Android usa `copy.android.ts`, así el texto informativo nunca entra al binario de iOS.
export interface NoAccountCopy {
  title: string;
  lines: readonly string[];
}

export const noAccountCopy: NoAccountCopy = {
  title: 'Inicia sesión con tu cuenta de Evolv',
  lines: [
    'Usa el mismo correo y la misma contraseña de tu cuenta.',
    'Si recibiste un correo de bienvenida o una invitación, ábrelo y crea tu contraseña. Después, vuelve aquí para entrar.',
  ],
};
