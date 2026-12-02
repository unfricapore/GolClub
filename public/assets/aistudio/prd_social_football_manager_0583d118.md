# Documento de Requisitos del Producto (PRD): Social Football Manager

> **Instrucción para el Agente de IA (Neon / Hydrogen):** Este documento define la arquitectura, mecánicas y requisitos funcionales para desarrollar un juego web multijugador de gestión de fútbol orientado a ligas privadas entre amigos. Sigue estrictamente el stack recomendado, diseña una arquitectura modular y ejecuta el desarrollo siguiendo la hoja de ruta por fases descrita al final.

---

## 1. Visión General del Producto
**Concepto:** Juego de navegador de gestión de fútbol (*Football Manager* ligero) centrado 100% en la experiencia **multijugador social en ligas privadas** (amigos, compañeros de oficina). Combina la gestión táctica y económica clásica (inspirado en *PokeSoccer* / *Biwenger*) con el pique diario de minijuegos rápidos tipo arcade (inspirado en *Playus*).

**Bucle de Juego Diario (Core Loop):**
1. **Entrar al Dashboard:** Revisar resultados, balance económico por jornada y notificaciones de la liga.
2. **Entrenar (Minijuegos):** Jugar los 3 intentos diarios en los minijuegos para competir en el ranking diario de la liga y subir (o evitar bajar) las estadísticas de la plantilla.
3. **Gestionar Mercado:** Pujar por los jugadores diarios del mercado, aceptar/rechazar ofertas de la CPU o de otros amigos, controlando la masa salarial.
4. **Preparar Partido:** Ajustar la alineación, táctica y precio de entradas en el estadio.
5. **Ver el Partido:** Seguir la simulación en vivo (5 minutos reales) con *highlights* sencillos.

---

## 2. Stack Tecnológico y Estética Recomendada

Para maximizar la velocidad de desarrollo, la estabilidad multijugador y la compatibilidad con tareas programadas diarias:

*   **Frontend:** Next.js (App Router) + React + TypeScript + Tailwind CSS.
*   **Renderizado de Minijuegos y Simulador 2D:** HTML5 Canvas nativo (o librería ligera como Konva/PixiJS) integrado en componentes React para mantener un rendimiento fluido a 60 FPS sin sobrecargar el bundle.
*   **Backend, Base de Datos y Realtime:** **Supabase** (PostgreSQL + Supabase Auth para Google OAuth + Supabase Realtime para sincronización de partidos y ofertas + `pg_cron` / Edge Functions para cierres diarios de mercado, cálculo de rankings y simulación de partidos).
*   **Estética Visual (UI/UX):**
    *   Estilo **Retro-Moderno / Pixel Art limpio** (referencia visual: *Retro Bowl* o *PokeSoccer*).
    *   Interfaz unificada, limpia y *mobile-first* (responsive para jugar tanto en PC de oficina como en móvil).
    *   **Avatares y Cartas de Jugadores:** Generación procedural en SVG o capas de Pixel Art (combinando tono de piel, peinado, expresión y colores de la equipación del club). El marco o insignia de cada jugador reflejará visualmente su rango (**Bronce, Plata, Oro o Diamante**).

---

## 3. Autenticación y Gestión de Ligas

### 3.1. Registro y Login
*   Acceso rápido y sin fricción mediante **Google OAuth**.
*   Al entrar por primera vez, el usuario elige su nombre de mánager y el nombre/colores de su club al crear o unirse a una liga.

### 3.2. Creación, Tamaño de Ligas y Bots
*   **Crear Liga:** El usuario se convierte en Administrador y configura:
    *   Nombre de la liga.
    *   **Tamaño de la liga:** Mínimo **10 equipos** y máximo **20 equipos**.
    *   **Relleno con Bots (IA):** Si al iniciar la temporada hay menos de 10 jugadores humanos, el sistema genera automáticamente equipos controlados por la IA (bots) con plantillas equilibradas hasta completar el mínimo de 10 equipos (o el número par objetivo). Los bots no compiten en el ranking de minijuegos, solo disputan partidos.
    *   **Partidos por día:** 1 o 2 partidos diarios (con horarios configurables).
    *   **Tamaño del mercado diario:** Configurable entre 10 (mínimo) y 50 (máximo) jugadores.
    *   **Plantilla Inicial:** Al recibir tu equipo al inicio de la liga, obtendrás **14 jugadores generados al azar** (cubriendo todas las posiciones necesarias: porteros, defensas, medios y delanteros) con una **media global (OVR) comprendida estrictamente entre 40 y 65** para favorecer la progresión gradual mediante entrenamientos y fichajes.
