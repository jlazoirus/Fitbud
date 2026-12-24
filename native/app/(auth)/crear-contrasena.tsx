import { Redirect } from 'expo-router';

/**
 * Destino de `evolv://crear-contrasena?code=…`. El enlace lo procesa SessionProvider y la
 * pantalla la pone AuthGate; si no hay nada que crear, se vuelve a iniciar sesión, donde
 * también se explica un enlace vencido.
 */
export default function CreatePasswordRoute() {
  return <Redirect href="/iniciar-sesion" />;
}
