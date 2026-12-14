# GolClub — Contexto de Producto, Marca y Diseño

> Documento vivo de referencia sobre qué es **GolClub**, cómo se ve, cómo se juega y qué tono utiliza. Pensado para colaboradores y sesiones de diseño, branding, copy y producto.

---

## 1. Concepto, Propósito y Tono de Marca

**GolClub** es un juego web multijugador de gestión futbolística pensado para crear ligas privadas entre amigos o compañeros de oficina. Combina la gestión de un club —alineación, economía, estadio y fichajes— con dos ritmos de juego: **Modo Clásico** (jornadas diarias con 5 minijuegos arcade competitivos y partidos de 6 minutos) y **Modo Arcade** (avance por *Ready-Check* entre amigos, partidos ágiles de 1 minuto y progresión de estadísticas según el rendimiento sobre el césped). Está diseñado para disfrutar en sesiones breves manteniendo vivo el pique social entre jornadas.

### Diferencial clave
- **Frente al mánager clásico solitario:** aquí no juegas aislado contra la máquina; compites en ligas privadas con código de invitación contra tus amigos, mientras los Bots IA rellenan los huecos para que siempre haya un calendario completo desde el primer día.
- **Frente al fantasy pasivo:** no dependes solo de resultados externos ni te limitas a esperar. Cada día puedes marcar diferencias entrenando en 5 minijuegos de habilidad cuyo ranking enfrenta únicamente a los mánagers humanos de tu liga, pujando a ciegas en el mercado diario y gestionando una economía de club real con taquilla, patrocinadores y salarios.

### Personalidad y atmósfera
- **Futbolero y táctico:** transmite sabor a vestuario, pizarra, previa de partido y estadio nocturno, sin perder claridad.
- **Competitivo pero cercano:** pensado para comentar resultados en el grupo de amigos; celebra el mérito diario (el Pichichi, el MVP del partido, el líder del entrenamiento) y castiga el despiste de forma divertida (quien no entrena pierde estadísticas).
- **Moderno con guiño retro pixel-art:** interfaz limpia, ordenada y sin ruido visual, donde los retratos pixel art de 32 bits, los escudos heráldicos y la vista cenital del campo aportan carácter propio y nostalgia bien medida.

---

## 2. Identidad y Sistema Visual Real

### Nombre de marca y logotipo actual
- **Nombre oficial:** `GolClub` (en la barra superior aparece como **`GOLCLUB`** en tipografía condensada en negrita, con `GOL` en color principal de texto y `CLUB` en verde acento `#15803D` en modo claro / `#56D382` en modo oscuro).
- **Imagotipo oficial (pixel art 32-bit, adaptable Día/Noche):** GolClub cuenta con su identidad visual definitiva en estilo pixel art de 32 bits con dos variantes cromáticas coordinadas con el tema activo: una edición **Estadio Nocturno** para Modo Oscuro (cielo nocturno y contorno azul marino `#030A14`) y una edición **Estadio Diurno** para Modo Claro (cielo azul luminoso, césped vivo y contorno verde bosque `#165C34` en armonía con la cabecera blanca):
  - **Emblema completo:** escudo de estadio con focos encendidos, portería, balón con estela verde neón y la tipografía pixel art **`GOLCLUB`** (`GOL` en verde degradado y `CLUB` en blanco y oro) integrada en la base. Preside la pantalla de acceso y la pantalla de bienvenida (en bloque horizontal junto a un divisor sutil y el subtítulo **`SOCIAL FOOTBALL MANAGER`**), y sirve como imagen principal al compartir enlaces.
  - **Isotipo (escudo sin texto):** versión compacta del escudo con estadio, portería y balón con estela verde, utilizada en la barra de navegación superior junto al nombre tipográfico, en pantallas de carga y en la cabecera del modal de ligas.
  - **Icono cuadrado de pestaña y app:** versión 1:1 a sangre completa con doble marco oscuro y verde, centrada en el balón con estela frente a la portería y los focos del estadio, utilizada como favicon del navegador e icono de acceso directo móvil.

### Paleta de colores exacta

#### Modo Oscuro — "Verde Estadio Nocturno"
Inspirado en la iluminación de un estadio de noche: evita el negro puro o gris genérico y apoya toda la jerarquía en verdes profundos muy legibles.

| Rol visual | Código HEX / RGBA | Uso principal |
| :--- | :--- | :--- |
| Fondo principal | `#0B140F` | Lienzo base de la aplicación |
| Superficie de tarjetas y barra superior | `#111E17` | Contenedores principales, cabecera y navegación móvil |
| Superficie elevada | `#17281F` | Sub-tarjetas, campos de formulario, cabeceras de tabla y pastillas |
| Hover / estado activo suave | `#1E3529` | Interacción en filas y botones secundarios |
| Selección / fila destacada | `#1A3526` | Tu club en tablas, contratos activos, avisos positivos |
| Bordes sutiles / interiores | `rgba(148, 197, 165, 0.14)` / `0.12` | Separadores de tarjetas, filas y módulos |
| Bordes destacados | `rgba(148, 197, 165, 0.28)` | Modales y elementos con mayor énfasis |
| Texto principal | `#EDF5F0` | Títulos, nombres de clubes y valores clave |
| Texto secundario | `#9AB3A3` | Descripciones, subtítulos y metadatos |
| Texto terciario / etiquetas | `#6B8574` | Etiquetas de tabla, pistas y estados desactivados |
| Acento principal | `#3E8E52` (hover `#4DA864`) | Botones principales y acciones clave |
| Acento verde luminoso | `#56D382` | Pestaña activa, cifras económicas positivas y estados en vivo |
| Alerta / negativo | `#F87171` | Balances negativos, derrotas, retiradas y errores |

#### Modo Claro
Aspecto editorial limpio sobre tonos piedra verdosos muy suaves, con verde césped como acento.

| Rol visual | Código HEX | Uso principal |
| :--- | :--- | :--- |
| Fondo principal | `#F3F5F2` | Lienzo base de la aplicación |
| Superficie de tarjetas y barra superior | `#FFFFFF` | Contenedores principales y barra de navegación |
| Superficie elevada / pastillas | `#F7F9F6` / `#F1F4F0` | Cabeceras de tabla, inputs y selectores |
| Hover / fila destacada | `#EEF3EE` / `#EEF7F0` | Interacción y club propio resaltado |
| Bordes sutiles / interiores / fuertes | `#DCE3DC` / `#E6EBE5` / `#CBD6CD` | Separadores y contornos |
| Texto principal / secundario / terciario | `#14201A` / `#54665D` / `#64756C` | Jerarquía tipográfica completa |
| Acento principal / hover | `#15803D` / `#166534` | Botones primarios, pestaña activa y cifras positivas |
| Alerta / negativo | `#B91C1C` | Gastos, pérdidas y acciones de riesgo |

- **Césped táctico (pizarra y campo):** franjas alternas en `#1B6E3A` y `#176233`.
- **Match Center (cabecera y paneles propios):** mantiene siempre estética nocturna de retransmisión sobre fondos `#0F1B15`, `#0D1812` y `#13221A`, acento verde `#86EFAC` y amarillo gol `#FDE047`.

### Rangos de jugadores (`OVR`) y sus colores

La media general (`OVR`, de 0 a 99) clasifica a cada futbolista en 4 rangos coherentes en tarjetas, filas, marcos de retrato, etiquetas y pastillas de estadísticas:

| Rango | Umbral `OVR` | Modo Claro (fondo / borde / texto / badge) | Modo Oscuro (fondo / borde / texto / badge) | Marco del retrato (claro / oscuro) |
| :--- | :---: | :--- | :--- | :--- |
| **Bronce** | `0 – 59` | Degradado `#FFFDFB → #F7E8D9` · borde `#E3C6AB` · texto `#9A3412` · badge `rgba(253, 230, 206, 0.8)` | Degradado `rgba(180, 106, 60, 0.16) → rgba(17, 30, 23, 0.96)` · borde `rgba(216, 138, 86, 0.48)` · texto `#F2B082` · badge `rgba(180, 106, 60, 0.26)` | `#8B4513` / `#9A542A` (brillo `#E69F5C`) |
| **Plata** | `60 – 75` | Degradado `#FFFFFF → #E9EFF5` · borde `#CBD5E1` · texto `#334155` · badge `#E6ECF2` | Degradado `rgba(168, 188, 206, 0.14) → rgba(17, 30, 23, 0.96)` · borde `rgba(190, 208, 224, 0.42)` · texto `#E3EDF5` · badge `rgba(156, 178, 198, 0.24)` | `#475569` / `#647C90` (brillo `#CBD5E1`) |
| **Oro** | `76 – 90` | Degradado `#FFFEF7 → #FDF0B8` · borde `#E7CB68` · texto `#854D0E` · badge `#FEF3C7` (borde `#F5C84B`) | Degradado `rgba(234, 179, 8, 0.17) → rgba(17, 30, 23, 0.96)` · borde `rgba(245, 197, 66, 0.58)` con halo suave · texto `#FDE047` · badge `rgba(234, 179, 8, 0.24)` | `#A16207` / `#B8860B` (brillo `#FACC15` / `#FDE047`) |
| **Diamante** | `91 – 99` | Degradado `#F9FDFF → #D6EFFE` · borde `#8CD0F7` · texto `#0369A1` · badge `#DFF3FF` (borde `#7DD3FC`) | Degradado `rgba(56, 189, 248, 0.20) → rgba(17, 30, 23, 0.96)` · borde `rgba(96, 215, 255, 0.65)` con halo luminoso · texto `#8CE0FF` · badge `rgba(56, 189, 248, 0.24)` | `#0369A1` / `#0E7CA8` (brillo `#38BDF8` / `#7DD3FC`) |

### Tipografías
- **Títulos y marcas (`Display`):** **Barlow Condensed** (pesos 600, 700 y 800) — condensada, deportiva y con presencia de marcador de estadio.
- **Interfaz y cuerpo:** **Plus Jakarta Sans** (pesos 400, 500, 600 y 700) — geométrica, clara y amable para lectura prolongada.
- **Cifras, marcadores y datos:** **JetBrains Mono** (pesos 500, 600 y 700, números tabulares) — alineación impecable en presupuestos, clasificaciones, cronómetros y estadísticas.

### Estilo ilustrativo y de interfaz
- **Retratos de futbolistas (pixel art 32-bit):** cada jugador tiene un retrato único y permanente en estética pixel art de 32 bits (estilo clásico de consola portátil), con contorno oscuro tintado, sombreado de piel y cabello, 6 tonos de piel, 7 colores de pelo con distribución realista (canoso poco frecuente), 7 peinados (incluida cinta con los colores del club), 5 colores de ojos, 4 expresiones, 3 estilos de vello facial y 3 patrones de camiseta que adoptan automáticamente los colores del club propietario, enmarcados según su rango (`Bronce` a `Diamante`).
- **Escudos de clubes (sistema modular profesional):** emblemas heráldicos combinables con **20 formas** (*Clásico*, *Español*, *Barroco*, *Inglés*, *Medallón*, *Italiano*, *Hexágono*, *Diamante*, *Estandarte*, *Gótico*, *Alado*, *Octógono*, *Águila*, *Moderno*, *Laureado*, *Francés*, *Nórdico*, *Sudamericano*, *Vértice*, *Cinta*), **20 patrones interiores** (*Liso*, *Mitad V*, *Mitad H*, *Bastones*, *Rayas Finas*, *Franjas H*, *Banda Diag*, *Banda Inv*, *Cruz*, *Nórdica*, *Aspa X*, *Cuadrantes*, *Ajedrez*, *Chevrón*, *Doble V*, *Barra Central*, *Tercios H*, *Rayos*, *Rombos*, *Jefe + Rayas*), **16 colores futboleros** (principal y secundario, sincronizados con las camisetas del equipo), **5 colores de borde y detalles** (*Oro*, *Plata*, *Negro*, *Bronce* o *Igual al secundario*), **0 a 5 estrellas** en arco superior, **3 coronas** (*Real*, *Mural*, *Moderna*), **2 marcos exteriores** (*Laurel*, *Alas*), **doble borde**, **6 bandas para siglas** (*Banda H*, *Cinta*, *Diagonal*, *Cápsula*, *Jefe Top*, *Sin Banda*) y **8 emblemas interiores** (*Balón*, *Torre*, *Rayo*, *León*, *Águila*, *Ancla*, *Llama*, *Sol*). El editor organiza las opciones en 4 subpestañas con cabecera de vista previa fija (escudo grande, miniatura real *En tabla* simplificada para máxima legibilidad y vista previa de *Equipación*, más botones *Aleatorio* equilibrado e *Invertir*). Disponible para todos los mánagers al crear liga, al unirse por código y editable en pretemporada o entre temporadas (bloqueado durante temporada activa).
- **Fondo atmosférico de estadio pixel art:** ilustración panorámica de un estadio nocturno (gradas, tres torres de focos, portería, banderín de córner y césped rayado). En la pantalla de acceso permanece fija con viñeta oscura protectora; en el interior de la aplicación se desliza lateralmente de forma muy lenta y persistente sin reiniciarse al cambiar de pestaña, acompañada de micro-animaciones discretas de estilo pixel art (pulso en los focos, destellos puntuales en las gradas y brisa en el banderín de córner) y velos adaptados tanto a Modo Oscuro como a Modo Claro.
- **Tarjetas, tablas e indicadores de evolución:** diseño limpio con bordes definidos, esquinas redondeadas, códigos de color funcionales (rango del jugador, alertas ámbar/rojo por fuera de posición, banderas de 24 nacionalidades) y pastillas compactas de evolución (`▲ / ▼`) que despliegan un resumen interactivo con curva de progreso, cambios acumulados en las 5 estadísticas y registro de últimos hitos.
- **Match Center:** modalidad de retransmisión nocturna siempre oscura, con campo 2D cenital de césped rayado, fichas de los 11 jugadores posicionadas según la formación real de cada club (reflejando expulsiones en directo), balón animado con estela y pases fluidos, narración en vivo con iconos de evento y cartelas dramáticas a pantalla parcial para goles y descanso.
- **Experiencia móvil responsive (iOS Safari & Android):** arquitectura adaptativa en `< md` sin alterar el layout de escritorio (`lg:` / `xl:`): soporte de `viewport-fit=cover` con `env(safe-area-inset-*)`, todos los modales blindados con `dvh` + portales sobre `document.body` (`z-[75]`) + pie fijo siempre pulsable (`ApplyConsumableModal`, `ConsumablePackModal` 1 de 3 y Taquilla Llena 10/10, `PackOpeningModal`, `Match Center`, `LeagueModal` y `MinigameCanvasModal`), navegación de **1 columna** en el **Correo del Club** (`lista ↔ lectura` con botón *Volver*), tarjetas compactas de 2 niveles en `Plantilla` (Alineación y Vista Detallada), filtros avanzados colapsables en `Mercado Diario`, tablas sin scroll horizontal en `Liga` y `Entreno`, inputs `16px` (`text-base sm:*`) para evitar auto-zoom en Safari iOS y popovers táctiles acotados al ancho de pantalla (`<EnergyBar />`, `EffectiveOvrBadge`, `PlayerProgressionBadge`, `ConsumableEffectMicroBadge` y `PlayerStatusBadges`).