*   **Unirse a Liga:** Mediante un **código de invitación** único. La solicitud queda en estado `Pendiente` hasta que el Administrador la acepte.
*   **Ciclo de Temporada:**
    *   **Pretemporada (Lobby):** Se aceptan jugadores. Cuando el Admin pulsa "Iniciar Temporada", se rellenan los huecos con bots si es necesario, se genera el calendario (liga todos contra todos, ida y vuelta) y se bloquea la entrada.
    *   **Fin de Temporada:** Se reparten premios económicos según clasificación, se guarda el historial de campeones y se abre una ventana de pretemporada donde el Admin puede **aceptar nuevos miembros (reemplazando bots si los hay) o expulsar inactivos** antes de iniciar la Temporada 2.

---

## 4. Vistas Principales (Navegación por Tabs)

### Tab 1: Inicio (Dashboard)
*   **Cabecera persistente:** Presupuesto actual del club, balance estimado por jornada (ingresos patrocinadores - salarios), nombre del equipo, posición en liga y cuenta atrás para el próximo partido.
*   **Resumen Rápido:**
    *   Tarjeta del próximo partido (rival, hora, botón para ir a la alineación).
    *   Estado de entrenamientos de hoy (ej. `2/5 minijuegos jugados`).
    *   Resumen de clasificación (Top 3 y tu posición).
*   **Muro Social de la Liga (Feed):** Registro automático de eventos para fomentar el pique entre amigos (ej. *"Carlos ha fichado a 'El Rayo' por 5M"*, *"Ana quedó 1ª en Portería"*, *"Luis y Pedro no entrenaron Regate y pierden -1"*).

### Tab 2: Estadio y Economía
*   **Aforo:** Nivel actual del estadio y botón para invertir dinero en ampliar gradas (aumenta ingresos por taquilla en partidos como local).
*   **Precio de Entradas:** Selector (Bajo, Normal, Alto, Abusivo).
    *   *Mecánica:* Precios bajos aumentan la asistencia y la felicidad; precios altos dan más dinero a corto plazo pero reducen asistencia y felicidad.
*   **Felicidad de la Afición (%):** Barra del 0% al 100%. Influye en la asistencia al estadio y da un pequeño bono de rendimiento jugando en casa. Sube con victorias y entradas baratas; baja con derrotas y entradas caras.
*   **Patrocinadores (Pago Prorrateado):**
    *   Espacios disponibles (desbloqueables según nivel de estadio) para firmar contratos por temporada.
    *   El importe total del patrocinador por temporada se divide entre el número total de jornadas y se **suma proporcionalmente al saldo del club en cada jornada** ($\text{Ingreso por jornada} = \frac{\text{Contrato Temporada}}{\text{Total Jornadas}}$).

### Tab 3: Plantilla y Tácticas
*   **Lista de Jugadores:** Vista clara de todos los futbolistas con su avatar, rango visual, posición (`POR`, `DEF`, `MED`, `DEL`), media global (OVR), valor de mercado, **salario por temporada** y sus 5 estadísticas base: **Ataque, Defensa, Portería, Pases, Regate** (escala 1-99).
*   **Clasificación de Jugadores por Rangos (Tiers):**
    *   **Bronce:** Media de `0` a `59`.
    *   **Plata:** Media de `60` a `75`.
    *   **Oro:** Media de `76` a `90`.
    *   **Diamante:** Media de `91` a `99`.
*   **Masa Salarial (Cobro Prorrateado):**
    *   Cada jugador tiene un salario anual/por temporada acorde a su nivel/rango.
    *   Al disputarse cada jornada, se descuenta automáticamente del saldo del club la parte proporcional ($\text{Gasto salarial por jornada} = \frac{\sum \text{Salarios Plantilla}}{\text{Total Jornadas}}$).
*   **Pizarra Táctica:**
    *   Selector de formaciones clásicas: `4-4-2`, `4-3-3`, `3-5-2`, `5-3-2`, `4-2-3-1`.
    *   Drag & drop (o clic para intercambiar) para colocar titulares y suplentes.
    *   **Mentalidad del equipo:** Defensiva, Equilibrada, Ofensiva.
    *   *(Opcional recomendado)* **Fatiga/Energía:** Si se juegan 2 partidos al día, los titulares pierden energía, incentivando rotaciones con el banquillo.

