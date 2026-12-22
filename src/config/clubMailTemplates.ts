import type { Club, ConsumableResultContext, Player } from '../types/game';
import { getPositionFullName } from '../engine/calculations';
import { RESULT_CONTEXT_LABELS } from '../config/consumableBalance';

export interface MailDraft {
  subject: string;
  body: string;
}

function pickTemplate<T>(list: readonly T[], seed: string): T {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return list[(h >>> 0) % list.length];
}

/**
 * 7 varied personal letters persisted to the Club Mailbox when a veteran announces
 * that the upcoming season will be their last before hanging up their boots.
 */
export function buildRetirementNoticeMail(
  player: Player,
  club: Club,
  season: number
): MailDraft {
  const posName = getPositionFullName(player.position).toLowerCase();
  const templates: ((p: Player, c: Club) => MailDraft)[] = [
    (p, c) => ({
      subject: `Míster, esta será mi última temporada en ${c.clubName}`,
      body: `Hola ${c.managerName},\n\nQuería decírtelo en persona antes de que empiece a rodar el balón en la Temporada ${season}: he decidido colgar las botas cuando termine este curso. Con ${p.age} años siento que todavía puedo aportar experiencia como ${posName}, y me encantaría despedirme dejándome la piel por ${c.clubName}.\n\nGracias por confiar en mí.\nUn abrazo,\n${p.name}`,
    }),
    (p, c) => ({
      subject: `El último baile con la camiseta de ${c.clubName}`,
      body: `Buenas, Míster,\n\nLo he hablado mucho con mi familia durante el verano y creo que ha llegado el momento: la Temporada ${season} será mi última campaña como profesional. Ha sido un orgullo defender este escudo y quiero disfrutar cada entrenamiento y cada partido como si fuera una final.\n\nCuenta conmigo hasta el último pitido.\n${p.name}`,
    }),
    (p, c) => ({
      subject: `Decisión tomada: cuelgo las botas al final de la T${season}`,
      body: `Estimado ${c.managerName},\n\nEl cuerpo ya avisa después de tantos kilómetros y ${p.age} años, pero la ilusión sigue intacta para un último esfuerzo. Esta temporada cerraré mi etapa sobre el césped y no imagino un vestuario mejor que el de ${c.clubName} para decir adiós.\n\nVamos a hacer un año inolvidable.\n${p.name}`,
    }),
    (p, c) => ({
      subject: `Gracias por todo, Míster — mi última campaña`,
      body: `Hola Míster,\n\nTe escribo con un nudo en la garganta para avisarte con tiempo de cara a la planificación de la plantilla: al terminar la Temporada ${season} me retiro del fútbol. Quiero ayudar a los más jóvenes del vestuario y dar mis últimos minutos de calidad en ${c.clubName}.\n\n¡A por todas este año!\n${p.name}`,
    }),
    (p, c) => ({
      subject: `Un último año defendiendo este escudo`,
      body: `Míster ${c.managerName},\n\nQuiero ser totalmente transparente contigo desde el primer día: esta Temporada ${season} será mi despedida de los terrenos de juego. Me hace muchísima ilusión colgar las botas vistiendo los colores de ${c.clubName} y sentir el cariño de nuestra grada una última vez.\n\nNos vemos en el campo,\n${p.name}`,
    }),
    (p, c) => ({
      subject: `Aviso personal: retirada al concluir la Temporada ${season}`,
      body: `Hola ${c.managerName},\n\nDespués de toda una vida corriendo detrás del balón, he decidido que la Temporada ${season} pondrá el punto final a mi carrera. Hasta el último día seguiré entrenando al cien por cien como ${posName} para sumar donde el equipo me necesite.\n\nUn fuerte abrazo,\n${p.name}`,
    }),
    (p, c) => ({
      subject: `Cuelgo las botas al acabar el curso`,
      body: `Buenas, Míster,\n\nSolo quería comunicarte oficialmente que esta será mi última temporada en activo. Me siento un privilegiado por poder despedirme en ${c.clubName} con ${p.age} años y prometo vaciarme en cada minuto que me des en la Temporada ${season}.\n\n¡Hasta el final!\n${p.name}`,
    }),
  ];

  const fn = pickTemplate(templates, `ret_mail_${club.id}_${player.id}_s${season}`);
  return fn(player, club);
}

