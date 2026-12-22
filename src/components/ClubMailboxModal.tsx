import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Handshake, Scale, Sparkles, X } from 'lucide-react';
import type { Club, ClubMailCategory, ClubMailMessage, Player } from '../types/game';
import { formatExactMoney, getPositionFullName } from '../engine/calculations';
import { PACK_DEFINITIONS } from '../config/packBalance';
import { LEAGUE_TROPHY_SPRITE_PATH } from '../config/botScalingBalance';
import { DILEMMA_CATEGORY_META } from '../config/dilemmasCatalog';
import {
  CONSUMABLE_LOCKER_LIMIT,
  RESULT_CONTEXT_LABELS,
} from '../config/consumableBalance';
import { isMailboxMessageSpoilerProtected } from '../utils/spoilerShield';
import { getTierFromOvr, PlayerAvatar } from './PlayerAvatar';
import {
  ClosedEnvelopeSprite,
  ClubNoticeScrollSprite,
  EmptyMailboxSprite,
  PostageStampSprite,
  RetirementBootSprite,
  YouthClipboardSprite,
  YouthDirectorAvatar,
} from './mailbox/MailboxSprites';
import { PixelLetterCard, PixelModalFrame } from './mailbox/PixelFrame';
import { ClosedPackVisual } from './packs/PackVisual';
import { ClosedConsumablePackVisual } from './consumables/ConsumableVisual';

const STORAGE_PREFIX = 'footbito_mail_read_v1_';
const LEGACY_STORAGE_PREFIX = 'golclub_mail_read_v1_';

export function getClubMailStorageKey(leagueId: string, clubId: string): string {
  return `${STORAGE_PREFIX}${leagueId}_${clubId}`;
}

export function loadReadMailIds(leagueId: string, clubId: string): Set<string> {
  try {
    const key = getClubMailStorageKey(leagueId, clubId);
    let raw = window.localStorage.getItem(key);
    if (!raw) {
      const legacyRaw = window.localStorage.getItem(`${LEGACY_STORAGE_PREFIX}${leagueId}_${clubId}`);
      if (legacyRaw) {
        raw = legacyRaw;
        window.localStorage.setItem(key, legacyRaw);
      }
    }
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === 'string'));
  } catch {
    return new Set();
  }
}

export function saveReadMailIds(leagueId: string, clubId: string, ids: ReadonlySet<string>): void {
  try {
    // Keep at most the latest 80 read IDs to stay tiny in localStorage
    const arr = Array.from(ids).slice(-80);
    window.localStorage.setItem(getClubMailStorageKey(leagueId, clubId), JSON.stringify(arr));
  } catch {
    // Ignore storage quota / privacy mode errors cleanly
  }
}

interface ClubMailboxModalProps {
  leagueId: string;
  club: Club;
  clubPlayers: Player[];
  readIds: ReadonlySet<string>;
  currentSeason?: number;
  spoilerProtectedRounds?: ReadonlySet<number>;
  busyAction?: string | null;
  dilemmasEnabled?: boolean;
  onMarkRead: (ids: string[]) => void;
  onOpenPack?: (packId: string) => void;
  onOpenConsumablePack?: (packId: string) => void;
  onResolveDilemma?: (mailId: string, optionId: string) => void;
  onClose: () => void;
}

type MailFilter = 'all' | 'dilemma' | 'consumable_pack' | 'retirement_notice' | 'youth_promotion';

const EMPTY_STATE_COPY: Record<MailFilter, { title: string; description: string }> = {
  all: {
    title: 'Buzón vacío',
    description:
      'Aquí recibirás los comunicados oficiales de tu club: dilemas de gestión, sobres de consumibles post-partido, avisos de veteranos e informes del Director de Cantera.',
  },
  dilemma: {
    title: 'Sin dilemas pendientes',
    description:
      'A lo largo de la temporada recibirás situaciones imprevistas de vestuario, grada, finanzas o prensa que pondrán a prueba tu gestión.',
  },
  consumable_pack: {
    title: 'Sin sobres de consumibles pendientes',
    description:
      'Al liquidar cada jornada disputada recibirás aquí tu Sobre de Consumibles post-partido (elección 1 de 3).',
  },
  retirement_notice: {
    title: 'Sin avisos de retiro',
    description:
      'Cuando algún veterano de tu plantilla decida colgar las botas al final de la temporada, te escribirá aquí para avisarte con antelación.',
  },
  youth_promotion: {
    title: 'Sin informes de cantera',
    description:
      'Cuando un juvenil destaque en el Equipo B y suba al primer equipo, recibirás aquí el informe del Director de Cantera.',
  },
};

/**
 * Strips a trailing duplicate signature line (e.g. player name or "Dirección de Cantera")
 * from persisted mail bodies since the redesigned letter card renders a dedicated signature footer.
 */
