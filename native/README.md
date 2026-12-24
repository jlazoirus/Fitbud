# Evolv para iOS y Android

Base de la migración NAT-20, con Expo SDK 58 y TypeScript estricto. El plan operativo está en `../docs/native-migration/PLAN.md` y el estado en `../native-migration.json`.

Este primer hito arranca con una pantalla de bienvenida. Los grupos de rutas de acceso, onboarding y aplicación están preparados para NAT-23, NAT-30 y NAT-25. Autenticación, planes y sincronización se implementan en esas tareas.

## Desarrollo local

Requiere Node 22.14 o posterior y npm. Desde este directorio ejecutar

```sh
npm ci
cp .env.example .env   # y definir EXPO_PUBLIC_API_BASE_URL
npm start
```

`npm run web` abre una vista local del mismo código React Native. `npm run ios` y `npm run android` abren un cliente de desarrollo instalado en un simulador o dispositivo. Para compilar ese cliente localmente se necesitan Xcode o Android SDK y `npx expo run:ios` / `npx expo run:android`. Para probar en un teléfono, emulador o simulador sin cuentas de tienda, ver «Prueba en dispositivo» más abajo. Expo Go puede ir una versión de SDK por detrás durante la transición a SDK 58.

## Comprobaciones

```sh
npm run typecheck
npm run lint
npm test
npm run format:check
npx expo install --check
npx expo-doctor
npm run export
```

La exportación genera JavaScript, recursos y bytecode Hermes para iOS y Android, más la vista web, en `dist/`. Las pruebas en teléfonos y los binarios firmados se verifican por separado. El despliegue de Vercel excluye todo `native/` mediante la allowlist de la raíz.

## Vinculación y builds

Los perfiles `development`, `preview` y `production` tienen canales separados. `development` usa un cliente de desarrollo. `preview` distribuye internamente y `production` incrementa la numeración de builds gestionada por EAS.

