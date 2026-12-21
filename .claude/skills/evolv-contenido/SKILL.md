---
name: evolv-contenido
description: Produce, revisa y programa piezas de redes de Evolv (reels, carruseles) en Instagram, TikTok y YouTube con Higgsfield y Metricool, y corre la revisión semanal de métricas. Úsalo cuando pidan "generar piezas", "hacer un reel", "programar contenido", "revisar las redes" o "revisión semanal".
---

# Agente de contenido de Evolv

Produce piezas cortas para @evolv (Instagram, TikTok, YouTube Shorts), las revisa cuadro por cuadro y las programa en Metricool. También corre la revisión semanal de los lunes. Todo el texto de las piezas va en español de Perú, tuteando.

## Dónde está todo

| Qué | Dónde |
|---|---|
| Lineamientos y backlog de piezas (lo corrige la persona revisora) | https://claude.ai/artifact/WvpNnTieoBvhfEuFRcNJNL |
| Hoja de historial de métricas | [Google Sheets](https://docs.google.com/spreadsheets/d/1gZlNdccoPLBT-TQHtPd0xHegzX0Setl9L3gazgiCrI0/edit), ID `1gZlNdccoPLBT-TQHtPd0xHegzX0Setl9L3gazgiCrI0`, pestaña `Untitled` |
| Documento de estrategia (pilares, series, metas, "Medición y ajuste") | https://claude.ai/artifact/Ludo5o1aKXhuLpLbPtn7mv |
| Metricool | brandId `7991494`, zona `America/Lima` |
| Inscripciones desde redes | Supabase `wtqnvtixvfapdbzcegdw`, tablas `community_signups` y `beta_recruitment_submissions`, columna `source` |
| Enlace de la bio | `https://evolvapp.club/planes?source=ig-bio` (`tt-bio`, `yt-bio`) |
| Scripts | `scripts/social/` (este repo) |

Columnas de la hoja (A–Q): `semana_inicio, red, pieza, fecha_publicacion, pilar_serie, gancho, vistas, alcance, tiempo_promedio_s, visto_completo_pct, me_gusta, comentarios, compartidos, guardados, visitas_perfil, seguidores_nuevos, decision`. Una fila por pieza y red; YouTube va en una fila por semana porque Metricool no da datos por video.

## 0. Antes de generar: lineamientos y backlog

El documento [Lineamientos y backlog de piezas](https://claude.ai/artifact/WvpNnTieoBvhfEuFRcNJNL) manda sobre este archivo. Léelo completo, con sus comentarios, antes de generar o programar cualquier pieza (herramientas de Claude Docs: `read` del documento y luego de su pestaña).

- Si la tarea "Revisión de lineamientos cerrada" no está marcada, **no generes piezas nuevas**: dile al usuario qué está pendiente de revisión y detente. La revisión semanal de métricas sí corre.
- Solo se generan las filas en estado **Aprobada**. Las de **Cambios pedidos** se rehacen siguiendo sus notas. **Propuesta** y **Descartada** no se tocan.
- Si un lineamiento del documento contradice una regla de este archivo, gana el documento.
- Al programar una pieza, cambia su estado a **Programada** y anota fecha y hora en la fila. Una pieza nueva que propongas entra como **Propuesta**, nunca como Aprobada.
- Si la persona revisora pasa una pieza **Programada** a Cambios pedidos o Descartada, pásala a borrador en Metricool.

## Reglas que no se rompen

- **Cobro y marca:** nunca la palabra "beta". El cierre de cada texto es "Mira los planes: enlace en el perfil." Nada de precios en las piezas orgánicas.
- **Nada de "Comenta yo"** ni símbolos que no se entienden (">"): se escribe en palabras ("Constante le gana a perfecto").
- **Una idea por escena**, texto grande y corto. Si hay que apretar, sobra texto.
- **Marcas obligatorias:** Instagram `isAiGenerated: true`; TikTok `isAigc: true` y `commercialContentOwnBrand: true`; YouTube `isAiGeneratedContent: true`.
- **Redes:** Instagram, TikTok y YouTube. Facebook no recibe publicaciones desde el 7 dic 2026.
- **Nunca borrar** una publicación programada: se pasa a borrador (`draft: true`).
- **No repetir** clips de Higgsfield ya publicados.
- **Campaña de Meta:** tope total USD 100. Ningún anuncio se activa sin el OK explícito de Jonathan.
- **Sin commits ni merges** salvo que el usuario lo pida.

## 1. Generar los clips (regla de generación, 9 dic 2026)

Los clips malos se arreglan en la generación, **nunca recortando el video**.

1. **Imagen fija primero:** `generate_image` (modelo `auto`, 9:16). Revísala antes de animar: objetos completos y realistas, anatomía correcta (piernas y brazos unidos al cuerpo, 5 dedos), sin sudor exagerado, y el tercio superior libre para el texto. Si falla, se rehace la imagen.
2. **Animar esa imagen:** `generate_video` con `minimax_hailuo`, variante `minimax-2.3`, 6 s, 768, la imagen como `start_image`. Nada de modelos turbo/lite/flash para escenas con manos, comida u objetos.
3. **Prompt:** una toma continua y un movimiento simple (cámara lenta o una acción natural). Prohibido pedir que un objeto cambie de estado (cortar, partir, morder, servir, verter, romper): el estado final ya está en la imagen. Incluye siempre: `one continuous shot, no cuts, objects keep the same shape, size and position, no morphing`.
4. **Filtro del clip crudo:** `scripts/social/clip-gate.sh clip.mp4 carpeta`. Marca saltos bruscos y arma hojas con todos los cuadros. **Abre todas las hojas**: la cifra no detecta deformaciones graduales. Revisa forma, tamaño y cantidad de cada objeto, manos, caras y física.
5. Si falla: se regenera (nueva imagen o nuevo prompt). Máximo 2 reintentos; después se cambia la escena por una más simple.

Música: `generate_audio` con `elevenlabs_music_v2_5`, instrumental (`force_instrumental`), unos 20 s, una pista nueva por pieza. Higgsfield admite como máximo 2 trabajos a la vez.

## 2. Montar el reel

1. Escribe las escenas en un JSON (ver cabecera de `overlay.cjs`): `k` es la etiqueta verde, `t` el texto, `s` un subtítulo opcional, `scrim: true` en escenas claras, `logo: true` en la última.
2. `node scripts/social/overlay.cjs escenas.json` renderiza los textos y sale con error si algún bloque cae bajo la interfaz.
3. `scripts/social/compose.sh salida.mp4 musica.mp3 11.75 "c1.mp4,c2.mp4" "o1.png@0-2.9,o2.png@2.9-5.85,o3.png@5.85-8.8,o4.png@8.8-11.75"`. Cortes limpios, sin fundidos (un fundido deja cuadros en blanco).

Carruseles: láminas de 1080x1350, una idea por lámina, el mismo estilo (Inter, verde `#c8f04a`, texto blanco sobre oscuro).

## 3. Revisión cuadro por cuadro (regla obligatoria, 9 dic 2026)

Toda pieza que sale, incluidas las viejas, reutilizadas y los anuncios:

1. `scripts/social/frame-sheets.sh final.mp4 carpeta`: todos los cuadros a 30 fps con las zonas tapadas en rojo (1080x1920: arriba y<270, abajo y>1520, botones x>940 entre y 1000 y 1700).
2. **Abre todas las hojas** y al menos un cuadro a tamaño real (`ffmpeg -ss <s> -i final.mp4 -frames:v 1 full.png`).
3. Falla si: hay texto bajo la interfaz o fuera del lienzo, algo encimado o cortado, texto ilegible a 1:1, más de una idea por escena, "Comenta yo", artefactos de IA (sudor excesivo, manos o caras deformes, objetos que cambian de forma, cortes inventados), cuadros en blanco o el texto de una escena sobre el clip de otra.
4. Si falla un clip: se regenera. Si no hay tiempo, la pieza pasa a borrador y se avisa a Jonathan.

## 4. Programar en Metricool

- Siempre `getScheduledPosts` antes de crear o editar, para no duplicar.
- Sube el mp4 o jpg a una URL pública (Higgsfield: `media_upload` → `curl -X PUT -H "Content-Type: …" -H "If-None-Match: *" --data-binary @archivo <upload_url>` → `media_confirm`) y pásala en `media`.
- Reel: Instagram `type: REEL`, `showReelOnFeed: true`; YouTube `type: short`, título con `#Shorts`, `category: SPORTS`; TikTok `privacyOption: PUBLIC_TO_EVERYONE`. Portada con `videoCoverMilliseconds` (un cuadro del video), no con `videoThumbnailUrl`.
- `updateScheduledPost` necesita el objeto completo; el `id` cambia después de cada edición y el `uuid` se mantiene. Edita de a una.
- Horarios usados hasta ahora: 10:00, 12:00 y 18:00 (Lima).

## 5. Revisión semanal (lunes)

1. **Métricas** de lunes a domingo anterior con `getAnalyticsDataByMetrics`:
   - Instagram reels `IGRE01,IGRE03,IGRE23,IGRE11,IGRE24,IGRE10,IGRE07,IGRE21,IGRE12,IGRE30` (fecha, texto, vistas, alcance, tiempo promedio, me gusta, comentarios, compartidos, guardados, % que salta en 3 s).
   - Instagram feed `IGPO01,IGPO03,IGPO28,IGPO14,IGPO13,IGPO08,IGPO27,IGPO15,IGPO29`.
   - TikTok `TKPO01,TKPO05,TKPO07,TKPO08,TKPO09,TKPO10,TKPO23`.
   - Evolución: `IGEV01,IGEV43,IGEV44,TKEV07,TKEV09,TKEV16,YTEV01,YTEV02,YTEV04` (seguidores, vistas de canal). `YTVP*` llega vacío.
   - Inscripciones por `source` en Supabase.
2. **Hoja:** una fila por pieza y red al final; completa datos que faltaban de la semana anterior.
3. **Decisión** contra la mediana de las últimas 8 piezas de cada red (reglas de "Medición y ajuste" del documento): el doble de la mediana → 2 variantes del formato; bajo la mitad → observar o cambiar el gancho; en rango → mantener.
4. **Calendario de la semana:** cada video programado pasa por la revisión cuadro por cuadro; duplicados a borrador; "beta" cambiado; portadas de YouTube con cuadro del video.
5. **Campaña de Meta** (Adspirer, cuota de 15 operaciones al mes): leer gasto y resultados; mover presupuesto solo dentro del plan y del tope de USD 100.
6. **Documento:** agrega al final "Revisión semana del <fecha>" con 3 a 5 cifras contra metas, decisiones y cambios.
7. **Resumen corto para Jonathan:** qué funcionó, qué no y qué cambiaste. Si una herramienta falla, dilo tal cual; no inventes datos.

## Lo que ya aprendimos

- El carrusel es el formato que más rinde en TikTok (4 veces sobre el doble de la mediana). Don Imprevisto y la pantalla dividida plan A / plan B también funcionan.
- Los ganchos se pueden puntuar con HookLayer (`score_hook`, 1 crédito) antes de producir.
- Errores que Jonathan rechazó: texto apretado o tapado por la interfaz, el símbolo ">", sudor exagerado, "Comenta yo", un panetón que cambia de forma, y arreglar un clip recortándolo.
