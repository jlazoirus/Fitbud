import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { SessionController, SessionState } from '../../data/session/controller';
import { SessionProvider } from '../../data/session/SessionProvider';
import { AuthGate } from './AuthGate';
import { ForgotPasswordScreen } from './ForgotPasswordScreen';
import { LoginScreen } from './LoginScreen';

const mockRouter = { push: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
// Las pantallas importan la sesión real; aquí se inyecta un controlador de prueba.
jest.mock('../../data/session', () => jest.requireActual('../../data/session/SessionProvider'));

const USER = { id: 'ana', email: 'ana@example.com' };
const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, right: 0, bottom: 34, left: 0 },
};

function fakeSession(initial: SessionState) {
  let state = initial;
  const listeners = new Set<() => void>();
  const session = {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start: jest.fn(async () => undefined),
    setForeground: jest.fn(async () => undefined),
    handleLink: jest.fn(async () => false),
    retryLink: jest.fn(async () => undefined),
    refreshAccount: jest.fn(async () => undefined),
    signIn: jest.fn(async (_email: string, _password: string) => undefined),
    signOut: jest.fn(async () => undefined),
    setPassword: jest.fn(async (_password: string) => undefined),
    requestPasswordReset: jest.fn(async (_email: string) => undefined),
  };
  const set = (next: SessionState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };
  return { session, set };
}

async function show(ui: ReactElement, initial: SessionState = { status: 'signed_out' }) {
  const fake = fakeSession(initial);
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SessionProvider session={fake.session as unknown as SessionController}>{ui}</SessionProvider>
    </SafeAreaProvider>,
  );
  return fake;
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

describe('iniciar sesión', () => {
  it('valida antes de enviar', async () => {
    const { session } = await show(<LoginScreen />);
    await press('Entrar');
    expect(screen.getByText('Escribe tu correo')).toBeOnTheScreen();
    expect(screen.getByText('Escribe tu contraseña')).toBeOnTheScreen();
    expect(session.signIn).not.toHaveBeenCalled();
  });

  it('envía el correo sin espacios y explica un error conservando lo escrito', async () => {
    const { session } = await show(<LoginScreen />);
    session.signIn.mockRejectedValueOnce({ code: 'invalid_credentials', message: 'Invalid' });
    await fireEvent.changeText(screen.getByLabelText('Correo'), ' ana@example.com ');
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'secreta1');
    await press('Entrar');
    expect(session.signIn).toHaveBeenCalledWith('ana@example.com', 'secreta1');
    expect(await screen.findByText(/no coinciden/)).toBeOnTheScreen();
    expect(screen.queryByText('Invalid')).toBeNull();
    expect(screen.getByLabelText('Contraseña').props.value).toBe('secreta1');
  });

  it('explica un enlace vencido y ofrece reintentar solo si faltó conexión', async () => {
    const { session, set } = await show(<LoginScreen />, {
      status: 'signed_out',
      notice: 'recovery_link_invalid',
    });
    expect(screen.getByText(/ya se usó o expiró/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    await act(async () => set({ status: 'signed_out', notice: 'link_offline' }));
    await press('Reintentar');
    expect(session.retryLink).toHaveBeenCalled();
  });

  it('no ofrece registrarse', async () => {
    await show(<LoginScreen />);
    expect(screen.queryByText(/reg[ií]str|crear cuenta/i)).toBeNull();
    await press('No tengo cuenta');
    expect(mockRouter.push).toHaveBeenCalledWith('/sin-cuenta');
  });
});

describe('recuperar contraseña', () => {
  it('confirma el envío sin revelar si la cuenta existe', async () => {
    const { session } = await show(<ForgotPasswordScreen />);
    await fireEvent.changeText(screen.getByLabelText('Correo'), 'ana@example.com');
    await press('Enviar enlace');
    expect(session.requestPasswordReset).toHaveBeenCalledWith('ana@example.com');
    expect(await screen.findByText(/^Si ana@example.com tiene una cuenta/)).toBeOnTheScreen();
  });
});

describe('estado de la sesión', () => {
  it('muestra la ruta solo sin sesión', async () => {
    const { set } = await show(
      <AuthGate>
        <LoginScreen />
      </AuthGate>,
      { status: 'loading' },
    );
    expect(screen.queryByText('Inicia sesión para continuar')).toBeNull();
    await act(async () => set({ status: 'signed_out' }));
    expect(screen.getByText('Inicia sesión para continuar')).toBeOnTheScreen();
    await act(async () => set({ status: 'signed_in', user: USER }));
    expect(screen.queryByText('Inicia sesión para continuar')).toBeNull();
  });

  it('crea la contraseña mostrando a qué cuenta pertenece', async () => {
    const { session } = await show(<AuthGate>{null}</AuthGate>, {
      status: 'password',
      reason: 'invite',
      user: USER,
    });
    expect(screen.getByText('ana@example.com')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('Nueva contraseña'), 'suficiente');
    await fireEvent.changeText(screen.getByLabelText('Confirmar contraseña'), 'distinta1');
    await press('Activar cuenta');
    expect(screen.getByText('Las contraseñas no coinciden.')).toBeOnTheScreen();
    expect(session.setPassword).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('Confirmar contraseña'), 'suficiente');
    await press('Activar cuenta');
    expect(session.setPassword).toHaveBeenCalledWith('suficiente');
  });

  it('explica una cuenta desactivada y permite salir', async () => {
    const { session } = await show(<AuthGate>{null}</AuthGate>, { status: 'disabled', user: USER });
    expect(screen.getByText('Tu cuenta está desactivada')).toBeOnTheScreen();
    await press('Cerrar sesión');
    expect(session.signOut).toHaveBeenCalled();
  });
});
