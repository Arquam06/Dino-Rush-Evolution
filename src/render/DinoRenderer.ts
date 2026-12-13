import { DINO_SKINS, EVOLUTION_STAGES, TRAIL_STYLES } from "../game/constants.ts";
import type { DinoSkin, DinoState } from "../types/game.ts";

export interface DinoRenderOptions {
  skin: DinoSkin;
  shieldActive: boolean;
  phaseActive: boolean;
  crashed?: boolean;
  ghostAlpha?: number;
  ghostColor?: string;
  label?: string;
  time: number;
}

/**
 * Procedural articulated dinosaur renderer supporting 5 evolution tiers,
 * distinct per-skin silhouettes/crests, slide tilt, collision stagger, and ghost modes.
 */
export function drawArticulatedDino(
  ctx: CanvasRenderingContext2D,
  d: DinoState,
  opts: DinoRenderOptions
): void {
  const stageMeta =
    EVOLUTION_STAGES.find((s) => s.stage === d.evolutionStage) ?? EVOLUTION_STAGES[0];
  const isGhost = opts.ghostAlpha !== undefined;
  const primary = opts.ghostColor ?? opts.skin.primary;
  const secondary = opts.ghostColor ?? opts.skin.secondary;
  const belly = opts.ghostColor ?? opts.skin.belly;
  const accent = opts.ghostColor ?? (d.evolutionStage >= 2 ? stageMeta.accentColor : opts.skin.accent);

  ctx.save();

  const cx = d.x + d.w * 0.5;
  const cy = d.y + d.h * 0.5;
  ctx.translate(cx, cy);

  if (d.gravityInverted) {
    ctx.scale(1, -1);
  }

  // Smooth slide lean or collision stagger tilt
  if (opts.crashed) {
    ctx.rotate(-0.28 + Math.sin(opts.time * 42) * 0.1);
  } else if (d.ducking) {
    ctx.rotate(0.08);
  } else if (!d.grounded) {
    ctx.rotate(Math.max(-0.14, Math.min(0.14, d.vy * 0.00016)));
  }

  const scale = stageMeta.scale;
  ctx.scale(scale * d.squashX, scale * d.squashY);

  if (isGhost) {
    ctx.globalAlpha = opts.ghostAlpha ?? 0.38;
  } else if (opts.phaseActive) {
    ctx.globalAlpha = 0.48 + Math.sin(opts.time * 24) * 0.14;
  } else if (opts.crashed) {
    ctx.globalAlpha = 0.72 + Math.sin(opts.time * 40) * 0.25;
  } else if (d.invulnTimer > 0 && Math.floor(d.invulnTimer * 18) % 2 === 0) {
    ctx.globalAlpha = 0.55;
  }

  const duckOffset = d.ducking ? 12 : 0;
  const bob = d.grounded && !d.ducking && !opts.crashed ? Math.sin(d.stridePhase * 2) * 2.2 : 0;
  ctx.translate(0, duckOffset + bob);

  // Dash / Stage 4+ afterglow aura
  if (!isGhost && (d.dashTimer > 0 || d.evolutionStage >= 4)) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 44);
    aura.addColorStop(0, `${accent}55`);
    aura.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Quantum Jade orbital core ring (unique skin flair)
  if (!isGhost && opts.skin.id === "quantum_jade") {
    ctx.save();
    ctx.strokeStyle = `${accent}99`;
    ctx.lineWidth = 1.6;
    ctx.rotate(opts.time * 1.8);
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 14, 0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Stage 2+: Cybernetic Spine Wings / Thruster Fins
  if (d.evolutionStage >= 2 || opts.skin.id === "shadow") {
    const flap = Math.sin(opts.time * 12) * 4;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(-12, -8);
    ctx.lineTo(-34, -22 + flap);
    ctx.lineTo(-22, -4);
    ctx.closePath();
    ctx.fill();

    if (d.evolutionStage >= 5) {
      ctx.beginPath();
      ctx.moveTo(-10, -14);
      ctx.lineTo(-40, -34 - flap * 0.7);
      ctx.lineTo(-18, -10);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Articulated Tail
  const tailWag = Math.sin(d.stridePhase) * 4.5;
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.moveTo(-10, 4);
  ctx.lineTo(-36 - d.evolutionStage * 2, -3 + tailWag);
  ctx.lineTo(-32, 8 + tailWag * 0.5);
  ctx.lineTo(-8, 15);
  ctx.closePath();
  ctx.fill();

  if (d.evolutionStage >= 3) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, 4);
    ctx.lineTo(-34, -2 + tailWag);
    ctx.stroke();
  }

  // Back Leg
  const legA = d.grounded ? Math.sin(d.stridePhase) * 9 : -5;
  const legB = d.grounded ? Math.sin(d.stridePhase + Math.PI) * 9 : 5;
  drawLeg(ctx, -4, 14, legB, secondary, accent, d.evolutionStage);

  // Torso
  ctx.fillStyle = primary;
  ctx.beginPath();
  if (d.ducking) {
    ctx.roundRect(-18, -8, 42, 22, 8);
  } else {
    ctx.roundRect(-16, -12, 30, 30, 8);
  }
  ctx.fill();

  // Belly plate
  ctx.fillStyle = belly;
  ctx.beginPath();
  if (d.ducking) {
    ctx.roundRect(-10, 3, 28, 10, 5);
  } else {
    ctx.roundRect(-4, -5, 16, 20, 5);
  }
  ctx.fill();

  // Dorsal plates (styled by skin & evolution)
  ctx.fillStyle = accent;
  const plateCount = Math.min(4, Math.max(2, d.evolutionStage));
  for (let i = 0; i < plateCount; i++) {
    const px = -14 + i * 6;
    const py = d.ducking ? -11 : -14 + i * 2;
    const spikeH = opts.skin.id === "frost" ? 7 : opts.skin.id === "ember" ? 6 : 4;
    ctx.beginPath();
    ctx.moveTo(px, py + 4);
    ctx.lineTo(px + 3, py - spikeH - (d.evolutionStage >= 4 ? 2 : 0));
    ctx.lineTo(px + 6, py + 4);
    ctx.closePath();
    ctx.fill();
  }

  // Neck & Head
  const headX = d.ducking ? 18 : 6;
  const headY = d.ducking ? -11 : -29;

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(d.ducking ? 12 : 2, d.ducking ? -9 : -19, 15, 17, 5);
  ctx.fill();

  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.roundRect(headX, headY, 27, 19, 6);
  ctx.fill();

  // Lower articulated jaw
  const jawOpen = opts.crashed ? 5 : d.dashTimer > 0 ? 3 : Math.max(0, Math.sin(opts.time * 4)) * 1.2;
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.roundRect(headX + 4, headY + 13 + jawOpen, 20, 6, 3);
  ctx.fill();

  // Unique per-skin head crest / solar halo / horn
  if (opts.skin.id === "solar_prime") {
    ctx.strokeStyle = "#ffd54f";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(headX + 12, headY - 4, 9, Math.PI, 0);
    ctx.stroke();
  } else if (opts.skin.id === "frost") {
    ctx.fillStyle = "#b5f3ff";
    ctx.beginPath();
    ctx.moveTo(headX + 4, headY + 1);
    ctx.lineTo(headX - 3, headY - 10);
    ctx.lineTo(headX + 10, headY + 1);
    ctx.closePath();
    ctx.fill();
  } else if (opts.skin.id === "ember" || d.evolutionStage >= 3) {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(headX + 3, headY + 1);
    ctx.lineTo(headX - 5, headY - 7);
    ctx.lineTo(headX + 12, headY + 1);
    ctx.closePath();
    ctx.fill();
  }

  // Glowing Visor / Eye
  ctx.fillStyle = opts.crashed ? "#ff5a6e" : opts.skin.eye;
  ctx.beginPath();
  ctx.arc(headX + 19, headY + 7, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = accent;
  ctx.fillRect(headX + 12, headY + 5, 9, 2.5);

  // Small Forelimb
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.roundRect(d.ducking ? 14 : 11, d.ducking ? 4 : -1, 10, 4.5, 2);
  ctx.fill();

  // Front Leg
  drawLeg(ctx, 4, 14, legA, primary, accent, d.evolutionStage);

  // Shield Bubble
  if (opts.shieldActive && !isGhost) {
    ctx.save();
    ctx.strokeStyle = "#38e8ff";
    ctx.lineWidth = 2.5;
    ctx.fillStyle = "rgba(56, 232, 255, 0.11)";
    ctx.beginPath();
    ctx.ellipse(2, -2, 36, 38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();

  if (opts.label) {
    ctx.save();
    ctx.font = "700 11px ui-monospace, SFMono-Regular, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = opts.ghostColor ?? "#38e8ff";
    ctx.fillText(opts.label, cx, d.y - 10);
    ctx.restore();
  }
}

function drawLeg(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  swing: number,
  color: string,
  accent: string,
  stage: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(-4 + swing * 0.4, 0, 8, 12, 3);
  ctx.fill();

  ctx.beginPath();
  ctx.roundRect(-2 + swing * 0.75, 10, 10, 5, 2);
  ctx.fill();

  if (stage >= 2) {
    ctx.fillStyle = accent;
    ctx.fillRect(-1 + swing * 0.75, 11, 5, 2);
  }
  ctx.restore();
}

/**
 * Renders a live Garage preview of the selected Dino skin & motion trail.
 */
export function drawDinoPreview(
  canvas: HTMLCanvasElement,
  skinId: string,
  trailId: string,
  stage = 2
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const skin = DINO_SKINS.find((s) => s.id === skinId) ?? DINO_SKINS[0];
  const trail = TRAIL_STYLES.find((t) => t.id === trailId) ?? TRAIL_STYLES[0];

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#091322");
  bg.addColorStop(1, "#12243b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Trail preview streak
  const streak = ctx.createLinearGradient(25, h * 0.6, w * 0.48, h * 0.6);
  streak.addColorStop(0, "rgba(0,0,0,0)");
  streak.addColorStop(0.6, trail.colorB);
  streak.addColorStop(1, trail.colorA);
  ctx.strokeStyle = streak;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(20, h * 0.62);
  ctx.lineTo(w * 0.48, h * 0.62);
  ctx.stroke();

  const previewState: DinoState = {
    x: w * 0.48,
    y: h * 0.3,
    w: 54,
    h: 62,
    vy: 0,
    grounded: true,
    ducking: false,
    gravityInverted: false,
    airJumpsLeft: 1,
    maxAirJumps: 1,
    dashCooldown: 0,
    dashTimer: 0,
    slamActive: false,
    invulnTimer: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    stridePhase: 1.4,
    squashX: 1,
    squashY: 1,
    evolutionStage: stage,
  };

  drawArticulatedDino(ctx, previewState, {
    skin,
    shieldActive: false,
    phaseActive: false,
    time: 1.2,
  });
}