### Tab 4: Entrenamiento (Minijuegos Diarios)
*   **Reglas Generales:**
    *   5 disciplinas: **Regate, Ataque, Defensa, Pases y Portería**.
    *   Cada mánager humano tiene **3 intentos al día** por minijuego. Se guarda su mejor puntuación del día.
    *   Al cierre diario (ej. 23:59), el servidor calcula el **Ranking Diario de la Liga** (solo entre usuarios humanos) para cada minijuego y aplica cambios de estadísticas:
        *   **1º Puesto:** `+3` en la stat a la posición principal | `+1` al resto de la plantilla.
        *   **2º Puesto:** `+2` a la posición principal | `0` al resto.
        *   **3º Puesto:** `+1` a la posición principal | `0` al resto.
        *   **4º Puesto o inferior:** `0` cambios.
        *   **Último Puesto y Empates a 0:** `-1` en la stat a la posición principal. **Regla de empate:** Si dos o más usuarios empatan en el último puesto (especialmente si empatan a 0 puntos por no haber jugado ese día), **todos los empatados reciben la penalización de `-1`**.
*   **Diseño de los 5 Minijuegos (Rápidos, 30-45 segundos, estilo arcade):**
    1.  **Regate (Posición principal: `MED`):** *3 carriles verticales.* Tu jugador corre hacia arriba y los defensas rivales bajan por los carriles. Te mueves izquierda/derecha para esquivarlos. Velocidad progresiva; cada rival esquivado suma puntos.
    2.  **Ataque (Posición principal: `DEL`):** *Tiro a la diana.* Vista frontal de la portería con un portero moviéndose y dianas que aparecen en las escuadras. Debes hacer clic/tap en el momento justo de una barra de potencia/precisión para marcar. Racha de goles seguidos multiplica puntos.
    3.  **Defensa (Posición principal: `DEF`):** *Corte preciso (Timing).* 3 o 4 carriles donde atacantes rivales corren hacia tu área. Tienes una "zona de entrada" marcada; debes pulsar el carril exacto cuando el rival pisa la zona para robar el balón limpio. Pulsar antes o después es falta/regateado y quita una vida (3 vidas).
    4.  **Pases (Posición principal: `MED` / `DEF`):** *Tiki-Taka rápido.* Campo en vista cenital. Aparecen compañeros desmarcados con un anillo de tiempo que se cierra rápidamente (y algún rival de otro color como trampa). Debes hacer clic en los compañeros antes de que acabe el tiempo. Encadenar pases seguidos aumenta el multiplicador.
    5.  **Portería (Posición principal: `POR`):** *Reflejos bajo palos.* La portería se divide en 4 o 6 zonas. Aparece un indicador breve (icono de balón/flecha) avisando dónde va el disparo y debes pulsar esa zona rápidamente para despejarlo. El tiempo de reacción se acorta progresivamente.

### Tab 5: Mercado de Fichajes
*   **Rotación Diaria:** Cada día a una hora fija aparecen $N$ jugadores nuevos (según configuración de la liga: 10 a 50), con distintas probabilidades de aparición según su rango (Bronce, Plata, Oro, Diamante).
*   **Compra (Pujas):** Sistema de puja ciega (estilo *Biwenger*). Los usuarios pujan por encima del valor de mercado; al cierre del día, el mejor postor se lleva al jugador.
*   **Venta a la CPU:** El usuario pone a un jugador "En Venta". Al día siguiente, la CPU genera automáticamente una oferta aleatoria cercana a su valor de mercado (ej. $\pm 5\%$ de variación) que el usuario puede aceptar o rechazar.
*   **Ofertas entre Usuarios:** Los mánagers pueden ver las plantillas rivales y enviar ofertas económicas directas por sus jugadores (el dueño decide si acepta o rechaza). *Nota: No incluir cláusulas de rescisión ("clausulazos") en esta versión.*

---

## 5. Motor de Simulación de Partidos

*   **Frecuencia:** 1 o 2 partidos al día según configuración de la liga.
*   **Duración Real:** **5 minutos reales** equivalen a los 90 minutos + añadido del partido (~3.2 segundos por minuto de juego).
*   **Cierre Económico de Jornada:** Al finalizar cada jornada, el servidor procesa automáticamente:
    *   $+$ Ingresos por taquilla (solo equipo local, según aforo, precio de entrada y felicidad).
    *   $+$ Ingreso proporcional de patrocinadores.
    *   $-$ Gasto proporcional de salarios de la plantilla.