NAT-29 vincula el código con [@jlazo/evolv](https://expo.dev/accounts/jlazo/projects/evolv), creado y verificado en Expo el 2026-11-13. `app.config.ts` fija el owner `jlazo` y el projectId público `8ca822d7-81ed-4428-969d-bbcd1f586b0b`. El mismo ID determina `extra.eas.projectId` y `updates.url`. No hace falta un `.env` para esta vinculación.

La sesión del navegador y la del terminal son independientes. Para autenticar EAS CLI y comprobar la asociación desde este directorio:

```sh
npx eas-cli@27.9.0 login --device
npx eas-cli@27.9.0 project:info
```

`native/.env.example` documenta los overrides públicos `EAS_PROJECT_ID` y `EXPO_OWNER` para un proyecto aislado de QA; configurar ambos al cambiar de cuenta. Un UUID inválido o un owner vacío detiene la configuración. No guardar credenciales en esos archivos.

El bundle id y package `club.evolvapp.app` quedó confirmado en NAT-H2 (2026-12-03); `IOS_BUNDLE_IDENTIFIER` y `ANDROID_PACKAGE_NAME` solo lo sustituyen para un proyecto aislado. Las cuentas de tienda (NAT-H2) y las credenciales push (NAT-H5) siguen pendientes, pero no hacen falta para probar en dispositivo.

## Configuración por entorno (NAT-78)

`EXPO_PUBLIC_API_BASE_URL` es obligatoria: sin ella `app.config.ts` falla y no se genera ningún build, exportación ni actualización. Es solo un origen, sin ruta ni barra final: `https`, o `http://localhost`, `http://127.0.0.1` o `http://10.0.2.2` (emulador de Android) en desarrollo. El perfil `production` exige `https://evolvapp.club`; se reconoce por `APP_ENV=production` o `EAS_BUILD_PROFILE=production`.

- **Local:** en `native/.env` (ver `.env.example`). Expo lo carga al arrancar.
- **EAS:** `production` la fija en `eas.json`. `development` y `preview` la leen de las variables de entorno de EAS de su entorno (`eas env:create --environment preview --name EXPO_PUBLIC_API_BASE_URL ...`). Hasta que exista el entorno de pruebas (NAT-H11), crearla a mano antes del primer build de esos perfiles.
- **CI:** la prueba de arranque usa un origen local inalcanzable; nunca toca producción.

`src/config/env.ts` es la única fuente de la URL, el cliente (`ios`/`android`), la versión y el id de la actualización OTA; `apiHeaders()` arma `X-Evolv-Client` y `X-Evolv-App-Version`. `src/config/remote-config.ts` lee `GET /api/config` con red, almacenamiento y reloj inyectados, guarda solo `supabase.url` y `supabase.publishableKey`, y sin red o ante una respuesta mal formada usa la última copia válida.

## Prueba en dispositivo (NAT-72)

Tres caminos, detallados en `../docs/native-migration/device-smoke.md`:

- **CI:** `.github/workflows/native-smoke.yml` compila un APK release y lo arranca en un emulador con el flujo de Maestro `e2e/smoke.yaml`; iOS en simulador solo a mano. Deja la captura de la bienvenida como artefacto. Sin credenciales.
- **APK en un teléfono o emulador:** solo `eas login`.

  ```sh
  npx eas-cli@27.9.0 build --profile preview --platform android
  ```

- **Simulador de iOS:** un Mac con Xcode, `npx expo run:ios --configuration Release`, o en EAS:

  ```sh
  npx eas-cli@27.9.0 build --profile development-simulator --platform ios
  ```

El perfil `preview` genera un APK en Android; `development-simulator` extiende `development` con `ios.simulator: true`. Ninguno necesita cuenta de Apple Developer ni Google Play.

Las credenciales de firma se gestionan en EAS. El repositorio solo guarda identificadores públicos. Las actualizaciones quedan asociadas al proyecto de Evolv y conservan la política de compatibilidad `fingerprint`; la vinculación no publica un build ni una actualización OTA.

`expo-updates` está instalado desde el primer hito, con compatibilidad basada en `fingerprint`. La publicación gradual y las aprobaciones están previstas en NAT-64. Sus reglas viven en `../docs/native-migration/PUBLICACION.md`.

## Alcance de esta base

Se reutilizan el icono y los colores existentes. NAT-22 desarrollará los componentes y la tipografía de la interfaz. El icono actual de 512 px sirve para desarrollo, y NAT-62 debe preparar los recursos de tienda con sus dimensiones finales.

## Dominio compartido (NAT-21)

`src/core/index.ts` importa los siete módulos originales del repositorio. Se carga desde el layout raíz y exporta `nutritionPure`, `nutrition`, `contracts`, `exercises`, `trainingPlan`, `workoutPlayer` y `sync`. Los tipos de `src/core/types/domain.d.ts` cubren las funciones verificadas; cada feature amplía esa superficie desde el código real, sin reimplementar las reglas.

```ts
import { nutrition, sync } from './src/core';

const kcal = nutrition.kcalFromMacros(160, 284, 64);
const result = sync.mergeDayLogStates(base, local, remote);
// Si result.ok es false, conservar el conflicto para resolverlo en la UI.
```

Las instalaciones npm de la raíz y de `native/` son independientes. `metro.config.js` extiende la configuración de Expo y agrega la raíz a `watchFolders` para resolver los módulos compartidos. La base web mantiene su despliegue y sus dependencias runtime.

Verificación del puente: TypeScript y ESLint verdes, 10 pruebas Jest en total (6 del puente), exportación de iOS/Android a bytecode Hermes y web completada. La vista web arranca a 390 × 844 sin errores ni desbordamiento, con los siete namespaces presentes y un cálculo de macros comprobado. Los casos de dominio cubren recetas, metas, plan de cuatro semanas, restauración de series/temporizador, pausa por ausencia y merge/conflicto entre dispositivos, conservando los snapshots de entrada.

**NAT-21 conserva pendiente la aceptación en un dispositivo o simulador con Hermes.** Este Mac tiene Command Line Tools, pero no Xcode completo ni Android SDK. La cuenta y el proyecto Expo/EAS ya existen (NAT-29); la autenticación del terminal se comprueba por separado. El compilador `hermesc` incluido permite generar bytecode; no ejecuta la app. La comprobación de arranque en iOS y Android ya no espera a NAT-H2/H5: se hace con los caminos de NAT-72 y su evidencia cierra la tarea. La migración aún no tiene autenticación ni pantallas de producto.

La regresión web que precede al puente pasó 333/333 E2E y todos los checks funcionales del gate (120/121; el único fallo es la rama de trabajo, excepción documentada en `NATIVE_AGENT.md`). El fixture de recordatorios se verificó en las 24 horas UTC. Las evidencias locales están en `/Users/jonathan/.fitbros/qa-archive/native-kickoff/`.

## Verificación inicial del 10 de noviembre de 2026

Instalación limpia, TypeScript, ESLint, cuatro pruebas Jest y diagnóstico Expo 20/20. Exportación de iOS y Android a Hermes y web completada. La vista web de desarrollo se revisó a 390 × 844 y 820 × 1180 sin errores de ejecución ni desbordamiento. Las pruebas en simuladores y dispositivos quedan pendientes de Xcode, Android SDK o acceso a EAS.

`npm audit` informa 31 incidencias transitivas (30 moderadas y una baja) en herramientas de Expo, Jest y ESLint, asociadas a glob, minimatch y deepmerge. `npm audit fix` conserva ese resultado. La remediación automática restante propone degradaciones incompatibles del SDK o de Jest. Revisar actualizaciones compatibles antes de distribuir builds. Esta base no procesa datos de usuarios.

## Dependencias y almacenamiento (NAT-73)

Allowlist instalado para SDK 58; versiones y aprobación de Jonathan en `../docs/native-migration/ADR-001-stack.md`. El almacenamiento elegido es `expo-sqlite` con `useSQLCipher: true` en iOS y Android; claves protegidas con SecureStore. La configuración habilita SQLCipher en el siguiente binario; NAT-23/24 implementan el adaptador, verifican `cipher_version` antes de guardar datos, separan bases/claves por usuario y prueban la purga al cerrar sesión. No abrir una base en claro como fallback. SQLCipher requiere un binario propio y no está disponible en Expo Go.

`expo-crypto` provee aleatoriedad nativa para claves y PKCE; NAT-23 debe conectar `getRandomValues` antes de crear Supabase, pues instalar el paquete no crea el global. No aceptar el fallback a `Math.random` del cliente Auth.

Los permisos no usados quedan en `android.blockedPermissions`; ImagePicker no agrega textos de cámara, fotos ni micrófono y SecureStore no pide Face ID. Cada tarea habilita solo los permisos que use y vuelve a revisar el manifiesto combinado en un proyecto temporal.

**Hay que regenerar el cliente de desarrollo:** las dependencias nativas y SQLCipher cambian la huella de runtime. Un cliente anterior no sirve para comprobar estos módulos. Esta instalación no publica builds ni OTA.

Para inspeccionar permisos sin generar proyectos dentro del repositorio, copiar `native/` a un directorio temporal, conservar acceso a los módulos compartidos y a sus dependencias, ejecutar `npx expo prebuild --platform android --no-install` y luego `./gradlew :app:processReleaseMainManifest` dentro de `android/`. Revisar `app/build/intermediates/merged_manifests/**/AndroidManifest.xml` y el informe del manifest merger; el manifiesto de prebuild por sí solo no incluye todas las librerías. No se necesita generar un APK firmado para este control. Se necesitan SDK Platform `android-37.0` y Build-Tools 37.0.0. Si Maven Central responde HTTP 429 detrás de un proxy, pasar a Gradle un script de inicio (`-I`) que anteponga un espejo de Maven Central; no editar el proyecto generado.

`expo-doctor` necesita acceso a `exp.host`, `api.expo.dev` y `reactnative.directory`. `EXPO_OFFLINE=1 npx expo install --check` verifica el mapa local del SDK, pero no reemplaza los controles en línea de Doctor. Si esos hosts están bloqueados, registrar la verificación como incompleta.
