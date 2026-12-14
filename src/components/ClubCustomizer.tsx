import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Crown,
  Layers,
  Palette,
  Shield,
  Shuffle,
  Sparkles,
  Star,
} from 'lucide-react';
import type {
  ClubCrestConfig,
  CrestStars,
} from '../types/game';
import {
  buildBalancedRandomCrest,
  CLUB_COLOR_PALETTE,
  CREST_ACCENT_OPTIONS,
  CREST_CROWNS,
  CREST_EMBLEMS,
  CREST_FRAMES,
  CREST_PATTERNS,
  CREST_SHAPES,
  CREST_TEXT_BANNERS,
  normalizeClubShortName,
  resolveAccentHex,
} from '../engine/calculations';
import { ClubCrest } from './ClubCrest';
import { renderEmblem } from './crestSvgData';
import { PlayerAvatar } from './PlayerAvatar';

export interface ClubIdentityDraft {
  clubName: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  crest: ClubCrestConfig;
}

type CustomizerTab = 'shape' | 'pattern' | 'details' | 'colors';

interface ClubCustomizerProps {
  value: ClubIdentityDraft;
  onChange: (next: ClubIdentityDraft) => void;
  avatarSeed?: string;
  clubNamePlaceholder?: string;
  title?: string;
  subtitle?: string;
  /** When true, shortName starts locked to the existing value until edited */
  preserveInitialShortName?: boolean;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

export const ClubCustomizer: React.FC<ClubCustomizerProps> = ({
  value,
  onChange,
  avatarSeed = 'club-kit-preview',
  clubNamePlaceholder = 'Ej. Atlético Barrio FC',
  title = 'Identidad y Escudo del Club',
  subtitle,
  preserveInitialShortName = false,
}) => {
  const [manualShortName, setManualShortName] = useState(preserveInitialShortName);
  const [activeTab, setActiveTab] = useState<CustomizerTab>('shape');

  const previewShort = normalizeClubShortName(value.shortName || value.clubName, 'GOL');
  const updateCrest = (patch: Partial<ClubCrestConfig>) => {
    onChange({
      ...value,
      crest: { ...value.crest, ...patch },
    });
  };

  const handleClubNameChange = (nextName: string) => {
    const autoShort = manualShortName
      ? value.shortName
      : nextName
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-zA-Z0-9]/g, '')
          .slice(0, 3)
          .toUpperCase();
    onChange({
      ...value,
      clubName: nextName,
      shortName: autoShort,
    });
  };

  const handleShortNameChange = (raw: string) => {
    const cleaned = raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase();
    setManualShortName(cleaned.length > 0);
    onChange({
      ...value,
      shortName: cleaned,
    });
  };

  const handleSwapColors = () => {
    onChange({
      ...value,
      primaryColor: value.secondaryColor,
      secondaryColor: value.primaryColor,
    });
  };

  const handleRandomize = () => {
    const picked = buildBalancedRandomCrest();
    onChange({
      ...value,
      primaryColor: picked.primaryColor,
      secondaryColor: picked.secondaryColor,
      crest: picked.crest,
    });
  };

  const tabs: { id: CustomizerTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'shape', label: 'Forma', icon: Shield },
    { id: 'pattern', label: 'Patrón', icon: Layers },
    { id: 'details', label: 'Detalles', icon: Sparkles },
    { id: 'colors', label: 'Colores', icon: Palette },
  ];

  const activeShapeLabel =
    CREST_SHAPES.find((s) => s.id === value.crest.shape)?.label ?? 'Clásico';
  const activePatternLabel =
    CREST_PATTERNS.find((p) => p.id === value.crest.pattern)?.label ?? 'Liso';

  return (
    <div className="space-y-3.5">
      {/* LIVE PREVIEW BAR (compact static on mobile to maximize editor space, sticky on desktop) */}
      <div className="sm:sticky sm:top-0 z-20 rounded-xl bg-[var(--bg-elevated)]/98 backdrop-blur-md border border-[var(--border-strong)] p-2.5 sm:p-3.5 shadow-sm space-y-2 sm:space-y-2.5 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)] truncate">
              {title}
            </div>
            {subtitle && (
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 leading-snug">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSwapColors}
              className="inline-flex items-center gap-1 px-2 py-1 sm:py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--bg-card)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              title="Invertir color principal y secundario"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Invertir</span>
            </button>
            <button
              type="button"
              onClick={handleRandomize}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] font-semibold bg-[var(--bg-card)] border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] hover:border-[var(--accent-primary)] transition-colors cursor-pointer"
              title="Generar combinación equilibrada aleatoria"
            >
              <Shuffle className="w-3.5 h-3.5 text-[var(--accent-bright)]" />
              Aleatorio
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 min-w-0">
          {/* Crest + Table Thumbnail + Jersey Preview */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0 shrink-0">
            <div className="p-1.5 sm:p-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
              <span className="sm:hidden flex items-center justify-center">
                <ClubCrest
                  primaryColor={value.primaryColor}
                  secondaryColor={value.secondaryColor}
                  shortName={previewShort}
                  crest={value.crest}
                  size={54}
                />
              </span>
              <span className="hidden sm:flex items-center justify-center">
                <ClubCrest
                  primaryColor={value.primaryColor}
                  secondaryColor={value.secondaryColor}
                  shortName={previewShort}
                  crest={value.crest}
                  size={84}
                />
              </span>
            </div>

            <div className="px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex flex-col items-center justify-center gap-1 min-w-[54px] sm:min-w-[64px]">
              <ClubCrest
                primaryColor={value.primaryColor}
                secondaryColor={value.secondaryColor}
                shortName={previewShort}
                crest={value.crest}
                size={20}
              />
              <span className="text-[8px] sm:text-[9px] font-mono uppercase tracking-wide text-[var(--text-muted)] whitespace-nowrap">
                En tabla
              </span>
            </div>

            <div className="px-2 py-1 sm:py-1.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex flex-col items-center justify-center gap-0.5 min-w-[60px] sm:min-w-[68px]">
              <PlayerAvatar
                seed={avatarSeed}
                tier="gold"
                primaryColor={value.primaryColor}
                secondaryColor={value.secondaryColor}
                size={40}
              />
              <span className="text-[8px] sm:text-[9px] font-mono uppercase tracking-wide text-[var(--text-muted)] whitespace-nowrap">
                Equipación
              </span>
            </div>
          </div>

          {/* Club Name + Quick Spec (guaranteed inside card bounds, zero overflow) */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span className="font-display text-lg sm:text-2xl font-bold text-[var(--text-primary)] leading-tight truncate max-w-full">
                {value.clubName.trim() || 'Tu Club FC'}
              </span>
              <span className="px-1.5 sm:px-2 py-0.5 rounded-md bg-[var(--bg-card)] border border-[var(--border-strong)] font-mono text-[10px] sm:text-[11px] font-bold text-[var(--accent-bright)] shrink-0">
                {previewShort}
              </span>
            </div>
            <div className="mt-0.5 sm:mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
              <span>{activeShapeLabel}</span>
              <span>·</span>
              <span>{activePatternLabel}</span>
              {value.crest.stars > 0 && (
                <>
                  <span>·</span>
                  <span>{value.crest.stars}★</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* COMPACT CLUB NAME + SHORT NAME INPUTS */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_114px] gap-2.5">
        <div>
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            Nombre del club
          </label>
          <input
            type="text"
            value={value.clubName}
            onChange={(e) => handleClubNameChange(e.target.value)}
            maxLength={32}
            placeholder={clubNamePlaceholder}
            className="mt-1 w-full px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-base sm:text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-[var(--text-secondary)]">
            Siglas (2–3)
          </label>
          <input
            type="text"
            value={value.shortName}
            onChange={(e) => handleShortNameChange(e.target.value)}
            maxLength={3}
            placeholder={previewShort}
            className="mt-1 w-full px-3 py-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-base sm:text-sm font-mono font-bold uppercase tracking-widest text-center text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
          />
        </div>
      </div>

      {/* 4 CLEAN SUBTABS */}
      <div
        role="tablist"
        aria-label="Secciones del editor de escudo"
        className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--bg-pill)] border border-[var(--border-inner)]"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--accent-primary)] text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: SHAPE (Visual-only grid without text labels) */}
      {activeTab === 'shape' && (
        <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 sm:gap-2">
          {CREST_SHAPES.map((shape) => {
            const active = value.crest.shape === shape.id;
            return (
              <button
                key={shape.id}
                type="button"
                title={shape.label}
                aria-label={shape.label}
                aria-pressed={active}
                onClick={() => updateCrest({ shape: shape.id })}
                className={`flex items-center justify-center py-2.5 px-1.5 rounded-lg border transition-all cursor-pointer ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--bg-highlight)] ring-1 ring-[var(--accent-primary)]/40'
                    : 'border-[var(--border-inner)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <ClubCrest
                  primaryColor={value.primaryColor}
                  secondaryColor={value.secondaryColor}
                  shortName=""
                  crest={{
                    ...value.crest,
                    shape: shape.id,
                    stars: 0,
                    crown: 'none',
                    frame: 'none',
                    emblem: 'none',
                    textBanner: 'none',
                  }}
                  size={44}
                />
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 2: PATTERN (20) */}
      {activeTab === 'pattern' && (
        <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 sm:gap-2">
          {CREST_PATTERNS.map((pattern) => {
            const active = value.crest.pattern === pattern.id;
            return (
              <button
                key={pattern.id}
                type="button"
                onClick={() => updateCrest({ pattern: pattern.id })}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border text-[10px] sm:text-[11px] font-medium transition-all cursor-pointer ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--bg-highlight)] text-[var(--text-primary)] font-semibold ring-1 ring-[var(--accent-primary)]/40'
                    : 'border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <ClubCrest
                  primaryColor={value.primaryColor}
                  secondaryColor={value.secondaryColor}
                  shortName=""
                  crest={{
                    ...value.crest,
                    pattern: pattern.id,
                    stars: 0,
                    crown: 'none',
                    frame: 'none',
                    emblem: 'none',
                    textBanner: 'none',
                  }}
                  size={34}
                />
                <span className="truncate max-w-full leading-tight">{pattern.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 3: DETAILS (Stars, Crowns, Frame, Double Border, Text Banner, Emblems) */}
      {activeTab === 'details' && (
        <div className="space-y-3.5">
          {/* Row 1: Stars (0..5) + Double Border toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
            <div>
              <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                Estrellas superiores
              </span>
              <div className="grid grid-cols-6 gap-1.5">
                {([0, 1, 2, 3, 4, 5] as CrestStars[]).map((count) => {
                  const active = value.crest.stars === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => updateCrest({ stars: count })}
                      className={`py-1.5 px-1 rounded-lg border text-xs font-mono font-bold inline-flex items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--bg-highlight)] text-[var(--text-primary)]'
                          : 'border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {count === 0 ? (
                        '0'
                      ) : (
                        <>
                          <span>{count}</span>
                          <Star className="w-3 h-3 fill-[#EAB308] text-[#EAB308]" />
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={value.crest.doubleBorder}
              onClick={() => updateCrest({ doubleBorder: !value.crest.doubleBorder })}
              className={`h-[34px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                value.crest.doubleBorder
                  ? 'border-[var(--accent-primary)] bg-[var(--bg-highlight)] text-[var(--text-primary)]'
                  : 'border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <span
                className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                  value.crest.doubleBorder
                    ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                    : 'border-[var(--border-strong)]'
                }`}
              >
                {value.crest.doubleBorder && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
              Doble borde
            </button>
          </div>

          {/* Row 2: Crowns (4) + Outer Frame (3) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                <Crown className="w-3 h-3 text-[#CA8A04] dark:text-[#FDE047]" />
                Corona superior
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {CREST_CROWNS.map((c) => {
                  const active = value.crest.crown === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => updateCrest({ crown: c.id })}
                      className={`py-1.5 px-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--bg-highlight)] text-[var(--text-primary)]'
                          : 'border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
                Marco exterior
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {CREST_FRAMES.map((f) => {
                  const active = value.crest.frame === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => updateCrest({ frame: f.id })}
                      className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--bg-highlight)] text-[var(--text-primary)]'
                          : 'border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 3: Text Banner Styles (6 visual previews) */}
          <div>
            <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
              Banda para siglas
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {CREST_TEXT_BANNERS.map((b) => {
                const active = value.crest.textBanner === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => updateCrest({ textBanner: b.id })}
                    className={`flex flex-col items-center gap-1 py-1.5 px-1 rounded-lg border text-[10px] font-semibold transition-all cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--bg-highlight)] text-[var(--text-primary)] ring-1 ring-[var(--accent-primary)]/40'
                        : 'border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <ClubCrest
                      primaryColor={value.primaryColor}
                      secondaryColor={value.secondaryColor}
                      shortName={previewShort}
                      crest={{
                        ...value.crest,
                        textBanner: b.id,
                        stars: 0,
                        crown: 'none',
                        frame: 'none',
                        emblem: 'none',
                      }}
                      size={34}
                    />
                    <span className="truncate max-w-full">{b.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 4: Interior Emblem (Direct large icon preview + label) */}
          <div>
            <span className="block text-[11px] font-semibold text-[var(--text-secondary)] mb-1.5">
              Emblema interior
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
              {CREST_EMBLEMS.map((e) => {
                const active = value.crest.emblem === e.id;
                const previewAccent = resolveAccentHex(
                  value.crest.accentColor === 'black' ? 'gold' : value.crest.accentColor,
                  value.secondaryColor
                );
                return (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => updateCrest({ emblem: e.id })}
                    className={`flex items-center gap-2 py-2 px-2.5 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--bg-highlight)] text-[var(--text-primary)] ring-1 ring-[var(--accent-primary)]/40'
                        : 'border-[var(--border-inner)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span className="w-6 h-6 rounded-md bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                      {e.id === 'none' ? (
                        <span className="text-[11px] text-[var(--text-muted)] font-mono">—</span>
                      ) : (
                        <svg width="20" height="20" viewBox="-19 -19 38 38" aria-hidden="true">
                          {renderEmblem(
                            e.id,
                            e.id === 'ball' ? '#1E293B' : previewAccent,
                            '#0D1712'
                          )}
                        </svg>
                      )}
                    </span>
                    <span className="truncate">{e.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: COLORS (16 Primary + 16 Secondary + 5 Accent Color Options) */}
      {activeTab === 'colors' && (
        <div className="space-y-3">
          {/* Primary & Secondary 16-color grids */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Primary */}
            <div className="p-2.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[var(--text-primary)]">Color principal</span>
                <span className="text-[var(--text-muted)]">
                  {CLUB_COLOR_PALETTE.find(
                    (c) => c.hex.toLowerCase() === value.primaryColor.toLowerCase()
                  )?.label ?? value.primaryColor}
                </span>
              </div>
              <div className="grid grid-cols-8 gap-1.5">
                {CLUB_COLOR_PALETTE.map((c) => {
                  const selected = value.primaryColor.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={`p_${c.hex}`}
                      type="button"
                      onClick={() => onChange({ ...value, primaryColor: c.hex })}
                      title={c.label}
                      aria-label={`Color principal: ${c.label}`}
                      aria-pressed={selected}
                      style={{ backgroundColor: c.hex }}
                      className={`w-full aspect-square rounded-md border flex items-center justify-center transition-transform cursor-pointer ${
                        selected
                          ? 'scale-110 ring-2 ring-[var(--accent-bright)] ring-offset-1 ring-offset-[var(--bg-elevated)] border-white/80'
                          : 'border-black/20 dark:border-white/20 hover:scale-105'
                      }`}
                    >
                      {selected && (
                        <Check
                          className={`w-3.5 h-3.5 stroke-[3] ${
                            isLightHex(c.hex) ? 'text-[#111827]' : 'text-white'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Secondary */}
            <div className="p-2.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[var(--text-primary)]">Color secundario</span>
                <span className="text-[var(--text-muted)]">
                  {CLUB_COLOR_PALETTE.find(
                    (c) => c.hex.toLowerCase() === value.secondaryColor.toLowerCase()
                  )?.label ?? value.secondaryColor}
                </span>
              </div>
              <div className="grid grid-cols-8 gap-1.5">
                {CLUB_COLOR_PALETTE.map((c) => {
                  const selected = value.secondaryColor.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={`s_${c.hex}`}
                      type="button"
                      onClick={() => onChange({ ...value, secondaryColor: c.hex })}
                      title={c.label}
                      aria-label={`Color secundario: ${c.label}`}
                      aria-pressed={selected}
                      style={{ backgroundColor: c.hex }}
                      className={`w-full aspect-square rounded-md border flex items-center justify-center transition-transform cursor-pointer ${
                        selected
                          ? 'scale-110 ring-2 ring-[var(--accent-bright)] ring-offset-1 ring-offset-[var(--bg-elevated)] border-white/80'
                          : 'border-black/20 dark:border-white/20 hover:scale-105'
                      }`}
                    >
                      {selected && (
                        <Check
                          className={`w-3.5 h-3.5 stroke-[3] ${
                            isLightHex(c.hex) ? 'text-[#111827]' : 'text-white'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3rd Color: Accent Color (Border, Double Border, Crown, Stars, Wreath, Wings) */}
          <div className="p-2.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-inner)] space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[var(--text-primary)]">
                Borde y detalles (coronas, estrellas, marcos)
              </span>
              <span className="text-[var(--text-muted)]">
                {CREST_ACCENT_OPTIONS.find((a) => a.id === value.crest.accentColor)?.label}
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 sm:gap-2">
              {CREST_ACCENT_OPTIONS.map((opt) => {
                const selected = value.crest.accentColor === opt.id;
                const swatchHex = resolveAccentHex(opt.id, value.secondaryColor);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateCrest({ accentColor: opt.id })}
                    className={`flex items-center justify-center gap-1.5 py-2 px-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--accent-primary)] bg-[var(--bg-highlight)] text-[var(--text-primary)] ring-1 ring-[var(--accent-primary)]/40'
                        : 'border-[var(--border-inner)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: swatchHex }}
                      className="w-3.5 h-3.5 rounded-full border border-black/25 dark:border-white/30 shrink-0"
                    />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
