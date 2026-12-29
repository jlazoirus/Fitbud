import { Slot } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import EntryScreen from '../../app/index';
import TabsLayout from '../../app/(tabs)/_layout';
import CoachScreen from '../../app/(tabs)/coach';
import EntrenoScreen from '../../app/(tabs)/entreno';
import HoyScreen from '../../app/(tabs)/hoy';
import NutricionScreen from '../../app/(tabs)/nutricion';
import PerfilScreen from '../../app/(tabs)/perfil';
import ProgresoScreen from '../../app/(tabs)/progreso';
import type { SessionController, SessionState } from '../data/session/controller';
import { Text } from '../ui';
import type { AccessController, AccessStage, AccessState, TrainingSafety } from './access';
import { AppShell } from './AppShell';

const mockNet = { isConnected: true, listeners: new Set<(state: object) => void>() };
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    configure: jest.fn(),
    addEventListener: (listener: (state: object) => void) => {
      mockNet.listeners.add(listener);
      return () => mockNet.listeners.delete(listener);
    },
  },
  useNetInfo: () => ({ isConnected: mockNet.isConnected }),
}));
jest.mock('expo-splash-screen', () => ({ hideAsync: jest.fn(async () => undefined) }));
jest.mock('../ui/fonts', () => ({ useEvolvFonts: () => true }));

const user = { id: 'ana', email: 'ana@example.com' };
const signedIn: SessionState = { status: 'signed_in', user };
const ready = (stage: AccessStage, training: TrainingSafety = 'clear'): AccessState => ({
  status: 'ready',
  access: { stage, training, name: 'Zoe' },
});

function store<T>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set: (next: T) => {
      state = next;
      listeners.forEach((listener) => listener());
    },
  };
}

async function open(sessionState: SessionState, accessState: AccessState, initialUrl = '/') {
  const session = {
    ...store(sessionState),
    start: jest.fn(async () => undefined),
    setForeground: jest.fn(async () => undefined),
    handleLink: jest.fn(async () => false),
    signOut: jest.fn(async () => undefined),
  };
  const access = {
    ...store(accessState),
    setUser: jest.fn(async () => undefined),
    refresh: jest.fn(async () => undefined),
    retry: jest.fn(async () => undefined),
  };
  await renderRouter(
    {
      _layout: () => (
        <AppShell
          session={session as unknown as SessionController}
          access={access as unknown as AccessController}
        />
      ),
      index: EntryScreen,
      '(auth)/_layout': () => <Slot />,
      '(auth)/iniciar-sesion': () => <Text>Acceso</Text>,
      '(onboarding)/_layout': () => <Slot />,
      '(onboarding)/paso': () => <Text>Paso</Text>,
      '(tabs)/_layout': TabsLayout,
      '(tabs)/hoy/index': HoyScreen,
      '(tabs)/nutricion/index': NutricionScreen,
      '(tabs)/entreno/index': EntrenoScreen,
      '(tabs)/progreso/index': ProgresoScreen,
      '(tabs)/coach/index': CoachScreen,
      '(tabs)/perfil/index': PerfilScreen,
    },
    { initialUrl },
  );
  return { session, access };
}

const tab = (name: string) => screen.queryByLabelText(new RegExp(`^${name}, pestaña \\d de 5$`));

beforeEach(() => {
  mockNet.isConnected = true;
  mockNet.listeners.clear();
});

describe('a dónde entra cada quien', () => {
  it('sin sesión: bienvenida y de ahí al acceso', async () => {
    await open({ status: 'signed_out' }, { status: 'loading' });
    await fireEvent.press(screen.getByRole('button', { name: 'Iniciar sesión' }));
    expect(screen).toHavePathname('/iniciar-sesion');
  });

  it.each(['/hoy', '/perfil'])('sin sesión, %s no se abre', async (url) => {
    await open({ status: 'signed_out' }, { status: 'loading' }, url);
    expect(screen).toHavePathname('/');
    expect(tab('Hoy')).toBeNull();
  });

  it.each(['onboarding', 'consent'] as const)(
    'con %s pendiente nunca ve pestañas',
    async (stage) => {
      await open(signedIn, ready(stage), '/entreno');
      expect(screen).toHavePathname('/');
      expect(tab('Hoy')).toBeNull();
      expect(screen.getByRole('button', { name: 'Volver a comprobar' })).toBeOnTheScreen();
    },
  );

  it('con la cuenta lista entra a Hoy y no puede volver al onboarding ni al acceso', async () => {
    await open(signedIn, ready('app'), '/paso');
    expect(screen).toHavePathname('/hoy');
  });

  it('abre directo la sección de un enlace', async () => {
    await open(signedIn, ready('app'), '/progreso');
    expect(screen).toHavePathname('/progreso');
  });

  it('espera sin mostrar nada hasta saber quién es', async () => {
    const { session, access } = await open({ status: 'loading' }, { status: 'loading' });
    expect(tab('Hoy')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    await act(async () => session.set(signedIn));
    expect(screen.queryByRole('button')).toBeNull();
    await act(async () => access.set(ready('app')));
    expect(screen).toHavePathname('/hoy');
  });

  it('una cuenta que no se pudo cargar ofrece reintentar y salir', async () => {
    const { session, access } = await open(signedIn, { status: 'unavailable' });
    await fireEvent.press(screen.getByRole('button', { name: 'Reintentar' }));
    expect(access.retry).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(session.signOut).toHaveBeenCalled();
  });
});

describe('dentro de la app', () => {
  it('muestra las mismas pestañas que la web y Perfil arriba', async () => {
    await open(signedIn, ready('app'));
    for (const name of ['Hoy', 'Nutrición', 'Entreno', 'Progreso', 'Coach']) {
      expect(tab(name)).toBeOnTheScreen();
    }
    expect(tab('Perfil')).toBeNull();
    expect(screen.getByText('Z')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Perfil' }));
    await waitFor(() => expect(screen).toHavePathname('/perfil'));
    expect(screen.getByRole('button', { name: 'Perfil', selected: true })).toBeOnTheScreen();
  });

  it('al cerrar sesión o empezar un ciclo nuevo sale de las pestañas', async () => {
    const { session, access } = await open(signedIn, ready('app'), '/perfil');
    await act(async () => access.set(ready('onboarding')));
    expect(screen).toHavePathname('/');
    expect(tab('Hoy')).toBeNull();
    await act(async () => access.set(ready('app')));
    expect(screen).toHavePathname('/hoy');
    await act(async () => session.set({ status: 'signing_out' }));
    expect(screen).toHavePathname('/iniciar-sesion');
  });

  it('avisa sin conexión sin bloquear y actualiza al volver', async () => {
    mockNet.isConnected = false;
    const { access } = await open(signedIn, ready('app', 'unknown'));
    expect(screen.getAllByText(/^Sin conexión/).length).toBeGreaterThan(0);
    expect(tab('Entreno')).toBeOnTheScreen();
    await act(async () => mockNet.listeners.forEach((l) => l({ isConnected: false })));
    expect(access.refresh).not.toHaveBeenCalled();
    await act(async () => mockNet.listeners.forEach((l) => l({ isConnected: true })));
    expect(access.refresh).toHaveBeenCalledTimes(1);
  });

  it('pausa Entreno con una señal de alerta', async () => {
    await open(signedIn, ready('app', 'hold'), '/entreno');
    expect(screen.getByText('Entrenamiento en pausa')).toBeOnTheScreen();
  });
});
