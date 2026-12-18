import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  Target,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { MinigameType } from '../types/game';
import { MINIGAME_META } from '../engine/calculations';
import { isAudioMuted, setAudioMuted, sfx } from '../components/AudioFx';
import {
  drawGoalFrame,
  drawGoalkeeperSprite,
  drawKeeperGloves,
  drawRunnerPlayer,
  drawSoccerBall,
  drawTopDownPlayer,
} from './arcadeSprites';

interface MinigameCanvasModalProps {
  type: MinigameType;
  attemptsUsed: number;
  bestToday: number;
  isPracticeMode?: boolean;
  clubPrimaryColor: string;
  clubSecondaryColor: string;
  onComplete: (score: number) => void;
  onClose: () => void;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface KeeperShot {
  id: number;
  zone: number; // 0..5
  timer: number;
  maxTimer: number;
  spinOffset: number;
}

const CANVAS_W = 640;
const CANVAS_H = 400;
const ATTACK_DURATION = 35; // Only Ataque uses a countdown timer
const RIVAL_HAIR_COLORS = ['#18181B', '#451A03', '#78350F', '#CA8A04', '#334155'];
const RIVAL_SKIN_COLORS = ['#FDE2C8', '#F2C6A0', '#D99B6C', '#B67749', '#84502D'];

export const MinigameCanvasModal: React.FC<MinigameCanvasModalProps> = ({
  type,
  attemptsUsed,
  bestToday,
  isPracticeMode = false,
  clubPrimaryColor,
  clubSecondaryColor,
  onComplete,
  onClose,
}) => {
  const meta = MINIGAME_META[type];
  const isTimedMode = type === 'ataque';

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'finished'>('ready');
  const [hudScore, setHudScore] = useState(0);
  const [hudTime, setHudTime] = useState(ATTACK_DURATION);
  const [hudStreak, setHudStreak] = useState(0);
  const [failReason, setFailReason] = useState<string | null>(null);
  const [muted, setMuted] = useState(isAudioMuted());
  const [runId, setRunId] = useState(0);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setAudioMuted(next);
  };