/**
 * 6 varied Youth Academy Director letters persisted to the Club Mailbox when an
 * academy graduate is promoted automatically to keep the squad at >= 11 players.
 */
export function buildYouthPromotionMail(
  youth: Player,
  club: Club,
  season: number
): MailDraft {
  const posName = getPositionFullName(youth.position).toLowerCase();
  const templates: ((p: Player, c: Club) => MailDraft)[] = [
    (p, c) => ({
      subject: `Informe de Cantera: ${p.name} sube al primer equipo`,
      body: `Hola ${c.managerName},\n\nCon las bajas de la plantilla para la Temporada ${season} hemos dado el paso de subir al primer equipo a ${p.name} (${p.age} años, ${p.position} · ${p.ovr} OVR). Lleva meses destacando en el Equipo B por su desparpajo y compromiso como ${posName}.\n\nDale minutos y confianza: puede crecer muy rápido gracias a su juventud.\n\nDirección de Cantera · ${c.clubName}`,
    }),
    (p, c) => ({
      subject: `Promoción del Equipo B: nueva perla (${p.name}, ${p.position})`,
      body: `Míster,\n\nTe presento oficialmente a ${p.name}, canterano de ${p.age} años que se incorpora desde hoy a tus órdenes con ${p.ovr} de media. Ha sido uno de los futbolistas más regulares del filial y cubre una demarcación clave (${posName}) para arrancar la Temporada ${season} con garantías.\n\n¡Ojalá pronto sea un fijo en el estadio!\nDirección de Cantera`,
    }),
    (p, c) => ({
      subject: `¡Sube un chaval de la casa! ${p.name} ya entrena contigo`,
      body: `Buenas, ${c.managerName},\n\nBuenas noticias desde la ciudad deportiva: hemos promovido a ${p.name} (${p.age} años, ${p.position}, ${p.ovr} OVR) para completar la convocatoria del primer equipo. Es un chaval con hambre, piernas frescas y muchísimo margen de progresión en los entrenamientos.\n\nCuídalo bien, Míster.\nDirector de Cantera`,
    }),
    (p, c) => ({
      subject: `Refuerzo de cantera confirmado: ${p.name} (${p.ovr} OVR)`,
      body: `Estimado ${c.managerName},\n\nPara garantizar el mínimo competitivo de 11 jugadores en ${c.clubName}, hemos ascendido al joven ${posName} ${p.name} (${p.age} años). En el Equipo B demostró personalidad en partidos difíciles y está listo para debutar en la Temporada ${season}.\n\nUn saludo,\nDirección de Cantera`,
    }),
    (p, c) => ({
      subject: `Talento del filial al rescate: ficha de ${p.name}`,
      body: `Hola Míster,\n\nTe dejamos ya inscrito en el primer equipo a ${p.name} (${p.position} · ${p.age} años · ${p.ovr} OVR). Es producto puro de la cantera de ${c.clubName}: todavía está verde, pero a su edad cada entreno positivo puede disparar su progresión.\n\n¡Mucha suerte en esta nueva campaña!\nDirección de Cantera`,
    }),
    (p, c) => ({
      subject: `Ascenso al primer equipo: ${p.name} (${p.age} años)`,
      body: `Míster ${c.managerName},\n\nDesde las categorías inferiores te enviamos a ${p.name}, un ${posName} de ${p.age} años (${p.ovr} OVR) que se ha ganado a pulso dar el salto esta Temporada ${season}. Ya aparece disponible en tu pizarra táctica.\n\nDirección de Cantera · ${c.clubName}`,
    }),
  ];

  const fn = pickTemplate(templates, `youth_mail_${club.id}_${youth.id}_s${season}`);
  return fn(youth, club);
}

/**
 * 6 varied EPHEMERAL refusal messages shown in a popup modal when the manager clicks
 * "Poner en Venta" on a player who is in their final season (NEVER persisted to mailbox).
 */
