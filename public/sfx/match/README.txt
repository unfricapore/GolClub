Footbito — Match Center Hybrid Audio Clips (`public/sfx/match/`)
================================================================

Coloca aquí tus archivos `.mp3` reales (recomendado: normalizados a -16 LUFS, 192 kbps y sin silencio muerto al inicio).
Si algún archivo todavía no existe, `src/utils/matchAudio.ts` usa automáticamente el sintetizador de respaldo en `Tone.js` sin errores en consola.

Nombres exactos soportados:
- whistle-start.mp3     -> Pitido inicial y saque de segunda parte
- whistle-foul.mp3      -> Silbato de falta / tarjeta amarilla o roja
- whistle-fulltime.mp3  -> Pitido final del partido (90+4')
- kick.mp3              -> Golpeo seco de balón en disparos, córners y faltas
- woodwork.mp3          -> Impacto metálico en palo o larguero
- save.mp3              -> Paradón / estirada del portero
- goal-roar.mp3         -> Explosión de la grada al entrar el balón en la red