function formatLetterParagraphs(msg: ClubMailMessage): string[] {
  const normalizedSender = msg.senderName.trim().toLowerCase();
  const rawParagraphs = msg.body
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  if (rawParagraphs.length === 0) return [];

  const cleaned = [...rawParagraphs];
  const lastLines = cleaned[cleaned.length - 1]
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  while (lastLines.length > 0) {
    const tail = lastLines[lastLines.length - 1].toLowerCase();
    const isDuplicateSignature =
      tail === normalizedSender ||
      tail.startsWith('dirección de cantera') ||
      tail.startsWith('director de cantera') ||
      tail.startsWith('presidencia') ||
      tail.startsWith('presidente del club') ||
      tail.startsWith('presidente ·');
    if (isDuplicateSignature) {
      lastLines.pop();
    } else {
      break;
    }
  }

  if (lastLines.length === 0) {
    cleaned.pop();
  } else {
    cleaned[cleaned.length - 1] = lastLines.join('\n');
  }

  return cleaned;
}

function renderListCategoryPills(msg: ClubMailMessage) {
  const category = msg.category;
  if (category === 'dilemma') {
    const resolved = Boolean(msg.dilemma?.resolvedOptionId);
    return (
      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706] dark:border-[#7A5B1A] text-[#92400E] dark:text-[#F5C451] text-[10px] font-bold tracking-wide uppercase leading-none">
          <Scale className="w-3 h-3" />
          <span>DILEMA</span>
        </span>
        {resolved ? (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#DCFCE7] dark:bg-[#123022] border border-[#15803D]/35 dark:border-[#56D382]/40 text-[#15803D] dark:text-[#56D382] text-[10px] font-semibold leading-none">
            Resuelto
          </span>
        ) : (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEE2E2] dark:bg-[#7F1D1D]/45 border border-[#DC2626]/40 text-[#991B1B] dark:text-[#FCA5A5] text-[10px] font-bold leading-none">
            Pendiente
          </span>
        )}
      </div>
    );
  }
  if (category === 'sponsor') {
    return (
      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF7F0] dark:bg-[#123022] border border-[#15803D]/35 dark:border-[#56D382]/40 text-[#15803D] dark:text-[#56D382] text-[10px] font-semibold leading-none">
          <Handshake className="w-3 h-3" />
          <span>Patrocinador</span>
        </span>
      </div>
    );
  }
  if (category === 'retirement_notice') {
    return (
      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706] dark:border-[#7A5B1A] text-[#92400E] dark:text-[#F5C451] text-[10px] font-bold tracking-wide uppercase leading-none">
          <RetirementBootSprite size={13} />
          <span>RETIRO</span>
        </span>
        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FEF3C7]/80 dark:bg-[#2B2210]/85 border border-[#D97706]/75 dark:border-[#7A5B1A] text-[#92400E] dark:text-[#F5C451] text-[10px] font-semibold leading-none">
          Última temp.
        </span>
      </div>
    );
  }
  if (category === 'youth_promotion') {
    return (
      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] dark:bg-[#123022] border border-[#15803D]/35 dark:border-[#56D382]/40 text-[#15803D] dark:text-[#56D382] text-[10px] font-semibold leading-none">
          <YouthClipboardSprite size={13} />
          <span>Cantera</span>
        </span>
      </div>
    );
  }
  if (category === 'consumable_pack') {
    return (
      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] dark:bg-[#123022] border border-[#15803D]/40 dark:border-[#56D382]/45 text-[#15803D] dark:text-[#56D382] text-[10px] font-bold tracking-wide uppercase leading-none">
          <Sparkles className="w-3 h-3" />
          <span>Consumibles · 1 de 3</span>
        </span>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F7F9F6] dark:bg-[#17281F] border border-[#CBD6CD] dark:border-[#254634] text-[#54665D] dark:text-[#8EA89A] text-[10px] font-semibold leading-none">
        <ClubNoticeScrollSprite size={13} />
        <span>Aviso</span>
      </span>
    </div>
  );
}

function renderLetterHeaderBadge(category: ClubMailCategory) {
  if (category === 'dilemma') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706] dark:border-[#7A5B1A] text-[#92400E] dark:text-[#F5C451] text-[11px] font-bold tracking-wider uppercase leading-none">
        <Scale className="w-3.5 h-3.5" />
        <span>DILEMA DEL CLUB</span>
      </span>
    );
  }
  if (category === 'sponsor') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCFCE7] dark:bg-[#123022] border border-[#15803D]/40 dark:border-[#56D382]/45 text-[#15803D] dark:text-[#56D382] text-[11px] font-bold tracking-wider uppercase leading-none">
        <Handshake className="w-3.5 h-3.5" />
        <span>PATROCINIO</span>
      </span>
    );
  }
  if (category === 'retirement_notice') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706] dark:border-[#7A5B1A] text-[#92400E] dark:text-[#F5C451] text-[11px] font-bold tracking-wider uppercase leading-none">
        <RetirementBootSprite size={15} />
        <span>AVISO DE RETIRO</span>
      </span>
    );
  }
  if (category === 'youth_promotion') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCFCE7] dark:bg-[#123022] border border-[#15803D]/40 dark:border-[#56D382]/45 text-[#15803D] dark:text-[#56D382] text-[11px] font-bold tracking-wider uppercase leading-none">
        <YouthClipboardSprite size={15} />
        <span>INFORME DE CANTERA</span>
      </span>
    );
  }
  if (category === 'consumable_pack') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCFCE7] dark:bg-[#123022] border border-[#15803D]/40 dark:border-[#56D382]/45 text-[#15803D] dark:text-[#56D382] text-[11px] font-bold tracking-wider uppercase leading-none">
        <Sparkles className="w-3.5 h-3.5" />
        <span>SOBRE DE CONSUMIBLES · 1 DE 3</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFFFFF] dark:bg-[#111E17] border border-[#CBD6CD] dark:border-[#254634] text-[#54665D] dark:text-[#8EA89A] text-[11px] font-bold tracking-wider uppercase leading-none">
      <ClubNoticeScrollSprite size={15} />
      <span>COMUNICADO DEL CLUB</span>
    </span>
  );
}

