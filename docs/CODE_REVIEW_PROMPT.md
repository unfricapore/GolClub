Actúa como un **Senior Frontend Architect y Tech Lead** haciendo un Code Review estricto antes de aprobar un merge a `main` en el repositorio de **Footbito**.

**Rama a revisar:** `[NOMBRE_DE_LA_RAMA]` (compárala contra `main` ejecutando `git diff main...HEAD` o `git diff main...[NOMBRE_DE_LA_RAMA]` y revisando los archivos modificados completos).

**Regla estricta:** NO modifiques ningún archivo ni hagas commits. Tu trabajo en este turno es únicamente auditar, ejecutar comprobaciones de verificación y emitir un veredicto técnico claro.

---

### 1. Verificación automática obligatoria (ejecuta los comandos reales)
Ejecuta y reporta el resultado exacto de:
1. Comprobación de tipos de TypeScript (`npx tsc --noEmit` o script equivalente).
2. Suite de tests (`npm test` / `vitest run`).
3. Build de producción (`npm run build`).
4. `git status` y archivos tocados (`git diff --stat main...HEAD`) para detectar archivos basura, configuraciones locales (`.env`, `firebase-applet-config.json` alterados sin querer), `console.log` olvidados o dependencias innecesarias en `package.json`.

---

### 2. Checklist crítico específico de Footbito (Bloqueantes)
Audita los cambios frente a los pilares que no se pueden romper en este proyecto:

1. **Retrocompatibilidad con ligas ya existentes (`migrateLeagueState`):**
   - Si la rama añade nuevos campos a `Player`, `Club`, `LeagueState`, `Match` o `Market` (ej. edad, nacionalidad, estadísticas nuevas, etc.), **¿gestiona de forma segura ligas antiguas guardadas en Firestore que no tienen esos campos?**
   - Verifica que `migrateLeagueState` rellene valores por defecto deterministas, que no haya accesos `undefined` que rompan la UI y que el formato compacto `v: 2` (`unpackStateSnapshot` / `compactLeagueForStorage`) siga funcionando sin inflar innecesariamente el tamaño del documento (< 1 MiB).

2. **Integridad de Firestore, concurrencia y cuota:**
   - ¿Se respeta la regla de **cero escrituras automáticas** dentro de `useEffect`, `onSnapshot`, migraciones o temporizadores?
   - ¿Toda mutación compartida pasa por `commitCloudLeagueMutation` (`runTransaction` + `stateVersion`) sin introducir `setDoc`/`updateDoc` sueltos ni `.catch(() => {})` silenciosos?
   - ¿Mantiene exactamente **1 escritura por acción explícita del usuario** y respeta el guardado en lote donde aplica (ej. `Plantilla`)?
   - ¿Requiere cambios en `firestore.rules` o nuevos índices que no se hayan documentado?

3. **Permisos y seguridad multijugador:**
   - ¿Las acciones de administrador/test siguen restringidas a `league.adminId === user.uid` tanto en UI como en la lógica de mutación?
   - ¿Los bots, el algoritmo `Auto-11`, la generación de plantillas iniciales y el Mercado contemplan los nuevos datos o mecánicas introducidas?

4. **Coherencia visual, UI/UX y Modo Claro / Oscuro:**
   - **Dual Theme:** Comprueba que no haya colores hardcodeados que rompan el **Modo Claro** o el **Modo Oscuro ("Verde Estadio Nocturno")** (debe usar las variables CSS semánticas del proyecto `--bg-*`, `--text-*`, `--border-*` y el helper centralizado `TIER_STYLES` para Bronce/Plata/Oro/Diamante).
   - **Consistencia visual:** ¿Tipografías, espaciados, bordes, badges, scrollbars (`.match-scrollbar`), formatos numéricos (`es-ES` con puntos de miles y sin flechitas en inputs) y tablas siguen el mismo lenguaje visual que el resto de Footbito?
   - **Responsive y accesibilidad:** ¿Funciona bien en escritorio y móvil sin desbordamientos horizontales, textos cortados ni dobles scrollbars en modales?
   - **Rendimiento:** ¿Hay re-renders innecesarios en listas grandes (Plantilla, Mercado, Clasificación), falta de `useMemo` o cálculos pesados en el render?

5. **Calidad de código, tipado y tests:**
   - ¿Ausencia de `any` injustificados, código duplicado, funciones gigantes o lógica de negocio mezclada dentro de componentes de vista en lugar de `calculations.ts` / `generators.ts` / servicios?
   - ¿Incluye tests unitarios en `engine.test.ts` (o donde corresponda) para la nueva lógica o casos límite? Si no los trae, indícalo.

---

### 3. Formato obligatorio de tu informe de Code Review
Devuélveme el review con esta estructura exacta:

1. **Veredicto final:**
   - `✅ APROBADA PARA MERGEAR`
   - `⚠️ APROBADA CON CAMBIOS MENORES` (no rompen nada, pero conviene pulir)
   - `❌ CAMBIOS REQUERIDOS (NO MERGEAR)` (hay bloqueantes)
2. **Resumen ejecutivo (3–5 líneas):** Qué hace exactamente la rama y valoración general de calidad.
3. **Resultado de checks automáticos:** Tabla corta (`TypeScript`, `Tests`, `Build`, `Tamaño/Archivos sospechosos`).
4. **Hallazgos clasificados por severidad** (incluyendo siempre `archivo:línea`, explicación del problema y cómo arreglarlo):
   - 🔴 **Bloqueantes** (bugs, rotura de retrocompatibilidad, fallos de Firestore/sync, fallos de build/tipos).
   - 🟡 **Importantes** (diseño/estilos inconsistentes con modo oscuro o claro, problemas de responsive, código mal estructurado, falta de tests).
   - 🟢 **Sugerencias menores / Nitpicks** (mejoras opcionales de limpieza o UX).
5. **Impacto visual / UX:** Qué pantallas debería probar manualmente en navegador (tanto en modo oscuro como claro y en vista móvil) antes de hacer el merge.
6. **Mensaje listo para el compañero:** Un resumen breve, constructivo y directo (en tono de equipo) que pueda copiar y pasarle al autor de la rama con los puntos concretos a corregir (solo si hay hallazgos 🔴 o 🟡).