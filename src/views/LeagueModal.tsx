import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Crown,
  Lock,
  LogOut,
  Monitor,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import type {
  Club,
  ClubCrestConfig,
  DivisionSize,
  DraftFormat,
  DraftTurnDurationHours,
  HumanStartDivision,
  LeagueEconomyModules,
  LeagueGameMode,
  LeagueState,
  LeagueStructure,
  MatchVisualMode,
  PostDraftMarketRotations,
  UserProfile,
} from '../types/game';
import {
  getClubDivision,
  getDivisionSize,
  getHumanStartDivision,
  isDivisionsLeague,
} from '../engine/calendarSlots';
import {
  DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS,
  DRAFT_FORMAT_OPTIONS,
  DRAFT_TURN_DURATION_OPTIONS,
  POST_DRAFT_MARKET_ROTATION_OPTIONS,
} from '../config/draftBalance';
import {
  getMatchDurationMinutesLabel,
  getMatchVisualMode,
} from '../engine/matchSimulator';
import {
  BASIC_ECONOMY_MODULES,
  DEFAULT_NEW_LEAGUE_ECONOMY_MODULES,
  ECONOMY_MODULE_DEFINITIONS,
} from '../config/economyBalance';
import {
  DEFAULT_CLUB_CREST_CONFIG,
  DEFAULT_INITIAL_BUDGET,
  formatExactMoney,
  INITIAL_BUDGET_PRESETS,
  normalizeClubShortName,
  resolveClubCrestConfig,
  resolveLeagueEconomyModules,
} from '../engine/calculations';
import { getOtherHumanClubs } from '../engine/leagueActions';
import { ClubCrest } from '../components/ClubCrest';
import { BrandLogo } from '../components/BrandLogo';
import { ClubCustomizer, type ClubIdentityDraft } from '../components/ClubCustomizer';
import { CustomSelect, type CustomSelectOption } from '../components/CustomSelect';

export type LeagueModalMode = 'manage' | 'create' | 'join' | 'edit-club';

interface LeagueModalProps {
  user: UserProfile;
  leagues: LeagueState[];
  activeLeague: LeagueState | null;
  initialMode?: LeagueModalMode;
  onSelectLeague: (leagueId: string) => void;
  onCreateLeague: (params: {
    leagueName: string;
    gameMode: LeagueGameMode;
    matchVisualMode: MatchVisualMode;
    leagueStructure: LeagueStructure;
    divisionSize: DivisionSize;
    humanStartDivision: HumanStartDivision;
    maxTeams: number;
    matchesPerDay: 1 | 2;
    matchHours: string[];
    marketSize: number;
    initialBudget: number;
    franchisePlayerEnabled: boolean;
    draftEnabled: boolean;
    draftFormat: DraftFormat;
    draftTurnDurationHours: DraftTurnDurationHours;
    postDraftMarketRotations: PostDraftMarketRotations;
    economyModules: LeagueEconomyModules;
    clubName: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
    crest: ClubCrestConfig;
  }) => void;
  onChangeGameMode?: (mode: LeagueGameMode) => void;
  onChangeMatchVisualMode?: (mode: MatchVisualMode) => void;
  onChangeLeagueStructure?: (patch: {
    leagueStructure?: LeagueStructure;
    divisionSize?: DivisionSize;
    humanStartDivision?: HumanStartDivision;
  }) => void;
  onChangeFranchisePlayerEnabled?: (enabled: boolean) => void;
  onChangeDraftSettings?: (patch: {
    draftEnabled?: boolean;
    draftFormat?: DraftFormat;
    draftTurnDurationHours?: DraftTurnDurationHours;
    postDraftMarketRotations?: PostDraftMarketRotations;
  }) => void;
  onChangeEconomyModules?: (patch: Partial<LeagueEconomyModules>) => void;
  onJoinByCode: (
    code: string,
    clubName: string,
    primaryColor: string,
    secondaryColor: string,
    options?: {
      shortName?: string;
      crest?: ClubCrestConfig;
    }
  ) => Promise<string>;
  onUpdateClubIdentity?: (updates: {
    clubName: string;
    shortName: string;
    primaryColor: string;
    secondaryColor: string;
    crest: ClubCrestConfig;
  }) => Promise<boolean> | void;
  onTransferAdmin?: (targetClubId: string) => Promise<boolean> | void;
  onLeaveLeague?: (transferAdminToClubId?: string) => Promise<boolean> | void;
  onDeleteLeague?: () => Promise<boolean> | void;
  onApproveMember: (clubId: string) => void;
  onRemoveMember: (clubId: string) => void;
  onStartSeason: () => void;
  onSimulateJoinRequestDemo?: () => void;
  onResetDemoLeague?: () => void;
  onStartDemoDraft?: () => void;
  onSimulateDemoSeason?: () => void;
  onClose: () => void;
}

const DEFAULT_CREATE_DRAFT: ClubIdentityDraft = {
  clubName: '',
  shortName: '',
  primaryColor: '#15803D',
  secondaryColor: '#F8FAFC',
  crest: {
    ...DEFAULT_CLUB_CREST_CONFIG,
    shape: 'classic',
    pattern: 'stripes',
    accentColor: 'gold',
    textBanner: 'ribbon',
  },
};

const DEFAULT_JOIN_DRAFT: ClubIdentityDraft = {
  clubName: '',
  shortName: '',
  primaryColor: '#1D4ED8',
  secondaryColor: '#F8FAFC',
  crest: {
    ...DEFAULT_CLUB_CREST_CONFIG,
    shape: 'spanish',
    pattern: 'sash_inv',
    accentColor: 'gold',
    textBanner: 'horizontal',
  },
};

function getLeagueStatusPill(status: LeagueState['status']): {
  label: string;
  tone: 'green' | 'amber' | 'neutral';
} {
  switch (status) {
    case 'active':
      return { label: 'Activa', tone: 'green' };
    case 'lobby':
      return { label: 'Pretemporada', tone: 'amber' };
    case 'offseason':
      return { label: 'Entre temporadas', tone: 'amber' };
  }
}

type ConfirmAction =
  | null
  | { type: 'transfer-admin'; targetClub: Club }
  | { type: 'leave-member' }
  | { type: 'leave-admin-transfer' }
  | { type: 'delete-league'; soleHuman: boolean };