export function buildRetirementStayMessage(player: Player, club: Club): MailDraft {
  const templates: ((p: Player, c: Club) => MailDraft)[] = [
    (p, c) => ({
      subject: 'Míster, quiero retirarme aquí',
      body: `Míster, sé que has pensado en ponerme en el mercado, pero te pido por favor que me dejes terminar mi carrera en ${c.clubName}. Este vestuario y esta afición han significado muchísimo para mí y no quiero vestir otra camiseta en mi último año.`,
    }),
    (p, c) => ({
      subject: 'No me pongas en venta, por favor',
      body: `Hola ${c.managerName}, ya anuncié que cuelgo las botas al final de esta temporada. No me veo haciendo las maletas a estas alturas: quiero despedirme del fútbol defendiendo el escudo de ${c.clubName} hasta el último partido.`,
    }),
    (p, c) => ({
      subject: 'Mi última temporada es con este escudo',
      body: `Míster, con todo el respeto, no voy a escuchar ofertas de salida. Me queda solo esta temporada antes de retirarme y mi único sueño es colgar las botas en casa, ayudando a ${c.clubName} dentro y fuera del campo.`,
    }),
    (p, c) => ({
      subject: 'Quiero colgar las botas en nuestra grada',
      body: `${c.managerName}, he pasado grandes momentos aquí y ya tengo decidido retirarme al acabar el curso. Déjame cerrar el círculo en ${c.clubName}; prometo sumar experiencia y entrega en cada minuto que necesites.`,
    }),
    (p, c) => ({
      subject: 'Un último favor, Míster',
      body: `Sé que el mercado manda, Míster, pero a mis ${p.age} años y en mi última temporada no tiene sentido cambiar de aires. Quiero que mi último partido como profesional sea con la camiseta de ${c.clubName}.`,
    }),
    (p, c) => ({
      subject: 'Me quedo hasta el pitido final',
      body: `Gracias por todo lo que hemos vivido, ${c.managerName}, pero no puedo aceptar un traspaso en mi año de despedida. Quiero retirarme defendiendo a ${c.clubName} y despedirme de esta afición como se merece.`,
    }),
  ];

  const fn = pickTemplate(templates, `stay_${club.id}_${player.id}`);
  return fn(player, club);
}

/**
 * 5 varied letters from the Club President delivering the Franchise Star pack at Season 1 start.
 */
export function buildFranchisePackMail(club: Club, season: number): MailDraft {
  const templates: ((c: Club) => MailDraft)[] = [
    (c) => ({
      subject: `¡Bienvenido a ${c.clubName}! Tu Sobre Insignia te espera`,
      body: `Hola ${c.managerName},\n\nLa directiva y toda la afición estamos ilusionados con este nuevo proyecto en la Temporada ${season}. Como piedra angular del equipo, hemos cerrado el fichaje de una joven estrella Oro (82–86 OVR) que será el Jugador Insignia de ${c.clubName}.\n\nAbre el Sobre Insignia aquí debajo para conocer a tu nueva figura y construir el once a su alrededor.\n\nPresidencia · ${c.clubName}`,
    }),
    (c) => ({
      subject: `Fichaje estrella de la directiva: Sobre Insignia desbloqueado`,
      body: `Estimado Míster ${c.managerName},\n\nArranca la Temporada ${season} y queremos que ${c.clubName} compita con ambición desde la Jornada 1. La junta ha preparado un Sobre Insignia exclusivo con un talento joven de élite (19–22 años, 82–86 OVR) que será intransferible y referente del vestuario.\n\nPulsa el botón para descubrir quién liderará tu proyecto sobre el césped.\n\nPresidente del Club`,
    }),
    (c) => ({
      subject: `Proyecto Temporada ${season}: descubre a tu Jugador Insignia`,
      body: `Buenas, ${c.managerName},\n\nEn el despacho tenemos todo listo para el debut de ${c.clubName}. Para ilusionar a la grada desde el primer partido, el club te entrega un Sobre Insignia con una joya Oro garantizada de 82 a 86 de media.\n\nCuídalo y dale galones: la afición ya sueña con su camiseta.\n\nPresidencia del Club`,
    }),
    (c) => ({
      subject: `Regalo de bienvenida: tu estrella Insignia de ${c.clubName}`,
      body: `Míster ${c.managerName},\n\nBienvenido oficialmente al banquillo de ${c.clubName}. Antes de que ruede el balón en la Temporada ${season}, queremos entregarte el Sobre Insignia del club: una promesa consagrada (19–22 años) con nivel Oro alto para marcar diferencias desde hoy.\n\nAbre el sobre cuando quieras para incorporarlo al primer equipo.\n\nPresidente · ${c.clubName}`,
    }),
    (c) => ({
      subject: `La piedra angular de ${c.clubName} ya está en el sobre`,
      body: `Hola Míster,\n\nLa Temporada ${season} marca el inicio de una nueva era para ${c.clubName}. Hemos reservado para ti un Sobre Insignia con un futbolista diferencial (82–86 OVR) que llevará el peso deportivo del club como jugador intransferible.\n\nÁbrelo ahora y preséntalo ante el vestuario.\n\nPresidencia del Club`,
    }),
  ];

  const fn = pickTemplate(templates, `franchise_mail_${club.id}_s${season}`);
  return fn(club);
}

