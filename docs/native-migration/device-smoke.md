# Prueba de arranque en dispositivo (NAT-72)

Cómo ejecutar la app de Evolv en Android e iOS **sin cuentas de tienda** (NAT-H2) ni credenciales de firma o push (NAT-H5), y cómo comprobar que arranca. Sirve para cerrar la aceptación pendiente de NAT-21 y para que cada tarea de pantalla adjunte capturas reales.

## Qué se comprueba

La lista de NAT-21, la misma en los tres caminos:

1. La app abre con el JavaScript empaquetado (Hermes, sin Metro) y no se cierra.
2. Se ve la pantalla de bienvenida: «Nutrición y entrenamiento para tu día a día.» y «Estamos preparando tu experiencia en el teléfono.».
3. No hay errores rojos ni cierres. En Android, `logcat` no tiene `FATAL EXCEPTION` ni «Dominio compartido ausente», «Contrato compartido ausente» o «Catálogo compartido ausente».

La bienvenida es la prueba de que el puente funciona: `native/app/_layout.tsx` importa `native/src/core/index.ts`, que carga los módulos compartidos de la raíz y lanza un error si falta un namespace o una función del contrato. Si eso pasa, la app no llega a la bienvenida.

El flujo automático está en `native/e2e/smoke.yaml` (Maestro). Los textos están en `native/app/index.tsx`; si cambian, se actualiza el flujo en el mismo PR.

Los caminos 2 y 3 necesitan `EXPO_PUBLIC_API_BASE_URL` (NAT-78): en `native/.env` para los comandos locales y en las variables de entorno de EAS (`development` o `preview`) para los builds en EAS. La bienvenida no llama a la API, así que cualquier origen válido sirve, por ejemplo `http://localhost:3000`.

## Camino 1 — CI en GitHub Actions (recomendado)

Workflow: `.github/workflows/native-smoke.yml`. No usa credenciales de Expo ni de las tiendas.

- **Android**, en `ubuntu-latest` con KVM: `expo prebuild`, APK `release` solo para `x86_64` firmado con la llave de depuración de la plantilla, emulador API 35, Maestro y captura. Corre en cada PR que toque `native/package*.json`, `native/app.config.ts`, `native/eas.json`, `native/metro.config.js`, `native/src/core/**`, `native/e2e/**` o el propio workflow, y a mano.
- **iOS**, en `macos-latest`: build `Release` para simulador sin firma, primer iPhone disponible, Maestro y captura. **Solo a mano** (D-11): Actions → «Native smoke» → «Run workflow» → `ios` o `ambas`.

Evidencia: el artefacto `native-smoke-android` / `native-smoke-ios` trae la captura `bienvenida.png`, el reporte JUnit de Maestro y, en Android, `logcat.txt`. Para el PR, enlazar la corrida y adjuntar la captura.

Notas:

- Un cambio solo en `js/` o en los módulos compartidos de la raíz no dispara el job; si una tarea los toca y consume el puente, lanzar el workflow a mano.
- `expo-updates` está activo: el APK busca una actualización al abrir y, sin ninguna publicada, arranca con el JavaScript empaquetado.
- El APK de CI no sirve para tiendas: no está firmado con la llave de Evolv.

## Camino 2 — APK de Android en un teléfono o emulador

Necesita solo `eas login` (cuenta Expo `jlazo`, NAT-29). No necesita Google Play.

```sh
cd native
npx eas-cli@27.9.0 login
npx eas-cli@27.9.0 build --profile preview --platform android
```

El perfil `preview` genera un APK (`android.buildType: "apk"`) de distribución interna. EAS crea y guarda una llave de firma de Android si no existe; anotar luego su huella SHA-256 en `decisions.md` para NAT-H2. Descargar el APK desde el enlace o el QR del build, instalarlo en el teléfono (permitir apps de origen desconocido) o arrastrarlo a un emulador de Android Studio, y recorrer la lista de arriba.

Con Android Studio instalado, también sirve la prueba local de CI: `npx expo prebuild --platform android --no-install`, `cd android && ./gradlew :app:assembleRelease`, `adb install -r app/build/outputs/apk/release/app-release.apk` y `maestro test ../e2e/smoke.yaml`. No commitear `native/android/` (está en `.gitignore`).

## Camino 3 — Simulador de iOS en un Mac

Necesita un Mac con **Xcode completo** (no basta Command Line Tools). No requiere la cuenta de Apple Developer de pago.

- **Local:** `cd native && npx expo run:ios --configuration Release`. Compila, abre el simulador e instala la app. Después, `maestro test e2e/smoke.yaml`.
- **En EAS:** `npx eas-cli@27.9.0 build --profile development-simulator --platform ios` genera un `.app` para simulador (sin firma de Apple). Arrastrarlo al simulador abierto. Es un cliente de desarrollo: necesita `npx expo start --dev-client` para cargar el JavaScript, así que no prueba el paquete embebido; para eso, usar el camino 1 o el local.

Este Mac (2026-12-03) solo tiene Command Line Tools: para el camino 3 hay que instalar Xcode desde la App Store y ejecutar `sudo xcode-select -s /Applications/Xcode.app`.

## Cerrar NAT-21

NAT-72 no cierra NAT-21. Lo cierra su dueño o una persona, con la evidencia de Android y de iOS (dos corridas verdes con captura, o capturas de los caminos 2 y 3), registrada en el PR o en la nota de la tarea.