---

## 3. Mapa Actual del Producto

El juego se estructura en una barra superior con el isotipo y nombre `GOLCLUB`, hasta **7 pestañas principales** en **Modo Clásico** (`Inicio`, `Liga`, `Estadio`, `Club`, `Plantilla`, `Entreno`, `Mercado`; ocultando `Entreno` en **Modo Arcade** y ocultando `Club` si tanto Cuerpo Técnico como Banca están desactivados en la liga, adaptándose en móvil a una barra inferior fija limpia de 5, 6 o 7 pestañas), selector de tema claro/oscuro, acceso al gestor de **Ligas** y cierre de sesión, más una franja persistente con el resumen del club (escudo, nombre, liga, posición, botón pixel art del **Correo del Club** con contador de no leídos, presupuesto —marcado en rojo si entra en negativo—, balance base por jornada y cuenta atrás o estado de *Ready-Check*). En **Modo Arcade**, mientras la temporada está activa, aparece además una barra persistente de **Ready-Check** visible desde cualquier pestaña.

### Inicio
Panel de mando diario del club:
- **Aviso de pretemporada** (si la liga aún está en lobby o entre temporadas) con el código de invitación, acceso rápido a `Personalizar club` y botón para gestionar la liga.
- **Tarjeta del próximo partido:** muestra ambos escudos, mánagers, cuenta atrás o estado (`Próximo`, `Ready-Check`, `● EN DIRECTO · X'`, `Finalizado`), interruptor discreto **`Sin spoilers`**, acceso directo a `Ajustar alineación` y el botón contextual del Match Center (`Ver Previa`, `Ver Partido en Vivo` o `Ver Resumen`). En Modo Clásico el administrador dispone además de un acceso de pruebas para adelantar la jornada. Cuando el **Modo Sin Spoilers** está activo y existen partidos disputados sin ver, aparece un banner superior (*"Tienes X partido(s) disputado(s) sin ver"* con `Ver en diferido` y `Revelar resultados`), la clasificación compacta se cubre con un velo translúcido protector y las entradas sensibles del Muro de la Liga se difuminan.
- **Panel de ritmo de liga:**
  - En **Modo Clásico**, muestra el **Entrenamiento · Jornada X** con las disciplinas completadas en la jornada (`X/5 jugados`), intentos por minijuego (`0/3`) —o **Modo práctica** en pretemporada— y balance económico base por jornada.
  - En **Modo Arcade**, muestra el panel **Modo Arcade · Ready-Check** con el estado de confirmación de cada mánager humano, botón de confirmación (`Estoy Listo` / `Liquidar` / `Cerrar Temporada`), opción de `Forzar` para el administrador y resumen de la progresión por partido.
- **Clasificación compacta:** muestra el Top 3 y tu club (expandible a toda la tabla) con acceso directo a la vista de Liga.
- **Muro de la Liga:** cronología social con fichajes (destacando subastas competidas), resultados de jornadas, resúmenes de entrenamiento por jornada o evolución por rendimiento, ampliaciones de estadio y novedades de la liga.

### Liga
Centro de competición organizado en 4 subpestañas:
- **Clasificación:** tabla completa con posición, club, mánager o Bot IA, `PJ`, `G`, `E`, `P`, `GF`, `GC`, `DG` y `PTS`, destacando líder y podio.
- **Calendario:** navegación jornada a jornada o filtro `Solo mis partidos`, interruptor **`Sin spoilers`**, fechas (o etiqueta `Ready-Check` / `Modo Arcade` / `● EN DIRECTO · X'`), marcadores (`? - ?` en partidos propios aún no vistos con Anti-Spoiler activo) y acceso al Match Center de cada encuentro incluyendo **`Ver en diferido`** junto a `Ver Resumen` en todos los partidos finalizados (tanto propios como de otros clubes). Si hay partidos pendientes en **Modo Sin Spoilers**, `Clasificación` y `Goleadores` muestran también un velo protector con acceso directo al diferido o a revelar igual.
- **Goleadores (Pichichi):** tabla de máximos artilleros de la temporada actual con retrato, bandera, posición, edad, rango, club, `OVR`, partidos marcando y total de goles.
- **Palmarés:** vitrina histórica con ranking de títulos acumulados y registro de campeones y Pichichis de cada temporada completada.
- **Gestor de Ligas Privadas y Lobby (modal):** permite cambiar entre varias ligas activas mediante un desplegable tematizado con etiquetas de estado en español (`Activa`, `Pretemporada`, `Entre temporadas`) e insignia `Admin`, crear una liga nueva eligiendo **Modo Clásico** o **Modo Arcade** y configurando reglas (equipos, presupuesto inicial, tamaño de mercado y, en Clásico, partidos al día y horarios), diseñar el escudo y colores del club tanto al crear liga como al unirse por código, personalizar tu propio club durante pretemporada o entre temporadas, cambiar de modo únicamente en pretemporada, aprobar o rechazar solicitudes pendientes, transferir la administración (`Hacer Admin`), salir de una liga de forma segura (retirando el club en lobby o convirtiéndolo en Bot IA si la temporada está en curso, y exigiendo elegir sucesor si el administrador sale habiendo otros humanos) y eliminar ligas permanentemente (con borrado automático si una liga se queda sin mánagers humanos). También existe una **Liga Demo** local para probar el juego sin cuenta y acceso con cuenta de Google para ligas online.

### Estadio
Gestión de infraestructuras, grada, taquilla dinámica e ingresos fijos:
- **Vista del estadio y ampliaciones:** gráfico del estadio que evoluciona visualmente con el nivel (hasta 4 anillos de grada y focos nocturnos a partir del nivel 3), indicador de nivel (`1/10`) y aforo actual, taquilla estimada como local y botón `Ampliar Gradas` (con coste reducido de **€750.000** para subir a Nivel 2).
- **Afición, Atractivo del Partido y Entradas:** barra de felicidad de la afición (`0% – 100%`) y, con **Taquilla Dinámica** activa, indicador del **Atractivo del próximo partido en casa (`0–100`)** con etiquetas de ambiente (`Ambiente frío`, `Ambiente normal`, `Gran cita`, `Día del Club`), factores desglosados (`Rival humano`, `Afición`, `Racha`, `Partidazo TV`), aviso de boicot (`<20%` afición) y recaudación/asistencia estimada en vivo dentro de cada una de las 4 tarifas (`Bajo`, `Normal`, `Alto`, `Abusivo`), sin ningún bufo artificial de rendimiento en el campo (*sin Efecto Caldera*).
- **Patrocinadores Vivos y Mini-Misiones:** con **Patrocinadores Dinámicos** activos, catálogo completo de **18 marcas** (agrupadas por nivel de estadio) con contratos por jornadas escalados al tamaño de la liga, pago fijo por jornada + prima por objetivo con barra de progreso y rescisión anticipada (`2×` cuota fija); si el módulo está desactivado, conserva el catálogo clásico de 6 patrocinadores anuales. El resumen de caja por jornada muestra solo los módulos activos (patrocinadores, merchandising estimado, salarios y cuota bancaria si existe crédito).

