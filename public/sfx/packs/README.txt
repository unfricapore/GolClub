Footbito — Clips de audio opcionales para la Apertura de Sobres
==============================================================

Puedes soltar cualquiera de estos 8 archivos .mp3 en esta carpeta
(`public/sfx/packs/`) y el juego los reproducirá automáticamente con
fade-out suave de 150 ms al saltar o cerrar el modal, sin tocar código.

Si falta alguno de los archivos, Footbito usará automáticamente el
sintetizador cinematográfico de Tone.js como respaldo para ese efecto.

Archivos esperados:
1. pack-charge.mp3      — Tensión / carga del sobre antes de rasgarse
2. diamond-upgrade.mp3  — Chispazo eléctrico al cambiar el halo dorado a cian Diamante
3. pack-tear.mp3        — Sonido de desgarro / explosión al abrirse el sobre
4. walkout-hit.mp3      — Golpe cinematográfico de cada paso del Walkout Diamante
                          (se reproduce automáticamente con playbackRate progresivo:
                           0.94 -> 1.00 -> 1.07 -> 1.15 en los 4 pasos)
5. reveal-bronze.mp3    — Fanfarria al revelar carta Bronce
6. reveal-silver.mp3    — Fanfarria al revelar carta Plata
7. reveal-gold.mp3      — Fanfarria al revelar carta Oro / Insignia
8. reveal-diamond.mp3   — Gran fanfarria al revelar carta Diamante

--------------------------------------------------------------
Cómo limpiar silencios y normalizar volumen al añadir nuevos .mp3
--------------------------------------------------------------
Cuando añadas nuevos archivos (por ejemplo `reveal-bronze.mp3` y
`reveal-silver.mp3`), ejecuta desde la raíz del proyecto:

  node scripts/process-pack-sfx.mjs reveal-bronze.mp3 reveal-silver.mp3

O para procesar todos los `.mp3` de la carpeta:

  node scripts/process-pack-sfx.mjs

El script recorta silencios al inicio y al final, aplica micro fade-out,
normaliza a -16 LUFS / -1.5 dBTP en 2 pasadas y exporta a MP3 192 kbps.
