# Lineamientos y backlog de piezas

No se genera ninguna pieza nueva hasta que la revisión de lineamientos esté cerrada y la pieza esté en estado **Aprobada**. Este archivo es la versión viva desde el 24 dic 2026; el Claude Doc del 21 dic queda como histórico.

## Cómo se usa

La persona revisora corrige este archivo y el agente lo lee antes de producir cualquier pieza.

1. Revisa las piezas ya publicadas en Instagram y TikTok, y sus números en la [hoja de métricas](https://docs.google.com/spreadsheets/d/1gZlNdccoPLBT-TQHtPd0xHegzX0Setl9L3gazgiCrI0/edit).
2. Corrige los lineamientos directamente en el texto.
3. En el backlog, cambia la columna Estado de cada pieza a `Aprobada`, `Cambios pedidos` o `Descartada`, y escribe en Notas qué cambiar.
4. Al terminar, cambia la línea de abajo a `[x]`, haz commit y push. Desde ese momento el agente vuelve a generar.

- [ ] Revisión de lineamientos cerrada

Estados posibles: `Propuesta`, `Aprobada`, `Cambios pedidos`, `Programada`, `Publicada`, `Descartada`.

El agente solo genera filas en `Aprobada`, rehace las de `Cambios pedidos` según las notas, y al programarlas cambia el estado a `Programada` con fecha y hora. Lo que el agente proponga entra como `Propuesta`. Si una pieza `Programada` pasa a `Cambios pedidos` o `Descartada`, el agente la pasa a borrador en Metricool.

## Backlog

| Pieza | Formato | Serie | Gancho | Fecha | Estado | Notas |
| --- | --- | --- | --- | --- | --- | --- |
| Don Imprevisto: cena de empresa | Reel | Don Imprevisto | Plan: gym a las 7 pm. Don Imprevisto: cena de empresa. | 22 dic, 18:00 | Publicada | Revisada cuadro por cuadro el 18 dic |
| Confesión de Navidad | Reel | Confesiones | En Nochebuena comí de más | 26 dic, 10:00 | Programada | Revisada cuadro por cuadro el 18 dic |
| Vuelta de las fiestas | Carrusel | Esto o Esto | Volver el 27 no es empezar de cero | 27 dic | Propuesta | Variante del carrusel "Volver no es empezar de cero" (527 vistas en TikTok) |
| Enero sin plan perfecto | Carrusel | Consejo | Enero no necesita un plan perfecto | 2 ene | Propuesta | |
| Quiz de calorías #2 | Reel | Esto o Esto (nutrición) | ¿Qué te llena más con las mismas calorías? Ronda 2 | enero | Propuesta | El quiz del 16 dic superó la mediana en TikTok (457 vistas) |
| Plan A / plan B de enero | Reel en pantalla dividida | Plan B | Se cayó el plan A. El día no. | enero | Propuesta | La pantalla dividida del 6 dic tuvo la menor tasa de abandono en 3 s |
| ¿Te cuestan las flexiones? | Reel (lote viejo) | Consejo | ¿Te cuestan las flexiones? Fíjate en esto. | sin fecha | Propuesta | En borrador: texto bajo la interfaz. Rehacer o descartar |
| Las 9 pm también cuentan | Reel (lote viejo) | Constancia | Saliste tarde del trabajo. Igual viniste. | sin fecha | Propuesta | En borrador: texto bajo la interfaz. Rehacer o descartar |
| 5 minutos | Reel (lote viejo) | Consejo | 5 minutos también cuentan | sin fecha | Propuesta | En borrador: texto bajo la interfaz. Rehacer o descartar |
| ¿Entrenas y no ves cambios? | Reel (lote viejo) | Consejo | ¿Entrenas y no ves cambios? | sin fecha | Propuesta | En borrador: texto bajo la interfaz. Rehacer o descartar |

## Lineamientos

Estos lineamientos mandan sobre cualquier otra regla del agente. Corrígelos aquí mismo.

### Voz y mensaje

- Español de Perú, tuteando, frases cortas.
- El mensaje central: no necesitas el plan perfecto, necesitas un plan B. Constancia por encima de perfección.
- Enfoque positivo: puedes comer lo que quieras y salir a cenar, y mantener tu plan el resto de los días. Las piezas no giran en torno al fallo ni a la culpa.
- Cierre del texto de la publicación: "Mira los planes: enlace en el perfil."
- Nunca la palabra "beta", nunca precios en publicaciones orgánicas, nunca menciones de IA en los textos.

### Series

Enfoque definido por Claudia el 31 dic 2026.

| Serie | Qué es | Estructura |
| --- | --- | --- |
| Confesiones | Algo que disfrutaste, contado en primera persona y sin culpa | Lo que disfruté, qué hice con mi plan después, sigo en marcha |
| Don Imprevisto | Un personaje que trae invitaciones y cambios de planes. Le dices que sí y tu plan sigue | La invitación, el sí, cómo sigue el plan |
| Esto o Esto | Dos opciones cotidianas lado a lado, sin prohibir nada. También en quiz | Una opción por lado, una comparación por lámina |
| Consejo | Un problema concreto y una respuesta que se usa hoy | Pregunta, respuesta, pasos |
| Detrás del club | Un cambio en la app que nació de algo detectado en los usuarios | Qué notamos, qué cambiamos, cómo se ve ahora |
| Encontré mi Plan B | La app y sus funciones, con grabación real de pantalla | Una situación, la función que la resuelve, el resultado |

- En Confesiones y Don Imprevisto se evita "se me cayó", "fallé", "me rompió la semana" y compensar una comida con ejercicio o ayuno.
- En Detrás del club, el origen tiene que ser real y estar registrado en el repo. No se nombra a ningún usuario ni se usan sus mensajes o capturas sin su permiso.

### Formato

- Reel de unos 12 segundos: 4 escenas de una idea cada una, gancho en el primer cuadro.
- Carrusel: 5 a 7 láminas de 1080x1350, una idea por lámina, portada con el gancho.
- Redes: Instagram, TikTok y YouTube Shorts. Facebook no recibe publicaciones.

### Diseño

- Texto grande y corto, en blanco sobre la imagen. Etiqueta en el lima de marca (`#D6FF3A`), con texto oscuro encima, con la serie o el paso.
- Letra: títulos en Inter y texto (subtítulos y etiquetas) en Manrope. El título va claramente más grande que el texto: en reels, 88 px contra 46 px, sobre 1080 px de ancho.
- Todo el texto fuera de lo que tapan la interfaz de Instagram y TikTok: la franja de arriba, la de abajo y los botones de la derecha.
- Logo de EVOLV en la última escena, bajo el texto.
- Cortes limpios entre escenas, sin fundidos.

### De dónde sale el contenido nuevo

Decisión de Claudia, 31 dic 2026.

- El contenido nuevo parte de dos fuentes: un avatar propio de Evolv y material grabado por el equipo.
- El avatar todavía no existe. Falta definir su aspecto, su voz, su papel (coach, usuario o presentador) y en qué series aparece. Hasta entonces no se generan piezas con avatar.
- Se permiten personas realistas hechas con IA. No se presentan como clientes reales, ni en testimonios, ni en antes y después.
- Toda pieza con avatar o personas hechas con IA lleva la etiqueta de IA de cada red. El material grabado, sin nada generado, no la lleva.

### Videos generados

- Primero una imagen fija revisada; después se anima en una sola toma, sin que los objetos cambien de forma.
- Un clip con errores se vuelve a generar; nunca se recorta para esconder el error.
- Cada pieza se revisa cuadro por cuadro antes de programarla.

### Lo que no se hace

- Texto apretado o tapado por la interfaz.
- Símbolos que no se entienden, como ">": se escribe en palabras.
- Pedir comentarios o que etiqueten a alguien, en ninguna serie: ni en la pieza ni en el texto de la publicación. Incluye "Comenta yo" y las preguntas de cierre para que respondan.
- Sudor exagerado, manos o caras deformes, objetos que cambian de forma.