### Club *(visible cuando Cuerpo Técnico y/o Banca están activos)*
Centro de gestión directiva del club dividido en hasta 2 subpestañas dinámicas:
- **Cuerpo Técnico (6 empleados permanentes, €0 de mantenimiento por jornada):** inversión única por nivel con beneficios permanentes: **Preparador Físico** (N1–N5, reduce multiplicativamente el desgaste de energía por partido sin alterar la constante base), **Ojeador Jefe** (N1 Termómetro cualitativo de subastas sin revelar importes ni rivales, N2 `-12%` salario en nuevos fichajes, N3 pujas desde el `95%` del valor + `-5%` de coste final en subastas ganadas y traspasos a Bots, N4 *Agenda Privada* exclusiva cada 3 jornadas), **Jefe Médico** (N1–N5, reduce riesgo de lesión hasta `-40%` y recaída de `Tocado` al `22%/15%` sin acortar duración de bajas), **Director de Marketing** (N1–N5, hasta `+75%` Merchandising cuando está activo, `+20%` fijo en nuevos patrocinadores y amortiguación de `-1/-2` puntos de felicidad tras derrota), **Director de Cantera** (N1–N5, *Pruebas del Equipo B* 2 veces por temporada eligiendo 1 de 3 promesas gratis con persistencia anti-reroll) y **Segundo Entrenador** (N1–N5, sube probabilidad de `+2` en `<23` hasta `55%`, suaviza penalización de misma línea `-5%` hasta `-3%` en convivencia con *Ajuste de Rol* y muestra un *Informe Táctico* de rivales Bot IA en Previa desde N2).
- **Banca y Créditos (4 entidades con intereses fluctuantes cada 4 jornadas):** **Caja Vecinal**, **Banco Cantabria**, **BBVía Capital** y **Prestige Bank**, protegidos por **5 candados de equilibrio**: máximo `1` crédito activo por club, retención automática de hasta el `65%` del premio de fin de temporada arrastrando la deuda restante, bloqueo en las últimas `4` jornadas (solo Caja Vecinal), tope de solvencia (`cuota ≤ 55%` de ingresos recurrentes estimados) y amortización anticipada pagando capital pendiente + `25%` de intereses restantes (más bloqueo de compras, pujas y ampliaciones si el presupuesto cae en negativo).

### Plantilla
Gestión táctica, deportiva y de rendimiento del vestuario, organizada en **3 subpestañas hermanas** (**`Alineación`**, **`Vista Detallada`** y **`Consumibles`**) en una barra unificada sin scroll horizontal en móvil que **conserva intacto el borrador de alineación** al alternar entre ellas:
- **Alineación — Pizarra táctica interactiva:** campo verde con las 11 demarcaciones de la formación elegida (5 formaciones y 3 mentalidades), con intercambio por clic o arrastre y confirmación en borrador mediante `Guardar alineación`. Cada ficha mantiene **3 slots visuales estrictamente independientes** que nunca se tapan ni sustituyen entre sí:
  1. **Slot táctico:** demarcación del puesto con penalización por fuera de posición (`-5%`, `-10%`, `-30%`, `-50%`) o micro-insignia `.webp` de *Ajuste de Rol* cuando anula el `-5%`.
  2. **Slot de estados y consumibles:** micro-insignias `.webp` (`18–22px`) de potenciadores activos y alerta de `Tocado` / baja en la esquina libre del retrato.
  3. **Slot físico fijo:** mini-barra `<EnergyBar variant="pitch" />` siempre visible en la base de la ficha (acoplada a los 4 tramos de `ENERGY_BALANCE`: verde `70–100%`, amarillo `50–69%`, naranja `30–49%` y rojo `<30%` con pulso crítico) sin aumentar la altura ni solapar líneas en ninguna de las 5 formaciones.
- **Desglose explícito de Media Efectiva:** en todos los tooltips/popovers de media efectiva (Pizarra, Plantilla y Previa) se muestran en líneas independientes `OVR base`, `Posición`, `Fatiga`, `Estado Tocado`, `Consumibles activos` y `OVR efectivo final` mediante `getEffectiveOvrBreakdown`.
- **Listado completo de jugadores (`Alineación`):** ordenable por titularidad, nombre, posición (con badge táctico si el titular está fuera de sitio), energía (`<EnergyBar variant="table" />` sin `%` inline y con popover interactivo), edad (con etapa de carrera), rango, `OVR` efectivo con desglose, las 5 estadísticas (`ATQ`, `DEF`, `POR`, `PAS`, `REG`), valor de mercado, salario anual y acceso rápido para `Poner en venta` o aplicar consumibles. Incluye guía consultable de los 4 rangos.
- **Vista Detallada (0 escrituras extra en Firestore):** análisis de temporada (`Temporada actual · T{n}`) con filtro rápido por línea (`Todos` | `POR` | `DEF` | `MED` | `DEL`), **4 micro-KPIs del vestuario** (*Pichichi del club*, *Máximo asistente*, *Mayor progreso* y *Energía media del XI*) y listado ordenable (tabla en escritorio, tarjetas de 2 niveles sin scroll horizontal en móvil) con `<EnergyBar />`, progreso inline de temporada (`▲ +X` / `▼ -X` + cambios acumulados en stats, clicable para abrir el popover de *Evolución de carrera*), goles, asistencias con el icono compartido de bota, `PJ` y nota media (con porterías a cero y paradas en `POR`).
- **Consumibles (Taquilla `10/10`):** gestión completa del inventario de consumibles del club con contador de espacio (`X/10`), mejoras temporales activas para el próximo partido (`Y/3`), filtros por rareza y categoría, cartas pixel art de 32 bits (`Bronce`, `Plata`, `Oro`, `Diamante`) con botón `Usar` (en consumibles de energía previsualiza `<EnergyBar />` **junto al cambio numérico exacto** `Antes% → Después%`) y descarte con confirmación inline.

### Entreno *(solo Modo Clásico)*
Gimnasio competitivo sincronizado **1:1 con cada jornada** basado en habilidad (oculto en **Modo Arcade**, donde los futbolistas evolucionan por su rendimiento en partido):
- **5 minijuegos arcade:** `Regate`, `Ataque`, `Defensa`, `Pases` y `Portería`, cada uno vinculado a una estadística concreta y a unas líneas principales del campo. Cada disciplina admite **3 intentos por jornada** y guarda tu mejor marca de la jornada.
- **Ranking de la Jornada (solo humanos):** tabla por disciplina que enfrenta exclusivamente a los mánagers humanos de la liga (los Bots IA no participan). Únicamente la **mitad superior del ranking** (`Math.floor(humanos / 2)`, con salvaguarda de 1 plaza en ligas de un solo humano) que haya jugado (`> 0` puntos) gana **`+1` base** exclusivamente para los futbolistas de las **posiciones principales** de esa disciplina, ponderado por edad. El resto obtiene `0` (nunca se resta `-1`). Se aplica automáticamente al liquidar la jornada.
- **Modo práctica (Pretemporada / Entre temporadas):** mientras la temporada no está activa, los 5 minijuegos pueden jugarse sin límite para practicar controles sin aplicar mejoras ni penalizaciones.