  // Shared mutable 60fps simulation ref
  const simRef = useRef<{
    score: number;
    timeLeft: number;
    streak: number;
    elapsed: number;
    scrollY: number;
    ballSpin: number;
    shake: number;
    hitstop: number;
    pendingGameOver: boolean;
    pendingGameOverTimer: number;
    pendingFailReason: string;
    feedbackText: string;
    feedbackColor: string;
    feedbackTimer: number;
    particles: Particle[];
    // 1. Regate
    playerLane: number;
    playerX: number;
    defenders: {
      lane: number;
      y: number;
      speed: number;
      passed: boolean;
      skin: string;
      hair: string;
      phaseOffset: number;
    }[];
    spawnTimer: number;
    // 2. Ataque
    keeperX: number;
    keeperDir: number;
    keeperDive: number;
    keeperDiveTimer: number;
    netRipple: number;
    targetCorner: number;
    targetX: number;
    targetY: number;
    barPos: number;
    barDir: number;
    shotAnim: {
      active: boolean;
      t: number;
      sx: number;
      sy: number;
      tx: number;
      ty: number;
      goal: boolean;
    };
    kickerKickTimer: number;
    // 3. Defensa
    attackers: {
      lane: number;
      y: number;
      speed: number;
      resolved: boolean;
      skin: string;
      hair: string;
      phaseOffset: number;
    }[];
    laneFlash: [number, number, number];
    laneSlide: [number, number, number];
    // 4. Pases
    passNodes: {
      id: number;
      x: number;
      y: number;
      isEnemy: boolean;
      radius: number;
      timer: number;
      maxTimer: number;
      phaseOffset: number;
    }[];
    ballX: number;
    ballY: number;
    passTrail: { active: boolean; sx: number; sy: number; tx: number; ty: number; t: number };
    nextNodeId: number;
    // 5. Portería (multi-ball accelerating)
    activeShots: KeeperShot[];
    nextShotId: number;
    shotCooldown: number;
    savesCount: number;
    diveZone: number;
    diveTimer: number;
    diveSuccess: boolean;
  }>({
    score: 0,
    timeLeft: ATTACK_DURATION,
    streak: 0,
    elapsed: 0,
    scrollY: 0,
    ballSpin: 0,
    shake: 0,
    hitstop: 0,
    pendingGameOver: false,
    pendingGameOverTimer: 0,
    pendingFailReason: '',
    feedbackText: '',
    feedbackColor: '#FFFFFF',
    feedbackTimer: 0,
    particles: Array.from({ length: 64 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.4,
      color: '#FFFFFF',
      size: 4,
    })),
    playerLane: 1,
    playerX: CANVAS_W / 2,
    defenders: [],
    spawnTimer: 0.95,
    keeperX: CANVAS_W / 2,
    keeperDir: 1,
    keeperDive: 0,
    keeperDiveTimer: 0,
    netRipple: 0,
    targetCorner: 0,
    targetX: 195,
    targetY: 112,
    barPos: 0.2,
    barDir: 1,
    shotAnim: {
      active: false,
      t: 0,
      sx: CANVAS_W / 2,
      sy: 330,
      tx: 195,
      ty: 112,
      goal: false,
    },
    kickerKickTimer: 0,
    attackers: [],
    laneFlash: [0, 0, 0],
    laneSlide: [0, 0, 0],
    passNodes: [],
    ballX: CANVAS_W / 2,
    ballY: CANVAS_H / 2,
    passTrail: { active: false, sx: 0, sy: 0, tx: 0, ty: 0, t: 0 },
    nextNodeId: 1,
    activeShots: [],
    nextShotId: 1,
    shotCooldown: 0.65,
    savesCount: 0,
    diveZone: -1,
    diveTimer: 0,
    diveSuccess: true,
  });

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 16) => {
    const pool = simRef.current.particles;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < count; i++) {
      if (!pool[i].active) {
        const angle = (Math.PI * 2 * spawned) / count + Math.random() * 0.4;
        const speed = 75 + Math.random() * 145;
        pool[i].active = true;
        pool[i].x = x;
        pool[i].y = y;
        pool[i].vx = Math.cos(angle) * speed;
        pool[i].vy = Math.sin(angle) * speed;
        pool[i].life = 0.32 + Math.random() * 0.25;
        pool[i].maxLife = pool[i].life;
        pool[i].color = color;
        pool[i].size = 3 + Math.random() * 4;
        spawned++;
      }
    }
  }, []);

  const showFeedback = useCallback((text: string, color: string) => {
    simRef.current.feedbackText = text;
    simRef.current.feedbackColor = color;
    simRef.current.feedbackTimer = 0.85;
  }, []);

  const placeNewAttackTarget = useCallback(() => {
    const corners = [
      { x: 185, y: 112 },
      { x: 455, y: 112 },
      { x: 185, y: 205 },
      { x: 455, y: 205 },
    ];
    const idx = Math.floor(Math.random() * corners.length);
    simRef.current.targetCorner = idx;
    simRef.current.targetX = corners[idx].x;
    simRef.current.targetY = corners[idx].y;
  }, []);

  const finishRun = useCallback((reason?: string) => {
    if (phaseRef.current === 'finished') return;
    phaseRef.current = 'finished';
    setPhase('finished');
    setHudScore(simRef.current.score);
    if (reason) setFailReason(reason);
    sfx.whistle();
    onCompleteRef.current(simRef.current.score);
  }, []);

  /**
   * Triggers sudden-death loss on first mistake (brief impact delay so the player sees why they lost).
   */
  const triggerSuddenDeath = useCallback(
    (reason: string, fxX: number, fxY: number) => {
      const s = simRef.current;
      if (s.pendingGameOver) return;
      s.pendingGameOver = true;
      s.pendingGameOverTimer = 0.36;
      s.pendingFailReason = reason;
      s.streak = 0;
      s.shake = 0.34;
      s.hitstop = 0.06;
      spawnBurst(fxX, fxY, '#FCA5A5', 22);
      showFeedback(reason, '#FCA5A5');
      sfx.miss();
    },
    [showFeedback, spawnBurst]
  );

  const resetSim = useCallback(() => {
    const s = simRef.current;
    s.score = 0;
    s.timeLeft = ATTACK_DURATION;
    s.streak = 0;
    s.elapsed = 0;
    s.scrollY = 0;
    s.ballSpin = 0;
    s.shake = 0;
    s.hitstop = 0;
    s.pendingGameOver = false;
    s.pendingGameOverTimer = 0;
    s.pendingFailReason = '';
    s.feedbackText = '';
    s.feedbackTimer = 0;
    s.particles.forEach((p) => (p.active = false));

    s.playerLane = 1;
    s.playerX = CANVAS_W / 2;
    s.defenders = [];
    s.spawnTimer = 0.9;

    s.keeperX = CANVAS_W / 2;
    s.keeperDir = 1;
    s.keeperDive = 0;
    s.keeperDiveTimer = 0;
    s.netRipple = 0;
    s.barPos = 0.15;
    s.barDir = 1;
    s.shotAnim.active = false;
    s.kickerKickTimer = 0;
    placeNewAttackTarget();

    s.attackers = [];
    s.laneFlash = [0, 0, 0];
    s.laneSlide = [0, 0, 0];

    s.passNodes = [];
    s.ballX = CANVAS_W / 2;
    s.ballY = CANVAS_H / 2;
    s.passTrail.active = false;
    s.nextNodeId = 1;

    s.activeShots = [];
    s.nextShotId = 1;
    s.shotCooldown = 0.55;
    s.savesCount = 0;
    s.diveZone = -1;
    s.diveTimer = 0;
    s.diveSuccess = true;

    setHudScore(0);
    setHudTime(ATTACK_DURATION);
    setHudStreak(0);
    setFailReason(null);
  }, [placeNewAttackTarget]);

  const startRun = useCallback(() => {
    resetSim();
    sfx.whistle();
    setPhase('playing');
    setRunId((r) => r + 1);
  }, [resetSim]);

  // Step-by-step movement for Regate (-1 left, +1 right ONLY — never direct lane jump)
  const stepRegateLane = useCallback(
    (delta: -1 | 1) => {
      const s = simRef.current;
      if (phaseRef.current !== 'playing' || type !== 'regate' || s.pendingGameOver) return;
      const nextLane = Math.max(0, Math.min(2, s.playerLane + delta));
      if (nextLane !== s.playerLane) {
        s.playerLane = nextLane;
        sfx.uiClick();
      }
    },
    [type]
  );

  // Defense tackle action per lane
  const handleDefenseLane = useCallback(
    (laneIdx: number) => {
      const s = simRef.current;
      if (phaseRef.current !== 'playing' || type !== 'defensa' || s.pendingGameOver) return;

      s.laneFlash[laneIdx] = 0.24;
      s.laneSlide[laneIdx] = 0.28;
      const zoneTop = 248;
      const zoneBottom = 338;
      const target = s.attackers.find(
        (a) => !a.resolved && a.lane === laneIdx && a.y >= zoneTop - 18 && a.y <= zoneBottom + 18
      );
      const laneCenters = [107, 320, 533];
      const laneX = laneCenters[laneIdx];

      if (target) {
        target.resolved = true;
        s.streak += 1;
        const pts = 45 + Math.min(5, s.streak) * 15;
        s.score += pts;
        s.hitstop = 0.04;
        spawnBurst(laneX, target.y, '#86EFAC', 18);
        showFeedback(`¡ROBO LIMPIO! +${pts}`, '#86EFAC');
        sfx.score();
      } else {
        triggerSuddenDeath('ENTRADA A DESTIEMPO', laneX, 290);
      }
    },
    [showFeedback, spawnBurst, triggerSuddenDeath, type]
  );

  const handleAttackShoot = useCallback(() => {
    const s = simRef.current;
    if (phaseRef.current !== 'playing' || type !== 'ataque' || s.shotAnim.active) return;

    const inGreen = s.barPos >= 0.38 && s.barPos <= 0.62;
    const inYellow = s.barPos >= 0.24 && s.barPos <= 0.76;
    const keeperBlocks = Math.abs(s.keeperX - s.targetX) < 58;

    let isGoal = false;
    if (inGreen && !keeperBlocks) {
      isGoal = true;
    } else if (inYellow && !keeperBlocks && Math.random() < 0.45) {
      isGoal = true;
    }

    s.kickerKickTimer = 0.25;
    s.keeperDive = s.targetX < s.keeperX ? -1 : 1;
    s.keeperDiveTimer = 0.35;

    s.shotAnim = {
      active: true,
      t: 0,
      sx: CANVAS_W / 2,
      sy: 325,
      tx: isGoal ? s.targetX : keeperBlocks ? s.keeperX : s.targetX + (s.targetX < 320 ? -55 : 55),
      ty: isGoal ? s.targetY : keeperBlocks ? 195 : 68,
      goal: isGoal,
    };

    sfx.kick();

    if (isGoal) {
      s.streak += 1;
      const mult = Math.min(5, s.streak);
      const pts = 60 * mult;
      s.score += pts;
      s.netRipple = 0.7;
      s.hitstop = 0.045;
      spawnBurst(s.targetX, s.targetY, '#FDE047', 24);
      showFeedback(`¡GOLAZO! x${mult} (+${pts})`, '#FDE047');
      sfx.goalFanfare();
    } else {
      s.streak = 0;
      s.shake = 0.18;
      showFeedback(keeperBlocks ? 'PARADA DEL PORTERO' : 'TIRO DESVIADO', '#FCA5A5');
      sfx.miss();
    }
  }, [showFeedback, spawnBurst, type]);

  const handleKeeperZone = useCallback(
    (zoneIdx: number) => {
      const s = simRef.current;
      if (phaseRef.current !== 'playing' || type !== 'porteria' || s.pendingGameOver) return;

      const col = zoneIdx % 3;
      const row = Math.floor(zoneIdx / 3);
      const zx = 170 + col * 150;
      const zy = 135 + row * 110;

      // Find an active shot in this zone (prefer the most urgent one)
      let hitIndex = -1;
      let lowestTimer = Infinity;
      for (let i = 0; i < s.activeShots.length; i++) {
        const sh = s.activeShots[i];
        if (sh.zone === zoneIdx && sh.timer < lowestTimer) {
          lowestTimer = sh.timer;
          hitIndex = i;
        }
      }

      s.diveZone = zoneIdx;
      s.diveTimer = 0.28;

      if (hitIndex >= 0) {
        s.activeShots.splice(hitIndex, 1);
        s.savesCount += 1;
        s.streak += 1;
        s.diveSuccess = true;
        const pts = 55 + Math.min(5, s.streak) * 15;
        s.score += pts;
        s.hitstop = 0.035;
        spawnBurst(zx, zy, '#86EFAC', 18);
        showFeedback(`¡PARADÓN! +${pts}`, '#86EFAC');
        sfx.save();
        // If no balls left on screen, keep pace snappy
        if (s.activeShots.length === 0) {
          s.shotCooldown = Math.min(s.shotCooldown, Math.max(0.18, 0.55 - s.savesCount * 0.015));
        }
      } else {
        s.diveSuccess = false;
        triggerSuddenDeath('¡TE TIRASTE SIN BALÓN!', zx, zy);
      }
    },
    [showFeedback, spawnBurst, triggerSuddenDeath, type]
  );

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (phaseRef.current === 'ready') {
        startRun();
        return;
      }
      if (phaseRef.current !== 'playing' || simRef.current.pendingGameOver) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
      const y = ((e.clientY - rect.top) / rect.height) * CANVAS_H;

      // IMPORTANT: Regate intentionally does NOT jump to a clicked lane!
      // Users use the explicit Left / Right arrow buttons or keyboard arrows so they move 1 lane at a time.
      if (type === 'regate') {
        return;
      }

      if (type === 'defensa') {
        const lane = x < CANVAS_W / 3 ? 0 : x < (CANVAS_W * 2) / 3 ? 1 : 2;
        handleDefenseLane(lane);
      } else if (type === 'ataque') {
        handleAttackShoot();
      } else if (type === 'pases') {
        const s = simRef.current;
        for (let i = s.passNodes.length - 1; i >= 0; i--) {
          const n = s.passNodes[i];
          const dist = Math.hypot(x - n.x, y - n.y);
          if (dist <= n.radius + 16) {
            if (!n.isEnemy) {
              s.streak += 1;
              const mult = Math.min(5, s.streak);
              const pts = 40 * mult;
              s.score += pts;
              s.passTrail = { active: true, sx: s.ballX, sy: s.ballY, tx: n.x, ty: n.y, t: 0 };
              s.ballX = n.x;
              s.ballY = n.y;
              spawnBurst(n.x, n.y, '#86EFAC', 16);
              showFeedback(`¡TIKI-TAKA! x${mult} (+${pts})`, '#86EFAC');
              sfx.score();
              s.passNodes.splice(i, 1);
            } else {
              s.passNodes.splice(i, 1);
              triggerSuddenDeath('¡INTERCEPTADO POR RIVAL!', n.x, n.y);
            }
            return;
          }
        }
      } else if (type === 'porteria') {
        if (x >= 80 && x <= 560 && y >= 70 && y <= 315) {
          const col = Math.min(2, Math.max(0, Math.floor((x - 95) / 150)));
          const row = y < 190 ? 0 : 1;
          handleKeeperZone(row * 3 + col);
        }
      }
    },
    [
      handleAttackShoot,
      handleDefenseLane,
      handleKeeperZone,
      showFeedback,
      spawnBurst,
      startRun,
      triggerSuddenDeath,
      type,
    ]
  );

  // Keyboard listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (phaseRef.current === 'playing') setPhase('paused');
        else if (phaseRef.current === 'paused') setPhase('playing');
        return;
      }
      if (phaseRef.current === 'ready' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        startRun();
        return;
      }
      if (phaseRef.current !== 'playing' || simRef.current.pendingGameOver) return;

      if (type === 'regate') {
        if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
          e.preventDefault();
          stepRegateLane(-1);
        } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
          e.preventDefault();
          stepRegateLane(1);
        }
      } else if (type === 'ataque') {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          handleAttackShoot();
        }
      } else if (type === 'defensa') {
        if (e.key === '1' || e.key === 'ArrowLeft') handleDefenseLane(0);
        else if (e.key === '2' || e.key === 'ArrowDown') handleDefenseLane(1);
        else if (e.key === '3' || e.key === 'ArrowRight') handleDefenseLane(2);
      } else if (type === 'porteria') {
        const idx = ['1', '2', '3', '4', '5', '6'].indexOf(e.key);
        if (idx >= 0) handleKeeperZone(idx);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAttackShoot, handleDefenseLane, handleKeeperZone, startRun, stepRegateLane, type]);

  // Main 60 FPS Simulation & 16-bit Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();
    let prevHudScore = -1;
    let prevHudTime = -1;
    let prevHudStreak = -1;

    const tick = (now: number) => {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(rawDt, 0.05);
      const s = simRef.current;

      if (phaseRef.current === 'playing') {
        if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 1.6);
        if (s.feedbackTimer > 0) s.feedbackTimer = Math.max(0, s.feedbackTimer - dt);

        // Update particles even during hitstop/game-over delay
        for (const p of s.particles) {
          if (!p.active) continue;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          if (p.life <= 0) p.active = false;
        }

        if (s.pendingGameOver) {
          s.pendingGameOverTimer -= dt;
          if (s.pendingGameOverTimer <= 0) {
            finishRun(s.pendingFailReason);
          }
        } else if (s.hitstop > 0) {
          s.hitstop = Math.max(0, s.hitstop - dt);
        } else {
          s.elapsed += dt;
          s.ballSpin += dt * 9;
          if (isTimedMode) {
            s.timeLeft = Math.max(0, s.timeLeft - dt);
          }

          if (type === 'regate') {
            const laneCenters = [107, 320, 533];
            const targetX = laneCenters[s.playerLane];
            s.playerX += (targetX - s.playerX) * Math.min(1, dt * 15);
            const scrollSpeed = 175 + s.elapsed * 7.5;
            s.scrollY = (s.scrollY + scrollSpeed * dt) % 72;

            s.spawnTimer -= dt;
            if (s.spawnTimer <= 0) {
              const lane = Math.floor(Math.random() * 3);
              const baseSpeed = 165 + Math.min(260, s.elapsed * 8.2);
              const mkDef = (ln: number) => ({
                lane: ln,
                y: -36,
                speed: baseSpeed,
                passed: false,
                skin: RIVAL_SKIN_COLORS[Math.floor(Math.random() * RIVAL_SKIN_COLORS.length)],
                hair: RIVAL_HAIR_COLORS[Math.floor(Math.random() * RIVAL_HAIR_COLORS.length)],
                phaseOffset: Math.random() * Math.PI * 2,
              });
              s.defenders.push(mkDef(lane));
              // Increasing chance of two-lane wall (always leaves 1 open lane)
              const doubleChance = Math.min(0.62, 0.22 + s.elapsed * 0.014);
              if (s.elapsed > 5 && Math.random() < doubleChance) {
                const lane2 = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
                s.defenders.push(mkDef(lane2));
              }
              s.spawnTimer = Math.max(0.42, 1.02 - s.elapsed * 0.017);
            }

            for (const d of s.defenders) {
              d.y += d.speed * dt;
              const dx = Math.abs(laneCenters[d.lane] - s.playerX);
              if (!d.passed && d.y > 300 && d.y < 352 && dx < 36) {
                d.passed = true;
                triggerSuddenDeath('¡ENTRADA RIVAL!', s.playerX, 322);
                break;
              } else if (!d.passed && d.y >= 360) {
                d.passed = true;
                s.streak += 1;
                const pts = 25 + Math.min(5, Math.floor(s.streak / 3)) * 10;
                s.score += pts;
                sfx.score();
              }
            }
            s.defenders = s.defenders.filter((d) => d.y < CANVAS_H + 55);
          } else if (type === 'ataque') {
            if (s.netRipple > 0) s.netRipple = Math.max(0, s.netRipple - dt * 1.4);
            if (s.kickerKickTimer > 0) s.kickerKickTimer = Math.max(0, s.kickerKickTimer - dt);
            if (s.keeperDiveTimer > 0) {
              s.keeperDiveTimer = Math.max(0, s.keeperDiveTimer - dt);
              if (s.keeperDiveTimer <= 0) s.keeperDive = 0;
            }

            const keeperSpeed = 135 + s.elapsed * 4.5;
            s.keeperX += s.keeperDir * keeperSpeed * dt;
            if (s.keeperX > 445) {
              s.keeperX = 445;
              s.keeperDir = -1;
            } else if (s.keeperX < 195) {
              s.keeperX = 195;
              s.keeperDir = 1;
            }

            const barSpeed = 1.15 + s.elapsed * 0.028;
            s.barPos += s.barDir * barSpeed * dt;
            if (s.barPos >= 1) {
              s.barPos = 1;
              s.barDir = -1;
            } else if (s.barPos <= 0) {
              s.barPos = 0;
              s.barDir = 1;
            }

            if (s.shotAnim.active) {
              s.shotAnim.t += dt * 3.1;
              if (s.shotAnim.t >= 1) {
                s.shotAnim.active = false;
                placeNewAttackTarget();
              }
            }
          } else if (type === 'defensa') {
            s.laneFlash = [
              Math.max(0, s.laneFlash[0] - dt),
              Math.max(0, s.laneFlash[1] - dt),
              Math.max(0, s.laneFlash[2] - dt),
            ];
            s.laneSlide = [
              Math.max(0, s.laneSlide[0] - dt),
              Math.max(0, s.laneSlide[1] - dt),
              Math.max(0, s.laneSlide[2] - dt),
            ];

            s.spawnTimer -= dt;
            if (s.spawnTimer <= 0) {
              const lane = Math.floor(Math.random() * 3);
              s.attackers.push({
                lane,
                y: -30,
                speed: 125 + Math.min(230, s.elapsed * 5.8),
                resolved: false,
                skin: RIVAL_SKIN_COLORS[Math.floor(Math.random() * RIVAL_SKIN_COLORS.length)],
                hair: RIVAL_HAIR_COLORS[Math.floor(Math.random() * RIVAL_HAIR_COLORS.length)],
                phaseOffset: Math.random() * Math.PI * 2,
              });
              s.spawnTimer = Math.max(0.46, 1.32 - s.elapsed * 0.022);
            }

            const laneCenters = [107, 320, 533];
            for (const a of s.attackers) {
              a.y += a.speed * dt;
              if (!a.resolved && a.y > 352) {
                a.resolved = true;
                triggerSuddenDeath('¡TE REGATEARON!', laneCenters[a.lane], 345);
                break;
              }
            }
            s.attackers = s.attackers.filter((a) => !a.resolved && a.y < CANVAS_H + 40);
          } else if (type === 'pases') {
            if (s.passTrail.active) {
              s.passTrail.t += dt * 4.5;
              if (s.passTrail.t >= 1) s.passTrail.active = false;
            }
            s.spawnTimer -= dt;
            if (s.spawnTimer <= 0 && s.passNodes.length < 5) {
              const isEnemy = s.passNodes.some((n) => !n.isEnemy) && Math.random() < 0.28;
              // Try to keep some separation between nodes
              let nx = 95 + Math.random() * (CANVAS_W - 190);
              let ny = 75 + Math.random() * (CANVAS_H - 150);
              for (let tries = 0; tries < 6; tries++) {
                const tooClose = s.passNodes.some((o) => Math.hypot(o.x - nx, o.y - ny) < 76);
                if (!tooClose) break;
                nx = 95 + Math.random() * (CANVAS_W - 190);
                ny = 75 + Math.random() * (CANVAS_H - 150);
              }
              const maxT = Math.max(1.05, 2.45 - s.elapsed * 0.036);
              s.passNodes.push({
                id: s.nextNodeId++,
                x: nx,
                y: ny,
                isEnemy,
                radius: 26,
                timer: maxT,
                maxTimer: maxT,
                phaseOffset: Math.random() * Math.PI * 2,
              });
              s.spawnTimer = Math.max(0.36, 0.92 - s.elapsed * 0.015);
            }

            for (let i = s.passNodes.length - 1; i >= 0; i--) {
              const n = s.passNodes[i];
              n.timer -= dt;
              if (n.timer <= 0) {
                s.passNodes.splice(i, 1);
                if (!n.isEnemy) {
                  triggerSuddenDeath('¡PASE PERDIDO!', n.x, n.y);
                  break;
                }
              }
            }
          } else if (type === 'porteria') {
            if (s.diveTimer > 0) s.diveTimer = Math.max(0, s.diveTimer - dt);

            // Progressive difficulty: shorter circles & up to 2-3 simultaneous balls
            const maxConcurrent =
              s.savesCount >= 14 || s.elapsed >= 24
                ? 3
                : s.savesCount >= 5 || s.elapsed >= 9
                ? 2
                : 1;

            s.shotCooldown -= dt;
            if (s.shotCooldown <= 0 && s.activeShots.length < maxConcurrent) {
              const usedZones = new Set(s.activeShots.map((sh) => sh.zone));
              const freeZones = [0, 1, 2, 3, 4, 5].filter((z) => !usedZones.has(z));
              if (freeZones.length > 0) {
                const chosen = freeZones[Math.floor(Math.random() * freeZones.length)];
                // Circle shrinks faster and faster as saves & time grow
                const circleDuration = Math.max(
                  0.52,
                  1.42 - s.savesCount * 0.038 - s.elapsed * 0.012
                );
                s.activeShots.push({
                  id: s.nextShotId++,
                  zone: chosen,
                  timer: circleDuration,
                  maxTimer: circleDuration,
                  spinOffset: Math.random() * Math.PI * 2,
                });
                sfx.kick();
              }
              // Cooldown between spawning new balls also accelerates
              s.shotCooldown = Math.max(0.28, 0.88 - s.savesCount * 0.025 - s.elapsed * 0.008);
            }

            for (let i = s.activeShots.length - 1; i >= 0; i--) {
              const sh = s.activeShots[i];
              sh.timer -= dt;
              if (sh.timer <= 0) {
                const col = sh.zone % 3;
                const row = Math.floor(sh.zone / 3);
                const cx = 95 + col * 150 + 75;
                const cy = 80 + row * 110 + 55;
                s.activeShots.splice(i, 1);
                triggerSuddenDeath('¡GOL EN CONTRA!', cx, cy);
                break;
              }
            }
          }

          // Check timed end condition (only Ataque)
          if (isTimedMode && s.timeLeft <= 0) {
            finishRun('Tiempo agotado');
          }

          // Throttled integer HUD updates
          const intTime = Math.ceil(s.timeLeft);
          if (s.score !== prevHudScore) {
            prevHudScore = s.score;
            setHudScore(s.score);
          }
          if (isTimedMode && intTime !== prevHudTime) {
            prevHudTime = intTime;
            setHudTime(intTime);
          }
          if (s.streak !== prevHudStreak) {
            prevHudStreak = s.streak;
            setHudStreak(s.streak);
          }
        }
      }

      // === RENDER 16-BIT 2D CANVAS ===
      ctx.save();
      if (s.shake > 0) {
        const mag = s.shake * 14;
        ctx.translate((Math.random() * 2 - 1) * mag, (Math.random() * 2 - 1) * mag);
      }

      // Scrolling mowed grass stripes (Regate scrolls for speed feel, others static)
      const stripeH = 36;
      const offsetY = type === 'regate' ? s.scrollY : 0;
      for (let y = -stripeH * 2; y < CANVAS_H + stripeH; y += stripeH) {
        const drawY = y + offsetY;
        const stripeIdx = Math.floor((y + stripeH * 2) / stripeH);
        ctx.fillStyle = stripeIdx % 2 === 0 ? '#1B6E3A' : '#166132';
        ctx.fillRect(0, drawY, CANVAS_W, stripeH + 1);
      }

      if (type === 'regate') {
        // Pitch outer sidelines & animated dashed lane dividers
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(14, CANVAS_H);
        ctx.moveTo(CANVAS_W - 14, 0);
        ctx.lineTo(CANVAS_W - 14, CANVAS_H);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255,255,255,0.32)';
        ctx.lineWidth = 2;
        ctx.setLineDash([14, 14]);
        ctx.lineDashOffset = -s.scrollY;
        ctx.beginPath();
        ctx.moveTo(CANVAS_W / 3, 0);
        ctx.lineTo(CANVAS_W / 3, CANVAS_H);
        ctx.moveTo((CANVAS_W * 2) / 3, 0);
        ctx.lineTo((CANVAS_W * 2) / 3, CANVAS_H);
        ctx.stroke();
        ctx.setLineDash([]);

        // Highlight active lane subtly
        ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        ctx.fillRect(s.playerLane * (CANVAS_W / 3), 0, CANVAS_W / 3, CANVAS_H);

        // Opposing defenders running towards player
        const laneCenters = [107, 320, 533];
        for (const d of s.defenders) {
          const x = laneCenters[d.lane];
          const nearPlayer = d.y > 270 && d.y < 345 && Math.abs(x - s.playerX) < 55;
          drawRunnerPlayer(ctx, {
            x,
            y: d.y,
            primaryColor: '#DC2626',
            secondaryColor: '#FFFFFF',
            shortsColor: '#111827',
            skinColor: d.skin,
            hairColor: d.hair,
            facing: 'down',
            animPhase: s.elapsed * 13 + d.phaseOffset,
            scale: 1.05,
            sliding: nearPlayer,
          });
        }

        // Dribbling soccer ball slightly ahead of player's feet
        const dribbleOffset = Math.sin(s.elapsed * 14) * 5;
        drawSoccerBall(ctx, s.playerX + dribbleOffset, 286, 8.5, s.ballSpin);

        // Player sprite running upfield with club kit
        drawRunnerPlayer(ctx, {
          x: s.playerX,
          y: 328,
          primaryColor: clubPrimaryColor,
          secondaryColor: clubSecondaryColor,
          shortsColor: '#0F172A',
          facing: 'up',
          animPhase: s.elapsed * 15,
          scale: 1.12,
          jerseyNumber: '10',
        });
      } else if (type === 'ataque') {
        // Stadium stands & sky backdrop
        ctx.fillStyle = '#0D2419';
        ctx.fillRect(0, 0, CANVAS_W, 82);
        // Crowd pixel dots
        for (let cx = 12; cx < CANVAS_W; cx += 16) {
          ctx.fillStyle = (cx / 16) % 3 === 0 ? clubPrimaryColor : (cx / 16) % 2 === 0 ? '#E2E8F0' : '#FDE047';
          ctx.fillRect(cx, 16 + ((cx * 7) % 28), 6, 6);
        }
        // Advertising boards
        ctx.fillStyle = '#14532D';
        ctx.fillRect(0, 62, CANVAS_W, 20);
        ctx.fillStyle = '#FDE047';
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillText('FOOTBITO ARENA   ·   ENTRENAMIENTO DE DEFINICIÓN   ·   FOOTBITO ARENA', 36, 76);

        // Penalty box grass lines
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(75, 250, 490, 125);
        // Penalty spot
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(CANVAS_W / 2, 322, 4, 0, Math.PI * 2);
        ctx.fill();

        // Goal frame with ripple
        drawGoalFrame(ctx, 140, 74, 360, 176, s.netRipple);

        // Target bullseye with pulse
        const pulse = Math.sin(s.elapsed * 8) * 2.5;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
        ctx.beginPath();
        ctx.arc(s.targetX, s.targetY, 28 + pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(s.targetX, s.targetY, 21, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.arc(s.targetX, s.targetY, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(s.targetX, s.targetY, 5, 0, Math.PI * 2);
        ctx.fill();

        // Articulated Goalkeeper
        drawGoalkeeperSprite(ctx, s.keeperX, 206, s.keeperDive, s.elapsed * 8);

        // Striker standing just behind penalty spot
        drawRunnerPlayer(ctx, {
          x: CANVAS_W / 2 - 34,
          y: 318 - (s.kickerKickTimer > 0 ? 6 : 0),
          primaryColor: clubPrimaryColor,
          secondaryColor: clubSecondaryColor,
          facing: 'up',
          animPhase: s.kickerKickTimer > 0 ? 1.4 : s.elapsed * 4,
          scale: 0.95,
          jerseyNumber: '9',
        });

        // Precision Power Bar
        const barX = 120;
        const barY = 354;
        const barW = 400;
        const barH = 22;
        ctx.fillStyle = '#0B1410';
        ctx.fillRect(barX - 4, barY - 4, barW + 8, barH + 8);
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(barX, barY, barW, barH);
        ctx.fillStyle = '#EAB308';
        ctx.fillRect(barX + barW * 0.24, barY, barW * 0.52, barH);
        ctx.fillStyle = '#22C55E';
        ctx.fillRect(barX + barW * 0.38, barY, barW * 0.24, barH);

        // Marker
        const mx = barX + s.barPos * barW;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(mx - 4, barY - 6, 8, barH + 12);
        ctx.strokeStyle = '#14201A';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(mx - 4, barY - 6, 8, barH + 12);

        // Ball (resting or flying with trail)
        let bx = CANVAS_W / 2;
        let by = 320;
        let bRad = 11.5;
        if (s.shotAnim.active) {
          const t = s.shotAnim.t;
          bx = s.shotAnim.sx + (s.shotAnim.tx - s.shotAnim.sx) * t;
          by = s.shotAnim.sy + (s.shotAnim.ty - s.shotAnim.sy) * t - Math.sin(t * Math.PI) * 44;
          bRad = 11.5 - t * 4;
          // Shot vapor trail
          ctx.strokeStyle = s.shotAnim.goal ? 'rgba(253, 224, 71, 0.7)' : 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(s.shotAnim.sx, s.shotAnim.sy);
          ctx.quadraticCurveTo(
            (s.shotAnim.sx + bx) / 2,
            (s.shotAnim.sy + by) / 2 - 22,
            bx,
            by
          );
          ctx.stroke();
        }
        drawSoccerBall(ctx, bx, by, bRad, s.ballSpin * 1.4, !s.shotAnim.active);
      } else if (type === 'defensa') {
        // Tackle Zone Band
        ctx.fillStyle = 'rgba(253, 224, 71, 0.2)';
        ctx.fillRect(0, 248, CANVAS_W, 90);
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 248);
        ctx.lineTo(CANVAS_W, 248);
        ctx.moveTo(0, 338);
        ctx.lineTo(CANVAS_W, 338);
        ctx.stroke();

        ctx.fillStyle = '#FEF9C3';
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.fillText('ZONA DE ENTRADA (CORTA AL RIVAL AQUÍ)', 14, 240);

        ctx.strokeStyle = 'rgba(255,255,255,0.24)';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 10]);
        ctx.beginPath();
        ctx.moveTo(CANVAS_W / 3, 0);
        ctx.lineTo(CANVAS_W / 3, CANVAS_H);
        ctx.moveTo((CANVAS_W * 2) / 3, 0);
        ctx.lineTo((CANVAS_W * 2) / 3, CANVAS_H);
        ctx.stroke();
        ctx.setLineDash([]);

        const laneCenters = [107, 320, 533];
        for (let i = 0; i < 3; i++) {
          if (s.laneFlash[i] > 0) {
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            ctx.fillRect(i * (CANVAS_W / 3), 248, CANVAS_W / 3, 90);
          }
          // Club defender waiting or sliding in lane
          drawRunnerPlayer(ctx, {
            x: laneCenters[i],
            y: 306,
            primaryColor: clubPrimaryColor,
            secondaryColor: clubSecondaryColor,
            facing: 'up',
            animPhase: s.elapsed * 4 + i,
            scale: 1.0,
            sliding: s.laneSlide[i] > 0,
            jerseyNumber: `${i + 2}`,
          });
          // Key hint pill
          ctx.fillStyle = 'rgba(11, 20, 16, 0.8)';
          ctx.fillRect(laneCenters[i] - 13, 344, 26, 18);
          ctx.fillStyle = '#FDE047';
          ctx.font = '700 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`${i + 1}`, laneCenters[i], 357);
          ctx.textAlign = 'left';
        }

        // Incoming opposing attackers dribbling ball towards defense
        for (const a of s.attackers) {
          const x = laneCenters[a.lane];
          drawRunnerPlayer(ctx, {
            x,
            y: a.y - 6,
            primaryColor: '#DC2626',
            secondaryColor: '#FEF08A',
            shortsColor: '#1E293B',
            skinColor: a.skin,
            hairColor: a.hair,
            facing: 'down',
            animPhase: s.elapsed * 13 + a.phaseOffset,
            scale: 1.04,
          });
          drawSoccerBall(ctx, x + Math.sin(s.elapsed * 11 + a.phaseOffset) * 4, a.y + 22, 7.5, s.ballSpin);
        }
      } else if (type === 'pases') {
        // Crisp top-down midfield markings
        ctx.strokeStyle = 'rgba(255,255,255,0.42)';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(18, 18, CANVAS_W - 36, CANVAS_H - 36);
        ctx.beginPath();
        ctx.arc(CANVAS_W / 2, CANVAS_H / 2, 58, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(CANVAS_W / 2, 18);
        ctx.lineTo(CANVAS_W / 2, CANVAS_H - 18);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath();
        ctx.arc(CANVAS_W / 2, CANVAS_H / 2, 4, 0, Math.PI * 2);
        ctx.fill();

        // Pass trail
        if (s.passTrail.active) {
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 4;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(s.passTrail.sx, s.passTrail.sy);
          ctx.lineTo(s.passTrail.tx, s.passTrail.ty);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Teammate & Enemy footballer tokens with countdown ring
        for (const n of s.passNodes) {
          const ratio = Math.max(0, n.timer / n.maxTimer);
          const ringColor = n.isEnemy
            ? '#FCA5A5'
            : ratio < 0.35
            ? '#EF4444'
            : ratio < 0.65
            ? '#FACC15'
            : '#86EFAC';

          // Outer subtle backdrop halo
          ctx.fillStyle = n.isEnemy ? 'rgba(220, 38, 38, 0.16)' : 'rgba(134, 239, 172, 0.14)';
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 9, 0, Math.PI * 2);
          ctx.fill();

          // Shrinking arc ring
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
          ctx.stroke();

          drawTopDownPlayer(
            ctx,
            n.x,
            n.y,
            clubPrimaryColor,
            clubSecondaryColor,
            n.isEnemy,
            s.elapsed * 9 + n.phaseOffset
          );
        }

        // Ball with spin
        drawSoccerBall(ctx, s.ballX, s.ballY, 9, s.ballSpin);
      } else if (type === 'porteria') {
        // Stadium stands strip
        ctx.fillStyle = '#0D2419';
        ctx.fillRect(0, 0, CANVAS_W, 80);
        for (let cx = 14; cx < CANVAS_W; cx += 18) {
          ctx.fillStyle = (cx / 18) % 2 === 0 ? '#94A3B8' : '#FDE047';
          ctx.fillRect(cx, 14 + ((cx * 5) % 26), 6, 6);
        }
        ctx.fillStyle = '#14532D';
        ctx.fillRect(0, 58, CANVAS_W, 22);

        // Goal Frame (6 zones)
        drawGoalFrame(ctx, 95, 80, 450, 220, 0);

        for (let z = 0; z < 6; z++) {
          const col = z % 3;
          const row = Math.floor(z / 3);
          const zx = 95 + col * 150;
          const zy = 80 + row * 110;
          const cx = zx + 75;
          const cy = zy + 55;

          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(zx, zy, 150, 110);

          // Dive highlight & flying gloves
          if (s.diveTimer > 0 && s.diveZone === z) {
            ctx.fillStyle = s.diveSuccess
              ? 'rgba(134, 239, 172, 0.32)'
              : 'rgba(252, 165, 165, 0.35)';
            ctx.fillRect(zx + 3, zy + 3, 144, 104);
            drawKeeperGloves(ctx, cx, cy, s.diveTimer / 0.28);
          }

          // Zone number
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.font = '700 13px "JetBrains Mono", monospace';
          ctx.fillText(`${z + 1}`, zx + 10, zy + 22);
        }

        // Draw all active incoming shots (supports multiple simultaneous balls!)
        for (const sh of s.activeShots) {
          const col = sh.zone % 3;
          const row = Math.floor(sh.zone / 3);
          const cx = 95 + col * 150 + 75;
          const cy = 80 + row * 110 + 55;
          const pct = Math.max(0, sh.timer / sh.maxTimer);

          const ringColor = pct < 0.32 ? '#EF4444' : pct < 0.62 ? '#F97316' : '#FACC15';
          const bgTint = pct < 0.32 ? 'rgba(239, 68, 68, 0.28)' : 'rgba(250, 204, 21, 0.18)';

          ctx.fillStyle = bgTint;
          ctx.fillRect(95 + col * 150 + 4, 80 + row * 110 + 4, 142, 102);

          // Closing target ring
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(cx, cy, 16 + pct * 32, 0, Math.PI * 2);
          ctx.stroke();

          // Growing soccer ball flying towards camera
          const ballR = 11 + (1 - pct) * 11;
          drawSoccerBall(ctx, cx, cy, ballR, s.ballSpin * 1.4 + sh.spinOffset, false);
        }

        // Bottom goalkeeper silhouette perspective cue
        ctx.fillStyle = 'rgba(11, 20, 16, 0.55)';
        ctx.fillRect(170, 326, 300, 26);
        ctx.fillStyle = '#D1FAE5';
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(
          `BALONES ACTIVOS: ${s.activeShots.length} · PARADAS: ${s.savesCount}`,
          CANVAS_W / 2,
          343
        );
        ctx.textAlign = 'left';
      }

      // Draw pooled particles
      for (const p of s.particles) {
        if (!p.active) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;

      // Floating action feedback banner
      if (s.feedbackTimer > 0 && s.feedbackText) {
        ctx.fillStyle = 'rgba(11, 20, 16, 0.86)';
        ctx.fillRect(CANVAS_W / 2 - 155, 16, 310, 32);
        ctx.strokeStyle = s.feedbackColor;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(CANVAS_W / 2 - 155, 16, 310, 32);
        ctx.fillStyle = s.feedbackColor;
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(s.feedbackText, CANVAS_W / 2, 37);
        ctx.textAlign = 'left';
      }

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    clubPrimaryColor,
    clubSecondaryColor,
    finishRun,
    isTimedMode,
    placeNewAttackTarget,
    runId,
    showFeedback,
    spawnBurst,
    triggerSuddenDeath,
    type,
  ]);

  const attemptsRemainingAfterThis = Math.max(
    0,
    3 - (attemptsUsed + (phase === 'finished' ? 1 : 0))
  );

  const modalContent = (
    <div
      className="fixed inset-0 z-[75] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-label={`Minijuego de ${meta.name}`}
    >
      <div className="w-full max-w-2xl max-h-[94dvh] flex flex-col bg-[#101C16] border border-[#2A3F34] dark:border-[#94C5A5]/30 rounded-xl overflow-hidden text-white shadow-2xl">
        {/* Top Arcade HUD Bar */}
        <div className="shrink-0 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-4 py-2.5 sm:py-3 bg-[#0B1410] border-b border-[#24372D]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-display text-xl sm:text-2xl font-bold tracking-wide text-white whitespace-nowrap">
              {meta.name}
            </span>
            <span className="text-xs text-[#9BB0A4] hidden sm:inline truncate">
              {meta.mainPositions.join(' / ')}
            </span>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 font-mono tabular-nums text-xs sm:text-sm">
            <div>
              <span className="text-[10px] sm:text-[11px] text-[#8DA497] mr-1">PTS</span>
              <span className="font-bold text-[#FDE047]" data-testid="minigame-score">
                {hudScore}
              </span>
            </div>
            {isTimedMode ? (
              <div>
                <span className="text-[10px] sm:text-[11px] text-[#8DA497] mr-1">TIEMPO</span>
                <span className={`font-bold ${hudTime <= 7 ? 'text-[#FCA5A5]' : 'text-white'}`}>
                  {hudTime}s
                </span>
              </div>
            ) : (
              <span className="text-[10px] sm:text-[11px] px-2 py-0.5 rounded bg-[#1B2D24] text-[#FCA5A5] font-semibold whitespace-nowrap">
                1 FALLO = FIN
              </span>
            )}
            {hudStreak > 1 && (
              <div className="text-[#86EFAC] font-bold">x{Math.min(5, hudStreak)}</div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
              className="p-2 rounded-lg text-[#9BB0A4] hover:text-white hover:bg-[#1B2D24] transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            {phase === 'playing' && (
              <button
                type="button"
                onClick={() => setPhase('paused')}
                aria-label="Pausar minijuego"
                className="p-2 rounded-lg text-[#9BB0A4] hover:text-white hover:bg-[#1B2D24] transition-colors cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar minijuego"
              className="p-2 rounded-lg text-[#9BB0A4] hover:text-white hover:bg-[#1B2D24] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Canvas Arena */}
        <div className="relative bg-[#143D23] flex-1 min-h-0 flex items-center justify-center overflow-hidden">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={handleCanvasPointerDown}
            data-testid="minigame-canvas"
            className={`w-full max-h-[52dvh] sm:max-h-none h-auto object-contain block touch-none select-none ${
              type === 'regate' ? 'cursor-default' : 'cursor-pointer'
            }`}
          />

          {/* Ready State Overlay */}
          {phase === 'ready' && (
            <div className="absolute inset-0 bg-[#0B1410]/88 flex flex-col items-center justify-center p-5 text-center">
              <h3 className="font-display text-3xl sm:text-4xl font-bold tracking-wide text-white">
                Entrenamiento: {meta.name}
              </h3>
              <p className="mt-2 max-w-md text-xs sm:text-sm text-[#C4D4CA] leading-relaxed">
                {meta.shortDesc}
              </p>
              <p className="mt-2.5 text-xs font-mono text-[#86EFAC]">
                Controles: {meta.controlsHint}
              </p>
              <div className="mt-5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={startRun}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  {isPracticeMode
                    ? 'Empezar Práctica'
                    : `Empezar Intento ${Math.min(3, attemptsUsed + 1)}/3`}
                </button>
              </div>
            </div>
          )}

          {/* Paused Overlay */}
          {phase === 'paused' && (
            <div className="absolute inset-0 bg-[#0B1410]/88 flex flex-col items-center justify-center p-6 text-center">
              <h3 className="font-display text-3xl font-bold text-white">En Pausa</h3>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setPhase('playing')}
                  className="px-5 py-2.5 bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  Reanudar
                </button>
                <button
                  type="button"
                  onClick={() => finishRun('Intento finalizado manualmente')}
                  className="px-5 py-2.5 bg-[#1F3128] hover:bg-[#2A4236] text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  Finalizar y Guardar ({hudScore} pts)
                </button>
              </div>
            </div>
          )}

          {/* Finished Summary Overlay */}
          {phase === 'finished' && (
            <div className="absolute inset-0 bg-[#0B1410]/92 flex flex-col items-center justify-center p-5 text-center">
              <p className="text-xs font-mono text-[#FCA5A5]">
                {failReason ? failReason.toUpperCase() : 'SESIÓN COMPLETADA'}
              </p>
              <h3 className="mt-1 font-display text-4xl font-bold text-white">
                {hudScore} puntos
              </h3>
              <p className="mt-2 text-xs sm:text-sm text-[#B8C9BF]">
                {isPracticeMode ? (
                  <>
                    Modo práctica · Sin impacto en el ranking competitivo
                  </>
                ) : (
                  <>
                    Mejor marca de la jornada:{' '}
                    <strong className="text-[#FDE047] font-mono">
                      {Math.max(bestToday, hudScore)}
                    </strong>
                    {' · '}
                    Intentos restantes:{' '}
                    <strong className="text-white font-mono">{attemptsRemainingAfterThis}/3</strong>
                  </>
                )}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                {(isPracticeMode || attemptsRemainingAfterThis > 0) && (
                  <button
                    type="button"
                    onClick={startRun}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1F3128] hover:bg-[#2A4236] text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    {isPracticeMode ? 'Practicar de nuevo' : 'Otro Intento'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  Volver al Ranking
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Dedicated Tactile Arcade Controls (prevents direct lane teleport in Regate & boosts mobile playability) */}
        {type === 'regate' && (
          <div className="shrink-0 px-3 sm:px-4 py-2.5 sm:py-3 bg-[#0E1914] border-t border-[#24372D] grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={phase !== 'playing'}
              onPointerDown={(e) => {
                e.preventDefault();
                stepRegateLane(-1);
              }}
              className="py-3 sm:py-3.5 px-4 min-h-[48px] rounded-xl bg-[#1A2E24] active:bg-[#15803D] hover:bg-[#223B2E] border border-[#2F4A3D] disabled:opacity-40 flex items-center justify-center gap-2 text-sm sm:text-base font-bold text-white touch-manipulation select-none cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5 sm:w-6 sm:h-6" />
              Izquierda
            </button>
            <button
              type="button"
              disabled={phase !== 'playing'}
              onPointerDown={(e) => {
                e.preventDefault();
                stepRegateLane(1);
              }}
              className="py-3 sm:py-3.5 px-4 min-h-[48px] rounded-xl bg-[#1A2E24] active:bg-[#15803D] hover:bg-[#223B2E] border border-[#2F4A3D] disabled:opacity-40 flex items-center justify-center gap-2 text-sm sm:text-base font-bold text-white touch-manipulation select-none cursor-pointer"
            >
              Derecha
              <ArrowRight className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </div>
        )}

        {type === 'defensa' && (
          <div className="shrink-0 px-3 sm:px-4 py-2.5 sm:py-3 bg-[#0E1914] border-t border-[#24372D] grid grid-cols-3 gap-2.5">
            {['Carril 1', 'Carril 2', 'Carril 3'].map((label, idx) => (
              <button
                key={label}
                type="button"
                disabled={phase !== 'playing'}
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleDefenseLane(idx);
                }}
                className="py-3 px-2 min-h-[48px] rounded-xl bg-[#1A2E24] active:bg-[#15803D] hover:bg-[#223B2E] border border-[#2F4A3D] disabled:opacity-40 text-xs sm:text-sm font-bold text-white touch-manipulation select-none cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {type === 'ataque' && (
          <div className="shrink-0 px-3 sm:px-4 py-2.5 sm:py-3 bg-[#0E1914] border-t border-[#24372D]">
            <button
              type="button"
              disabled={phase !== 'playing'}
              onPointerDown={(e) => {
                e.preventDefault();
                handleAttackShoot();
              }}
              className="w-full py-3 px-4 min-h-[48px] rounded-xl bg-[#15803D] active:bg-[#16A34A] hover:bg-[#166534] disabled:opacity-40 flex items-center justify-center gap-2 text-sm sm:text-base font-bold text-white touch-manipulation select-none cursor-pointer"
            >
              <Target className="w-5 h-5" />
              CHUTAR A PUERTA
            </button>
          </div>
        )}

        {/* Bottom Controls Strip */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 sm:py-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] bg-[#0B1410] border-t border-[#24372D] text-xs text-[#9BB0A4]">
          <span className="truncate">{meta.controlsHint}</span>
          {phase === 'playing' && (
            <button
              type="button"
              onClick={() => finishRun('Intento finalizado manualmente')}
              className="text-[#FDE047] hover:underline font-medium cursor-pointer shrink-0"
            >
              Terminar intento ahora
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
