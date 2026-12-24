# Registro de decisiones humanas de la migración nativa

Aquí se anotan las respuestas a las tareas `NAT-Hx` (ver `BACKLOG.md`). Solo información no secreta: nunca contraseñas, llaves privadas, certificados ni tokens. Al cerrar una decisión, la persona ejecuta `node scripts/native-next-task.mjs --done NAT-Hx --human` y commitea este archivo junto con `native-migration.json`.

| ID | Decisión | Fecha | Quién | Resultado |
|---|---|---|---|---|
| — | Aplazar la ejecución hasta validar con usuarios en la web | 2026-10-19 | Jonathan | pausa finalizada el 2026-11-10 |
| — | Iniciar la migración, con opción de nuevo repositorio si fuera necesario | 2026-11-10 | Jonathan | Autorización explícita en el chat «ok inicia con la migracion, si es necesario trabaja sobre un nuevo repo». Codex registra la reanudación en su nombre. Se conserva el repositorio para compartir dominio, con worktree aislado. Esta decisión autoriza desarrollo y no certifica los umbrales de validación web. |
| NAT-H1 | Aprobar ADR-001 (Expo / React Native) | 2026-11-10 | Jonathan | Aprobado con la instrucción de iniciar tras revisar la elección de Expo frente a Flutter. |
| NAT-H2 | Cuentas de tienda, bundle id, Team ID, huella SHA-256 Android | 2026-12-03 | Jonathan | Parcial: cuentas de Apple Developer y Google Play a nombre de la **empresa** (Apple pide D-U-N-S; en Google, una cuenta de organización no tiene la prueba cerrada obligatoria de 12 testers × 14 días de las personales). Bundle id iOS y package Android: `club.evolvapp.app`. Pendiente: crear las cuentas y anotar Team ID y huella SHA-256. |
| NAT-H3 | Modelo de cobro dentro de las apps | 2026-11-05 | Jonathan | Decidido: cobro solo en la web (Culqi); las apps no venden, no enlazan a comprar y no canjean cupones; leen el acceso del servidor. Contingencia de compra integrada si una tienda la exige (`COBRO-WEB.md`). Cerrada por Jonathan el 2026-12-03 (D-10), registrada por Claude Code en su nombre. El resultado con App Store y Google Play y la activación de contingencia se registran en NAT-H12. |
| NAT-H4 | Privacidad para tiendas y excepción acotada a REQ-31 | 2026-12-03 | Jonathan | En curso (D-9): responsable Jonathan, fecha objetivo 2026-12-10. Revisa consentimiento, política, disclaimer médico, edad 18+ y la divulgación de proveedores de IA (App Store 5.1.2(i)). |
| NAT-H5 | Expo/EAS (projectId), Firebase, APNs | 2026-11-13 | Jonathan / Codex | Parcial: cuenta `jlazo` activa; proyecto `@jlazo/evolv` creado por instrucción de Jonathan y verificado en el panel. Firebase, APNs, firma y cierre humano siguen pendientes. |
| NAT-H6 | Migraciones nativas aplicadas en producción | | | pendiente |
| NAT-H7 | Fichas de tienda y formularios aprobados | | | pendiente |
| NAT-H8 | Go/no-go beta y público (cliente principal en NAT-H10) | | | pendiente |
| NAT-H9 | App sin venta: pantalla sin cuenta, cancelar la suscripción, ayuda y textos por plataforma | 2026-12-03 | Jonathan | D-1: iOS solo iniciar sesión y texto neutral sin enlaces; Android además «Crea tu cuenta en evolvapp.club» sin enlace. D-2: botón «Cancelar suscripción» en «Mi plan» con `POST /api/suscripcion/cancelar`. D-3: «Ayuda» abre el correo de soporte. D-4: Android más informativo, validador de textos separado por plataforma. Registrada por Claude Code en su nombre. |
| NAT-H10 | Cliente principal y alcance de la beta | 2026-12-03 | Jonathan | D-5: opción A, **la app es el cliente principal**; las mejoras de producto nuevas para usuarios con cuenta van a nativo y la web queda para portada, tienda, administración y arreglos (`PUBLICACION.md` §7). D-6: **paridad completa** en la beta (foto, voz y coach incluidos; widgets y Health siguen en Fase 5). NAT-71 rebasa la matriz sobre ese alcance. Decidida; el cierre formal en `native-migration.json` espera a NAT-71 (dependencia). Pendiente: que `AUTONOMOUS_AGENT.md` y `AUDIT_AGENT.md` digan a qué cliente aplica cada REQ. Registrada por Claude Code en su nombre. |
| NAT-H11 | Entorno de pruebas y URLs de redirección de Auth para la app | 2026-12-03 | Jonathan | Decidido (D-7): segundo proyecto de Supabase con todas las migraciones de `supabase/`, variables de Preview de Vercel apuntando a él y `evolv://**` en sus URLs de redirección. Abierta hasta que el entorno exista. |
| NAT-H12 | Validación con las tiendas | 2026-12-03 | Jonathan | Decidido (D-8): el primer envío a TestFlight externo y a la prueba de Play se hace **con la beta completa**, no con el build mínimo de NAT-80 (que queda como build interno). Abierta hasta registrar el resultado con las tiendas. |
| — | D-11: prueba de arranque iOS en GitHub Actions | 2026-12-03 | Jonathan | Solo manual (`workflow_dispatch`); Android en cada PR (NAT-72). |

## Datos públicos para agentes

- Bundle id iOS / package Android: `club.evolvapp.app` (NAT-H2, 2026-12-03).
- Apple Team ID: _(pendiente NAT-H2)_
- SHA-256 del certificado de firma Android: _(pendiente NAT-H2)_
- Cuenta Expo: `jlazo` (Jonathan Lazo).
- Proyecto: [@jlazo/evolv](https://expo.dev/accounts/jlazo/projects/evolv).
- EAS projectId: `8ca822d7-81ed-4428-969d-bbcd1f586b0b` (público; creado y verificado el 2026-11-13, NAT-29).
- Productos de compra integrada por plataforma: ninguno (cobro solo en la web); solo se definen si se activa la contingencia registrada en NAT-H12.