### Mercado
Economía de fichajes sincronizada **1:1 con cada jornada** (en temporada activa se cierra y rota únicamente al liquidar cada jornada, tanto con 1 como con 2 partidos/día en Modo Clásico o mediante *Ready-Check* en Modo Arcade; en pretemporada y entre temporadas el administrador conserva el botón manual `Cerrar Pujas y Rotar`), estructurada en 4 subpestañas:
- **Mercado Diario:** escaparate unificado que muestra los agentes libres de la rotación junto a los futbolistas puestos **`En Venta`** por cualquier club de la liga (identificados con escudo y nombre clicable de su club para enviarles una oferta directa al instante). Incluye filtros combinables por **línea**, **posición exacta** (las 12 posiciones con contador en vivo), **rango**, filtro de procedencia (`Todos` / `Libres` / `En venta` cuando hay jugadores en venta), chip **`Dentro de mi presupuesto`** y **barra deslizante de rango de precio mínimo–máximo**, además de contador de resultados y botón `Limpiar filtros`. Los mánagers envían, actualizan o retiran sus **pujas ciegas** u ofertas directas desde cada tarjeta con saldo comprometido unificado y saldo disponible.
- **Ventas y Ofertas:** gestión de jugadores propios listados `En Venta` (visibles inmediatamente en el Mercado Diario para el resto de mánagers) junto a las ofertas recibidas de otros mánagers humanos; la oferta de la CPU es **diferida** y llega en el siguiente cierre de mercado (mostrando el estado `En venta · Ofertas en el próximo cierre` y botón `Retirar de la venta`). Al rechazar una oferta de la CPU no se genera otra al instante, evitando re-intentos en el mismo ciclo.
- **Clubes Rivales:** consulta de plantillas rivales (accesible también haciendo clic en cualquier club rival desde `Clasificación` o `Historial`) para enviar **ofertas directas de traspaso** (bloqueadas para veteranos en última temporada y para cualquier **`★ Insignia · Intransferible`**). Las ofertas a **Bots IA** quedan en `Pendiente` hasta el próximo cierre de mercado; cada fila con oferta activa queda resaltada con su pastilla, importe precargado, botón `Actualizar` y acceso rápido `Quitar`, diferenciando abajo entre ofertas `Pendientes` y `Resueltas`.
- **Sobres:** centro de recompensas de sobres de futbolistas (con contador cuando hay sobres pendientes, sin tienda de pago). Muestra **`Tus Sobres Pendientes`** con animación suave y botón `Abrir Sobre`, además de la tabla **`Probabilidades por Tipo de Sobre`** (`Básico 1★`, `Élite 2★` y `Legendario 3★`). La apertura despliega un modal teatral oscuro en 3 fases (tensión y carga, desgarro en dos mitades con partículas pixel-art y revelación de carta de 4 capas sin tintar el retrato, incluyendo secuencia *Walkout* escalonada de Nacionalidad → Posición → Edad para cartas **Diamante** y efectos de sonido procedurales).
- **Historial:** registro cronológico de todos los movimientos de la temporada (`Fichaje de mercado`, `Venta a CPU`, `Traspaso directo`) filtrable por alcance, tipo de operación y club, con nombres y escudos clicables hacia `Clubes Rivales` (o `Plantilla` si es tu propio club) tanto en `Origen → Destino` como en el **Detalle de la subasta**.

### Match Center
Experiencia unificada en 3 fases para vivir cada encuentro en un modal dedicado con sonido activable/silenciable:
1. **Previa del Partido:** cabecera enfrentada con escudos, posición en tabla, puntos, formación, mentalidad (con insignia de `Plan Maestro` si está activo) y cuenta atrás hasta el pitido inicial (o estado del *Ready-Check* en Modo Arcade); barra comparativa de fuerza del XI y alineaciones titulares completas con retratos, banderas, edades, energía, alertas de posición, micro-indicadores de consumibles activos y media efectiva, más acceso a `Ajustar alineación`.
2. **Simulación en Vivo (`6 minutos reales` en Clásico · `1 minuto` de eventos clave en Arcade) y Ver en Diferido (`Replay`):** reloj sincronizado (mediante reloj fiable sincronizado con la cabecera HTTP `Date` del servidor en Clásico, entrando en el minuto exacto transcurrido) que recorre los `90+4'` del partido sobre el campo 2D animado a la izquierda y un panel lateral de eventos clave en tiempo real (`Gol`, `Penalti`, `Parada`, `Amarilla`, `Roja`, `Lesión`, `Descanso`, `Final`). En modo **`Ver en diferido`** (válido para Clásico y Arcade, con **0 escrituras en Firestore**), reproduce cualquier encuentro finalizado desde `0'` y `0 - 0` con la insignia **`DIFERIDO`**, reconstruyendo fielmente la retransmisión a partir del acta persistida sin re-simular jamás otro resultado. Incluye pausas celebratorias en cada gol (~5 s en Clásico / ~2,2 s en Arcade) y en el descanso (~4,5 s / ~1,8 s), además de un botón `Ir al Final` para saltar directamente al acta.
3. **Resumen Post-Partido:** marcador final, lista de goleadores, resumen económico de la jornada (taquilla, patrocinadores, salarios y balance neto) y dos subvistas: **Resumen y Estadísticas** (posesión, disparos totales y a puerta, faltas, tarjetas, penaltis, tarjeta destacada del **MVP** y bloque de *Evolución por Rendimiento* en Modo Arcade) y **Notas de Jugadores** (calificación individual de los 22 participantes con iconos de goles, asistencias, paradas, tarjetas y variaciones de stats en Arcade). En modo diferido se muestra en solo lectura (sin `Liquidar Jornada` ni `Ready-Check`), marcando el partido como visto localmente.

---

## 4. Reglas y Mecánicas Clave Vigentes

- **Estructura de liga:** entre **10 y 20 equipos** (número par); temporada a doble vuelta (`(N − 1) × 2` jornadas) generada mediante **Tablas de Berger estándar** con sorteo determinista propio en cada temporada (`leagueId + season`) y segunda vuelta espejo, garantizando alternancia equilibrada Local/Visitante por vuelta (`⌊(N−1)/2⌋` o `⌈(N−1)/2⌉` en casa y racha máxima `≤ 2` seguidos en toda la temporada, incluido el cruce de vueltas) y calendarios distintos entre Temporada 1, 2, 3… Al iniciar la temporada, el sistema rellena los huecos con **Bots IA** seleccionados al azar sin repetición desde un catálogo de **30 clubes únicos** con escudos temáticos hasta completar exactamente el número configurado de equipos (`10` a `20`).
- **Modos de juego y ritmo de competición:** seleccionables en pretemporada (bloqueados durante una temporada activa):
  - **Modo Clásico (Diario · Auto-avance por reloj real):** **1 o 2 partidos al día** en horarios fijos gobernados por un **reloj fiable anti-trampas** (sincronizado con la hora real del servidor vía HTTP `Date` y respaldado en `firestore.rules` mediante `nextClassicSettleAt` vs `request.time`). Al llegar la hora de inicio (`kickoffAt`), se bloquean automáticamente durante **6 minutos reales** (`90+4'`) cambios de alineación, pujas/ofertas, consumibles y entrenamientos, y el encuentro pasa a `● EN DIRECTO` sincronizado al segundo real para todos los amigos; al cumplirse los 6 minutos (o al abrir la liga tras una o varias jornadas vencidas), el sistema ejecuta de forma **100 % automática y silenciosa** una única transacción atómica en cadena que liquida todas las jornadas vencidas en orden (incluyendo el cierre a `offseason` si venció la última), manteniendo manual la `Liga Demo` y el botón de pruebas `Adelantar jornada` exclusivo del Administrador. Incluye además centro de entrenamiento con 5 minijuegos sincronizados 1:1 con cada jornada.
  - **Modo Arcade (Entre Amigos):** avance bajo **Ready-Check** de los mánagers humanos (sin horarios fijos ni minijuegos): al confirmar todos, rota el mercado y arrancan partidos rápidos de **1 minuto** enfocados en eventos clave; al confirmar tras el partido, se liquida la jornada y se aplican cambios de stats por rendimiento. En la **última jornada**, una vez confirman todos, el **administrador** ejecuta el cierre definitivo de la temporada.