*   **Arquitectura Determinista:**
    *   A la hora exacta de inicio del partido, el servidor calcula el resultado completo y genera un JSON con la línea temporal de eventos (minuto a minuto: zona del balón, posesión, ocasiones, goles, paradas, tarjetas) basándose en las medias de los equipos, táctica, ventaja de local (felicidad afición) y un factor de aleatoriedad controlada.
    *   Todos los clientes conectados reproducen exactamente la misma línea temporal sincronizada por el reloj del servidor (si un usuario entra en el minuto 3 real, ve el partido desde el minuto 55 en vivo).
*   **Visualización (Canvas 2D Simple):**
    *   **Juego normal:** Campo 2D minimalista donde se ve un indicador del balón moviéndose por zonas (defensa, medio, ataque) según quién tiene la posesión.
    *   **Highlights:** Cuando ocurre un evento clave (ocasión de gol, parada, gol), se muestra una breve animación 2D sencilla (ej. el balón saliendo de un punto/jugador hacia la portería) acompañada de una narración de texto estilo ticker en la parte inferior.

---

## 6. Modelo de Datos Base (PostgreSQL / Supabase)

Entidades principales que el agente debe modelar con Row Level Security (RLS):
*   `users`: `id`, `email`, `username`, `avatar_url`.
*   `leagues`: `id`, `name`, `invite_code`, `admin_id`, `status` (`lobby`, `active`, `offseason`), `max_teams` (10-20), `matches_per_day`, `market_size`, `current_season`, `total_rounds`.
*   `league_members` (Clubes): `id`, `league_id`, `user_id` (nullable si es bot), `is_bot` (boolean), `status` (`pending`, `approved`), `club_name`, `club_colors`, `budget`, `stadium_level`, `ticket_price`, `fan_happiness`.
*   `club_sponsors`: `id`, `club_id`, `sponsor_name`, `season_payout`, `active_season`.
*   `players`: `id`, `league_id`, `owner_club_id` (nullable si está libre/mercado), `name`, `position`, `avatar_seed`, `stat_atk`, `stat_def`, `stat_gk`, `stat_pas`, `stat_dri`, `ovr`, `tier` (`bronze`, `silver`, `gold`, `diamond`), `market_value`, `season_salary`, `is_for_sale`.
*   `tactics`: `club_id`, `formation`, `mentality`, `lineup_json` (IDs de titulares y suplentes).
*   `minigame_scores`: `id`, `league_id`, `club_id`, `date`, `type`, `best_score`, `attempts_used`.
*   `market_listings` & `bids` & `offers`: Gestión de pujas diarias, ofertas de la CPU y ofertas entre usuarios.
*   `matches`: `id`, `league_id`, `season`, `round`, `home_club_id`, `away_club_id`, `scheduled_at`, `status`, `home_score`, `away_score`, `timeline_json`.

---

## 7. Hoja de Ruta de Desarrollo (Para el Agente de IA)

Ejecuta el proyecto de forma incremental para asegurar código limpio y testeable:

1.  **Fase 1 (Base, Auth y Ligas con Bots):** Configurar Next.js + Tailwind + Supabase. Implementar Google Auth, creación de ligas (10-20 equipos), códigos de invitación, panel de aprobación del Admin, generador de bots para rellenar hasta 10 equipos y layout principal con las 5 tabs.
2.  **Fase 2 (Plantilla, Estadio y Economía):** Generador procedural de plantillas iniciales (14 jugadores con OVR entre 40 y 65), cálculo de rangos (Bronce/Plata/Oro/Diamante) y salarios por temporada, vista de Plantilla con formaciones tácticas (`4-4-2`, `3-5-2`, etc.) y vista de Estadio (mejoras, entradas, felicidad y patrocinadores por temporada).
3.  **Fase 3 (Mercado):** Cron/función de rotación diaria de jugadores, sistema de pujas, ofertas automáticas de la CPU y ofertas entre usuarios.
4.  **Fase 4 (Entrenamiento / Minijuegos):** Implementar los 5 minijuegos en Canvas HTML5 con límite de 3 intentos/día, tabla de clasificación diaria (excluyendo bots) y lógica de subida/bajada de stats (incluyendo penalización compartida en empates a 0).
5.  **Fase 5 (Simulador de Partidos, Balance Económico y Dashboard):** Motor determinista de simulación, reproductor 2D de 5 minutos sincronizado, liquidación económica automática por jornada (taquilla + patrocinadores - salarios), tabla de clasificación y Feed social en el Dashboard.