/**
 * Official letters from the Club President awarding end-of-season podium packs (1st Legendary, 2nd/3rd Elite).
 */
export function buildSeasonPodiumPackMail(
  club: Club,
  completedSeason: number,
  rank: 1 | 2 | 3
): MailDraft {
  if (rank === 1) {
    const templates: ((c: Club) => MailDraft)[] = [
      (c) => ({
        subject: `¡CAMPEONES de la T${completedSeason}! Sobre Legendario desbloqueado`,
        body: `¡Enhorabuena, ${c.managerName}!\n\nHas llevado a ${c.clubName} a lo más alto proclamándote campeón de la Temporada ${completedSeason}. La ciudad está de fiesta y la directiva quiere premiar esta gesta histórica con 1 Sobre Legendario (Oro 80+ o Diamante).\n\nAbre tu recompensa aquí debajo para reforzar todavía más al campeón.\n\nPresidente del Club`,
      }),
      (c) => ({
        subject: `Premio al Campeón T${completedSeason}: tu Sobre Legendario`,
        body: `Míster ${c.managerName},\n\nQué temporada tan inolvidable nos has regalado en ${c.clubName}. Como reconocimiento al título de liga de la Temporada ${completedSeason}, el club pone a tu disposición un Sobre Legendario con una gran estrella garantizada.\n\n¡A defender el trono en la próxima campaña!\n\nPresidencia · ${c.clubName}`,
      }),
    ];
    return pickTemplate(templates, `champ_pack_${club.id}_s${completedSeason}`)(club);
  }

  const placeLabel = rank === 2 ? 'subcampeonato (2º puesto)' : 'podio (3º puesto)';
  const templates: ((c: Club) => MailDraft)[] = [
    (c) => ({
      subject: `¡Podio en la T${completedSeason}! Sobre Élite de recompensa`,
      body: `Gran trabajo, ${c.managerName},\n\nCerrar la Temporada ${completedSeason} en el ${placeLabel} confirma que ${c.clubName} compite al máximo nivel. Para premiar el esfuerzo y dar el salto definitivo el próximo curso, la directiva te entrega 1 Sobre Élite.\n\nÁbrelo aquí debajo para sumar un nuevo refuerzo a la plantilla.\n\nPresidente del Club`,
    }),
    (c) => ({
      subject: `Recompensa de Podio T${completedSeason}: Sobre Élite disponible`,
      body: `Hola Míster ${c.managerName},\n\nLa grada está muy orgullosa del ${placeLabel} conseguido por ${c.clubName} en la Temporada ${completedSeason}. Como premio al podio liguero, ya tienes disponible 1 Sobre Élite en tu despacho.\n\n¡Vamos a por el título la temporada que viene!\n\nPresidencia · ${c.clubName}`,
    }),
  ];
  return pickTemplate(templates, `podium_pack_${club.id}_s${completedSeason}_r${rank}`)(club);
}

/**
 * 6 varied EPHEMERAL refusal messages from the Club President when the manager clicks
 * "Poner en Venta" on their untradeable Franchise Star (NEVER persisted to mailbox or Firestore).
 */
