/**
 * 16-bit inspired retro sports Canvas 2D sprite & animation helpers for Footbito's 5 arcade minigames.
 */

export function drawSoccerBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  spinAngle: number,
  withShadow = true
): void {
  if (withShadow) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(x, y + radius * 0.92, radius * 1.05, radius * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(x, y);

  // Base sphere with light shading
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  // Lower-right shade crescent
  ctx.fillStyle = '#D1D5DB';
  ctx.beginPath();
  ctx.arc(radius * 0.14, radius * 0.14, radius * 0.86, 0.25, Math.PI * 0.95);
  ctx.fill();

  // Rotating pentagon patches
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, radius - 0.5, 0, Math.PI * 2);
  ctx.clip();
  ctx.rotate(spinAngle);

  ctx.fillStyle = '#14201A';
  // Center patch
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.34, 0, Math.PI * 2);
  ctx.fill();

  // Outer rotating patches
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(
      Math.cos(a) * radius * 0.88,
      Math.sin(a) * radius * 0.88,
      radius * 0.28,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.restore();

  // Outline & specular highlight
  ctx.strokeStyle = '#14201A';
  ctx.lineWidth = Math.max(1.5, radius * 0.18);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(-radius * 0.32, -radius * 0.34, radius * 0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export interface RunnerPlayerOptions {
  x: number;
  y: number;
  primaryColor: string;
  secondaryColor: string;
  shortsColor?: string;
  skinColor?: string;
  hairColor?: string;
  facing: 'up' | 'down';
  animPhase: number;
  scale?: number;
  sliding?: boolean;
  jerseyNumber?: string;
}

/**
 * Draws an animated 16-bit footballer running upfield or downfield (or performing a sliding tackle).
 */
export function drawRunnerPlayer(
  ctx: CanvasRenderingContext2D,
  opts: RunnerPlayerOptions
): void {
  const {
    x,
    y,
    primaryColor,
    secondaryColor,
    shortsColor = '#1E293B',
    skinColor = '#F2C6A0',
    hairColor = '#27272A',
    facing,
    animPhase,
    scale = 1,
    sliding = false,
    jerseyNumber,
  } = opts;

  const stride = Math.sin(animPhase);
  const bob = Math.abs(Math.cos(animPhase)) * 2.5;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 22, sliding ? 24 : 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (sliding) {
    // Dynamic sliding tackle pose
    ctx.rotate(-0.55);
    // Extended front leg + boot
    ctx.fillStyle = skinColor;
    ctx.fillRect(4, 4, 18, 6);
    ctx.fillStyle = secondaryColor;
    ctx.fillRect(14, 4, 8, 6);
    ctx.fillStyle = '#111827';
    ctx.fillRect(21, 3, 7, 7);

    // Back tucked leg
    ctx.fillStyle = skinColor;
    ctx.fillRect(-10, 8, 12, 6);
    ctx.fillStyle = '#111827';
    ctx.fillRect(-14, 9, 6, 6);

    // Shorts & jersey torso
    ctx.fillStyle = shortsColor;
    ctx.fillRect(-10, -2, 16, 10);
    ctx.fillStyle = primaryColor;
    ctx.fillRect(-18, -10, 18, 14);
    ctx.fillStyle = secondaryColor;
    ctx.fillRect(-13, -10, 5, 14);

    // Head
    ctx.fillStyle = skinColor;
    ctx.beginPath();
    ctx.arc(-20, -12, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(-21, -15, 7, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    return;
  }

  ctx.translate(0, -bob);

  // Legs (animated alternating stride)
  const leftLegY = 8 + stride * 6;
  const rightLegY = 8 - stride * 6;

  // Left leg (skin + sock + cleat)
  ctx.fillStyle = skinColor;
  ctx.fillRect(-9, leftLegY, 6, 7);
  ctx.fillStyle = secondaryColor;
  ctx.fillRect(-9, leftLegY + 6, 6, 5);
  ctx.fillStyle = '#111827';
  ctx.fillRect(-10, leftLegY + 10, 8, 4);

  // Right leg
  ctx.fillStyle = skinColor;
  ctx.fillRect(3, rightLegY, 6, 7);
  ctx.fillStyle = secondaryColor;
  ctx.fillRect(3, rightLegY + 6, 6, 5);
  ctx.fillStyle = '#111827';
  ctx.fillRect(2, rightLegY + 10, 8, 4);

  // Shorts
  ctx.fillStyle = shortsColor;
  ctx.fillRect(-11, 3, 22, 8);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(-11, 9, 22, 1.5);

  // Animated Arms (swing opposite to legs)
  const leftArmY = -10 - stride * 5;
  const rightArmY = -10 + stride * 5;
  ctx.fillStyle = primaryColor;
  ctx.fillRect(-16, leftArmY, 5, 8);
  ctx.fillRect(11, rightArmY, 5, 8);
  ctx.fillStyle = skinColor;
  ctx.fillRect(-16, leftArmY + 7, 5, 6);
  ctx.fillRect(11, rightArmY + 7, 5, 6);

  // Jersey Torso
  ctx.fillStyle = primaryColor;
  ctx.fillRect(-11, -13, 22, 17);
  // Center vertical club stripe
  ctx.fillStyle = secondaryColor;
  ctx.fillRect(-3.5, -13, 7, 17);
  // Subtle pixel side shadows
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(-11, -13, 2.5, 17);
  ctx.fillRect(8.5, -13, 2.5, 17);
  // Collar
  ctx.fillStyle = secondaryColor;
  ctx.fillRect(-5, -14, 10, 2.5);

  // Optional jersey back number when facing up
  if (facing === 'up' && jerseyNumber) {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#14201A';
    ctx.lineWidth = 2;
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.strokeText(jerseyNumber, 0, -2);
    ctx.fillText(jerseyNumber, 0, -2);
    ctx.textAlign = 'left';
  }

  // Neck
  ctx.fillStyle = skinColor;
  ctx.fillRect(-3, -17, 6, 4);

  // Head
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(0, -22, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 32, 26, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (facing === 'up') {
    // Back of head covered with hair
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -23.5, 8, Math.PI * 0.85, Math.PI * 2.15);
    ctx.fill();
    ctx.fillRect(-7.5, -26, 15, 6);
  } else {
    // Hair fringe on top + expressive eyes facing camera
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -25, 8, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-7, -28, 14, 3);

    // Eyes & eyebrows
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-4.5, -22.5, 3, 2.5);
    ctx.fillRect(1.5, -22.5, 3, 2.5);
    ctx.fillStyle = '#111827';
    ctx.fillRect(-3.5, -22, 1.8, 2);
    ctx.fillRect(2.2, -22, 1.8, 2);
    // Determined mouth
    ctx.fillStyle = '#7C2D12';
    ctx.fillRect(-2, -18, 4, 1.3);
  }

  ctx.restore();
}

/**
 * Draws an articulated goalkeeper in Ataque minigame (moving laterally or diving on a shot).
 */
export function drawGoalkeeperSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  diveOffset: number, // -1 left, 0 standing, +1 right
  animPhase: number
): void {
  const bounce = Math.sin(animPhase * 1.4) * 2.5;
  ctx.save();
  ctx.translate(x, y + bounce);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 44 - bounce, 24, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (diveOffset !== 0) {
    ctx.rotate(diveOffset * 0.42);
  }

  // Legs
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(-13, 18, 10, 14);
  ctx.fillRect(3, 18, 10, 14);
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(-12, 31, 8, 9);
  ctx.fillRect(4, 31, 8, 9);
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(-14, 39, 11, 5);
  ctx.fillRect(3, 39, 11, 5);

  // Torso (Bright cyan/blue keeper kit with chevrons)
  ctx.fillStyle = '#0284C7';
  ctx.fillRect(-17, -14, 34, 33);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(-13, -8, 26, 5);
  ctx.fillRect(-9, 1, 18, 4);
  ctx.strokeStyle = '#0C4A6E';
  ctx.lineWidth = 2;
  ctx.strokeRect(-17, -14, 34, 33);

  // Outstretched arms + padded gloves
  const armWave = Math.sin(animPhase) * 4;
  ctx.fillStyle = '#0284C7';
  ctx.fillRect(-31, -10 + armWave, 15, 9);
  ctx.fillRect(16, -10 - armWave, 15, 9);

  // Neon yellow gloves
  ctx.fillStyle = '#FDE047';
  ctx.strokeStyle = '#14201A';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-39, -13 + armWave, 11, 14, 4);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(28, -13 - armWave, 11, 14, 4);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = '#F2C6A0';
  ctx.beginPath();
  ctx.arc(0, -24, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18181B';
  ctx.beginPath();
  ctx.arc(0, -27, 11, Math.PI, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#111827';
  ctx.fillRect(-5, -25, 3, 3);
  ctx.fillRect(2, -25, 3, 3);

  ctx.restore();
}

/**
 * Draws an overhead / 3/4 footballer token for Pases minigame.
 */
export function drawTopDownPlayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  primaryColor: string,
  secondaryColor: string,
  isEnemy: boolean,
  animPhase: number
): void {
  const step = Math.sin(animPhase) * 4;
  ctx.save();
  ctx.translate(x, y);

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 16, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated feet peeking below torso
  ctx.fillStyle = '#111827';
  ctx.fillRect(-9, 6 + step * 0.5, 6, 5);
  ctx.fillRect(3, 6 - step * 0.5, 6, 5);

  // Shoulders / Jersey
  const kitMain = isEnemy ? '#DC2626' : primaryColor;
  const kitSub = isEnemy ? '#FEE2E2' : secondaryColor;

  ctx.fillStyle = kitMain;
  ctx.beginPath();
  ctx.roundRect(-15, -7, 30, 15, 6);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Stripe across shoulders
  ctx.fillStyle = kitSub;
  ctx.fillRect(-4, -6, 8, 13);

  // Head
  ctx.fillStyle = isEnemy ? '#E6BC98' : '#F2C6A0';
  ctx.beginPath();
  ctx.arc(0, -9, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isEnemy ? '#450A0A' : '#18181B';
  ctx.beginPath();
  ctx.arc(0, -11, 7, Math.PI, Math.PI * 2);
  ctx.fill();

  // Subtle role badge below feet
  ctx.fillStyle = isEnemy ? '#991B1B' : '#0B1410';
  ctx.fillRect(-13, 14, 26, 11);
  ctx.fillStyle = isEnemy ? '#FECACA' : '#86EFAC';
  ctx.font = '700 9px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(isEnemy ? 'RIVAL' : 'PASE', 0, 22);
  ctx.textAlign = 'left';

  ctx.restore();
}

/**
 * Draws a pair of goalkeeper gloves diving into a goal zone in Portería minigame.
 */
export function drawKeeperGloves(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  alpha: number
): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(x, y);

  const drawSingleGlove = (ox: number, flip: number) => {
    ctx.save();
    ctx.translate(ox, 0);
    ctx.scale(flip, 1);
    // Wrist strap
    ctx.fillStyle = '#0284C7';
    ctx.fillRect(-8, 12, 16, 8);
    // Palm
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = '#14201A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-12, -14, 24, 27, 7);
    ctx.fill();
    ctx.stroke();
    // Thumb
    ctx.beginPath();
    ctx.roundRect(10, -4, 7, 13, 3);
    ctx.fill();
    ctx.stroke();
    // Grip lines
    ctx.strokeStyle = '#CA8A04';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6, -12);
    ctx.lineTo(-6, -2);
    ctx.moveTo(0, -13);
    ctx.lineTo(0, -2);
    ctx.moveTo(6, -12);
    ctx.lineTo(6, -2);
    ctx.stroke();
    ctx.restore();
  };

  drawSingleGlove(-16, 1);
  drawSingleGlove(16, -1);

  ctx.restore();
}

/**
 * Draws a 3D-perspective goal frame with net mesh (and optional ripple animation).
 */
export function drawGoalFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ripple = 0
): void {
  // Back depth shade
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(x, y, w, h);

  // Back inner frame (depth illusion)
  const insetX = 16;
  const insetY = 12;
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + insetX, y + insetY, w - insetX * 2, h - insetY);

  // Net lines with subtle ripple
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1;
  const step = 20;
  for (let gx = x + step; gx < x + w; gx += step) {
    const wave = ripple > 0 ? Math.sin(gx * 0.08 + ripple * 18) * ripple * 6 : 0;
    ctx.beginPath();
    ctx.moveTo(gx, y);
    ctx.quadraticCurveTo(gx + wave, y + h / 2, gx, y + h);
    ctx.stroke();
  }
  for (let gy = y + step; gy < y + h; gy += step) {
    const wave = ripple > 0 ? Math.sin(gy * 0.1 + ripple * 18) * ripple * 5 : 0;
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.quadraticCurveTo(x + w / 2, gy + wave, x + w, gy);
    ctx.stroke();
  }

  // Thick bright white posts & crossbar
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.stroke();
}