export const LeagueModal: React.FC<LeagueModalProps> = ({
  user,
  leagues,
  activeLeague,
  initialMode,
  onSelectLeague,
  onCreateLeague,
  onChangeGameMode,
  onChangeMatchVisualMode,
  onChangeLeagueStructure,
  onChangeFranchisePlayerEnabled,
  onChangeDraftSettings,
  onChangeEconomyModules,
  onJoinByCode,
  onUpdateClubIdentity,
  onTransferAdmin,
  onLeaveLeague,
  onDeleteLeague,
  onApproveMember,
  onRemoveMember,
  onStartSeason,
  onSimulateJoinRequestDemo,
  onResetDemoLeague,
  onStartDemoDraft,
  onSimulateDemoSeason,
  onClose,
}) => {
  const myClubInLeague = useMemo(
    () => activeLeague?.clubs.find((c) => c.userId === user.uid && !c.isBot) ?? null,
    [activeLeague, user.uid]
  );

  const canEditClub = Boolean(
    activeLeague &&
    myClubInLeague &&
    (activeLeague.status === 'lobby' || activeLeague.status === 'offseason')
  );

  const resolveInitialMode = (): LeagueModalMode => {
    if (initialMode === 'edit-club' && canEditClub) return 'edit-club';
    if (initialMode && (initialMode !== 'manage' || activeLeague)) {
      return initialMode === 'edit-club' ? 'manage' : initialMode;
    }
    return activeLeague ? 'manage' : 'create';
  };

  const [mode, setMode] = useState<LeagueModalMode>(resolveInitialMode);
  const [copied, setCopied] = useState(false);

  // Create form state
  const [leagueName, setLeagueName] = useState('');
  const [leagueStructure, setLeagueStructure] = useState<LeagueStructure>('draft');
  const [divisionSize, setDivisionSize] = useState<DivisionSize>(10);
  const [humanStartDivision, setHumanStartDivision] = useState<HumanStartDivision>('first');
  const [gameMode, setGameMode] = useState<LeagueGameMode>('classic');
  const [matchVisualMode, setMatchVisualMode] = useState<MatchVisualMode>('25d');
  const [maxTeams, setMaxTeams] = useState(12);
  const [matchesPerDay, setMatchesPerDay] = useState<1 | 2>(1);
  const [matchHour1, setMatchHour1] = useState('20:00');
  const [matchHour2, setMatchHour2] = useState('13:00');
  const [marketSize, setMarketSize] = useState(20);
  const [initialBudget, setInitialBudget] = useState<number>(DEFAULT_INITIAL_BUDGET);
  const [franchisePlayerEnabled, setFranchisePlayerEnabled] = useState<boolean>(true);
  const [draftEnabled, setDraftEnabled] = useState<boolean>(
    DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.draftEnabled
  );
  const [draftFormat, setDraftFormat] = useState<DraftFormat>(
    DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.draftFormat
  );
  const [draftTurnDurationHours, setDraftTurnDurationHours] = useState<DraftTurnDurationHours>(
    DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.draftTurnDurationHours
  );
  const [postDraftMarketRotations, setPostDraftMarketRotations] =
    useState<PostDraftMarketRotations>(DEFAULT_NEW_LEAGUE_DRAFT_SETTINGS.postDraftMarketRotations);
  const [economyModules, setEconomyModules] = useState<LeagueEconomyModules>({
    ...DEFAULT_NEW_LEAGUE_ECONOMY_MODULES,
  });
  const [createClubDraft, setCreateClubDraft] = useState<ClubIdentityDraft>(DEFAULT_CREATE_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);

  // Join form state
  const [inviteCode, setInviteCode] = useState('');
  const [joinClubDraft, setJoinClubDraft] = useState<ClubIdentityDraft>(DEFAULT_JOIN_DRAFT);
  const [joinFeedback, setJoinFeedback] = useState<string | null>(null);
  const [joinSubmitting, setJoinSubmitting] = useState(false);

  // Edit own club state
  const [editClubDraft, setEditClubDraft] = useState<ClubIdentityDraft>(() => ({
    clubName: myClubInLeague?.clubName ?? '',
    shortName: myClubInLeague?.shortName ?? '',
    primaryColor: myClubInLeague?.primaryColor ?? '#15803D',
    secondaryColor: myClubInLeague?.secondaryColor ?? '#FDE047',
    crest: resolveClubCrestConfig(myClubInLeague),
  }));
  const [editError, setEditError] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  // Membership / Danger action dialogs
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [selectedSuccessorClubId, setSelectedSuccessorClubId] = useState<string>('');
  const [deleteConfirmText, setDeleteConfirmText] = useState<string>('');
  const [actionBusy, setActionBusy] = useState(false);

  // Lock background page scroll cleanly while modal is open (matching MatchSimulatorModal)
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

  // Close confirm dialog or modal on Escape
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (confirmAction) {
        if (!actionBusy) setConfirmAction(null);
        return;
      }
      if (mode === 'edit-club') {
        setMode('manage');
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [actionBusy, confirmAction, mode, onClose]);

  const isAdmin = activeLeague ? user.isDemo || activeLeague.adminId === user.uid : false;
  const pendingClubs = activeLeague
    ? activeLeague.clubs.filter((c) => c.status === 'pending')
    : [];
  const approvedClubs = activeLeague
    ? activeLeague.clubs.filter((c) => c.status === 'approved')
    : [];
  const otherHumanClubs = useMemo(
    () => (activeLeague ? getOtherHumanClubs(activeLeague, user.uid) : []),
    [activeLeague, user.uid]
  );

  const leagueOptions = useMemo<CustomSelectOption[]>(
    () =>
      leagues.map((lg) => ({
        value: lg.id,
        label: lg.name,
        sublabel: `T${lg.currentSeason}`,
        statusPill: getLeagueStatusPill(lg.status),
        badge: lg.adminId === user.uid || user.isDemo ? 'Admin' : undefined,
      })),
    [leagues, user.isDemo, user.uid]
  );

  const successorOptions = useMemo<CustomSelectOption[]>(
    () =>
      otherHumanClubs.map((c) => ({
        value: c.id,
        label: c.managerName,
        sublabel: c.clubName,
      })),
    [otherHumanClubs]
  );

  const openEditClubMode = () => {
    if (!myClubInLeague || !canEditClub) return;
    setEditClubDraft({
      clubName: myClubInLeague.clubName,
      shortName: myClubInLeague.shortName,
      primaryColor: myClubInLeague.primaryColor,
      secondaryColor: myClubInLeague.secondaryColor,
      crest: resolveClubCrestConfig(myClubInLeague),
    });
    setEditError(null);
    setMode('edit-club');
  };

  const handleCopyCode = () => {
    if (!activeLeague) return;
    void navigator.clipboard?.writeText(activeLeague.inviteCode).catch(() => { });
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (leagueName.trim().length < 3 || createClubDraft.clubName.trim().length < 2) {
      setFormError('Indica un nombre de liga (mín. 3 letras) y el nombre de tu club (mín. 2 letras).');
      return;
    }
    const matchHours =
      matchesPerDay === 2
        ? [matchHour2 || '13:00', matchHour1 || '20:00'].sort()
        : [matchHour1 || '20:00'];
    const shortName = normalizeClubShortName(
      createClubDraft.shortName || createClubDraft.clubName,
      'CLB'
    );
    onCreateLeague({
      leagueName: leagueName.trim(),
      gameMode,
      matchVisualMode,
      leagueStructure,
      divisionSize,
      humanStartDivision,
      maxTeams: leagueStructure === 'divisions' ? divisionSize * 2 : maxTeams,
      matchesPerDay: gameMode === 'arcade' ? 1 : matchesPerDay,
      matchHours: gameMode === 'arcade' ? ['20:00'] : matchHours,
      marketSize,
      initialBudget,
      franchisePlayerEnabled,
      draftEnabled: leagueStructure === 'divisions' ? false : draftEnabled,
      draftFormat,
      draftTurnDurationHours,
      postDraftMarketRotations,
      economyModules,
      clubName: createClubDraft.clubName.trim(),
      shortName,
      primaryColor: createClubDraft.primaryColor,
      secondaryColor: createClubDraft.secondaryColor,
      crest: createClubDraft.crest,
    });
    setMode('manage');
    setFormError(null);
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim() || joinClubDraft.clubName.trim().length < 2) {
      setJoinFeedback('Introduce el código de invitación y el nombre de tu club (mín. 2 letras).');
      return;
    }
    setJoinSubmitting(true);
    try {
      const shortName = normalizeClubShortName(
        joinClubDraft.shortName || joinClubDraft.clubName,
        'MFC'
      );
      const msg = await onJoinByCode(
        inviteCode.trim().toUpperCase(),
        joinClubDraft.clubName.trim(),
        joinClubDraft.primaryColor,
        joinClubDraft.secondaryColor,
        {
          shortName,
          crest: joinClubDraft.crest,
        }
      );
      setJoinFeedback(msg);
    } finally {
      setJoinSubmitting(false);
    }
  };

  const handleSaveClubIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateClubIdentity || !canEditClub) return;
    const cleanedName = editClubDraft.clubName.trim();
    if (cleanedName.length < 2) {
      setEditError('El nombre del club debe tener al menos 2 caracteres.');
      return;
    }
    setEditError(null);
    setEditSaving(true);
    try {
      const ok = await onUpdateClubIdentity({
        clubName: cleanedName,
        shortName: normalizeClubShortName(editClubDraft.shortName || cleanedName, 'CLB'),
        primaryColor: editClubDraft.primaryColor,
        secondaryColor: editClubDraft.secondaryColor,
        crest: editClubDraft.crest,
      });
      if (ok !== false) {
        setMode('manage');
      }
    } finally {
      setEditSaving(false);
    }
  };

  const handleConfirmExecute = async () => {
    if (!confirmAction || actionBusy) return;
    setActionBusy(true);
    try {
      if (confirmAction.type === 'transfer-admin' && onTransferAdmin) {
        await onTransferAdmin(confirmAction.targetClub.id);
        setConfirmAction(null);
      } else if (confirmAction.type === 'leave-member' && onLeaveLeague) {
        const ok = await onLeaveLeague();
        setConfirmAction(null);
        if (ok !== false) onClose();
      } else if (confirmAction.type === 'leave-admin-transfer' && onLeaveLeague) {
        if (!selectedSuccessorClubId) return;
        const ok = await onLeaveLeague(selectedSuccessorClubId);
        setConfirmAction(null);
        if (ok !== false) onClose();
      } else if (confirmAction.type === 'delete-league' && onDeleteLeague) {
        const ok = await onDeleteLeague();
        setConfirmAction(null);
        if (ok !== false) onClose();
      }
    } finally {
      setActionBusy(false);
    }
  };

  const openLeaveDialog = () => {
    if (!activeLeague) return;
    if (isAdmin) {
      if (otherHumanClubs.length > 0) {
        setSelectedSuccessorClubId(otherHumanClubs[0].id);
        setConfirmAction({ type: 'leave-admin-transfer' });
      } else {
        setDeleteConfirmText('');
        setConfirmAction({ type: 'delete-league', soleHuman: true });
      }
    } else {
      setConfirmAction({ type: 'leave-member' });
    }
  };

  const openDeleteDialog = () => {
    if (!activeLeague || !isAdmin) return;
    setDeleteConfirmText('');
    setConfirmAction({ type: 'delete-league', soleHuman: otherHumanClubs.length === 0 });
  };

  const deleteNameMatches =
    !activeLeague ||
    (confirmAction?.type === 'delete-league' && confirmAction.soleHuman) ||
    deleteConfirmText.trim().toLowerCase() === activeLeague.name.trim().toLowerCase();

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/70 dark:bg-black/80 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Gestión de Ligas Privadas"
    >
      <div className="relative w-full max-w-2xl max-h-[92dvh] sm:max-h-[90dvh] bg-[var(--bg-card)] border border-[var(--border-strong)] rounded-xl overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="shrink-0 px-3.5 sm:px-5 py-3 sm:py-4 border-b border-[var(--border-inner)] flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <BrandLogo variant="mark" size={30} />
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-tight">
                Ligas Privadas y Lobby
              </h2>
              <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] truncate">
                Crea tu liga entre amigos (Franquicias o 1ª/2ª División) y gestiona temporadas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar gestión de ligas"
            className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher: on mobile, Liga Actual on row 1 + Create/Join side-by-side on row 2 */}
        <div className="shrink-0 px-3.5 sm:px-5 pt-2.5 sm:pt-3.5 pb-2.5 sm:pb-3 border-b border-[var(--border-inner)] flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1.5 sm:gap-2">
          {activeLeague && (
            <button
              type="button"
              onClick={() => setMode('manage')}
              className={`w-full sm:w-auto px-3 sm:px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors truncate text-left sm:text-center ${mode === 'manage' || mode === 'edit-club'
                  ? 'bg-[#14201A] dark:bg-[#1E3529] text-white'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
            >
              Liga Actual ({activeLeague.name})
            </button>
          )}
          <div className="grid grid-cols-2 sm:flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setMode('create')}
              className={`inline-flex items-center justify-center gap-1 px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors whitespace-nowrap ${mode === 'create'
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Crear Nueva Liga</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('join')}
              className={`inline-flex items-center justify-center gap-1 px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors whitespace-nowrap ${mode === 'join'
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Unirse con Código</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 p-3.5 sm:p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 overflow-y-auto overscroll-contain app-scrollbar space-y-4 sm:space-y-5">
          {/* EDIT OWN CLUB IDENTITY (Preseason / Offseason ONLY) */}
          {mode === 'edit-club' && activeLeague && myClubInLeague && (
            <form onSubmit={handleSaveClubIdentity} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMode('manage')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Volver a Liga Actual
                </button>
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/30 text-[var(--accent-bright)]">
                  {activeLeague.status === 'lobby' ? 'Pretemporada' : 'Entre temporadas'}
                </span>
              </div>

              {editError && (
                <div className="p-3 bg-[#FEE2E2] dark:bg-[#7F1D1D]/40 text-[#991B1B] dark:text-[#FECACA] text-xs rounded-lg">
                  {editError}
                </div>
              )}

              <ClubCustomizer
                value={editClubDraft}
                onChange={setEditClubDraft}
                avatarSeed={`${user.uid}_${myClubInLeague.id}`}
                preserveInitialShortName
                title="Personalizar tu Club"
                subtitle="Los cambios se guardan en esta liga mientras siga en pretemporada o entre temporadas."
              />

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setMode('manage')}
                  disabled={editSaving}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer disabled:opacity-50"
                >
                  {editSaving ? 'Guardando...' : 'Guardar identidad del club'}
                </button>
              </div>
            </form>
          )}

          {/* MANAGE CURRENT LEAGUE */}
          {mode === 'manage' && activeLeague && (
            <>
              {leagues.length > 1 && (
                <div>
                  <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    Cambiar de liga activa
                  </span>
                  <CustomSelect
                    ariaLabel="Cambiar de liga activa"
                    options={leagueOptions}
                    value={activeLeague.id}
                    onChange={(nextId) => onSelectLeague(nextId)}
                  />
                </div>
              )}

              {/* Invite Code & League Config Box */}
              <div className="p-4 bg-[var(--bg-elevated)] border border-[var(--border-inner)] rounded-lg flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Código de invitación de la liga
                  </div>
                  <div className="font-mono text-xl font-bold text-[var(--text-primary)] tracking-wider">
                    {activeLeague.inviteCode}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                    {isDivisionsLeague(activeLeague) ? (
                      <span className="font-semibold text-[var(--accent-bright)]">
                        Divisiones 1ª y 2ª ({getDivisionSize(activeLeague)} eq./div.) ·{' '}
                      </span>
                    ) : null}
                    {activeLeague.gameMode === 'arcade' ? (
                      <>
                        <span className="font-semibold text-[var(--accent-bright)]">
                          ⚡ Modo Arcade
                        </span>{' '}
                        · Ready-Check · Partidos {getMatchDurationMinutesLabel(activeLeague)} (
                        {getMatchVisualMode(activeLeague) === '25d' ? '2.5D Pixel-Art' : 'Básica 2D'}) ·
                        Máx. {activeLeague.maxTeams} clubes · Mercado {activeLeague.marketSize} jug.
                      </>
                    ) : (
                      <>
                        Modo Clásico ·{' '}
                        {getMatchVisualMode(activeLeague) === '25d' ? '2.5D Pixel-Art' : 'Básica 2D'} ·
                        Máx. {activeLeague.maxTeams} clubes ·{' '}
                        {activeLeague.matchesPerDay} partido(s)/día (
                        {activeLeague.matchHours?.join(' y ') || '20:00'}) · Mercado{' '}
                        {activeLeague.marketSize} jug.
                      </>
                    )}
                  </div>
                  {isAdmin &&
                    onChangeLeagueStructure &&
                    activeLeague.currentSeason === 1 &&
                    (() => {
                      const canEditStructure = activeLeague.status === 'lobby';
                      const activeDivisions = isDivisionsLeague(activeLeague);
                      const activeDivSize = getDivisionSize(activeLeague);
                      const activeStartDiv = getHumanStartDivision(activeLeague);
                      const lockReason = 'Solo se puede cambiar la estructura en el Lobby antes de iniciar T1';
                      return (
                        <div className="mt-2.5 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                              Estructura:
                            </span>
                            <div
                              className={`inline-flex p-0.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] ${
                                !canEditStructure ? 'opacity-65' : ''
                              }`}
                              title={!canEditStructure ? lockReason : undefined}
                            >
                              <button
                                type="button"
                                disabled={!canEditStructure}
                                onClick={() => onChangeLeagueStructure({ leagueStructure: 'draft' })}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                  !canEditStructure ? 'cursor-not-allowed' : 'cursor-pointer'
                                } ${
                                  !activeDivisions
                                    ? 'bg-[#14201A] dark:bg-[#1E3529] text-white'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                Franquicias (Draft)
                              </button>
                              <button
                                type="button"
                                disabled={!canEditStructure}
                                onClick={() => onChangeLeagueStructure({ leagueStructure: 'divisions' })}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                  !canEditStructure ? 'cursor-not-allowed' : 'cursor-pointer'
                                } ${
                                  activeDivisions
                                    ? 'bg-[var(--accent-primary)] text-white'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                Divisiones (1ª y 2ª)
                              </button>
                            </div>
                            {!canEditStructure && (
                              <span className="text-[10px] text-[var(--text-muted)]">
                                Bloqueado tras iniciar T1
                              </span>
                            )}
                          </div>
                          {activeDivisions && (
                            <div className="flex flex-wrap items-center gap-2 pl-1">
                              <button
                                type="button"
                                disabled={!canEditStructure}
                                onClick={() =>
                                  onChangeLeagueStructure({
                                    divisionSize: activeDivSize === 10 ? 12 : 10,
                                  })
                                }
                                className={`px-2 py-1 rounded-md border text-[11px] font-semibold bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-primary)] ${
                                  !canEditStructure ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                                }`}
                              >
                                {activeDivSize} eq./div. ({activeDivSize * 2} totales · {activeDivSize === 12 ? 3 : 2} suben/bajan)
                              </button>
                              <button
                                type="button"
                                disabled={!canEditStructure}
                                onClick={() =>
                                  onChangeLeagueStructure({
                                    humanStartDivision: activeStartDiv === 'first' ? 'second' : 'first',
                                  })
                                }
                                className={`px-2 py-1 rounded-md border text-[11px] font-semibold bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-primary)] ${
                                  !canEditStructure ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                                }`}
                              >
                                Arranque T1: {activeStartDiv === 'second' ? 'Desde Abajo (2ª Div.)' : 'Estándar (1ª Div.)'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  {isAdmin &&
                    onChangeGameMode &&
                    (() => {
                      const isSeasonActive = activeLeague.status === 'active';
                      const lockReason =
                        'Solo se puede cambiar de modo antes de iniciar la temporada o entre temporadas';
                      return (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                            Modo de liga:
                          </span>
                          <div
                            className={`inline-flex p-0.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] ${isSeasonActive ? 'opacity-65' : ''
                              }`}
                            title={isSeasonActive ? lockReason : undefined}
                          >
                            <button
                              type="button"
                              disabled={isSeasonActive}
                              onClick={() => onChangeGameMode('classic')}
                              title={isSeasonActive ? lockReason : undefined}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${isSeasonActive ? 'cursor-not-allowed' : 'cursor-pointer'
                                } ${(activeLeague.gameMode ?? 'classic') === 'classic'
                                  ? 'bg-[#14201A] dark:bg-[#1E3529] text-white'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                            >
                              <Clock className="w-3 h-3" />
                              Clásico
                            </button>
                            <button
                              type="button"
                              disabled={isSeasonActive}
                              onClick={() => onChangeGameMode('arcade')}
                              title={isSeasonActive ? lockReason : undefined}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${isSeasonActive ? 'cursor-not-allowed' : 'cursor-pointer'
                                } ${activeLeague.gameMode === 'arcade'
                                  ? 'bg-[var(--accent-primary)] text-white'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                                }`}
                            >
                              <Zap className="w-3 h-3" />
                              Arcade
                            </button>
                          </div>
                          {isSeasonActive && (
                            <span className="text-[10px] text-[var(--text-muted)]">
                              Editable en pretemporada
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  {isAdmin &&
                    onChangeMatchVisualMode &&
                    (() => {
                      const isSeasonActive = activeLeague.status === 'active';
                      const currentVisual = getMatchVisualMode(activeLeague);
                      const lockReason =
                        'Solo se puede cambiar la simulación en pretemporada o entre temporadas';
                      return (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                            Simulación de partidos:
                          </span>
                          <div
                            className={`inline-flex p-0.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] ${
                              isSeasonActive ? 'opacity-65' : ''
                            }`}
                            title={isSeasonActive ? lockReason : undefined}
                          >
                            <button
                              type="button"
                              disabled={isSeasonActive}
                              onClick={() => onChangeMatchVisualMode('2d')}
                              title={isSeasonActive ? lockReason : 'Vista cenital clásica con fichas (6 min Clásico / 1 min Arcade)'}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                isSeasonActive ? 'cursor-not-allowed' : 'cursor-pointer'
                              } ${
                                currentVisual === '2d'
                                  ? 'bg-[#14201A] dark:bg-[#1E3529] text-white'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <Monitor className="w-3 h-3" />
                              Básica 2D
                            </button>
                            <button
                              type="button"
                              disabled={isSeasonActive}
                              onClick={() => onChangeMatchVisualMode('25d')}
                              title={isSeasonActive ? lockReason : 'Estadio nocturno 2.5D Pixel-Art (6 min Clásico / 2 min Arcade)'}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                isSeasonActive ? 'cursor-not-allowed' : 'cursor-pointer'
                              } ${
                                currentVisual === '25d'
                                  ? 'bg-[var(--accent-primary)] text-white'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <Sparkles className="w-3 h-3" />
                              2.5D Pixel-Art
                            </button>
                          </div>
                          {isSeasonActive && (
                            <span className="text-[10px] text-[var(--text-muted)]">
                              Editable en pretemporada / entre temporadas
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  {isAdmin && onChangeFranchisePlayerEnabled && activeLeague.currentSeason === 1 && (() => {
                    const canToggleFranchise = activeLeague.status === 'lobby';
                    const enabled = Boolean(activeLeague.franchisePlayerEnabled);
                    return (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                          Jugador Insignia:
                        </span>
                        <button
                          type="button"
                          disabled={!canToggleFranchise}
                          onClick={() => onChangeFranchisePlayerEnabled(!enabled)}
                          title={
                            canToggleFranchise
                              ? 'Al arrancar la T1, cada club recibe 1 Sobre Insignia con una joven estrella intransferible.'
                              : 'Solo editable en pretemporada antes de iniciar la Temporada 1.'
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                            !canToggleFranchise ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                          } ${
                            enabled
                              ? 'bg-[#FEF3C7] dark:bg-[#2B2210] border-[#D97706] dark:border-[#7A5B1A] text-[#92400E] dark:text-[#F5C451]'
                              : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <span>★</span>
                          <span>{enabled ? 'Activo (T1)' : 'Desactivado'}</span>
                        </button>
                        {!canToggleFranchise && (
                          <span className="text-[10px] text-[var(--text-muted)]">
                            Solo editable antes de iniciar T1
                          </span>
                        )}
                      </div>
                    );
                  })()}
                  {isAdmin && onChangeDraftSettings && !isDivisionsLeague(activeLeague) && (() => {
                    const canEditDraft =
                      activeLeague.status !== 'active' &&
                      !activeLeague.draftState &&
                      !activeLeague.preseasonMarketState;
                    const enabled = Boolean(activeLeague.draftEnabled);
                    const curFmt: DraftFormat =
                      activeLeague.draftFormat === 'snake_rounds' ? 'snake_rounds' : 'single_turn';
                    const curHrs: DraftTurnDurationHours =
                      activeLeague.draftTurnDurationHours === 12 ||
                      activeLeague.draftTurnDurationHours === 24
                        ? activeLeague.draftTurnDurationHours
                        : 1;
                    const curRot: PostDraftMarketRotations =
                      activeLeague.postDraftMarketRotations === 2 ||
                      activeLeague.postDraftMarketRotations === 3
                        ? activeLeague.postDraftMarketRotations
                        : 0;
                    return (
                      <div className="mt-2.5 pt-2 border-t border-[var(--border-inner)] space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                            Draft Fin de Temporada:
                          </span>
                          <button
                            type="button"
                            disabled={!canEditDraft}
                            onClick={() => onChangeDraftSettings({ draftEnabled: !enabled })}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                              !canEditDraft ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                            } ${
                              enabled
                                ? 'bg-[#DCFCE7] dark:bg-[#1A3526] border-[#15803D]/60 dark:border-[#56D382]/60 text-[#15803D] dark:text-[#56D382]'
                                : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                            }`}
                          >
                            <span>{enabled ? 'Activo' : 'Desactivado'}</span>
                          </button>
                          {enabled && (
                            <>
                              <button
                                type="button"
                                disabled={!canEditDraft}
                                onClick={() =>
                                  onChangeDraftSettings({
                                    draftFormat:
                                      curFmt === 'single_turn' ? 'snake_rounds' : 'single_turn',
                                  })
                                }
                                className={`px-2 py-1 rounded-md border text-[11px] font-semibold bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-primary)] ${
                                  !canEditDraft ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                                }`}
                              >
                                {curFmt === 'single_turn' ? 'Turno único' : 'Rondas serpiente'}
                              </button>
                              <button
                                type="button"
                                disabled={!canEditDraft}
                                onClick={() =>
                                  onChangeDraftSettings({
                                    draftTurnDurationHours:
                                      curHrs === 1 ? 12 : curHrs === 12 ? 24 : 1,
                                  })
                                }
                                className={`px-2 py-1 rounded-md border text-[11px] font-mono font-semibold bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-primary)] ${
                                  !canEditDraft ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                                }`}
                              >
                                {curHrs}h/turno
                              </button>
                              <button
                                type="button"
                                disabled={!canEditDraft}
                                onClick={() =>
                                  onChangeDraftSettings({
                                    postDraftMarketRotations:
                                      curRot === 0 ? 2 : curRot === 2 ? 3 : 0,
                                  })
                                }
                                className={`px-2 py-1 rounded-md border text-[11px] font-semibold bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-primary)] ${
                                  !canEditDraft ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                                }`}
                              >
                                Post-Draft: {curRot} rot.
                              </button>
                            </>
                          )}
                          {!canEditDraft && (
                            <span className="text-[10px] text-[var(--text-muted)]">
                              Bloqueado en temporada o Draft activo
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] rounded-lg cursor-pointer"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copied ? 'Copiado' : 'Copiar Código'}
                  </button>
                  {onResetDemoLeague && (
                    <button
                      type="button"
                      onClick={() => {
                        onResetDemoLeague();
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[#CA8A04] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg cursor-pointer"
                      title="Genera una nueva Liga Demo con plantilla aleatoria"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reiniciar Demo
                    </button>
                  )}
                  {onSimulateDemoSeason && activeLeague.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => {
                        onSimulateDemoSeason();
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706]/60 text-xs font-bold text-[#92400E] dark:text-[#FACC15] rounded-lg cursor-pointer"
                      title="Simula todas las jornadas restantes de la temporada y abre el Draft de fin de temporada"
                    >
                      <span>Simular Temporada (Demo)</span>
                    </button>
                  )}
                  {onStartDemoDraft && !activeLeague.draftState && (
                    <button
                      type="button"
                      onClick={() => {
                        onStartDemoDraft();
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#FEF3C7] dark:bg-[#2B2210] border border-[#D97706]/60 text-xs font-bold text-[#92400E] dark:text-[#FACC15] rounded-lg cursor-pointer"
                      title="Abre la Sala del Draft en la Liga Demo para probar el flujo completo"
                    >
                      <span>Probar Draft (Demo)</span>
                    </button>
                  )}
                  {isAdmin && activeLeague.status !== 'active' && (() => {
                    const blockedByOffseasonPhase = Boolean(
                      activeLeague.draftState || activeLeague.preseasonMarketState
                    );
                    return (
                      <button
                        type="button"
                        disabled={blockedByOffseasonPhase}
                        title={
                          activeLeague.draftState
                            ? 'Completa primero la Sala del Draft para arrancar la nueva temporada.'
                            : activeLeague.preseasonMarketState
                              ? 'Cierra las rotaciones del Mercado Post-Draft antes de arrancar la J1.'
                              : undefined
                        }
                        onClick={() => {
                          if (blockedByOffseasonPhase) return;
                          onStartSeason();
                          onClose();
                        }}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 text-white text-xs font-semibold rounded-lg ${
                          blockedByOffseasonPhase
                            ? 'bg-[var(--accent-primary)]/50 cursor-not-allowed'
                            : 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] cursor-pointer'
                        }`}
                      >
                        <Play className="w-3.5 h-3.5" />
                        Iniciar Temporada {activeLeague.currentSeason}
                      </button>
                    );
                  })()}
                </div>
              </div>

              {/* Economy & Management Modules Panel (editable in Lobby T1 for Admin, read-only afterwards) */}
              {(() => {
                const resolvedModules = resolveLeagueEconomyModules(activeLeague);
                const activeCount = ECONOMY_MODULE_DEFINITIONS.filter(
                  (m) => resolvedModules[m.key]
                ).length;
                const canEditModules = Boolean(
                  isAdmin &&
                    onChangeEconomyModules &&
                    activeLeague.status === 'lobby' &&
                    activeLeague.currentSeason === 1
                );

                return (
                  <div className="p-3.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-inner)] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[var(--text-primary)]">
                          Módulos de Economía y Gestión
                        </span>
                        <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--accent-bright)]">
                          {activeCount}/6 activos
                        </span>
                      </div>
                      {canEditModules ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onChangeEconomyModules?.({ ...DEFAULT_NEW_LEAGUE_ECONOMY_MODULES })
                            }
                            className="px-2 py-1 rounded-md text-[10px] font-semibold bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40 text-[var(--accent-bright)] hover:brightness-105 cursor-pointer"
                          >
                            Activar todos
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onChangeEconomyModules?.({ ...BASIC_ECONOMY_MODULES })
                            }
                            className="px-2 py-1 rounded-md text-[10px] font-semibold bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            Configuración básica
                          </button>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                          <Lock className="w-3 h-3" />
                          {activeLeague.status === 'lobby' && activeLeague.currentSeason === 1
                            ? 'Solo el Admin puede editarlo'
                            : 'Bloqueado tras iniciar T1'}
                        </span>
                      )}
                    </div>

                    {canEditModules ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {ECONOMY_MODULE_DEFINITIONS.map((mod) => {
                          const enabled = resolvedModules[mod.key];
                          return (
                            <div
                              key={mod.key}
                              className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-inner)] flex items-start justify-between gap-2.5"
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold text-[var(--text-primary)] leading-tight">
                                  {mod.label}
                                </div>
                                <p className="text-[10px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                                  {mod.description}
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={enabled}
                                aria-label={mod.label}
                                onClick={() =>
                                  onChangeEconomyModules?.({ [mod.key]: !enabled })
                                }
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer mt-0.5 ${
                                  enabled
                                    ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
                                    : 'bg-[var(--bg-elevated)] border-[var(--border-strong)]'
                                }`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                    enabled ? 'translate-x-4' : 'translate-x-0.5'
                                  }`}
                                />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {ECONOMY_MODULE_DEFINITIONS.map((mod) => {
                          const enabled = resolvedModules[mod.key];
                          return (
                            <span
                              key={mod.key}
                              title={mod.description}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                                enabled
                                  ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]/40 text-[var(--accent-bright)]'
                                  : 'bg-[var(--bg-card)] border-[var(--border-inner)] text-[var(--text-muted)] line-through opacity-75'
                              }`}
                            >
                              <span>{enabled ? '✓' : '—'}</span>
                              <span>{mod.shortLabel}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Pending Requests (Admin Panel) */}
              {isAdmin && activeLeague.status !== 'active' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                      Solicitudes Pendientes ({pendingClubs.length})
                    </h3>
                    {onSimulateJoinRequestDemo && (
                      <button
                        type="button"
                        onClick={onSimulateJoinRequestDemo}
                        className="text-xs font-semibold text-[var(--accent-bright)] hover:underline cursor-pointer"
                      >
                        + Simular solicitud de amigo
                      </button>
                    )}
                  </div>
                  {pendingClubs.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No hay solicitudes pendientes. Comparte el código para que entren amigos antes
                      de iniciar.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {pendingClubs.map((c) => (
                        <div
                          key={c.id}
                          className="p-3 tier-card-gold border rounded-lg flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ClubCrest
                              primaryColor={c.primaryColor}
                              secondaryColor={c.secondaryColor}
                              shortName={c.shortName}
                              crest={c.crest}
                              crestShape={c.crestShape}
                              crestPattern={c.crestPattern}
                              size={30}
                            />
                            <div className="text-xs min-w-0">
                              <div className="font-semibold text-[var(--text-primary)] truncate">
                                {c.clubName}
                              </div>
                              <div className="text-[var(--text-secondary)] truncate">
                                Mánager: {c.managerName}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onApproveMember(c.id)}
                              className="px-3 py-1.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              Aceptar
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveMember(c.id)}
                              className="px-3 py-1.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              Rechazar
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Approved Members List */}
              <div>
                <h3 className="font-display text-xl font-bold text-[var(--text-primary)] mb-2">
                  Clubes Participantes ({approvedClubs.length}/{activeLeague.maxTeams})
                </h3>
                <div className="divide-y divide-[var(--border-inner)] border border-[var(--border-inner)] rounded-lg overflow-hidden">
                  {(isDivisionsLeague(activeLeague)
                    ? [...approvedClubs].sort(
                        (a, b) => getClubDivision(a) - getClubDivision(b) || Number(a.isBot) - Number(b.isBot)
                      )
                    : approvedClubs
                  ).map((c) => {
                    const isMine = !c.isBot && c.userId === user.uid;
                    const isLeagueAdminClub = c.userId === activeLeague.adminId;
                    const clubDiv = getClubDivision(c);
                    const canPromoteToAdmin =
                      isAdmin &&
                      !c.isBot &&
                      !c.isSimulatedFriend &&
                      Boolean(c.userId) &&
                      c.userId !== activeLeague.adminId &&
                      Boolean(onTransferAdmin);

                    return (
                      <div
                        key={c.id}
                        className={`px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs ${isMine ? 'bg-[var(--bg-highlight)]/60' : ''
                          }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ClubCrest
                            primaryColor={c.primaryColor}
                            secondaryColor={c.secondaryColor}
                            shortName={c.shortName}
                            crest={c.crest}
                            crestShape={c.crestShape}
                            crestPattern={c.crestPattern}
                            size={26}
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--text-primary)] truncate flex items-center gap-1.5">
                              <span>{c.clubName}</span>
                              {isDivisionsLeague(activeLeague) && (
                                <span
                                  className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                                    clubDiv === 1
                                      ? 'bg-[#FEF3C7]/75 dark:bg-[#2B2210] border-[#D97706]/45 text-[#92400E] dark:text-[#FDE047]'
                                      : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {clubDiv}ª Div.
                                </span>
                              )}
                              {isMine && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--accent-bright)]">
                                  Tú
                                </span>
                              )}
                            </div>
                            <div className="text-[var(--text-secondary)]">
                              {c.isBot ? 'Bot IA' : c.managerName}
                              {isLeagueAdminClub ? ' · Admin' : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {/* Own Club Customize button (enabled in lobby/offseason, locked in active) */}
                          {isMine && onUpdateClubIdentity && (
                            <button
                              type="button"
                              disabled={!canEditClub}
                              onClick={openEditClubMode}
                              title={
                                canEditClub
                                  ? 'Editar nombre, siglas, escudo y colores del club'
                                  : 'Solo editable en pretemporada o entre temporadas'
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${canEditClub
                                  ? 'bg-[var(--bg-card)] border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:bg-[var(--bg-hover)] cursor-pointer'
                                  : 'bg-[var(--bg-elevated)] border-[var(--border-inner)] text-[var(--text-muted)] opacity-65 cursor-not-allowed'
                                }`}
                            >
                              {canEditClub ? (
                                <Pencil className="w-3 h-3 text-[var(--accent-bright)]" />
                              ) : (
                                <Lock className="w-3 h-3" />
                              )}
                              <span>Personalizar club</span>
                            </button>
                          )}

                          {/* Admin Transfer button (only for other real human managers) */}
                          {canPromoteToAdmin && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({ type: 'transfer-admin', targetClub: c })
                              }
                              title={`Transferir rol de Admin a ${c.managerName}`}
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] hover:border-[#CA8A04]/60 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                            >
                              <Crown className="w-3 h-3 text-[#CA8A04] dark:text-[#FDE047]" />
                              Hacer Admin
                            </button>
                          )}

                          {/* Remove member in lobby/offseason */}
                          {isAdmin &&
                            activeLeague.status !== 'active' &&
                            c.userId !== activeLeague.adminId && (
                              <button
                                type="button"
                                onClick={() => onRemoveMember(c.id)}
                                aria-label={`Expulsar a ${c.clubName}`}
                                title={`Expulsar a ${c.clubName}`}
                                className="p-1.5 text-[var(--danger-text)] hover:bg-[#FEE2E2] dark:hover:bg-[#EF4444]/15 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {myClubInLeague && activeLeague.status === 'active' && (
                  <p className="mt-1.5 text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                    <Lock className="w-3 h-3 shrink-0" />
                    La personalización del club se desbloquea al terminar la temporada (entre
                    temporadas).
                  </p>
                )}
              </div>

              {/* Permanence & Danger Zone */}
              {(onLeaveLeague || onDeleteLeague) && (
                <div className="pt-3 border-t border-[var(--border-inner)]">
                  <div className="rounded-xl border border-[#EF4444]/25 bg-[#FEF2F2]/60 dark:bg-[#7F1D1D]/15 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[var(--danger-text)] flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        Permanencia y cierre de liga
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                        {isAdmin
                          ? otherHumanClubs.length > 0
                            ? 'Puedes salir transfiriendo antes la administración a otro mánager humano, o eliminar la liga definitivamente.'
                            : 'Eres el único mánager humano. Si sales, la liga se eliminará de forma permanente.'
                          : activeLeague.status === 'lobby'
                            ? 'Si sales ahora en pretemporada, tu club se retirará del lobby.'
                            : 'Si sales durante la temporada, tu club pasará a ser un Bot IA para no romper el calendario.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {onLeaveLeague && (!isAdmin || otherHumanClubs.length > 0) && (
                        <button
                          type="button"
                          onClick={openLeaveDialog}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EF4444]/40 bg-[var(--bg-card)] hover:bg-[#FEE2E2] dark:hover:bg-[#7F1D1D]/35 text-xs font-semibold text-[var(--danger-text)] transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Salir de la liga
                        </button>
                      )}
                      {isAdmin && onDeleteLeague && (
                        <button
                          type="button"
                          onClick={openDeleteDialog}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {otherHumanClubs.length === 0 ? 'Salir y eliminar liga' : 'Eliminar liga'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* CREATE NEW LEAGUE */}
          {mode === 'create' && (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              {formError && (
                <div className="p-3 bg-[#FEE2E2] dark:bg-[#7F1D1D]/40 text-[#991B1B] dark:text-[#FECACA] text-xs rounded-lg">
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="new-league-name"
                  className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
                >
                  Nombre de la Liga
                </label>
                <input
                  id="new-league-name"
                  type="text"
                  required
                  value={leagueName}
                  onChange={(e) => setLeagueName(e.target.value)}
                  placeholder="Ej. Liga de los Viernes"
                  className="w-full px-3 py-2 text-base sm:text-sm bg-[var(--bg-elevated)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
                />
              </div>

              {/* Exclusive League Structure Selector: Franchise (Draft) vs Divisions (1ª & 2ª) */}
              <div className="space-y-2.5">
                <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Estructura de la Liga
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="create-structure-draft"
                    onClick={() => setLeagueStructure('draft')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      leagueStructure === 'draft'
                        ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/50'
                    }`}
                  >
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      Modo Franquicias (Draft)
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                      División única (10–20 equipos), sin ascensos/descensos, con Sala del Draft y Rookies entre temporadas.
                    </p>
                  </button>
                  <button
                    type="button"
                    data-testid="create-structure-divisions"
                    onClick={() => setLeagueStructure('divisions')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      leagueStructure === 'divisions'
                        ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/50'
                    }`}
                  >
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      Modo Divisiones (Ascensos y Descensos)
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                      1ª y 2ª División simétricas (10 o 12 eq./div.), ascensos/descensos directos y sin Draft.
                    </p>
                  </button>
                </div>

                {leagueStructure === 'divisions' && (
                  <div className="p-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] space-y-2.5">
                    <div>
                      <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                        Equipos por división
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {([
                          { size: 10 as DivisionSize, label: '10 equipos (20 totales · 2 suben/bajan)', rounds: 18 },
                          { size: 12 as DivisionSize, label: '12 equipos (24 totales · 3 suben/bajan)', rounds: 22 },
                        ]).map((opt) => (
                          <button
                            key={opt.size}
                            type="button"
                            data-testid={`create-division-size-${opt.size}`}
                            onClick={() => setDivisionSize(opt.size)}
                            className={`p-2 rounded-lg border text-left text-xs font-semibold transition-colors cursor-pointer ${
                              divisionSize === opt.size
                                ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                                : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                            }`}
                          >
                            <div>{opt.label}</div>
                            <div className="text-[10.5px] font-normal text-[var(--text-muted)] mt-0.5">
                              {opt.rounds} jornadas por temporada
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                        Arranque de mánagers (T1)
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-testid="create-start-division-first"
                          onClick={() => setHumanStartDivision('first')}
                          className={`p-2 rounded-lg border text-left text-xs font-semibold transition-colors cursor-pointer ${
                            humanStartDivision === 'first'
                              ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                              : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <div>Estándar (1ª División)</div>
                          <div className="text-[10.5px] font-normal text-[var(--text-muted)] mt-0.5">
                            Los mánagers del Lobby arrancan en 1ª (excedente a 2ª).
                          </div>
                        </button>
                        <button
                          type="button"
                          data-testid="create-start-division-second"
                          onClick={() => setHumanStartDivision('second')}
                          className={`p-2 rounded-lg border text-left text-xs font-semibold transition-colors cursor-pointer ${
                            humanStartDivision === 'second'
                              ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                              : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          <div>Desde Abajo (2ª División)</div>
                          <div className="text-[10.5px] font-normal text-[var(--text-muted)] mt-0.5">
                            Todos los mánagers arrancan en 2ª luchando por ascender.
                          </div>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Game Mode Selector: Classic vs Arcade */}
              <div>
                <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Modo de juego
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setGameMode('classic')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${gameMode === 'classic'
                        ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/50'
                      }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <Clock className="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                      Modo Clásico (Diario)
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                      Horario fijo diario, partidos de 6 min reales y 5 minijuegos de entrenamiento.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGameMode('arcade')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${gameMode === 'arcade'
                        ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/50'
                      }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <Zap className="w-3.5 h-3.5 text-[#CA8A04] dark:text-[#FDE047]" />
                      Modo Arcade (Entre Amigos)
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                      1 solo Listo por jornada para jugar y rotar mercado (
                      {getMatchDurationMinutesLabel({ gameMode: 'arcade', matchVisualMode })}). Sin
                      minijuegos: los stats suben o bajan según rendimiento.
                    </p>
                  </button>
                </div>
              </div>

              {/* Match Visual Simulation Mode Selector (2D Classic vs 2.5D Pixel-Art) */}
              <div>
                <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Simulación de partidos
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMatchVisualMode('2d')}
                    data-testid="create-visual-mode-2d"
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      matchVisualMode === '2d'
                        ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <Monitor className="w-3.5 h-3.5 text-[var(--accent-bright)]" />
                      Básica 2D (Fichas)
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                      Campo cenital clásico con fichas. Partidos de 6 min (Clásico) o 1 min (Arcade).
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatchVisualMode('25d')}
                    data-testid="create-visual-mode-25d"
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      matchVisualMode === '25d'
                        ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <Sparkles className="w-3.5 h-3.5 text-[#CA8A04] dark:text-[#FDE047]" />
                      2.5D Pixel-Art
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                      Estadio nocturno 2.5D con 22 mini-futbolistas y ocasiones extra. Partidos de 6 min (Clásico) o 2 min (Arcade).
                    </p>
                  </button>
                </div>
              </div>

              <div
                className={`grid grid-cols-1 ${
                  leagueStructure === 'divisions'
                    ? gameMode === 'classic'
                      ? 'sm:grid-cols-2'
                      : 'sm:grid-cols-1'
                    : gameMode === 'classic'
                      ? 'sm:grid-cols-3'
                      : 'sm:grid-cols-2'
                } gap-4`}
              >
                {leagueStructure !== 'divisions' && (
                  <div>
                    <label
                      htmlFor="max-teams"
                      className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
                    >
                      Equipos ({maxTeams}) · Mín 10 / Máx 20
                    </label>
                    <input
                      id="max-teams"
                      type="range"
                      min={10}
                      max={20}
                      step={2}
                      value={maxTeams}
                      onChange={(e) => setMaxTeams(Number(e.target.value))}
                      className="w-full accent-[#3E8E52]"
                    />
                  </div>
                )}
                <div>
                  <label
                    htmlFor="market-size"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
                  >
                    Mercado por jornada ({marketSize} jug.)
                  </label>
                  <input
                    id="market-size"
                    type="range"
                    min={10}
                    max={50}
                    step={2}
                    value={marketSize}
                    onChange={(e) => setMarketSize(Number(e.target.value))}
                    className="w-full accent-[#3E8E52]"
                  />
                </div>
                {gameMode === 'classic' && (
                  <div>
                    <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                      Partidos al día
                    </span>
                    <div className="flex gap-2">
                      {([1, 2] as const).map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setMatchesPerDay(n)}
                          className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${matchesPerDay === n
                              ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--accent-bright)]'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                            }`}
                        >
                          {n} / día
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Initial Budget Presets */}
              <div>
                <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Presupuesto inicial por club ({formatExactMoney(initialBudget)})
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {INITIAL_BUDGET_PRESETS.map((preset) => {
                    const active = initialBudget === preset.amount;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setInitialBudget(preset.amount)}
                        className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${active
                            ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                            : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                      >
                        <div className="text-xs font-bold text-[var(--text-primary)]">
                          {preset.label}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[var(--accent-bright)] mt-0.5">
                          {formatExactMoney(preset.amount)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Franchise Star ("Jugador Insignia") League Toggle */}
              <div className="p-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                    <span className="text-[#CA8A04] dark:text-[#FACC15]">★</span>
                    <span>Jugador Insignia (Inicio Temporada 1)</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                    Al arrancar la T1, cada club recibe 1 Sobre Insignia con una joven estrella intransferible.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={franchisePlayerEnabled}
                  onClick={() => setFranchisePlayerEnabled((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer mt-0.5 ${
                    franchisePlayerEnabled
                      ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
                      : 'bg-[var(--bg-card)] border-[var(--border-strong)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      franchisePlayerEnabled ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* End-of-Season Draft & Post-Draft Market Settings (Franchise/Draft mode only) */}
              {leagueStructure !== 'divisions' && (
              <div className="p-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      Draft de Final de Temporada + Mercado Post-Draft
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                      Lotería anti-tanking 6★, pool joven 61–85 OVR, contratos Rookie al 50% y ventana de mercado previa a la J1.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draftEnabled}
                    aria-label="Activar Draft de Final de Temporada"
                    onClick={() => setDraftEnabled((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer mt-0.5 ${
                      draftEnabled
                        ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-card)] border-[var(--border-strong)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        draftEnabled ? 'translate-x-5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {draftEnabled && (
                  <div className="space-y-2.5 pt-2 border-t border-[var(--border-inner)]">
                    {/* Draft Format */}
                    <div>
                      <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                        Formato del Draft
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {DRAFT_FORMAT_OPTIONS.map((opt) => {
                          const active = draftFormat === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setDraftFormat(opt.value)}
                              className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--text-primary)]'
                                  : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              <div className="text-xs font-bold text-[var(--text-primary)]">
                                {opt.label}
                              </div>
                              <div className="text-[10.5px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                                {opt.description}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Turn Duration & Post-Draft Rotations */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                          Duración por turno (auto-pick)
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {DRAFT_TURN_DURATION_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setDraftTurnDurationHours(opt.value)}
                              className={`py-1.5 px-2 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                                draftTurnDurationHours === opt.value
                                  ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--accent-bright)]'
                                  : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                          Rotaciones Mercado Post-Draft
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {POST_DRAFT_MARKET_ROTATION_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setPostDraftMarketRotations(opt.value)}
                              title={opt.description}
                              className={`py-1.5 px-2 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                                postDraftMarketRotations === opt.value
                                  ? 'bg-[var(--bg-highlight)] border-[var(--accent-primary)] text-[var(--accent-bright)]'
                                  : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {opt.value === 0 ? '0 (Off)' : `${opt.value} rot.`}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              )}

              {/* 6 Configurable Economy & Management Modules */}
              <div className="p-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                      <span>Módulos de Economía y Gestión</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--accent-bright)]">
                        {ECONOMY_MODULE_DEFINITIONS.filter((m) => economyModules[m.key]).length}/6
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      Personaliza qué mecánicas económicas y de gestión estarán activas en esta liga.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEconomyModules({ ...DEFAULT_NEW_LEAGUE_ECONOMY_MODULES })}
                      className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[var(--bg-highlight)] border border-[var(--accent-primary)]/40 text-[var(--accent-bright)] hover:brightness-105 cursor-pointer"
                    >
                      Activar todos
                    </button>
                    <button
                      type="button"
                      onClick={() => setEconomyModules({ ...BASIC_ECONOMY_MODULES })}
                      className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Configuración básica
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ECONOMY_MODULE_DEFINITIONS.map((mod) => {
                    const enabled = economyModules[mod.key];
                    return (
                      <div
                        key={mod.key}
                        className="p-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-inner)] flex items-start justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[var(--text-primary)] leading-tight">
                            {mod.label}
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                            {mod.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={mod.label}
                          onClick={() =>
                            setEconomyModules((prev) => ({ ...prev, [mod.key]: !prev[mod.key] }))
                          }
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer mt-0.5 ${
                            enabled
                              ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
                              : 'bg-[var(--bg-elevated)] border-[var(--border-strong)]'
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              enabled ? 'translate-x-4' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Match Hours Configuration (Classic Mode only) */}
              {gameMode === 'classic' && (
                <div className="p-3.5 bg-[var(--bg-elevated)] border border-[var(--border-inner)] rounded-lg space-y-2.5">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Horario diario de partidos (hora local)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {matchesPerDay === 2 && (
                      <div>
                        <label
                          htmlFor="match-hour-2"
                          className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                        >
                          Primer partido del día
                        </label>
                        <input
                          id="match-hour-2"
                          type="time"
                          value={matchHour2}
                          onChange={(e) => setMatchHour2(e.target.value)}
                          className="w-full px-3 py-1.5 text-base sm:text-sm font-mono bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)]"
                        />
                      </div>
                    )}
                    <div>
                      <label
                        htmlFor="match-hour-1"
                        className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
                      >
                        {matchesPerDay === 2 ? 'Segundo partido del día' : 'Hora del partido diario'}
                      </label>
                      <input
                        id="match-hour-1"
                        type="time"
                        value={matchHour1}
                        onChange={(e) => setMatchHour1(e.target.value)}
                        className="w-full px-3 py-1.5 text-base sm:text-sm font-mono bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-lg text-[var(--text-primary)]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Full Club Customizer */}
              <ClubCustomizer
                value={createClubDraft}
                onChange={setCreateClubDraft}
                avatarSeed={`create_${user.uid}`}
                clubNamePlaceholder="Ej. Real Café CF"
                title="Tu Club y Escudo"
              />

              <button
                type="submit"
                className="w-full py-2.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold rounded-lg cursor-pointer transition-colors"
              >
                Crear Liga en Pretemporada (Lobby)
              </button>
            </form>
          )}

          {/* JOIN BY CODE */}
          {mode === 'join' && (
            <form onSubmit={handleJoinSubmit} className="space-y-4">
              {joinFeedback && (
                <div className="p-3 bg-[var(--bg-highlight)] text-[var(--text-primary)] text-xs rounded-lg border border-[var(--accent-primary)]/40">
                  {joinFeedback}
                </div>
              )}

              <div>
                <label
                  htmlFor="invite-code"
                  className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
                >
                  Código de Invitación
                </label>
                <input
                  id="invite-code"
                  type="text"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="GOL-OFI26"
                  className="w-full px-3 py-2 text-base sm:text-sm font-mono uppercase tracking-wider bg-[var(--bg-elevated)] border border-[var(--border-strong)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
                />
              </div>

              {/* Full Club Customizer for Joining Managers */}
              <ClubCustomizer
                value={joinClubDraft}
                onChange={setJoinClubDraft}
                avatarSeed={`join_${user.uid}`}
                clubNamePlaceholder="Ej. Deportivo Tarde"
                title="Diseña tu Club antes de entrar"
                subtitle="Cuando el administrador apruebe tu solicitud, tu club entrará con este escudo y colores."
              />

              <button
                type="submit"
                disabled={joinSubmitting}
                className="w-full py-2.5 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-sm font-semibold rounded-lg cursor-pointer transition-colors disabled:opacity-60"
              >
                {joinSubmitting ? 'Enviando solicitud...' : 'Enviar Solicitud de Ingreso'}
              </button>
            </form>
          )}
        </div>

        {/* CONFIRMATION DIALOG OVERLAY */}
        {confirmAction && activeLeague && (
          <div className="absolute inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-xl bg-[var(--bg-card)] border border-[var(--border-strong)] shadow-2xl p-5 space-y-4">
              {confirmAction.type === 'transfer-admin' && (
                <>
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-[#FEF3C7] dark:bg-[#B45309]/25 text-[#B45309] dark:text-[#FDE047] shrink-0">
                      <Crown className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                        Transferir Administración
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                        ¿Seguro que quieres nombrar a{' '}
                        <strong className="text-[var(--text-primary)]">
                          {confirmAction.targetClub.managerName}
                        </strong>{' '}
                        ({confirmAction.targetClub.clubName}) como nuevo administrador de{' '}
                        <strong className="text-[var(--text-primary)]">{activeLeague.name}</strong>?
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
                        Dejarás de tener permisos de administrador y pasarás a ser un mánager
                        normal.
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => setConfirmAction(null)}
                      className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={handleConfirmExecute}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white cursor-pointer disabled:opacity-60"
                    >
                      {actionBusy ? 'Transfiriendo...' : 'Sí, hacer Admin'}
                    </button>
                  </div>
                </>
              )}

              {confirmAction.type === 'leave-member' && (
                <>
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-[#FEE2E2] dark:bg-[#7F1D1D]/35 text-[var(--danger-text)] shrink-0">
                      <LogOut className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                        Salir de {activeLeague.name}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                        {myClubInLeague?.status === 'pending'
                          ? 'Se cancelará tu solicitud pendiente y la liga desaparecerá de tu cuenta.'
                          : activeLeague.status === 'lobby'
                            ? 'Al estar la liga en pretemporada, tu club se retirará del lobby y la liga desaparecerá de tu cuenta.'
                            : 'Tu club pasará a ser controlado por un Bot IA (conservando su plantilla, puntos y partidos para no romper el calendario) y esta liga desaparecerá de tu cuenta.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => setConfirmAction(null)}
                      className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={handleConfirmExecute}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white cursor-pointer disabled:opacity-60"
                    >
                      {actionBusy ? 'Saliendo...' : 'Confirmar salida'}
                    </button>
                  </div>
                </>
              )}

              {confirmAction.type === 'leave-admin-transfer' && (
                <>
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-[#FEF3C7] dark:bg-[#B45309]/25 text-[#B45309] dark:text-[#FDE047] shrink-0">
                      <Crown className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-xl font-bold text-[var(--text-primary)]">
                        Elige al nuevo Admin antes de salir
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                        Como eres el administrador y hay otros mánagers humanos en la liga, elige a
                        quién transfieres el rol para salir en un solo paso.
                      </p>
                      <div className="mt-3">
                        <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1">
                          Nuevo Administrador
                        </span>
                        <CustomSelect
                          ariaLabel="Seleccionar nuevo administrador"
                          options={successorOptions}
                          value={selectedSuccessorClubId}
                          onChange={setSelectedSuccessorClubId}
                        />
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] mt-2.5 leading-snug">
                        {activeLeague.status === 'lobby'
                          ? 'Tu club se eliminará del lobby de pretemporada.'
                          : 'Tu club pasará a ser un Bot IA para mantener intactos los puntos y el calendario.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => setConfirmAction(null)}
                      className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy || !selectedSuccessorClubId}
                      onClick={handleConfirmExecute}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white cursor-pointer disabled:opacity-50"
                    >
                      {actionBusy ? 'Procesando...' : 'Transferir Admin y Salir'}
                    </button>
                  </div>
                </>
              )}

              {confirmAction.type === 'delete-league' && (
                <>
                  <div className="flex items-start gap-3">
                    <div className="p-2 rounded-lg bg-[#FEE2E2] dark:bg-[#7F1D1D]/40 text-[var(--danger-text)] shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display text-xl font-bold text-[var(--danger-text)]">
                        Eliminar liga permanentemente
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                        {confirmAction.soleHuman ? (
                          <>
                            Al ser el último mánager humano en{' '}
                            <strong className="text-[var(--text-primary)]">
                              {activeLeague.name}
                            </strong>
                            , la liga, su código de invitación y todo su historial se eliminarán de
                            forma definitiva.
                          </>
                        ) : (
                          <>
                            Esta acción borrará{' '}
                            <strong className="text-[var(--text-primary)]">
                              {activeLeague.name}
                            </strong>
                            , su código de invitación y todos los clubes para{' '}
                            <strong className="text-[var(--text-primary)]">
                              todos los participantes
                            </strong>
                            . No se puede deshacer.
                          </>
                        )}
                      </p>

                      {!confirmAction.soleHuman && (
                        <div className="mt-3">
                          <label
                            htmlFor="confirm-delete-league-name"
                            className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1"
                          >
                            Escribe <strong className="text-[var(--text-primary)]">{activeLeague.name}</strong>{' '}
                            para confirmar:
                          </label>
                          <input
                            id="confirm-delete-league-name"
                            type="text"
                            value={deleteConfirmText}
                            onChange={(e) => setDeleteConfirmText(e.target.value)}
                            placeholder={activeLeague.name}
                            className="w-full px-3 py-2 text-base sm:text-xs bg-[var(--bg-elevated)] border border-[#EF4444]/40 rounded-lg text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#EF4444]/40"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => setConfirmAction(null)}
                      className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={actionBusy || !deleteNameMatches}
                      onClick={handleConfirmExecute}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      {actionBusy ? 'Eliminando...' : 'Eliminar definitivamente'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