export function buildFranchiseStayMessage(player: Player, club: Club): MailDraft {
  const templates: ((p: Player, c: Club) => MailDraft)[] = [
    (p, c) => ({
      subject: `${p.name} es intocable para la directiva`,
      body: `Míster ${c.managerName}, ni se te ocurra poner en el mercado a ${p.name}. Es el Jugador Insignia de ${c.clubName}: la mitad del estadio lleva su camiseta y la afición se nos echaría encima si saliera del club.`,
    }),
    (p, c) => ({
      subject: 'Operación vetada por la Presidencia',
      body: `Lo siento, ${c.managerName}, pero la junta directiva ha bloqueado cualquier salida de ${p.name}. Es la piedra angular de nuestro proyecto deportivo y no está en venta bajo ningún concepto.`,
    }),
    (p, c) => ({
      subject: 'La grada no perdonaría su traspaso',
      body: `${c.managerName}, sé que siempre buscas optimizar la plantilla, pero ${p.name} es el símbolo de ${c.clubName}. Como Jugador Insignia es intransferible: construye el equipo a su alrededor.`,
    }),
    (p, c) => ({
      subject: 'Nuestro emblema no se toca, Míster',
      body: `Desde el palco te lo decimos con total claridad: ${p.name} no sale al mercado. Es la gran referencia de ${c.clubName} y cuenta con el blindaje total de la directiva y de la afición.`,
    }),
    (p, c) => ({
      subject: 'Cláusula de intransferibilidad activa',
      body: `Hola Míster, el contrato de Jugador Insignia de ${p.name} prohíbe expresamente ponerlo en venta o escuchar ofertas rivales. Queremos verlo triunfar defendiendo el escudo de ${c.clubName}.`,
    }),
    (p, c) => ({
      subject: 'Veto presidencial: estrella intransferible',
      body: `Míster ${c.managerName}, si colgamos el cartel de "En Venta" a ${p.name} tendremos una manifestación en las puertas del estadio esta misma tarde. Busca caja con otros jugadores: nuestro Insignia se queda en casa.`,
    }),
  ];

  const fn = pickTemplate(templates, `franchise_stay_${club.id}_${player.id}`);
  return fn(player, club);
}

/**
 * Post-match letter delivering a 1-of-3 Consumable Pack to human clubs after round settlement.
 * Automatically removed from the mailbox once the manager picks 1 of 3 (or discards on full locker).
 */
export function buildConsumablePackMail(
  club: Club,
  matchday: number,
  resultContext: ConsumableResultContext,
  scoreSummary?: string
): MailDraft {
  const resultLabel = RESULT_CONTEXT_LABELS[resultContext];
  const scoreNote = scoreSummary ? ` (${scoreSummary})` : '';
  const bonusFlavor =
    resultContext === 'win_human'
      ? '¡Gran victoria frente a un rival humano! Tus probabilidades de cartas Oro y Diamante han subido al máximo.'
      : resultContext === 'win_bot'
        ? 'Buena victoria en liga. El vestuario recibe un sobre con mejores opciones de Plata, Oro y Diamante.'
        : resultContext === 'draw'
          ? 'Un punto sumado en la jornada. Abre tu sobre para preparar el próximo encuentro.'
          : 'Toca levantarse en la siguiente jornada. Abre tu sobre táctico para rearmar al equipo.';

  return {
    subject: `Sobre de Consumibles · Jornada ${matchday}`,
    body: `Hola ${club.managerName},\n\nTras el cierre de la Jornada ${matchday} (${resultLabel}${scoreNote}), el cuerpo técnico de ${club.clubName} ha preparado tu Sobre de Consumibles post-partido.\n\n${bonusFlavor}\n\nÁbrelo aquí debajo para elegir 1 de las 3 cartas disponibles y guardarla en tu Taquilla.`,
  };
}


/**
 * Notification sent when a Dynamic Sponsor contract expires at the end of its duration,
 * detailing whether the mini-mission bonus was earned and reminding the manager to sign a new brand.
 */
