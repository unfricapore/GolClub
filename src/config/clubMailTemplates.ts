import type { Club, Player } from '../types/game';
import { getPositionFullName } from '../engine/calculations';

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