- **Plantilla inicial:** exactamente **16 jugadores** por club en ligas nuevas cubriendo las 12 posiciones específicas (`2 POR`, `5 DEF`, `5 MED`, `4 DEL` — 11 titulares + 5 suplentes) con media inicial entre **40 y 65 `OVR`** (manteniendo intactas las plantillas de 14 jugadores en ligas anteriores). Todos los futbolistas tienen nacionalidad (24 países), edad (17–42 años) y etapa de carrera (`Promesa`, `Plenitud`, `Veterano`, `Leyenda`).
- **Sanciones, lesiones, sustituciones y energía proporcional:**
  - **Tarjetas y sanciones:** acumulación de **5 amarillas** = `1` jornada de sanción (y reinicio del ciclo a `0`); **doble amarilla** en un mismo partido = expulsión y `1` jornada (sin sumar al ciclo de 5); **roja directa** con severidad ponderada (`1` jornada 72%, `2` jornadas 18%, `3` jornadas 7%, `4` jornadas 3%).
  - **Lesiones, `Tocado` y riesgo por edad/fatiga:** jugar con energía baja (`< 50%` riesgo moderado / `< 30%` riesgo alto) o edad avanzada (`≥ 31`) aumenta el riesgo médico. Existen 5 niveles: **`Tocado`** (`-12%` media efectiva, `~30%` de riesgo de recaída si juega y curación automática al descansar `0` minutos en el banquillo), **corta** (`1–2` jor.), **media** (`3–5` jor.), **larga** (`6–9` jor.) y **grave / fin de temporada** (exactamente las jornadas restantes de la temporada). Las bajas reales aplican multiplicador de recuperación por edad (`≤ 23: ×0,85`, `24–29: ×1,00`, `30–33: ×1,25`, `≥ 34: ×1,50`). Al cambiar de temporada se limpian automáticamente todas las lesiones, sanciones y amarillas.
  - **Sustituciones automáticas por lesión, desgaste suave y penalización progresiva por fatiga:** hasta **5 cambios automáticos** por equipo y partido cuando un futbolista cae lesionado, eligiendo al suplente disponible que maximiza la media efectiva en la demarcación exacta. El desgaste por partido completo (`90'`) se ha ajustado a **`~3,5%`** (estrictamente proporcional a `minutesPlayed / 90`) y los suplentes con `0` minutos recuperan **`+17%`**. A cambio, bajar del **`70%`** de energía aplica una penalización progresiva real a la media efectiva (`50–69%`: `-4%` a `-8%`; `30–49%`: `-10%` a `-18%`; `< 30%`: `-22%` a `-32%`, ej. `~-28%` al `15%`), incentivando la rotación de banquillo y el uso estratégico de consumibles energéticos.
  - **Segundo Entrenador e incomparecencia `0–3`:** si un club llega al partido con lesionados/sancionados en su XI, el segundo entrenador los cubre automáticamente desde el banquillo; con `7–10` disponibles los huecos vacíos computan media `0`; con **`< 7` disponibles** se decreta derrota técnica **`0–3`** (o doble incomparecencia `0–0` sin puntos).
  - **Descuento en ofertas CPU por lesión:** en el mercado, las ofertas de la CPU por jugadores tocados o lesionados aplican un descuento realista según las jornadas de baja restantes (`-5%` tocado hasta `-50% / -60%` en bajas de larga duración).
- **Progresión ponderada por edad, desbordamiento >99, declive, retiros y cantera:**
  - **Ponderación por edad en mejoras positivas (Entreno y Actuación en Partido):** cada `+1` ganado pasa por la curva de edad (`< 23 años`: 100% + 30% de bonus a `+2`; `23–29`: 100%; `30–31`: 75%; `32–33`: 50%; `34–35`: 25%; `36+`: 10%). En **Modo Arcade**, las bajadas por mal partido (`-1`/`-2`, suelo 30) no se atenúan.
  - Si una subida positiva supera el tope de **99** en una estadística, el exceso se transfiere automáticamente a la siguiente estadística más influyente para la posición del jugador.
  - **Cambio de temporada (retiros, declive acentuado y cantera):** al cerrar una temporada se ejecutan primero los retiros anunciados (`Última temp.`), luego los jugadores restantes cumplen `+1 año` (promesas `≤ 21` ganan `+1` natural; veteranos pierden `-1 / -2 / -3` en sus 2 atributos principales según edad, suelo `40`: campo desde `33/36/38` y porteros desde `34/37/39`). Si cualquier club (humano o Bot IA) baja de **11 jugadores**, sube automáticamente canteranos (`17–19 años`, `42–55 OVR` Bronce, priorizando `POR` si faltan) hasta completar 11 y el **Director de Cantera** avisa por el **Correo del Club**. Por último, los veteranos evalúan probabilísticamente si anuncian su **Última temporada** (100% a los `38+` en campo y `40+` en porteros), enviando un correo personal al buzón; estos jugadores llevan la pastilla `Última temp.`, no pueden recibir ofertas rivales y si el mánager intenta venderlos muestran un mensaje emotivo efímero pidiendo retirarse en el club (sin guardarse en el buzón).
- **Correo del Club (Buzón pixel art 32-bit):** accesible desde la franja persistente del club (con sobre animado y contador de no leídos gestionado localmente sin escrituras adicionales), centraliza los avisos oficiales de retirada, promociones de cantera, comunicados del **Presidente del Club** con sobres de jugadores adjuntos y los **Sobres de Consumibles post-partido (1 de 3)** enviados por el Cuerpo Técnico. Mantiene protegidas hasta **25 cartas permanentes** por club, mientras los correos de sobres de consumibles se auto-limpian al reclamar o descartar el sobre.
- **Sistema de Consumibles Post-Partido (Elección 1 de 3):**
  - **Entrega gratuita por jornada (solo clubes humanos, Clásico y Arcade):** al liquidar cada jornada, cada club humano que disputó partido recibe `1` **Sobre de Consumibles** en su **Correo del Club** (nunca los Bots IA). Las probabilidades por rareza escalan según el resultado: **Derrota** (`70%` Bronce / `24%` Plata / `5%` Oro / `1%` Diamante), **Empate** (`58%` / `30%` / `10%` / `2%`), **Victoria vs Bot IA** (`48%` / `34%` / `14%` / `4%`) y **Victoria vs Humano** (`38%` / `36%` / `20%` / `6%`).
  - **Formato Elección 1 de 3 y anti-reroll:** al abrir el sobre (~1 s de animación ágil con 30 sprites pixel art 32-bit, partículas y brillo foil enmascarado a la silueta de cada carta), se revelan **3 cartas distintas** (`defId` únicos) que quedan fijadas en el estado del sobre para impedir re-intentos; el mánager elige **1** para guardarla en su **Taquilla (`10/10`)** y las otras 2 se descartan. Si la Taquilla está llena (`10/10`), puede sustituir una carta actual o descartar las 3.
  - **Catálogo de 23 consumibles en 7 categorías × 4 rarezas (0 consumibles de dinero):** **Rendimiento** (`+3` stat `1p` Bronce, `+2 OVR` `1p` Plata, `+1` stat permanente Oro con desbordamiento `>99`, `+1 OVR` permanente Diamante), **Energía Individual** (`+15%` / `+25%` / `100%`, acoplada dinámicamente al desgaste real), **Energía Plantilla** (`+5%` / `+10%` / `+15%` a toda la plantilla), **Médicos** (cura `Tocado`, `-1` jor., `-2` jor., *Milagro Médico* cura total), **Disciplina** (`-1` amarilla, `-2` amarillas, `-1` jor. sanción, *Indulto Total*), **Posicionales** (*Ajuste de Rol* `1p` Bronce y `3p` Plata que anulan únicamente el `-5%` de misma línea, y *Cambio de Posición Permanente* Diamante para roles compatibles `MCD ↔ MC ↔ MCO`, `MD ↔ ED`, `MI ↔ EI`) y **Especiales** (*Plan Maestro* Plata que anula la penalización defensiva/ofensiva de mentalidad sin aplicar a Equilibrada, y *Doble Progresión* Oro que sortea el freno de edad `30+` y otorga `+1` extra garantizado tanto en Entreno Clásico como en Actuación Arcade).
  - **Límites y cambio de temporada:** máximo **`3` consumibles temporales activos** por club para el próximo partido y máximo **`1` mejora de rendimiento** por futbolista (consumibles instantáneos y permanentes exentos). Al finalizar la temporada, la **Taquilla (`10/10`) se conserva íntegra** y solo expiran los efectos temporales en curso.