export function buildSponsorExpiredMail(
  club: Club,
  sponsorName: string,
  missionDescription: string,
  missionSuccess: boolean,
  bonusPayout: number,
  bonusFormatted: string,
  round: number
): MailDraft {
  if (missionSuccess && bonusPayout > 0) {
    return {
      subject: `Contrato finalizado: ${sponsorName} (+${bonusFormatted} prima)`,
      body: `Hola ${club.managerName},\n\nTu contrato con ${sponsorName} ha concluido al cierre de la Jornada ${round}. ¡Objetivo cumplido! (${missionDescription}).\n\nLa marca ha ingresado la prima extraordinaria de +${bonusFormatted} en la caja de ${club.clubName}. Ya tienes el espacio de patrocinio libre en Estadio para negociar una nueva marca.\n\nDirección Comercial · ${club.clubName}`,
    };
  }
  return {
    subject: `Contrato vencido: ${sponsorName} (espacio libre)`,
    body: `Hola ${club.managerName},\n\nEl acuerdo de patrocinio con ${sponsorName} ha llegado a su fin tras la Jornada ${round}. En esta ocasión no se completó la mini-misión (${missionDescription}), por lo que no se abona prima extra.\n\nTienes un espacio de patrocinio libre en la vista Estadio para firmar un nuevo contrato antes de la próxima jornada.\n\nDirección Comercial · ${club.clubName}`,
  };
}

/**
 * Notice sent by the Youth Director when a new 3-prospect Youth Trial ("Pruebas del Equipo B") is ready in Club.
 */
export function buildYouthTrialAvailableMail(
  club: Club,
  youthDirectorLevel: number,
  reasonLabel: string
): MailDraft {
  return {
    subject: `Pruebas del Equipo B disponibles (${reasonLabel})`,
    body: `Míster ${club.managerName},\n\nHemos cerrado la convocatoria de las Pruebas del Equipo B (Director de Cantera Niv. ${youthDirectorLevel}). Hay 3 promesas de 17–19 años listas para tu evaluación.\n\nAccede a la pestaña Club → Cuerpo Técnico para comparar sus informes y subir 1 gratis al primer equipo.\n\nDirector de Cantera · ${club.clubName}`,
  };
}

/**
 * Ephemeral refusal message shown when a manager attempts to list a protected Draft Rookie
 * (`isRookie === true` & `rookieSeasonsLeft > 0`) for sale during their first protected season.
 * NEVER persisted to mailbox or Firestore.
 */
export function buildRookieStayMessage(player: Player, club: Club): MailDraft {
  const pickTag = player.draftPickNumber ? ` (Pick #${player.draftPickNumber})` : '';
  return {
    subject: `${player.name} está protegido por su Contrato Rookie`,
    body: `Míster ${club.managerName}, ${player.name}${pickTag} acaba de llegar desde el Draft con contrato Rookie protegido (salario al 50% e intransferible durante su primera temporada completa en ${club.clubName}).\n\nNo puede ponerse en venta ni recibir ofertas rivales hasta el próximo cierre de temporada, momento en el que pasará a ser transferible con salario normal al 100%.`,
  };
}

/**
 * Single consolidated official mail ("Acta del Draft · Temporada T{X}") sent once per human club
 * upon Draft completion, respecting the 25-mail mailbox hygiene cap.
 */
