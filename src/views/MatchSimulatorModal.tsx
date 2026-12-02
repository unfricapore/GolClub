import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Play, Volume2, VolumeX, X } from 'lucide-react';
import type { Club, MatchRecord } from '../types/game';
import { formatMoney } from '../engine/calculations';
import {
  getSynchronizedMatchMinute,
  TOTAL_MATCH_MINUTES,
} from '../engine/matchSimulator';
import { ClubCrest } from '../components/ClubCrest';
import { isAudioMuted, setAudioMuted, sfx } from '../components/AudioFx';

interface MatchSimulatorModalProps {
  match: MatchRecord;
  homeClub: Club;
  awayClub: Club;
  myClubId: string;
  onSettleRound: () => void;
  onClose: () => void;
}

const PITCH_W = 720;
const PITCH_H = 380;

export const MatchSimulatorModal: React.FC<MatchSimulatorModalProps> = ({
  match,
  homeClub,
  awayClub,
  myClubId,
  onSettleRound,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [speed, setSpeed] = useState<1 | 10 | 30>(10);
  const [playbackStartMs, setPlaybackStartMs] = useState<number>(() =>
    match.status === 'finished' ? Date.now() - 400_000 : match.scheduledAt
  );
  const [currentMinute, setCurrentMinute] = useState<number>(() =>
    match.status === 'finished'
      ? TOTAL_MATCH_MINUTES
      : getSynchronizedMatchMinute(match.scheduledAt, Date.now(), 1)
  );
  const [muted, setMuted] = useState(isAudioMuted());
  const [settledClicked, setSettledClicked] = useState(match.status === 'finished');
  const lastSoundMinuteRef = useRef(-1);

  const handleSpeedChange = (nextSpeed: 1 | 10 | 30) => {
    // Re-anchor playbackStartMs so changing speed continues smoothly from currentMinute
    const progress = currentMinute / TOTAL_MATCH_MINUTES;
    const elapsedAtNewSpeed = (progress * 300_000) / nextSpeed;
    setPlaybackStartMs(Date.now() - elapsedAtNewSpeed);
    setSpeed(nextSpeed);
  };

  const skipToFullTime = () => {
    setCurrentMinute(TOTAL_MATCH_MINUTES);
    sfx.whistle();
  };

  // Sync timer tick
  useEffect(() => {
    if (match.status === 'finished') {
      setCurrentMinute(TOTAL_MATCH_MINUTES);
      return;
    }
    const timer = window.setInterval(() => {
      const m = getSynchronizedMatchMinute(playbackStartMs, Date.now(), speed);
      setCurrentMinute((prev) => Math.max(prev, m));
    }, 150);
    return () => window.clearInterval(timer);
  }, [match.status, playbackStartMs, speed]);

  // Visible events up to currentMinute
  const visibleEvents = useMemo(() => {
    return match.timeline.filter((ev) => ev.minute <= currentMinute);
  }, [currentMinute, match.timeline]);

  const latestEvent = visibleEvents[visibleEvents.length - 1] ?? match.timeline[0];
  const isFinishedPlayback = currentMinute >= TOTAL_MATCH_MINUTES;

  // Trigger audio cue on key highlights
  useEffect(() => {
    if (!latestEvent || latestEvent.minute === lastSoundMinuteRef.current) return;
    lastSoundMinuteRef.current = latestEvent.minute;
    if (latestEvent.kind === 'goal') sfx.goalFanfare();
    else if (latestEvent.kind === 'shot_saved') sfx.save();
    else if (latestEvent.kind === 'fulltime' || latestEvent.kind === 'kickoff') sfx.whistle();
  }, [latestEvent]);

  // Canvas 2D live pitch & highlight animation
  const eventRef = useRef(latestEvent);
  eventRef.current = latestEvent;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let ballX = PITCH_W / 2;
    let ballY = PITCH_H / 2;
    let highlightPulse = 0;

    const render = () => {
      const ev = eventRef.current;
      const targetX = PITCH_W / 2 + (ev?.ballZone ?? 0) * (PITCH_W * 0.43);
      const targetY = 30 + (ev?.ballY ?? 0.5) * (PITCH_H - 60);

      ballX += (targetX - ballX) * 0.08;
      ballY += (targetY - ballY) * 0.08;
      highlightPulse += 0.09;

      // Mowed grass vertical stripes
      const stripeW = 45;
      for (let x = 0; x < PITCH_W; x += stripeW) {
        ctx.fillStyle = Math.floor(x / stripeW) % 2 === 0 ? '#1B6E3A' : '#176233';
        ctx.fillRect(x, 0, stripeW, PITCH_H);
      }

      // Pitch markings
      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 20, PITCH_W - 48, PITCH_H - 40);
      // Halfway line & circle
      ctx.beginPath();
      ctx.moveTo(PITCH_W / 2, 20);
      ctx.lineTo(PITCH_W / 2, PITCH_H - 20);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(PITCH_W / 2, PITCH_H / 2, 48, 0, Math.PI * 2);
      ctx.stroke();
      // Penalty boxes
      ctx.strokeRect(24, 102, 86, 176);
      ctx.strokeRect(PITCH_W - 110, 102, 86, 176);
      // Goals
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(10, 152, 14, 76);
      ctx.fillRect(PITCH_W - 24, 152, 14, 76);

      // Simplified 2D formation dots shifting smoothly with ball zone
      const zoneShift = (ev?.ballZone ?? 0) * 58;
      const drawTeamDots = (isHome: boolean, color: string, border: string) => {
        const baseXs = isHome ? [44, 165, 290, 410] : [PITCH_W - 44, PITCH_W - 165, PITCH_W - 290, PITCH_W - 410];
        const rows = [
          [0.5],
          [0.2, 0.4, 0.6, 0.8],
          [0.22, 0.5, 0.78],
          [0.35, 0.65],
        ];
        rows.forEach((ys, lineIdx) => {
          ys.forEach((yf, j) => {
            const px = Math.max(
              38,
              Math.min(
                PITCH_W - 38,
                baseXs[lineIdx] + (lineIdx === 0 ? 0 : zoneShift * (lineIdx * 0.35))
              )
            );
            const py = 32 + yf * (PITCH_H - 64) + Math.sin(highlightPulse + j) * 2.5;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(px, py, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = border;
            ctx.lineWidth = 2;
            ctx.stroke();
          });
        });
      };

      drawTeamDots(true, homeClub.primaryColor, '#FFFFFF');
      const awayUsesAlt =
        awayClub.primaryColor.toLowerCase() === homeClub.primaryColor.toLowerCase() ||
        awayClub.primaryColor.toLowerCase().includes('15803d') ||
        awayClub.primaryColor.toLowerCase().includes('4d7c0f');
      drawTeamDots(
        false,
        awayUsesAlt ? '#F8FAFC' : awayClub.primaryColor,
        awayUsesAlt ? '#14201A' : '#FDE047'
      );

      // Highlight trajectory ray on shot / goal / save
      if (ev && (ev.kind === 'goal' || ev.kind === 'shot_saved' || ev.kind === 'shot_missed')) {
        const goalX = ev.team === 'home' ? PITCH_W - 20 : 20;
        const goalY = PITCH_H / 2;
        ctx.strokeStyle = ev.kind === 'goal' ? '#FDE047' : '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(ballX, ballY);
        ctx.lineTo(goalX, goalY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Pulsing ring at highlight
        ctx.strokeStyle = ev.kind === 'goal' ? '#FDE047' : '#38BDF8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ballX, ballY, 14 + Math.abs(Math.sin(highlightPulse * 2)) * 12, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Ball shadow & ball
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(ballX, ballY + 6, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ballX, ballY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#14201A';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Highlight Banner overlay on canvas
      if (ev && (ev.kind === 'goal' || ev.kind === 'shot_saved' || ev.kind === 'yellow_card')) {
        const label =
          ev.kind === 'goal'
            ? `¡GOL! ${ev.playerName ?? ''}`
            : ev.kind === 'shot_saved'
            ? `PARADÓN · ${ev.keeperName ?? ''}`
            : `AMARILLA · ${ev.playerName ?? ''}`;
        ctx.fillStyle = ev.kind === 'goal' ? 'rgba(21, 128, 61, 0.92)' : 'rgba(15, 23, 42, 0.86)';
        ctx.fillRect(PITCH_W / 2 - 150, 26, 300, 34);
        ctx.fillStyle = ev.kind === 'goal' ? '#FEF08A' : '#FFFFFF';
        ctx.font = '700 15px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label.toUpperCase(), PITCH_W / 2, 48);
        ctx.textAlign = 'left';
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [awayClub.primaryColor, awayClub.secondaryColor, homeClub.primaryColor, homeClub.secondaryColor]);

  const keyTickerEvents = useMemo(
    () =>
      [...visibleEvents]
        .filter((e) => e.kind !== 'possession' || e.minute % 10 === 0)
        .reverse()
        .slice(0, 12),
    [visibleEvents]
  );

  const myEcon =
    match.economics &&
    (match.economics.home.clubId === myClubId
      ? match.economics.home
      : match.economics.away.clubId === myClubId
      ? match.economics.away
      : null);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B1410]/85 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Simulador de Partido en Vivo"
    >
      <div className="w-full max-w-3xl bg-[#101C16] border border-[#2A3F34] rounded-xl overflow-hidden text-white shadow-2xl my-auto">
        {/* Scoreboard Header */}
        <div className="px-5 py-4 bg-[#0B1410] border-b border-[#24372D] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <ClubCrest
              primaryColor={homeClub.primaryColor}
              secondaryColor={homeClub.secondaryColor}
              shortName={homeClub.shortName}
              size={38}
            />
            <div className="truncate">
              <div className="font-display text-xl font-bold leading-tight truncate">
                {homeClub.clubName}
              </div>
              <div className="text-xs text-[#8DA497]">Local · {homeClub.tactics.formation}</div>
            </div>
          </div>

          <div className="text-center shrink-0">
            <div className="font-mono text-3xl font-bold tabular-nums tracking-wider text-white" data-testid="match-score">
              {latestEvent?.homeScore ?? 0} - {latestEvent?.awayScore ?? 0}
            </div>
            <div className="text-xs font-mono text-[#86EFAC] tabular-nums">
              {isFinishedPlayback ? 'FINAL' : `MIN ${currentMinute}'`} · J{match.round}
            </div>
          </div>

          <div className="flex items-center gap-3 min-w-0 justify-end">
            <div className="text-right truncate">
              <div className="font-display text-xl font-bold leading-tight truncate">
                {awayClub.clubName}
              </div>
              <div className="text-xs text-[#8DA497]">Visitante · {awayClub.tactics.formation}</div>
            </div>
            <ClubCrest
              primaryColor={awayClub.primaryColor}
              secondaryColor={awayClub.secondaryColor}
              shortName={awayClub.shortName}
              size={38}
            />
          </div>
        </div>

        {/* Speed & Audio Controls Strip */}
        <div className="px-4 py-2 bg-[#14231B] border-b border-[#24372D] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-[#9BB0A4] mr-1">Ritmo:</span>
            {([1, 10, 30] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => handleSpeedChange(sp)}
                className={`px-2.5 py-1 rounded font-mono transition-colors cursor-pointer ${
                  speed === sp
                    ? 'bg-[#15803D] text-white font-semibold'
                    : 'bg-[#1D3026] text-[#B8C9BF] hover:text-white'
                }`}
              >
                {sp === 1 ? '1x (5 min)' : `${sp}x`}
              </button>
            ))}
            {!isFinishedPlayback && (
              <button
                type="button"
                onClick={skipToFullTime}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1D3026] text-[#FDE047] hover:bg-[#274033] transition-colors cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                Ir al Final
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                setAudioMuted(next);
              }}
              aria-label={muted ? 'Activar audio' : 'Silenciar audio'}
              className="p-1.5 rounded hover:bg-[#1F3128] text-[#9BB0A4] hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar partido"
              className="p-1.5 rounded hover:bg-[#1F3128] text-[#9BB0A4] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2D Pitch Canvas */}
        <div className="bg-[#16572E]">
          <canvas
            ref={canvasRef}
            width={PITCH_W}
            height={PITCH_H}
            data-testid="match-pitch-canvas"
            className="w-full h-auto block"
          />
        </div>

        {/* Live Ticker & Full-Time Economic Settlement */}
        <div className="p-4 bg-[#0E1914] space-y-3">
          {/* Active Latest Commentary Line */}
          <div className="px-3.5 py-2.5 bg-[#16261E] rounded-lg border border-[#24372D] flex items-center justify-between gap-3">
            <span className="font-mono text-xs text-[#86EFAC] shrink-0">
              {latestEvent?.minute ?? 0}&apos;
            </span>
            <p className="text-sm text-white flex-1">{latestEvent?.text ?? 'Preparando saque inicial...'}</p>
          </div>

          {/* Full-Time Economics & Settle Button */}
          {isFinishedPlayback && (
            <div className="p-4 bg-[#14231B] border border-[#2A4236] rounded-lg">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="font-display text-xl font-bold text-white">
                    Partido Finalizado · Jornada {match.round}
                  </h4>
                  <p className="text-xs text-[#9BB0A4]">
                    {settledClicked
                      ? 'Jornada liquidada: puntos, taquilla, patrocinadores y salarios aplicados.'
                      : 'Procesa el cierre de jornada para acreditar taquilla, patrocinadores y descontar salarios.'}
                  </p>
                </div>
                {!settledClicked ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSettledClicked(true);
                      onSettleRound();
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    Liquidar Jornada {match.round}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 bg-[#1F3128] hover:bg-[#2A4236] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    Volver al Dashboard
                  </button>
                )}
              </div>

              {myEcon && (
                <div className="mt-3 pt-3 border-t border-[#24372D] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                  <div>
                    <div className="text-[#8DA497]">Taquilla ({myEcon.attendance.toLocaleString()} esp.)</div>
                    <div className="text-[#86EFAC] font-bold">+{formatMoney(myEcon.gateReceipts)}</div>
                  </div>
                  <div>
                    <div className="text-[#8DA497]">Patrocinadores</div>
                    <div className="text-[#86EFAC] font-bold">+{formatMoney(myEcon.sponsorIncome)}</div>
                  </div>
                  <div>
                    <div className="text-[#8DA497]">Salarios Jornada</div>
                    <div className="text-[#FCA5A5] font-bold">-{formatMoney(myEcon.salaryExpense)}</div>
                  </div>
                  <div>
                    <div className="text-[#8DA497]">Balance Neto</div>
                    <div className={`font-bold ${myEcon.netBalance >= 0 ? 'text-[#FDE047]' : 'text-[#FCA5A5]'}`}>
                      {myEcon.netBalance >= 0 ? '+' : ''}
                      {formatMoney(myEcon.netBalance)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Scrollable Event Log */}
          <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
            {keyTickerEvents.map((ev, i) => (
              <div
                key={`${ev.minute}_${ev.kind}_${i}`}
                className="flex items-start gap-2.5 text-xs text-[#B8C9BF]"
              >
                <span className="font-mono text-[#7C9588] w-7 shrink-0 tabular-nums">
                  {ev.minute}&apos;
                </span>
                <span className={ev.kind === 'goal' ? 'text-[#FDE047] font-semibold' : ''}>
                  {ev.text}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