- **Sobres de Jugadores y Jugador Insignia:**
  - **Tipos y probabilidades de sobres (1 jugador, 18–30 años):** **Básico 1★** (`58%` Bronce, `36%` Plata, `5,5%` Oro, `0,5%` Diamante), **Élite 2★** (`55%` Plata alta, `41%` Oro, `4%` Diamante), **Legendario 3★** (`76%` Oro alto 80–90, `24%` Diamante 91–99) y **Sobre Insignia** (`100%` Oro alto `82–86 OVR`, `19–22 años`, salario normal e intransferible).
  - **Recompensas por podio de temporada:** al cerrar una temporada, el **1º puesto** humano recibe `1` **Sobre Legendario** y el **2º y 3º puesto** humanos reciben `1` **Sobre Élite**, acompañados de correo presidencial en el Buzón.
  - **Opción Jugador Insignia (configurable en creación y pretemporada T1):** al arrancar la Temporada 1, cada club humano recibe `1` **Sobre Insignia** en su Buzón y en `Mercado → Sobres`, y cada **Bot IA** incorpora directamente su propia estrella insignia equivalente (`82–86 OVR`, `19–22 años`). Luce la insignia **`★ Insignia`** en Plantilla, Previa y Clubes Rivales, y es completamente **intransferible** (intentar venderlo abre un veto presidencial efímero con estética pixel-art sin guardarse en el Buzón).
- **12 posiciones y penalizaciones tácticas:** `POR` | `DFC`, `LI`, `LD` | `MCD`, `MC`, `MCO`, `MI`, `MD` | `EI`, `ED`, `DC`.
  - Posición exacta: `0%`
  - Otro rol dentro de la misma línea: `-5%`
  - A 1 línea de distancia (`DEF ↔ MED` o `MED ↔ DEL`): `-10%`
  - A 2 líneas de distancia (`DEF ↔ DEL`): `-30%`
  - Portero de campo o jugador de campo de portero: `-50%`
- **Formaciones y mentalidades:** 5 sistemas (`4-4-2 Clásico`, `4-3-3 Ofensivo`, `3-5-2 Control`, `5-3-2 Cerrojazo`, `4-2-3-1 Equilibrio`) y 3 mentalidades (`Defensiva`: +9% Defensa / -9% Ataque; `Equilibrada`; `Ofensiva`: +9% Ataque / -8% Defensa).
- **Rangos, valores y salarios:**
  - **Bronce (`0–59`):** valor €150.000 – €550.000 · salario anual ~15% del valor.
  - **Plata (`60–75`):** valor €650.000 – €2.400.000 · salario anual ~18% del valor.
  - **Oro (`76–90`):** valor €3.000.000 – €9.500.000 · salario anual ~22% del valor.
  - **Diamante (`91–99`):** valor €11.000.000 – €24.000.000 · salario anual ~25% del valor.
- **Economía modular del club (6 módulos configurables por liga en Lobby T1):**
  - Al crear una liga nueva (y editables únicamente por el Administrador antes de iniciar la Temporada 1; desactivados por defecto al migrar ligas anteriores para garantizar retrocompatibilidad), se pueden activar o desactivar de forma independiente: **Taquilla Dinámica**, **Patrocinadores Vivos (18 marcas)**, **Merchandising y Partidazo TV**, **Banca y Créditos**, **Cuerpo Técnico (6 roles)** y **Dilemas Aleatorios del Club (58 eventos)**.
  - Presupuesto inicial elegible al crear liga: **Bajo (€1.500.000)**, **Estándar (€2.500.000)** o **Alto (€4.000.000)**.
  - **Merchandising y Partidazo TV:** ingreso extra por jornada (local y visitante) calculado según los rangos de la plantilla (`+40%` por Jugador Insignia, `+€15K` con el Pichichi actual, felicidad, clasificación y Director de Marketing) más un partido destacado por jornada (**`📺 PARTIDAZO TV`**, priorizando duelos entre humanos) con prima de `€180.000 – €300.000` para ambos clubes y `+10` al atractivo local.
  - **58 Dilemas Aleatorios del Club ("estilo Reigns"):** llegan al **Correo del Club** con cadencia orgánica creciente (`0% / 18% / 42% / 72% / 100%` según jornadas transcurridas) y control anti-repetición por club, repartidos en **8 categorías** (Presidencia, Finanzas, Vestuario, Afición y Prensa, Ojeo y Cantera, Servicios Médicos, Estadio y Federación/Viajes). Ofrecen 2–3 decisiones con coste, tirada de riesgo, efecto temporal o apuesta post-partido; si no se responden antes del partido, se auto-resuelven con la opción neutra.
  - Al terminar la temporada se reparten premios por posición final (desde **€5.000.000** para el campeón hasta un mínimo de **€500.000**), con retención automática de hasta el `65%` si el club arrastra un crédito bancario activo.
- **Estadio y afición:**
  - 10 niveles de estadio, desde **4.500** hasta **45.000 asientos** (`+4.500` por nivel).
  - Desbloqueo de espacios de patrocinio: 1 (Niv. 1), 2 (Niv. 2), 3 (Niv. 4) y 4 (Niv. 7), entre 6 patrocinadores disponibles (de €1,8M a €19M por temporada).
  - 4 tarifas de entradas: `Bajo` (€12, +3 felicidad), `Normal` (€22, 0), `Alto` (€36, -3) y `Abusivo` (€55, -7). Los resultados también modifican la felicidad (`+6` victoria, `+1` empate, `-6` derrota).
- **Entrenamiento competitivo por jornada:**
  - 5 disciplinas (`Regate`, `Ataque`, `Defensa`, `Pases`, `Portería`), **3 intentos por jornada** en cada disciplina (con reinicio automático a `0/3` para la siguiente jornada al liquidar) y **Modo práctica** libre en pretemporada/entre temporadas.
  - `Ataque` es contrarreloj (35 s); las otras 4 son modo supervivencia a un fallo sin límite de tiempo.
  - Reparto automático al liquidar cada jornada entre mánagers humanos: únicamente la **mitad superior del ranking** (`Math.floor(humanos / 2)`, o `1` en ligas de un solo humano) con marca `> 0` gana **`+1` base** solo en las posiciones principales de esa disciplina, ponderado por edad (`< 23` puede lograr `+2`; desde `30` años cae progresivamente la probabilidad). El resto suma `0` (nunca se resta `-1`). Los Bots IA siguen una progresión orgánica equivalente y también ponderada por edad.
