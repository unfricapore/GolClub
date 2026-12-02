import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import type { MinigameType } from '../types/game';
import { MINIGAME_META } from '../engine/calculations';
import { isAudioMuted, setAudioMuted, sfx } from '../components/AudioFx';

interface MinigameCanvasModalProps {
  type: MinigameType;
  attemptsUsed: number;
  bestToday: number;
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

const CANVAS_W = 640;
const CANVAS_H = 400;
const GAME_DURATION = 32; // seconds

export const MinigameCanvasModal: React.FC<MinigameCanvasModalProps> = ({
  type,
  attemptsUsed,
  bestToday,
  clubPrimaryColor,
  clubSecondaryColor,
  onComplete,
  onClose,
}) => {
  const meta = MINIGAME_META[type];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'finished'>('ready');
  const [hudScore, setHudScore] = useState(0);
  const [hudTime, setHudTime] = useState(GAME_DURATION);
  const [hudLives, setHudLives] = useState(3);
  const [hudStreak, setHudStreak] = useState(0);
  const [muted, setMuted] = useState(isAudioMuted());
  const [runId, setRunId] = useState(0);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setAudioMuted(next);
  };

  // Shared mutable simulation ref so 60fps loop never triggers React re-renders per frame
  const simRef = useRef<{
    score: number;
    timeLeft: number;
    lives: number;
    streak: number;
    elapsed: number;
    shake: number;
    hitstop: number;
    feedbackText: string;
    feedbackColor: string;
    feedbackTimer: number;
    particles: Particle[];
    // Game-specific state:
    // 1. Regate
    playerLane: number;
    playerX: number;
    invuln: number;
    defenders: { lane: number; y: number; speed: number; passed: boolean }[];
    spawnTimer: number;
    // 2. Ataque
    keeperX: number;
    keeperDir: number;
    targetCorner: number; // 0..3
    targetX: number;
    targetY: number;
    barPos: number; // 0..1
    barDir: number;
    shotAnim: { active: boolean; t: number; sx: number; sy: number; tx: number; ty: number; goal: boolean };
    // 3. Defensa
    attackers: { lane: number; y: number; speed: number; resolved: boolean }[];
    laneFlash: [number, number, number];
    // 4. Pases
    passNodes: {
      id: number;
      x: number;
      y: number;
      isEnemy: boolean;
      radius: number;
      timer: number;
      maxTimer: number;
    }[];
    ballX: number;
    ballY: number;
    passTrail: { active: boolean; sx: number; sy: number; tx: number; ty: number; t: number };
    nextNodeId: number;
    // 5. Portería
    shotZone: number; // 0..5 or -1
    shotTelegraphTimer: number;
    shotTelegraphMax: number;
    shotCooldown: number;
    diveZone: number;
    diveTimer: number;
  }>({
    score: 0,
    timeLeft: GAME_DURATION,
    lives: 3,
    streak: 0,
    elapsed: 0,
    shake: 0,
    hitstop: 0,
    feedbackText: '',
    feedbackColor: '#FFFFFF',
    feedbackTimer: 0,
    particles: Array.from({ length: 48 }, () => ({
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
    invuln: 0,
    defenders: [],
    spawnTimer: 1.1,
    keeperX: CANVAS_W / 2,
    keeperDir: 1,
    targetCorner: 0,
    targetX: 195,
    targetY: 112,
    barPos: 0.2,
    barDir: 1,
    shotAnim: { active: false, t: 0, sx: CANVAS_W / 2, sy: 330, tx: 195, ty: 112, goal: false },
    attackers: [],
    laneFlash: [0, 0, 0],
    passNodes: [],
    ballX: CANVAS_W / 2,
    ballY: CANVAS_H / 2,
    passTrail: { active: false, sx: 0, sy: 0, tx: 0, ty: 0, t: 0 },
    nextNodeId: 1,
    shotZone: -1,
    shotTelegraphTimer: 0,
    shotTelegraphMax: 1.4,
    shotCooldown: 0.9,
    diveZone: -1,
    diveTimer: 0,
  });

  const spawnBurst = useCallback((x: number, y: number, color: string, count = 14) => {
    const pool = simRef.current.particles;
    let spawned = 0;
    for (let i = 0; i < pool.length && spawned < count; i++) {
      if (!pool[i].active) {
        const angle = (Math.PI * 2 * spawned) / count + Math.random() * 0.4;
        const speed = 70 + Math.random() * 140;
        pool[i].active = true;
        pool[i].x = x;
        pool[i].y = y;
        pool[i].vx = Math.cos(angle) * speed;
        pool[i].vy = Math.sin(angle) * speed;
        pool[i].life = 0.35 + Math.random() * 0.25;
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
    simRef.current.feedbackTimer = 0.75;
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

  const resetSim = useCallback(() => {
    const s = simRef.current;
    s.score = 0;
    s.timeLeft = GAME_DURATION;
    s.lives = 3;
    s.streak = 0;
    s.elapsed = 0;
    s.shake = 0;
    s.hitstop = 0;
    s.feedbackText = '';
    s.feedbackTimer = 0;
    s.particles.forEach((p) => (p.active = false));

    s.playerLane = 1;
    s.playerX = CANVAS_W / 2;
    s.invuln = 0;
    s.defenders = [];
    s.spawnTimer = 1.05;

    s.keeperX = CANVAS_W / 2;
    s.keeperDir = 1;
    s.barPos = 0.15;
    s.barDir = 1;
    s.shotAnim.active = false;
    placeNewAttackTarget();

    s.attackers = [];
    s.laneFlash = [0, 0, 0];

    s.passNodes = [];
    s.ballX = CANVAS_W / 2;
    s.ballY = CANVAS_H / 2;
    s.passTrail.active = false;
    s.nextNodeId = 1;

    s.shotZone = -1;
    s.shotTelegraphTimer = 0;
    s.shotTelegraphMax = 1.45;
    s.shotCooldown = 0.85;
    s.diveZone = -1;
    s.diveTimer = 0;

    setHudScore(0);
    setHudTime(GAME_DURATION);
    setHudLives(3);
    setHudStreak(0);
  }, [placeNewAttackTarget]);

  const startRun = useCallback(() => {
    resetSim();
    sfx.whistle();
    setPhase('playing');
    setRunId((r) => r + 1);
  }, [resetSim]);

  const finishRun = useCallback(() => {
    if (phaseRef.current === 'finished') return;
    phaseRef.current = 'finished';
    setPhase('finished');
    setHudScore(simRef.current.score);
    sfx.whistle();
    onCompleteRef.current(simRef.current.score);
  }, []);

  // Unified action handlers for all 5 games
  const handleLaneAction = useCallback(
    (laneIdx: number) => {
      const s = simRef.current;
      if (phaseRef.current !== 'playing') return;

      if (type === 'regate') {
        s.playerLane = Math.max(0, Math.min(2, laneIdx));
        sfx.uiClick();
      } else if (type === 'defensa') {
        s.laneFlash[laneIdx] = 0.22;
        const zoneTop = 250;
        const zoneBottom = 335;
        const target = s.attackers.find(
          (a) => !a.resolved && a.lane === laneIdx && a.y >= zoneTop - 16 && a.y <= zoneBottom + 16
        );
        const laneCenters = [107, 320, 533];
        const laneX = laneCenters[laneIdx];
        if (target) {
          target.resolved = true;
          s.streak += 1;
          const pts = 45 + Math.min(5, s.streak) * 15;
          s.score += pts;
          s.hitstop = 0.04;
          spawnBurst(laneX, target.y, '#86EFAC', 16);
          showFeedback(`¡ROBO LIMPIO! +${pts}`, '#86EFAC');
          sfx.score();
        } else {
          s.streak = 0;
          s.lives = Math.max(0, s.lives - 1);
          s.shake = 0.25;
          spawnBurst(laneX, 290, '#FCA5A5', 12);
          showFeedback('FALTA / A DESTIEMPO', '#FCA5A5');
          sfx.miss();
        }
      }
    },
    [showFeedback, spawnBurst, type]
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

    s.shotAnim = {
      active: true,
      t: 0,
      sx: CANVAS_W / 2,
      sy: 332,
      tx: isGoal ? s.targetX : keeperBlocks ? s.keeperX : s.targetX + (s.targetX < 320 ? -55 : 55),
      ty: isGoal ? s.targetY : keeperBlocks ? 195 : 70,
      goal: isGoal,
    };

    sfx.kick();

    if (isGoal) {
      s.streak += 1;
      const mult = Math.min(5, s.streak);
      const pts = 60 * mult;
      s.score += pts;
      s.hitstop = 0.045;
      spawnBurst(s.targetX, s.targetY, '#FDE047', 22);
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
      if (phaseRef.current !== 'playing' || type !== 'porteria') return;
      s.diveZone = zoneIdx;
      s.diveTimer = 0.28;

      const col = zoneIdx % 3;
      const row = Math.floor(zoneIdx / 3);
      const zx = 170 + col * 150;
      const zy = 135 + row * 110;

      if (s.shotZone === zoneIdx) {
        s.streak += 1;
        const pts = 55 + Math.min(5, s.streak) * 15;
        s.score += pts;
        s.shotZone = -1;
        s.shotCooldown = Math.max(0.32, 0.72 - s.elapsed * 0.012);
        s.hitstop = 0.04;
        spawnBurst(zx, zy, '#86EFAC', 18);
        showFeedback(`¡PARADÓN! +${pts}`, '#86EFAC');
        sfx.save();
      } else if (s.shotZone !== -1) {
        s.streak = 0;
        s.lives = Math.max(0, s.lives - 1);
        s.shotZone = -1;
        s.shotCooldown = 0.65;
        s.shake = 0.25;
        spawnBurst(zx, zy, '#FCA5A5', 14);
        showFeedback('ZONA EQUIVOCADA', '#FCA5A5');
        sfx.miss();
      }
    },
    [showFeedback, spawnBurst, type]
  );

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (phaseRef.current === 'ready') {
        startRun();
        return;
      }
      if (phaseRef.current !== 'playing') return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
      const y = ((e.clientY - rect.top) / rect.height) * CANVAS_H;

      if (type === 'regate' || type === 'defensa') {
        const lane = x < CANVAS_W / 3 ? 0 : x < (CANVAS_W * 2) / 3 ? 1 : 2;
        handleLaneAction(lane);
      } else if (type === 'ataque') {
        handleAttackShoot();
      } else if (type === 'pases') {
        const s = simRef.current;
        for (let i = s.passNodes.length - 1; i >= 0; i--) {
          const n = s.passNodes[i];
          const dist = Math.hypot(x - n.x, y - n.y);
          if (dist <= n.radius + 14) {
            if (!n.isEnemy) {
              s.streak += 1;
              const mult = Math.min(5, s.streak);
              const pts = 40 * mult;
              s.score += pts;
              s.passTrail = { active: true, sx: s.ballX, sy: s.ballY, tx: n.x, ty: n.y, t: 0 };
              s.ballX = n.x;
              s.ballY = n.y;
              spawnBurst(n.x, n.y, '#86EFAC', 14);
              showFeedback(`¡TIKI-TAKA! x${mult} (+${pts})`, '#86EFAC');
              sfx.score();
            } else {
              s.streak = 0;
              s.lives = Math.max(0, s.lives - 1);
              s.shake = 0.25;
              spawnBurst(n.x, n.y, '#FCA5A5', 14);
              showFeedback('¡INTERCEPTADO POR RIVAL!', '#FCA5A5');
              sfx.miss();
            }
            s.passNodes.splice(i, 1);
            return;
          }
        }
      } else if (type === 'porteria') {
        // 6 goal zones: x in [95..545], y in [80..300]
        if (x >= 80 && x <= 560 && y >= 70 && y <= 315) {
          const col = Math.min(2, Math.max(0, Math.floor((x - 95) / 150)));
          const row = y < 190 ? 0 : 1;
          handleKeeperZone(row * 3 + col);
        }
      }
    },
    [handleAttackShoot, handleKeeperZone, handleLaneAction, showFeedback, spawnBurst, startRun, type]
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
      if (phaseRef.current !== 'playing') return;

      if (type === 'regate') {
        if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
          e.preventDefault();
          handleLaneAction(simRef.current.playerLane - 1);
        } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
          e.preventDefault();
          handleLaneAction(simRef.current.playerLane + 1);
        }
      } else if (type === 'ataque') {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          handleAttackShoot();
        }
      } else if (type === 'defensa') {
        if (e.key === '1' || e.key === 'ArrowLeft') handleLaneAction(0);
        else if (e.key === '2' || e.key === 'ArrowDown') handleLaneAction(1);
        else if (e.key === '3' || e.key === 'ArrowRight') handleLaneAction(2);
      } else if (type === 'porteria') {
        const idx = ['1', '2', '3', '4', '5', '6'].indexOf(e.key);
        if (idx >= 0) handleKeeperZone(idx);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAttackShoot, handleKeeperZone, handleLaneAction, startRun, type]);

  // Main 60 FPS Simulation & Canvas Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();
    let prevHudScore = -1;
    let prevHudTime = -1;
    let prevHudLives = -1;
    let prevHudStreak = -1;

    const tick = (now: number) => {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(rawDt, 0.05);
      const s = simRef.current;

      // Update simulation when playing
      if (phaseRef.current === 'playing') {
        if (s.shake > 0) s.shake = Math.max(0, s.shake - dt * 1.6);
        if (s.feedbackTimer > 0) s.feedbackTimer = Math.max(0, s.feedbackTimer - dt);

        if (s.hitstop > 0) {
          s.hitstop = Math.max(0, s.hitstop - dt);
        } else {
          s.elapsed += dt;
          s.timeLeft = Math.max(0, s.timeLeft - dt);

          // Update particles
          for (const p of s.particles) {
            if (!p.active) continue;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;
            if (p.life <= 0) p.active = false;
          }

          // Game-specific physics
          if (type === 'regate') {
            const laneCenters = [107, 320, 533];
            const targetX = laneCenters[s.playerLane];
            s.playerX += (targetX - s.playerX) * Math.min(1, dt * 16);
            if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);

            s.spawnTimer -= dt;
            if (s.spawnTimer <= 0) {
              const lane = Math.floor(Math.random() * 3);
              const baseSpeed = 165 + s.elapsed * 7.5;
              s.defenders.push({ lane, y: -24, speed: baseSpeed, passed: false });
              // Occasionally spawn a second defender in another lane after 10s
              if (s.elapsed > 10 && Math.random() < 0.38) {
                const lane2 = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
                s.defenders.push({ lane: lane2, y: -24, speed: baseSpeed, passed: false });
              }
              s.spawnTimer = Math.max(0.45, 1.05 - s.elapsed * 0.019);
            }

            for (const d of s.defenders) {
              d.y += d.speed * dt;
              const dx = Math.abs(laneCenters[d.lane] - s.playerX);
              if (!d.passed && d.y > 305 && d.y < 355 && dx < 38 && s.invuln <= 0) {
                d.passed = true;
                s.lives = Math.max(0, s.lives - 1);
                s.streak = 0;
                s.invuln = 1.0;
                s.shake = 0.28;
                s.hitstop = 0.05;
                spawnBurst(s.playerX, 325, '#FCA5A5', 18);
                showFeedback('¡ENTRADA RIVAL!', '#FCA5A5');
                sfx.miss();
              } else if (!d.passed && d.y >= 360) {
                d.passed = true;
                s.streak += 1;
                const pts = 25 + Math.min(4, Math.floor(s.streak / 3)) * 10;
                s.score += pts;
                sfx.score();
              }
            }
            s.defenders = s.defenders.filter((d) => d.y < CANVAS_H + 40);
          } else if (type === 'ataque') {
            const keeperSpeed = 135 + s.elapsed * 4.5;
            s.keeperX += s.keeperDir * keeperSpeed * dt;
            if (s.keeperX > 450) {
              s.keeperX = 450;
              s.keeperDir = -1;
            } else if (s.keeperX < 190) {
              s.keeperX = 190;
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
            s.spawnTimer -= dt;
            if (s.spawnTimer <= 0) {
              const lane = Math.floor(Math.random() * 3);
              s.attackers.push({
                lane,
                y: -20,
                speed: 125 + s.elapsed * 5.2,
                resolved: false,
              });
              s.spawnTimer = Math.max(0.58, 1.35 - s.elapsed * 0.022);
            }
            for (const a of s.attackers) {
              a.y += a.speed * dt;
              if (!a.resolved && a.y > 352) {
                a.resolved = true;
                s.streak = 0;
                s.lives = Math.max(0, s.lives - 1);
                s.shake = 0.22;
                showFeedback('¡TE REGATEARON!', '#FCA5A5');
                sfx.miss();
              }
            }
            s.attackers = s.attackers.filter((a) => !a.resolved && a.y < CANVAS_H + 30);
          } else if (type === 'pases') {
            if (s.passTrail.active) {
              s.passTrail.t += dt * 4.5;
              if (s.passTrail.t >= 1) s.passTrail.active = false;
            }
            s.spawnTimer -= dt;
            if (s.spawnTimer <= 0 && s.passNodes.length < 5) {
              const isEnemy = s.passNodes.some((n) => !n.isEnemy) && Math.random() < 0.26;
              const x = 90 + Math.random() * (CANVAS_W - 180);
              const y = 75 + Math.random() * (CANVAS_H - 150);
              const maxT = Math.max(1.35, 2.5 - s.elapsed * 0.032);
              s.passNodes.push({
                id: s.nextNodeId++,
                x,
                y,
                isEnemy,
                radius: 24,
                timer: maxT,
                maxTimer: maxT,
              });
              s.spawnTimer = Math.max(0.42, 0.95 - s.elapsed * 0.015);
            }
            for (let i = s.passNodes.length - 1; i >= 0; i--) {
              const n = s.passNodes[i];
              n.timer -= dt;
              if (n.timer <= 0) {
                if (!n.isEnemy) {
                  s.streak = 0;
                }
                s.passNodes.splice(i, 1);
              }
            }
          } else if (type === 'porteria') {
            if (s.diveTimer > 0) s.diveTimer = Math.max(0, s.diveTimer - dt);
            if (s.shotZone === -1) {
              s.shotCooldown -= dt;
              if (s.shotCooldown <= 0) {
                s.shotZone = Math.floor(Math.random() * 6);
                s.shotTelegraphMax = Math.max(0.62, 1.48 - s.elapsed * 0.026);
                s.shotTelegraphTimer = s.shotTelegraphMax;
                sfx.kick();
              }
            } else {
              s.shotTelegraphTimer -= dt;
              if (s.shotTelegraphTimer <= 0) {
                s.shotZone = -1;
                s.streak = 0;
                s.lives = Math.max(0, s.lives - 1);
                s.shotCooldown = 0.6;
                s.shake = 0.28;
                showFeedback('¡GOL EN CONTRA!', '#FCA5A5');
                sfx.miss();
              }
            }
          }

          // Check end conditions
          if (s.timeLeft <= 0 || (type !== 'ataque' && s.lives <= 0)) {
            finishRun();
          }

          // Throttled integer HUD updates
          const intTime = Math.ceil(s.timeLeft);
          if (s.score !== prevHudScore) {
            prevHudScore = s.score;
            setHudScore(s.score);
          }
          if (intTime !== prevHudTime) {
            prevHudTime = intTime;
            setHudTime(intTime);
          }
          if (s.lives !== prevHudLives) {
            prevHudLives = s.lives;
            setHudLives(s.lives);
          }
          if (s.streak !== prevHudStreak) {
            prevHudStreak = s.streak;
            setHudStreak(s.streak);
          }
        }
      }

      // === RENDER 2D CANVAS ===
      ctx.save();
      if (s.shake > 0) {
        const mag = s.shake * 14;
        ctx.translate((Math.random() * 2 - 1) * mag, (Math.random() * 2 - 1) * mag);
      }

      // Grass stripes base
      const stripeH = 36;
      for (let y = 0; y < CANVAS_H; y += stripeH) {
        ctx.fillStyle = (Math.floor(y / stripeH) % 2 === 0) ? '#1B6E3A' : '#176233';
        ctx.fillRect(0, y, CANVAS_W, stripeH);
      }

      if (type === 'regate') {
        // 3 vertical lanes
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 10]);
        ctx.beginPath();
        ctx.moveTo(CANVAS_W / 3, 0);
        ctx.lineTo(CANVAS_W / 3, CANVAS_H);
        ctx.moveTo((CANVAS_W * 2) / 3, 0);
        ctx.lineTo((CANVAS_W * 2) / 3, CANVAS_H);
        ctx.stroke();
        ctx.setLineDash([]);

        // Defenders
        const laneCenters = [107, 320, 533];
        for (const d of s.defenders) {
          const x = laneCenters[d.lane];
          ctx.fillStyle = '#B91C1C';
          ctx.fillRect(x - 16, d.y - 16, 32, 32);
          ctx.fillStyle = '#FEE2E2';
          ctx.fillRect(x - 10, d.y - 10, 20, 8);
          ctx.fillStyle = '#14201A';
          ctx.fillRect(x - 16, d.y + 12, 32, 5);
        }

        // Player & ball
        if (s.invuln <= 0 || Math.floor(s.invuln * 16) % 2 === 0) {
          ctx.fillStyle = clubPrimaryColor;
          ctx.fillRect(s.playerX - 18, 312, 36, 34);
          ctx.fillStyle = clubSecondaryColor;
          ctx.fillRect(s.playerX - 6, 312, 12, 34);
          ctx.fillStyle = '#FDE2C8';
          ctx.fillRect(s.playerX - 10, 298, 20, 14);
          // Soccer ball dribbling ahead
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(s.playerX, 286, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#14201A';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      } else if (type === 'ataque') {
        // Sky strip + stadium wall
        ctx.fillStyle = '#0F291E';
        ctx.fillRect(0, 0, CANVAS_W, 82);
        // Goal frame
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(140, 74, 360, 176);
        // Goal net grid
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 1;
        for (let gx = 160; gx < 500; gx += 20) {
          ctx.beginPath();
          ctx.moveTo(gx, 74);
          ctx.lineTo(gx, 250);
          ctx.stroke();
        }
        for (let gy = 94; gy < 250; gy += 20) {
          ctx.beginPath();
          ctx.moveTo(140, gy);
          ctx.lineTo(500, gy);
          ctx.stroke();
        }
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 6;
        ctx.strokeRect(140, 74, 360, 176);

        // Target bullseye
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(s.targetX, s.targetY, 24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.arc(s.targetX, s.targetY, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(s.targetX, s.targetY, 5, 0, Math.PI * 2);
        ctx.fill();

        // Moving Goalkeeper
        ctx.fillStyle = '#0284C7';
        ctx.fillRect(s.keeperX - 24, 152, 48, 86);
        ctx.fillStyle = '#FDE2C8';
        ctx.fillRect(s.keeperX - 11, 134, 22, 18);
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(s.keeperX - 34, 162, 12, 18);
        ctx.fillRect(s.keeperX + 22, 162, 12, 18);

        // Precision Power Bar
        const barX = 120;
        const barY = 348;
        const barW = 400;
        const barH = 22;
        ctx.fillStyle = '#14201A';
        ctx.fillRect(barX - 3, barY - 3, barW + 6, barH + 6);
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

        // Ball (resting or flying)
        let bx = CANVAS_W / 2;
        let by = 308;
        let bRad = 12;
        if (s.shotAnim.active) {
          const t = s.shotAnim.t;
          bx = s.shotAnim.sx + (s.shotAnim.tx - s.shotAnim.sx) * t;
          by = s.shotAnim.sy + (s.shotAnim.ty - s.shotAnim.sy) * t - Math.sin(t * Math.PI) * 38;
          bRad = 12 - t * 4;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(bx, by, bRad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#14201A';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (type === 'defensa') {
        // 3 lanes + Tackle Zone band
        ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
        ctx.fillRect(0, 250, CANVAS_W, 85);
        ctx.strokeStyle = '#FDE047';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 250);
        ctx.lineTo(CANVAS_W, 250);
        ctx.moveTo(0, 335);
        ctx.lineTo(CANVAS_W, 335);
        ctx.stroke();

        ctx.fillStyle = '#FEF9C3';
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.fillText('ZONA DE ENTRADA (PULSA 1 · 2 · 3 O CLIC)', 14, 242);

        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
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
            ctx.fillRect(i * (CANVAS_W / 3), 250, CANVAS_W / 3, 85);
          }
          // Defender waiting in zone
          ctx.fillStyle = clubPrimaryColor;
          ctx.fillRect(laneCenters[i] - 18, 282, 36, 32);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 14px "JetBrains Mono", monospace';
          ctx.fillText(`${i + 1}`, laneCenters[i] - 4, 303);
        }

        // Incoming opposing attackers
        for (const a of s.attackers) {
          const x = laneCenters[a.lane];
          ctx.fillStyle = '#DC2626';
          ctx.fillRect(x - 16, a.y - 16, 32, 32);
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(x, a.y + 20, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (type === 'pases') {
        // Top-down pitch lines
        ctx.strokeStyle = 'rgba(255,255,255,0.38)';
        ctx.lineWidth = 2;
        ctx.strokeRect(20, 20, CANVAS_W - 40, CANVAS_H - 40);
        ctx.beginPath();
        ctx.arc(CANVAS_W / 2, CANVAS_H / 2, 54, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(CANVAS_W / 2, 20);
        ctx.lineTo(CANVAS_W / 2, CANVAS_H - 20);
        ctx.stroke();

        // Pass trail
        if (s.passTrail.active) {
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(s.passTrail.sx, s.passTrail.sy);
          ctx.lineTo(s.passTrail.tx, s.passTrail.ty);
          ctx.stroke();
        }

        // Teammate & Enemy nodes
        for (const n of s.passNodes) {
          const ratio = Math.max(0, n.timer / n.maxTimer);
          // Timing ring
          ctx.strokeStyle = n.isEnemy ? '#FCA5A5' : '#FEF08A';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
          ctx.stroke();

          ctx.fillStyle = n.isEnemy ? '#DC2626' : clubPrimaryColor;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(n.isEnemy ? 'X' : 'PAS', n.x, n.y + 4);
          ctx.textAlign = 'left';
        }

        // Ball
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(s.ballX, s.ballY, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#14201A';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (type === 'porteria') {
        // 6-zone goal grid
        ctx.fillStyle = '#0F291E';
        ctx.fillRect(0, 0, CANVAS_W, 80);
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.fillRect(95, 80, 450, 220);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 6;
        ctx.strokeRect(95, 80, 450, 220);

        for (let z = 0; z < 6; z++) {
          const col = z % 3;
          const row = Math.floor(z / 3);
          const zx = 95 + col * 150;
          const zy = 80 + row * 110;
          ctx.strokeStyle = 'rgba(255,255,255,0.32)';
          ctx.lineWidth = 2;
          ctx.strokeRect(zx, zy, 150, 110);

          if (s.diveTimer > 0 && s.diveZone === z) {
            ctx.fillStyle = 'rgba(134, 239, 172, 0.35)';
            ctx.fillRect(zx + 4, zy + 4, 142, 102);
          }

          // Telegraph indicator
          if (s.shotZone === z) {
            const pct = Math.max(0, s.shotTelegraphTimer / s.shotTelegraphMax);
            ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
            ctx.fillRect(zx + 4, zy + 4, 142, 102);
            const cx = zx + 75;
            const cy = zy + 55;
            // Closing ring + incoming soccer ball
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(cx, cy, 16 + pct * 30, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(cx, cy, 14 + (1 - pct) * 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#14201A';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.font = '700 15px "JetBrains Mono", monospace';
          ctx.fillText(`${z + 1}`, zx + 12, zy + 24);
        }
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
        ctx.fillStyle = 'rgba(15, 25, 20, 0.78)';
        ctx.fillRect(CANVAS_W / 2 - 145, 18, 290, 32);
        ctx.fillStyle = s.feedbackColor;
        ctx.font = '700 14px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(s.feedbackText, CANVAS_W / 2, 39);
        ctx.textAlign = 'left';
      }

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [clubPrimaryColor, clubSecondaryColor, finishRun, placeNewAttackTarget, runId, showFeedback, spawnBurst, type]);

  const attemptsRemainingAfterThis = Math.max(0, 3 - (attemptsUsed + (phase === 'finished' ? 1 : 0)));

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0D1712]/80 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Minijuego de ${meta.name}`}
    >
      <div className="w-full max-w-2xl bg-[#101C16] border border-[#2A3F34] rounded-xl overflow-hidden text-white shadow-2xl">
        {/* Top Arcade HUD Bar */}
        <div className="flex items-center justify-between gap-4 px-4 py-3 bg-[#0B1410] border-b border-[#24372D]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-2xl font-bold tracking-wide text-white whitespace-nowrap">
              {meta.name}
            </span>
            <span className="text-xs text-[#9BB0A4] hidden sm:inline truncate">
              Posición principal: {meta.mainPositions.join(' / ')}
            </span>
          </div>

          <div className="flex items-center gap-4 font-mono tabular-nums text-sm">
            <div>
              <span className="text-[11px] text-[#8DA497] mr-1">PTS</span>
              <span className="font-bold text-[#FDE047]" data-testid="minigame-score">
                {hudScore}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-[#8DA497] mr-1">TIEMPO</span>
              <span className="font-bold text-white">{hudTime}s</span>
            </div>
            {type !== 'ataque' && (
              <div>
                <span className="text-[11px] text-[#8DA497] mr-1">VIDAS</span>
                <span className="font-bold text-[#86EFAC]">{hudLives}/3</span>
              </div>
            )}
            {hudStreak > 1 && (
              <div className="text-[#FDE047] font-bold">x{Math.min(5, hudStreak)}</div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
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
        <div className="relative bg-[#143D23]">
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            onPointerDown={handleCanvasPointerDown}
            data-testid="minigame-canvas"
            className="w-full h-auto block cursor-pointer touch-none select-none"
          />

          {/* Ready State Overlay */}
          {phase === 'ready' && (
            <div className="absolute inset-0 bg-[#0B1410]/85 flex flex-col items-center justify-center p-6 text-center">
              <h3 className="font-display text-4xl font-bold tracking-wide text-white">
                Entrenamiento: {meta.name}
              </h3>
              <p className="mt-2 max-w-md text-sm text-[#C4D4CA] leading-relaxed">
                {meta.shortDesc}
              </p>
              <p className="mt-3 text-xs font-mono text-[#86EFAC]">
                Controles: {meta.controlsHint}
              </p>
              <div className="mt-6 flex items-center gap-3">
                <button
                  type="button"
                  onClick={startRun}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#15803D] hover:bg-[#16A34A] text-white font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  Empezar Intento {Math.min(3, attemptsUsed + 1)}/3
                </button>
              </div>
            </div>
          )}

          {/* Paused Overlay */}
          {phase === 'paused' && (
            <div className="absolute inset-0 bg-[#0B1410]/85 flex flex-col items-center justify-center p-6 text-center">
              <h3 className="font-display text-3xl font-bold text-white">En Pausa</h3>
              <div className="mt-5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setPhase('playing')}
                  className="px-5 py-2.5 bg-[#15803D] hover:bg-[#16A34A] text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  Reanudar
                </button>
                <button
                  type="button"
                  onClick={finishRun}
                  className="px-5 py-2.5 bg-[#1F3128] hover:bg-[#2A4236] text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  Finalizar y Guardar ({hudScore} pts)
                </button>
              </div>
            </div>
          )}

          {/* Finished Summary Overlay */}
          {phase === 'finished' && (
            <div className="absolute inset-0 bg-[#0B1410]/90 flex flex-col items-center justify-center p-6 text-center">
              <p className="text-xs font-mono text-[#86EFAC]">SESIÓN COMPLETADA</p>
              <h3 className="mt-1 font-display text-4xl font-bold text-white">
                {hudScore} puntos
              </h3>
              <p className="mt-2 text-sm text-[#B8C9BF]">
                Mejor marca de hoy: <strong className="text-[#FDE047] font-mono">{Math.max(bestToday, hudScore)}</strong>
                {' · '}
                Intentos restantes: <strong className="text-white font-mono">{attemptsRemainingAfterThis}/3</strong>
              </p>
              <div className="mt-6 flex items-center gap-3">
                {attemptsRemainingAfterThis > 0 && (
                  <button
                    type="button"
                    onClick={startRun}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1F3128] hover:bg-[#2A4236] text-white text-sm font-semibold rounded-lg cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Otro Intento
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

        {/* Bottom Controls Strip */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#0B1410] border-t border-[#24372D] text-xs text-[#9BB0A4]">
          <span>{meta.controlsHint}</span>
          {phase === 'playing' && (
            <button
              type="button"
              onClick={finishRun}
              className="text-[#FDE047] hover:underline font-medium cursor-pointer"
            >
              Terminar intento ahora
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