export const ClubMailboxModal: React.FC<ClubMailboxModalProps> = ({
  club,
  clubPlayers,
  readIds,
  currentSeason,
  spoilerProtectedRounds,
  busyAction,
  dilemmasEnabled,
  onMarkRead,
  onOpenPack,
  onOpenConsumablePack,
  onResolveDilemma,
  onClose,
}) => {
  const effectiveSeason = currentSeason ?? (club.mailbox?.[0]?.season ?? 1);
  const protectedRounds = spoilerProtectedRounds ?? new Set<number>();
  const isMsgSpoilerProtected = (msg: ClubMailMessage) => {
    if (protectedRounds.size === 0 || msg.category !== 'consumable_pack') return false;
    const linkedPack = msg.consumablePackId
      ? (club.pendingConsumablePacks ?? []).find((pk) => pk.id === msg.consumablePackId)
      : undefined;
    return isMailboxMessageSpoilerProtected(
      msg.season,
      msg.round ?? 0,
      effectiveSeason,
      protectedRounds,
      linkedPack?.matchday
    );
  };
  const sanitizeSpoilerText = (text: string): string =>
    text
      .replace(/Tras la victoria[^.]*\./gi, 'Resultado oculto (Sin spoilers).')
      .replace(/Tras el empate[^.]*\./gi, 'Resultado oculto (Sin spoilers).')
      .replace(/Tras la derrota[^.]*\./gi, 'Resultado oculto (Sin spoilers).')
      .replace(/\b(Victoria|Empate|Derrota)\b/gi, 'Resultado oculto (Sin spoilers)');
  const messages = useMemo(
    () => [...(club.mailbox ?? [])].sort((a, b) => b.createdAt - a.createdAt),
    [club.mailbox]
  );

  const [filter, setFilter] = useState<MailFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(messages[0]?.id ?? null);
  const [mobileView, setMobileView] = useState<'list' | 'read'>('list');

  const dilemmaCount = useMemo(
    () => messages.filter((m) => m.category === 'dilemma').length,
    [messages]
  );
  const pendingDilemmaCount = useMemo(
    () => messages.filter((m) => m.category === 'dilemma' && !m.dilemma?.resolvedOptionId).length,
    [messages]
  );
  const consumableCount = useMemo(
    () => messages.filter((m) => m.category === 'consumable_pack' || Boolean(m.consumablePackId)).length,
    [messages]
  );
  const retirementCount = useMemo(
    () => messages.filter((m) => m.category === 'retirement_notice').length,
    [messages]
  );
  const youthCount = useMemo(
    () => messages.filter((m) => m.category === 'youth_promotion').length,
    [messages]
  );

  const filteredMessages = useMemo(() => {
    if (filter === 'all') return messages;
    if (filter === 'consumable_pack') {
      return messages.filter((m) => m.category === 'consumable_pack' || Boolean(m.consumablePackId));
    }
    return messages.filter((m) => m.category === filter);
  }, [filter, messages]);

  const activeMessage: ClubMailMessage | null = useMemo(() => {
    if (filteredMessages.length === 0) return null;
    return filteredMessages.find((m) => m.id === selectedId) ?? filteredMessages[0];
  }, [filteredMessages, selectedId]);

  const playerById = useMemo(
    () => new Map(clubPlayers.map((p) => [p.id, p])),
    [clubPlayers]
  );

  const unreadIds = useMemo(
    () => messages.filter((m) => !readIds.has(m.id)).map((m) => m.id),
    [messages, readIds]
  );

  // Lock body scroll while modal is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, []);

  // Automatically mark the currently opened message as read (localStorage only, 0 Firestore writes)
  useEffect(() => {
    if (activeMessage && !readIds.has(activeMessage.id)) {
      onMarkRead([activeMessage.id]);
    }
  }, [activeMessage, onMarkRead, readIds]);

  const renderSenderAvatar = (msg: ClubMailMessage, size: number) => {
    if (msg.category === 'dilemma') {
      return (
        <div
          style={{ width: `${size}px`, height: `${size}px` }}
          className="rounded-lg bg-[#FEF3C7] dark:bg-[#2B2210] border-2 border-[#D97706] dark:border-[#B45309] flex items-center justify-center shrink-0 text-[#92400E] dark:text-[#F5C451]"
        >
          <Scale className="w-5 h-5" />
        </div>
      );
    }
    if (msg.category === 'sponsor') {
      return (
        <div
          style={{ width: `${size}px`, height: `${size}px` }}
          className="rounded-lg bg-[#EEF7F0] dark:bg-[#13291E] border-2 border-[#15803D]/55 dark:border-[#56D382]/55 flex items-center justify-center shrink-0 text-[#15803D] dark:text-[#56D382]"
        >
          <Handshake className="w-5 h-5" />
        </div>
      );
    }
    if (msg.category === 'consumable_pack' || msg.consumablePackId) {
      return (
        <div
          style={{ width: `${size}px`, height: `${size}px` }}
          className="rounded-lg bg-[#EEF7F0] dark:bg-[#13291E] border-2 border-[#15803D]/55 dark:border-[#56D382]/55 flex items-center justify-center shrink-0 overflow-hidden"
        >
          <ClosedConsumablePackVisual height={Math.round(size * 0.86)} sheen={false} />
        </div>
      );
    }
    if (msg.category === 'youth_promotion') {
      return <YouthDirectorAvatar primaryColor={club.primaryColor} size={size} />;
    }
    if (msg.category === 'system' && !msg.senderPlayerId) {
      const isChampionMail =
        Boolean(msg.packId?.includes('_r1_')) ||
        Boolean(msg.packId?.includes('_d2c_')) ||
        /campeon(es|ato)?|t[ií]tulo/i.test(msg.subject);
      if (isChampionMail) {
        return (
          <div
            style={{ width: `${size}px`, height: `${size}px` }}
            className="rounded-lg bg-[#FEF3C7]/75 dark:bg-[#2B2210] border-2 border-[#D97706]/80 dark:border-[#F5C451]/65 flex items-center justify-center shrink-0 p-0.5"
          >
            <img
              src={LEAGUE_TROPHY_SPRITE_PATH}
              alt="Trofeo de Liga"
              draggable={false}
              style={{ imageRendering: 'pixelated' }}
              className="w-full h-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]"
            />
          </div>
        );
      }
      return (
        <div
          style={{ width: `${size}px`, height: `${size}px` }}
          className="rounded-lg bg-[#FEF3C7]/60 dark:bg-[#2B2210] border-2 border-[#D97706]/65 dark:border-[#7A5B1A] flex items-center justify-center shrink-0"
        >
          <ClubNoticeScrollSprite size={Math.round(size * 0.62)} />
        </div>
      );
    }
    const livePlayer = msg.senderPlayerId ? playerById.get(msg.senderPlayerId) : undefined;
    const seed = livePlayer?.avatarSeed ?? msg.senderAvatarSeed ?? msg.senderName;
    const tier = livePlayer ? getTierFromOvr(livePlayer.ovr) : 'silver';
    return (
      <PlayerAvatar
        seed={seed}
        tier={tier}
        primaryColor={club.primaryColor}
        secondaryColor={club.secondaryColor}
        size={size}
      />
    );
  };

  const getSenderMetaLine = (msg: ClubMailMessage): string => {
    if (msg.category === 'youth_promotion') {
      return `Equipo B · ${club.clubName}`;
    }
    const livePlayer = msg.senderPlayerId ? playerById.get(msg.senderPlayerId) : undefined;
    if (livePlayer) {
      return `${livePlayer.position} · ${livePlayer.age} años · ${club.clubName}`;
    }
    return `${msg.senderRole} · ${club.clubName}`;
  };

  const getSignatureParts = (msg: ClubMailMessage): { name: string; role: string } => {
    if (msg.category === 'youth_promotion') {
      return { name: 'Director de Cantera', role: 'Equipo B' };
    }
    const livePlayer = msg.senderPlayerId ? playerById.get(msg.senderPlayerId) : undefined;
    if (livePlayer) {
      return {
        name: msg.senderName,
        role: getPositionFullName(livePlayer.position),
      };
    }
    return {
      name: msg.senderName,
      role: msg.senderRole || club.clubName,
    };
  };

  const emptyCopy = EMPTY_STATE_COPY[filter];

  return (
    <div
      className="fixed inset-0 z-[75] bg-[#DFE6DF]/80 dark:bg-[#0B140F]/82 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-label="Correo del Club"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <PixelModalFrame className="w-full max-w-[880px] max-h-[92dvh] sm:max-h-[88dvh] flex flex-col">
        {/* Consistent Top Header Bar (Full & Empty states, Light & Dark) */}
        <header className="shrink-0 px-3.5 sm:px-6 py-2.5 sm:py-3.5 bg-[#F7F9F6] dark:bg-[#14231B] border-b border-[#E6EBE5] dark:border-[#1F382B] flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-lg bg-[#FFFFFF] dark:bg-[#17281F] border border-[#CBD6CD] dark:border-[#254634] flex items-center justify-center shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] dark:shadow-[inset_0_1px_0_rgba(86,211,130,0.08)]">
              <ClosedEnvelopeSprite size={24} />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-[22px] sm:text-[28px] font-bold leading-none text-[#14201A] dark:text-[#EDF5F0] tracking-tight">
                Correo del Club
              </h2>
              <p className="text-[11px] sm:text-xs text-[#54665D] dark:text-[#8EA89A] truncate mt-0.5 sm:mt-1">
                {club.clubName} · Notificaciones oficiales
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar correo del club"
            className="w-9 h-9 rounded-lg bg-[#FFFFFF] dark:bg-[#17281F] hover:bg-[#EEF7F0] dark:hover:bg-[#183024] border border-[#CBD6CD] dark:border-[#254634] text-[#54665D] dark:text-[#8EA89A] hover:text-[#14201A] dark:hover:text-[#EDF5F0] inline-flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Toolbar & Filter Tabs (hidden on mobile when reading a single email to maximize reading space) */}
        <div
          className={`shrink-0 px-3 sm:px-6 py-2 sm:py-2.5 bg-[#F7F9F6]/60 dark:bg-[#111E17] border-b border-[#E6EBE5] dark:border-[#1F382B] flex-wrap items-center justify-between gap-2 ${
            mobileView === 'read' ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="flex overflow-x-auto no-scrollbar sm:inline-flex sm:flex-wrap items-center gap-1 p-0.5 rounded-lg bg-[#FFFFFF] dark:bg-[#17281F] border border-[#E6EBE5] dark:border-[#1F382B] max-w-full">
            {(
              [
                ['all', `Todos (${messages.length})`],
                ...(dilemmasEnabled || dilemmaCount > 0
                  ? [
                      [
                        'dilemma',
                        pendingDilemmaCount > 0
                          ? `Dilemas (${pendingDilemmaCount} pend.)`
                          : `Dilemas (${dilemmaCount})`,
                      ],
                    ]
                  : []),
                ['consumable_pack', `Consumibles (${consumableCount})`],
                ['retirement_notice', `Retiros (${retirementCount})`],
                ['youth_promotion', `Cantera (${youthCount})`],
              ] as [MailFilter, string][]
            ).map(([key, label]) => {
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setFilter(key);
                    setMobileView('list');
                  }}
                  className={`shrink-0 whitespace-nowrap px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#EEF7F0] dark:bg-[#183024] text-[#15803D] dark:text-[#EDF5F0] border border-[#15803D]/35 dark:border-[#56D382]/35'
                      : 'text-[#54665D] dark:text-[#8EA89A] hover:text-[#14201A] dark:hover:text-[#EDF5F0] border border-transparent'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto">
            {unreadIds.length > 0 && (
              <button
                type="button"
                onClick={() => onMarkRead(unreadIds)}
                className="px-2.5 sm:px-3 py-1.5 rounded-md bg-[#F7F9F6] dark:bg-[#17281F] hover:bg-[#EEF7F0] dark:hover:bg-[#183024] border border-[#CBD6CD] dark:border-[#254634] text-xs font-semibold text-[#14201A] dark:text-[#EDF5F0] cursor-pointer transition-colors"
              >
                Marcar todo leído
              </button>
            )}
            <span className="text-[11px] sm:text-xs text-[#54665D] dark:text-[#8EA89A] tabular-nums ml-auto sm:ml-0">
              Últimos {messages.length}/25 correos
            </span>
          </div>
        </div>

        {/* Body: Contextual Empty State OR 1-Column Mobile Navigation / Split Desktop Inbox + Reading Pane */}
        {filteredMessages.length === 0 ? (
          <div className="flex-1 min-h-[260px] sm:min-h-[340px] flex flex-col items-center justify-center p-6 sm:p-8 text-center bg-[#FFFFFF] dark:bg-[#111E17]">
            <EmptyMailboxSprite size={84} />
            <h3 className="font-display text-2xl sm:text-[26px] font-bold text-[#14201A] dark:text-[#EDF5F0] mt-3 leading-tight">
              {emptyCopy.title}
            </h3>
            <p className="text-sm text-[#54665D] dark:text-[#8EA89A] max-w-md leading-relaxed mt-1.5">
              {emptyCopy.description}
            </p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden bg-[#FFFFFF] dark:bg-[#111E17]">
            {/* Left Message List (full height on mobile when mobileView === 'list', split col on md+) */}
            <aside
              className={`md:col-span-5 md:border-r border-[#E6EBE5] dark:border-[#1F382B] overflow-y-auto overscroll-contain app-scrollbar divide-y divide-[#E6EBE5] dark:divide-[#1F382B] pb-[max(0.5rem,env(safe-area-inset-bottom))] md:pb-0 ${
                mobileView === 'read' ? 'hidden md:block' : 'block'
              }`}
            >
              {filteredMessages.map((msg) => {
                const isSelected = activeMessage?.id === msg.id;
                const isUnread = !readIds.has(msg.id);

                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(msg.id);
                      setMobileView('read');
                      if (isUnread) onMarkRead([msg.id]);
                    }}
                    className={`w-full text-left px-3.5 py-3 flex items-start gap-3 transition-colors cursor-pointer border-l-[4px] ${
                      isSelected
                        ? 'bg-[#EEF7F0] dark:bg-[#183024] border-l-[#15803D] dark:border-l-[#56D382]'
                        : 'bg-transparent hover:bg-[#F7F9F6] dark:hover:bg-[#17281F]/65 border-l-transparent'
                    }`}
                  >
                    {renderSenderAvatar(msg, 42)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-bold text-[#14201A] dark:text-[#EDF5F0] truncate">
                          {msg.senderName}
                        </span>
                        <span className="font-mono text-[11px] font-medium text-[#54665D] dark:text-[#8EA89A] shrink-0">
                          T{msg.season}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <span
                          className={`text-xs truncate ${
                            isUnread
                              ? 'font-semibold text-[#14201A] dark:text-[#EDF5F0]'
                              : 'text-[#54665D] dark:text-[#8EA89A]'
                          }`}
                        >
                          {isMsgSpoilerProtected(msg)
                            ? `Sobre de Consumibles · J${msg.round ?? ''} (Sin spoilers)`
                            : msg.subject}
                        </span>
                        {isUnread && (
                          <span
                            aria-label="Sin leer"
                            className="w-2.5 h-2.5 rounded-full bg-[#15803D] dark:bg-[#56D382] shrink-0"
                          />
                        )}
                      </div>

                      {renderListCategoryPills(msg)}
                    </div>
                  </button>
                );
              })}
            </aside>

            {/* Right Reading Pane (1-column reading view with Back button on mobile, split pane on md+) */}
            {activeMessage && (() => {
              const activeSpoilerProtected = isMsgSpoilerProtected(activeMessage);
              const paragraphs = activeSpoilerProtected
                ? formatLetterParagraphs(activeMessage).map(sanitizeSpoilerText)
                : formatLetterParagraphs(activeMessage);
              const signature = getSignatureParts(activeMessage);

              return (
                <section
                  className={`md:col-span-7 overflow-y-auto overscroll-contain app-scrollbar bg-[#FFFFFF] dark:bg-[#111E17] ${
                    mobileView === 'list' ? 'hidden md:block' : 'flex flex-col min-h-0'
                  }`}
                >
                  {/* Mobile Back to Inbox Bar */}
                  <div className="md:hidden sticky top-0 z-10 px-3.5 py-2 bg-[#F7F9F6] dark:bg-[#14231B] border-b border-[#E6EBE5] dark:border-[#1F382B] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setMobileView('list')}
                      data-testid="mailbox-mobile-back-btn"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg bg-[#FFFFFF] dark:bg-[#17281F] border border-[#CBD6CD] dark:border-[#254634] text-xs font-semibold text-[#14201A] dark:text-[#EDF5F0] cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Volver a correos ({filteredMessages.length})
                    </button>
                    <span className="text-[11px] font-mono text-[#54665D] dark:text-[#8EA89A]">
                      T{activeMessage.season} · J{activeMessage.round}
                    </span>
                  </div>

                  <div className="p-3.5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 space-y-3.5 sm:space-y-4">
                  {/* Sender Header + Postage Stamp */}
                  <div className="flex items-center justify-between gap-2.5 sm:gap-3">
                    <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                      <span className="sm:hidden shrink-0">{renderSenderAvatar(activeMessage, 44)}</span>
                      <span className="hidden sm:inline-flex shrink-0">{renderSenderAvatar(activeMessage, 54)}</span>
                      <div className="min-w-0">
                        <div className="font-bold text-sm sm:text-base text-[#14201A] dark:text-[#EDF5F0] truncate">
                          {activeMessage.senderName}
                        </div>
                        <div className="text-[11px] sm:text-xs text-[#54665D] dark:text-[#8EA89A] truncate mt-0.5">
                          {getSenderMetaLine(activeMessage)}
                        </div>
                      </div>
                    </div>
                    <span className="sm:hidden shrink-0">
                      <PostageStampSprite
                        season={activeMessage.season}
                        round={activeMessage.round}
                        size={52}
                      />
                    </span>
                    <span className="hidden sm:inline-flex shrink-0">
                      <PostageStampSprite
                        season={activeMessage.season}
                        round={activeMessage.round}
                        size={74}
                      />
                    </span>
                  </div>

                  {/* Stepped Pixel-Art Letter Card */}
                  <PixelLetterCard>
                    <div>{renderLetterHeaderBadge(activeMessage.category)}</div>

                    <h3 className="font-display text-[25px] sm:text-[28px] font-bold text-[#14201A] dark:text-[#EDF5F0] leading-tight mt-3">
                      {activeSpoilerProtected
                        ? `Sobre de Consumibles · Jornada ${activeMessage.round ?? ''}`
                        : activeMessage.subject}
                    </h3>

                    <div className="mt-3.5 space-y-3 text-sm leading-relaxed text-[#14201A]/90 dark:text-[#EDF5F0]/90">
                      {paragraphs.map((paragraph, idx) => (
                        <p key={idx} className="whitespace-pre-line">
                          {paragraph}
                        </p>
                      ))}
                    </div>

                    {/* Interactive Club Dilemma Decision Block ("Reigns style") */}
                    {activeMessage.category === 'dilemma' && activeMessage.dilemma && (() => {
                      const d = activeMessage.dilemma;
                      const catMeta = DILEMMA_CATEGORY_META[d.category];
                      const isResolved = Boolean(d.resolvedOptionId);
                      const chosenOpt = isResolved
                        ? d.options.find((o) => o.id === d.resolvedOptionId)
                        : null;
                      const isResolving = busyAction === 'resolve_dilemma';

                      return (
                        <div className="mt-4 space-y-3" data-testid={`dilemma-card-${d.dilemmaId}`}>
                          {catMeta && (
                            <div className="text-[11px] font-semibold text-[#54665D] dark:text-[#8EA89A]">
                              Área: <strong className="text-[#14201A] dark:text-[#EDF5F0]">{catMeta.label}</strong>
                            </div>
                          )}

                          {isResolved ? (
                            <div className="p-3.5 rounded-lg bg-[#EEF7F0] dark:bg-[#13291E] border border-[#15803D]/40 dark:border-[#56D382]/40 space-y-1.5">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-[#15803D] dark:text-[#56D382]">
                                <Check className="w-4 h-4 shrink-0" />
                                <span>
                                  Decisión tomada{chosenOpt ? `: ${chosenOpt.label}` : ''}
                                </span>
                              </div>
                              {d.resolvedSummary && (
                                <p className="text-xs text-[#14201A]/90 dark:text-[#EDF5F0]/90 leading-snug">
                                  {d.resolvedSummary}
                                </p>
                              )}
                              {d.autoResolved && (
                                <p className="text-[11px] text-[#54665D] dark:text-[#8EA89A]">
                                  Resuelto automáticamente al iniciarse la jornada sin respuesta.
                                </p>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {d.options.map((opt) => {
                                const cost = opt.cost ?? 0;
                                const cannotAfford =
                                  cost > 0 && (club.budget < 0 || club.budget < cost);
                                const disabled =
                                  Boolean(busyAction) || cannotAfford || !onResolveDilemma;

                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => onResolveDilemma?.(activeMessage.id, opt.id)}
                                    data-testid={`dilemma-opt-${opt.id}`}
                                    className={`w-full text-left p-3 rounded-lg border transition-all ${
                                      disabled
                                        ? 'bg-[#F7F9F6] dark:bg-[#17281F]/60 border-[#E6EBE5] dark:border-[#1F382B] opacity-60 cursor-not-allowed'
                                        : 'bg-[#FFFFFF] dark:bg-[#14241C] border-[#CBD6CD] dark:border-[#2B4F3B] hover:border-[#15803D] dark:hover:border-[#56D382] hover:bg-[#EEF7F0] dark:hover:bg-[#183024] cursor-pointer shadow-xs'
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-xs sm:text-sm font-bold text-[#14201A] dark:text-[#EDF5F0]">
                                        {isResolving ? 'Aplicando...' : opt.label}
                                      </span>
                                      {cost > 0 && (
                                        <span
                                          className={`font-mono text-[11px] font-bold px-2 py-0.5 rounded tabular-nums ${
                                            cannotAfford
                                              ? 'bg-[#FEE2E2] dark:bg-[#7F1D1D]/45 text-[#991B1B] dark:text-[#FCA5A5]'
                                              : 'bg-[#FEF3C7] dark:bg-[#2B2210] text-[#92400E] dark:text-[#F5C451]'
                                          }`}
                                        >
                                          -{formatExactMoney(cost)}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-[#54665D] dark:text-[#8EA89A] mt-1 leading-snug">
                                      {opt.summary}
                                      {cannotAfford ? ' (Saldo insuficiente)' : ''}
                                    </p>
                                  </button>
                                );
                              })}
                              <p className="text-[11px] text-[#54665D] dark:text-[#8EA89A]">
                                Si no eliges antes del siguiente partido, se aplicará automáticamente la opción neutra.
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Linked Pack Attachment (Pending CTA or Claimed Summary Pill) */}
                    {activeMessage.packId && (() => {
                      const linkedPending = (club.pendingPacks ?? []).find(
                        (pk) => pk.id === activeMessage.packId
                      );
                      const packType = linkedPending?.type ?? activeMessage.packType ?? 'elite';
                      const packDef = PACK_DEFINITIONS[packType];
                      const isOpening = busyAction === 'open_pack';

                      if (linkedPending && onOpenPack) {
                        return (
                          <div className="mt-4 p-3.5 rounded-lg bg-[#EEF7F0] dark:bg-[#13291E] border border-[#15803D]/35 dark:border-[#56D382]/35 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <ClosedPackVisual
                                packType={packType}
                                height={74}
                                floating={false}
                                sheen={false}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-bold uppercase tracking-wider text-[#15803D] dark:text-[#56D382]">
                                  {packDef.name} adjunto
                                </div>
                                <div className="text-xs text-[#54665D] dark:text-[#8EA89A] mt-0.5 leading-snug">
                                  {packDef.description}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={Boolean(busyAction)}
                              onClick={() => onOpenPack(linkedPending.id)}
                              className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-lg text-xs font-bold whitespace-nowrap transition-colors shrink-0 ${
                                busyAction
                                  ? 'bg-[#15803D]/55 text-white/80 cursor-not-allowed'
                                  : 'bg-[#15803D] hover:bg-[#166534] dark:bg-[#3E8E52] dark:hover:bg-[#4DA864] text-white cursor-pointer shadow-sm'
                              }`}
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              {isOpening ? 'Abriendo...' : `Abrir ${packDef.name}`}
                            </button>
                          </div>
                        );
                      }

                      if (activeMessage.claimedSummary) {
                        const cs = activeMessage.claimedSummary;
                        return (
                          <div className="mt-4">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DCFCE7] dark:bg-[#123022] border border-[#15803D]/35 dark:border-[#56D382]/40 text-[#15803D] dark:text-[#56D382] text-xs font-semibold">
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              Sobre abierto · {cs.playerName} ({cs.ovr} OVR · {cs.position})
                            </span>
                          </div>
                        );
                      }
                      return null;
                    })()}

                    {/* Linked Post-Match Consumable Pack Attachment (1-of-3 Choice, auto-cleaned on completion) */}
                    {activeMessage.consumablePackId && (() => {
                      const linkedConsumablePack = (club.pendingConsumablePacks ?? []).find(
                        (pk) => pk.id === activeMessage.consumablePackId
                      );
                      if (!linkedConsumablePack || !onOpenConsumablePack) return null;
                      const alreadyRevealed =
                        Array.isArray(linkedConsumablePack.revealedChoices) &&
                        linkedConsumablePack.revealedChoices.length === 3;
                      const isOpening = busyAction === 'open_consumable_pack';
                      const lockerCount = (club.consumables ?? []).length;

                      return (
                        <div className="mt-4 p-3.5 rounded-lg bg-[#EEF7F0] dark:bg-[#13291E] border border-[#15803D]/35 dark:border-[#56D382]/35 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <ClosedConsumablePackVisual
                              height={76}
                              floating={false}
                              sheen={false}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold uppercase tracking-wider text-[#15803D] dark:text-[#56D382]">
                                Sobre de Consumibles · Jornada {linkedConsumablePack.matchday}
                              </div>
                              <div className="text-xs text-[#54665D] dark:text-[#8EA89A] mt-0.5 leading-snug">
                                {activeSpoilerProtected
                                  ? 'Resultado oculto (Sin spoilers)'
                                  : RESULT_CONTEXT_LABELS[linkedConsumablePack.resultContext]}{' '}
                                ·{' '}
                                {alreadyRevealed
                                  ? 'Sobre abierto · elige 1 de tus 3 cartas guardadas'
                                  : 'Elige 1 de 3 consumibles tácticos para tu Taquilla'}{' '}
                                ({lockerCount}/{CONSUMABLE_LOCKER_LIMIT})
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={Boolean(busyAction)}
                            onClick={() => onOpenConsumablePack(linkedConsumablePack.id)}
                            data-testid={`open-consumable-pack-${linkedConsumablePack.id}`}
                            className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[42px] sm:min-h-0 rounded-lg text-xs font-bold whitespace-nowrap transition-colors shrink-0 ${
                              busyAction
                                ? 'bg-[#15803D]/55 text-white/80 cursor-not-allowed'
                                : 'bg-[#15803D] hover:bg-[#166534] dark:bg-[#3E8E52] dark:hover:bg-[#4DA864] text-white cursor-pointer shadow-sm'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            {isOpening
                              ? 'Abriendo...'
                              : alreadyRevealed
                                ? 'Elegir consumible (1 de 3)'
                                : 'Abrir Sobre'}
                          </button>
                        </div>
                      );
                    })()}

                    <footer className="mt-5 pt-3 border-t border-[#E6EBE5] dark:border-[#1F382B] text-xs flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#14201A] dark:text-[#EDF5F0]">
                        {signature.name}
                      </span>
                      <span className="text-[#54665D] dark:text-[#8EA89A]">·</span>
                      <span className="text-[#54665D] dark:text-[#8EA89A]">
                        {signature.role}
                      </span>
                    </footer>
                  </PixelLetterCard>
                  </div>
                </section>
              );
            })()}
          </div>
        )}
      </PixelModalFrame>
    </div>
  );
};