- **Mercado y traspasos:**
  - Mercado configurable entre **10 y 50 jugadores** sincronizado **1:1 con cada jornada** (`1 jornada = 1 cierre y rotación` que resuelve en bloque pujas ciegas —válidas desde exactamente el valor de mercado `≥`—, ofertas directas a Bots IA, ofertas diferidas de la CPU y nueva rotación).
  - Venta a CPU diferida al siguiente cierre de mercado (sin re-intentos inmediatos al rechazar).
  - Traspasos directos entre clubes (con ofertas pendientes a Bots IA evaluadas al cierre de mercado y saldo comprometido unificado) respetando el mínimo de **11 jugadores** en plantilla del club vendedor.

---

## 5. Vocabulario y Copy de la UI

Glosario de términos exactos empleados en la interfaz para mantener coherencia en textos, cartelería y futuras piezas de diseño:

| Término oficial | Uso en GolClub |
| :--- | :--- |
| **GolClub** | Nombre principal de la marca (en portada también `GOLCLUB · SOCIAL FOOTBALL MANAGER`). |
| **Míster / Mánager** | Forma de dirigirse al jugador humano (ej. `Míster Rubén`, `Compite contra los mánagers humanos`). |
| **Bot IA** | Club controlado por la inteligencia artificial que completa la liga. |
| **Jornada** | Cada fecha del calendario de liga (`Jornada 1/18`, `Liquidar Jornada`, `Balance/Jor`). |
| **Temporada / Pretemporada** | Ciclo completo de liga y periodo de espera o lobby entre temporadas. |
| **OVR** | Media general de un futbolista (`0–99`). |
| **Bronce / Plata / Oro / Diamante** | Los cuatro rangos de calidad de jugadores. |
| **Promesa / Plenitud / Veterano / Leyenda** | Etapas de carrera según la edad del futbolista. |
| **POR · DEF · MED · DEL** | Las 4 grandes líneas tácticas (con las 12 posiciones específicas `POR`, `DFC`, `LI`, `LD`, `MCD`, `MC`, `MCO`, `MI`, `MD`, `EI`, `ED`, `DC`). |
| **ATQ · DEF · POR · PAS · REG** | Abreviaturas de las 5 estadísticas de cada jugador. |
| **Energía (`<EnergyBar />`)** | Estado físico del futbolista visualizado mediante barra de 4 tramos acoplada a `ENERGY_BALANCE` (verde `70–100%`, amarillo `50–69%`, naranja `30–49%`, rojo `<30%`), con `%` exacto e impacto real en tooltip/popover (y junto a la cifra `Antes% → Después%` al aplicar consumibles de energía). |
| **Match Center / Ver en diferido (Replay)** | Centro del partido que agrupa `Previa`, `En directo` / `DIFERIDO` (retransmisión 2D fiel al acta oficial con 0 escrituras en Firestore) y `Resumen` (acta, estadísticas, `Notas de Jugadores` y `MVP`). |
| **Modo Sin Spoilers** | Protección 100 % local (`localStorage`, válida en Clásico y Arcade) que oculta marcadores propios no vistos (`? - ?`), difumina el Muro, vela Clasificación/Goleadores y enmascara el resultado en los correos de consumibles hasta ver el diferido o pulsar `Revelar`. |
| **Muro de la Liga** | Feed social de eventos de la liga en `Inicio`. |
| **Pichichi** | Clasificación de máximos goleadores de la temporada en `Liga`. |
| **Palmarés** | Historial de campeones y títulos acumulados en `Liga`. |
| **Puja ciega / Saldo comprometido** | Mecánica de oferta secreta en el `Mercado Diario` y dinero reservado mientras las pujas siguen abiertas. |
| **Detalle de la subasta** | Desglose en el `Historial` que muestra todas las pujas recibidas y el margen ganador cuando 2 o más clubes compiten por un jugador. |
| **Modo Clásico / Modo Arcade** | Los dos ritmos de liga: diario con horario fijo y minijuegos frente a partidas ágiles con *Ready-Check*, partidos de 1 minuto y progresión por rendimiento. |
| **Entrenamiento de Jornada / Modo práctica** | Ciclo competitivo de 5 minijuegos vinculado 1:1 a cada jornada (3 intentos/jornada) y modo libre sin penalizaciones en pretemporada. |
| **Correo del Club / Última temp. / Cantera** | Buzón pixel art 32-bit de avisos oficiales del club (despedidas de veteranos, promociones del Equipo B, sobres de jugadores del Presidente y sobres de consumibles post-partido). |
| **Consumibles / Taquilla (10/10) / Sobre de Consumibles** | Cartas tácticas pixel art 32-bit obtenidas tras cada partido en formato elección `1 de 3` (23 consumibles en 7 categorías × 4 rarezas, sin dinero), almacenadas en `Plantilla → Consumibles` (Taquilla `10/10`, máx. `3` efectos temporales por partido). |
| **Sobres / Walkout / Jugador Insignia** | Sistema de sobres de recompensa (`Básico`, `Élite`, `Legendario`, `Insignia`) con apertura animada pixel-art, *walkout* para cartas Diamante y estrella joven intransferible de inicio de T1 (`★ Insignia`). |
| **Ready-Check** | Confirmación sincronizada entre mánagers humanos en Modo Arcade para rotar mercado, lanzar partidos y liquidar jornadas. |
| **Evolución de carrera** | Indicador (`▲ / ▼`) e historial interactivo de subidas y bajadas de un futbolista por partido, entreno o edad. |
| **Taquilla / Balance base por jornada** | Ingreso de entradas como local y resultado fijo de patrocinadores menos salarios por jornada. |
| **Club (Cuerpo Técnico y Banca)** | Pestaña directiva visible cuando al menos uno de los módulos está activo; agrupa los 6 empleados permanentes (`€0` mantenimiento) y las 4 entidades bancarias con 5 candados de equilibrio. |
| **Dilemas del Club / Patrocinadores Vivos** | 58 eventos de decisión "estilo Reigns" en el Correo del Club y 18 marcas con contratos por jornadas y mini-misiones con prima. |
| **Partidazo TV / Merchandising** | Encuentro destacado televisado de la jornada (`📺 PARTIDAZO TV`) con prima extra para ambos clubes e ingresos recurrentes por venta de camisetas. |
| **Ligas Privadas y Lobby** | Modal de creación, unión por código de invitación, 6 interruptores de módulos económicos (Lobby T1) y administración de ligas. |
| **Liga Demo** | Modo de acceso instantáneo sin cuenta para probar el juego. |

---

## 6. Estado del Proyecto e Ideas en Exploración (Sección Manual)

**GolClub** se encuentra en **desarrollo activo**: el núcleo jugable (ligas privadas en Modo Clásico y Modo Arcade con Ready-Check y Bots IA, pizarra táctica, 5 minijuegos por jornada sincronizados con el cierre de mercado y partidos, evolución de carrera con desbordamiento >99, sistema de sobres de jugadores con Jugador Insignia, sistema de consumibles post-partido 1 de 3 con Taquilla 10/10 y desgaste de energía ajustado, mercado con pujas e historial de subastas, estadio con patrocinadores, Match Center de 6 min / 1 min, identidad pixel art adaptable Día/Noche, fondo de estadio animado y modo oscuro *Verde Estadio Nocturno*) ya está operativo, mientras se siguen puliendo el equilibrio y nuevas mecánicas.

<!-- MANUAL_NOTES_START -->
*(Espacio reservado para añadir a mano ideas futuras, cambios en estudio o objetivos de diseño sin que se sobreescriban al actualizar el documento).*
<!-- MANUAL_NOTES_END -->

---

*Última actualización: 14 de diciembre de 2026.*