export function buildDraftActaMail(params: {
  club: Club;
  season: number;
  lotteryLines: string[];
  topStarLines: string[];
  myPickLines: string[];
  myCashBonusFormatted: string | null;
  aiBoostedClubCount: number;
  postDraftRotations: number;
}): MailDraft {
  const {
    club,
    season,
    lotteryLines,
    topStarLines,
    myPickLines,
    myCashBonusFormatted,
    aiBoostedClubCount,
    postDraftRotations,
  } = params;

  const sections: string[] = [
    `Hola ${club.managerName},`,
    `El Draft de la Temporada ${season} ha concluido oficialmente. Aquí tienes el acta consolidada de la gala:`,
  ];

  if (lotteryLines.length > 0) {
    sections.push(`🎲 SORTEO LOTERÍA 6★\n${lotteryLines.map((l) => `• ${l}`).join('\n')}`);
  }

  if (topStarLines.length > 0) {
    sections.push(`⭐ DESTINOS DE LAS ESTRELLAS (4★–5★)\n${topStarLines.map((l) => `• ${l}`).join('\n')}`);
  }

  sections.push(
    myPickLines.length > 0
      ? `🛡️ TUS PICKS (${club.clubName})\n${myPickLines.map((l) => `• ${l}`).join('\n')}`
      : `🛡️ TUS PICKS (${club.clubName})\n• No seleccionaste rookies en esta edición.`
  );

  if (myCashBonusFormatted) {
    sections.push(`💰 CAJA POR ESTRELLAS SOBRANTES\n• Ingresaste ${myCashBonusFormatted} en el balance de ${club.clubName}.`);
  }

  if (aiBoostedClubCount > 0) {
    sections.push(
      `⚙️ AJUSTE DE PRETEMPORADA IA\n• ${aiBoostedClubCount} ${aiBoostedClubCount === 1 ? 'club Bot IA' : 'clubes Bot IA'} de la mitad inferior realizaron ajustes orgánicos de pretemporada (sin afectar a Rookies recién drafteados).`
    );
  }

  sections.push(
    postDraftRotations > 0
      ? `🛒 VENTANA DE MERCADO POST-DRAFT ABIERTA\n• Se han habilitado ${postDraftRotations} rotaciones rápidas de mercado con Ready-Check antes de la Jornada 1 de la T${season}. Recuerda que los Rookies recién llegados son intransferibles durante toda la temporada (salario al 50%).`
      : `⚽ RUMBO A LA JORNADA 1\n• La liga queda lista para arrancar la Temporada ${season}. Tus Rookies debutan con contrato al 50% de salario y blindaje intransferible durante 1 temporada.`
  );

  sections.push(`Comisión del Draft · Footbito`);

  return {
    subject: `Acta del Draft · Temporada T${season}`,
    body: sections.join('\n\n'),
  };
}

/**
 * Official President mail for the 2ª División Champion awarding 1 Elite Pack + promotion celebration.
 */
export function buildSecondDivisionChampionMail(
  club: Club,
  completedSeason: number,
  promotionBonusFormatted: string
): MailDraft {
  return {
    subject: `¡Campeones de 2ª División (T${completedSeason}) y Ascenso a 1ª!`,
    body: `¡Enhorabuena, Míster ${club.managerName}!\n\n${club.clubName} ha conquistado el campeonato de 2ª División en la Temporada ${completedSeason} y logra el ascenso directo a la máxima categoría.\n\nAdemás del premio deportivo y la prima de ascenso (${promotionBonusFormatted}), la directiva te entrega 1 Sobre Élite para reforzar la plantilla de cara a nuestro estreno en 1ª División.\n\nPresidencia · ${club.clubName}`,
  };
}

/**
 * Official club mail notifying a human club of direct promotion or relegation at the end of a Divisions season.
 */
export function buildDivisionMovementMail(params: {
  club: Club;
  completedSeason: number;
  kind: 'promoted' | 'relegated';
  finalRank: number;
  promotionBonusFormatted?: string;
}): MailDraft {
  const { club, completedSeason, kind, finalRank, promotionBonusFormatted } = params;
  if (kind === 'promoted') {
    return {
      subject: `¡Ascenso confirmado a 1ª División! (T${completedSeason})`,
      body: `¡Objetivo cumplido, ${club.managerName}!\n\nTerminar en ${finalRank}ª posición de 2ª División en la Temporada ${completedSeason} certifica el ascenso directo de ${club.clubName} a 1ª División.${promotionBonusFormatted ? ` El club recibe además una prima especial de ascenso de ${promotionBonusFormatted}.` : ''}\n\nPrepara la plantilla durante la pretemporada: la élite nos espera en la Temporada ${completedSeason + 1}.\n\nPresidencia · ${club.clubName}`,
    };
  }
  return {
    subject: `Descenso a 2ª División al cierre de la T${completedSeason}`,
    body: `Míster ${club.managerName},\n\nLa Temporada ${completedSeason} concluye en el puesto ${finalRank}º de 1ª División, lo que supone el descenso de ${club.clubName} a 2ª División para la próxima campaña.\n\nEs momento de hacer autocrítica, aprovechar el mercado de pretemporada y construir un proyecto sólido para pelear por el ascenso inmediato en la Temporada ${completedSeason + 1}.\n\nPresidencia · ${club.clubName}`,
  };
}
