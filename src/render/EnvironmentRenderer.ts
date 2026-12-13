import { CANVAS_H, CANVAS_W, ENVIRONMENTS, GROUND_Y } from "../game/constants.ts";
import type { EnvironmentId, EnvironmentTheme } from "../types/game.ts";

interface AmbientSpeck {
  x: number;
  y: number;
  speed: number;
  size: number;
  alpha: number;
}

interface StarPoint {
  x: number;
  y: number;
  r: number;
  phase: number;
}

export class EnvironmentRenderer {
  private specks: AmbientSpeck[];
  private stars: StarPoint[];

  constructor() {
    this.specks = Array.from({ length: 48 }, () => ({
      x: Math.random() * CANVAS_W,
      y: Math.random() * GROUND_Y,
      speed: 25 + Math.random() * 95,
      size: 1.2 + Math.random() * 2.4,
      alpha: 0.2 + Math.random() * 0.55,
    }));
    this.stars = Array.from({ length: 34 }, (_, idx) => ({
      x: (idx * 173 + 37) % CANVAS_W,
      y: 16 + ((idx * 59) % 150),
      r: 0.9 + (idx % 3) * 0.55,
      phase: idx * 0.7,
    }));
  }

  update(dt: number, worldSpeed: number): void {
    for (let i = 0; i < this.specks.length; i++) {
      const sp = this.specks[i];
      sp.x -= (sp.speed + worldSpeed * 0.14) * dt;
      sp.y += Math.sin(sp.x * 0.02) * 10 * dt;
      if (sp.x < -10) {
        sp.x = CANVAS_W + Math.random() * 60;
        sp.y = 20 + Math.random() * (GROUND_Y - 30);
      }
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    envId: EnvironmentId,
    scroll: number,
    time: number,
    nextEnvId?: EnvironmentId | null,
    transitionAlpha = 0,
    highQuality = true
  ): void {
    const theme = ENVIRONMENTS[envId];
    this.drawTheme(ctx, theme, scroll, time, 1, highQuality);

    if (nextEnvId && transitionAlpha > 0.01) {
      this.drawTheme(ctx, ENVIRONMENTS[nextEnvId], scroll, time, transitionAlpha, highQuality);
    }
  }

  private drawTheme(
    ctx: CanvasRenderingContext2D,
    theme: EnvironmentTheme,
    scroll: number,
    time: number,
    alpha: number,
    highQuality: boolean
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;

    // Continuous Day -> Dusk -> Night cycle (full cycle ~70s)
    const cycle = 0.5 + 0.5 * Math.cos(time * 0.09); // 1 = bright dusk/day, 0 = deep night
    const nightWeight = Math.max(0, 1 - cycle);

    // Sky vertical gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    skyGrad.addColorStop(0, theme.skyTop);
    skyGrad.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

    // Day/Night luminosity tint
    if (nightWeight > 0.05) {
      ctx.fillStyle = `rgba(3, 7, 16, ${nightWeight * 0.44})`;
      ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);
    } else if (cycle > 0.65) {
      ctx.fillStyle = `rgba(62, 118, 160, ${(cycle - 0.65) * 0.24})`;
      ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);
    }

    // Twinkling stars during night phase
    if (nightWeight > 0.15) {
      for (let i = 0; i < this.stars.length; i++) {
        const st = this.stars[i];
        const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(time * 2.2 + st.phase));
        ctx.fillStyle = `rgba(220, 240, 255, ${alpha * nightWeight * twinkle * 0.85})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Horizon atmospheric bloom
    const horizonGrad = ctx.createRadialGradient(
      CANVAS_W * 0.72,
      GROUND_Y - 40,
      20,
      CANVAS_W * 0.72,
      GROUND_Y - 40,
      460
    );
    horizonGrad.addColorStop(0, theme.horizonGlow);
    horizonGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = horizonGrad;
    ctx.fillRect(0, 0, CANVAS_W, GROUND_Y);

    // Orbital Sun / Eclipse Moon shifting vertically across day/night cycle
    const orbX = 875 - Math.sin(time * 0.045) * 60;
    const orbY = 74 + nightWeight * 34;
    const orbColor = nightWeight > 0.55 ? "#d8ecff" : theme.celestialColor;
    const orbGlow = ctx.createRadialGradient(orbX, orbY, 12, orbX, orbY, 86);
    orbGlow.addColorStop(0, orbColor);
    orbGlow.addColorStop(0.45, `${orbColor}55`);
    orbGlow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 86, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = orbColor;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 26, 0, Math.PI * 2);
    ctx.fill();

    if (nightWeight > 0.5) {
      // Crescent shadow overlay at night
      ctx.fillStyle = theme.skyTop;
      ctx.beginPath();
      ctx.arc(orbX - 8, orbY - 5, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Far parallax ridge / skyline (0.12x speed)
    ctx.fillStyle = theme.farLayer;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    for (let x = 0; x <= CANVAS_W + 40; x += 48) {
      const sample = (x + scroll * 0.12) * 0.008;
      const yOffset = 105 + Math.sin(sample) * 32 + Math.cos(sample * 2.3) * 16;
      if (theme.id === "abandoned_future_city") {
        const tower = Math.floor((x + scroll * 0.12) / 64);
        const h = 55 + ((tower * 37) % 90);
        ctx.lineTo(x, GROUND_Y - h);
        ctx.lineTo(x + 48, GROUND_Y - h);
        continue;
      }
      ctx.lineTo(x, GROUND_Y - yOffset);
    }
    ctx.lineTo(CANVAS_W, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Mid parallax monoliths / trees / spires (0.34x speed)
    ctx.fillStyle = theme.midLayer;
    const spacing = 140;
    const offset = (scroll * 0.34) % spacing;
    for (let i = -1; i < Math.ceil(CANVAS_W / spacing) + 2; i++) {
      const bx = i * spacing - offset;
      const seed = Math.abs(Math.floor((scroll * 0.34 + i * spacing) / spacing));
      const h = 46 + ((seed * 29) % 58);

      if (theme.id === "cyber_jungle") {
        ctx.fillRect(bx + 18, GROUND_Y - h - 22, 14, h + 22);
        ctx.beginPath();
        ctx.ellipse(bx + 25, GROUND_Y - h - 22, 34, 14, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (theme.id === "volcanic_wasteland") {
        ctx.beginPath();
        ctx.moveTo(bx, GROUND_Y);
        ctx.lineTo(bx + 22, GROUND_Y - h - 18);
        ctx.lineTo(bx + 46, GROUND_Y);
        ctx.closePath();
        ctx.fill();
      } else if (theme.id === "frozen_planet") {
        ctx.beginPath();
        ctx.moveTo(bx + 6, GROUND_Y);
        ctx.lineTo(bx + 18, GROUND_Y - h - 24);
        ctx.lineTo(bx + 36, GROUND_Y - h * 0.45);
        ctx.lineTo(bx + 48, GROUND_Y);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(bx + 10, GROUND_Y - h, 26, h);
        ctx.fillStyle = `${theme.accent}44`;
        ctx.fillRect(bx + 18, GROUND_Y - h + 8, 4, Math.max(8, h - 16));
        ctx.fillStyle = theme.midLayer;
      }
    }

    // Dynamic biome weather layer
    if (highQuality) {
      this.drawBiomeWeather(ctx, theme, time, alpha);
    } else {
      for (let i = 0; i < 18; i++) {
        const sp = this.specks[i];
        ctx.fillStyle = theme.accent;
        ctx.globalAlpha = alpha * sp.alpha;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = alpha;

    // Ground deck
    const groundGrad = ctx.createLinearGradient(0, GROUND_Y, 0, CANVAS_H);
    groundGrad.addColorStop(0, theme.groundTop);
    groundGrad.addColorStop(1, theme.groundBottom);
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, GROUND_Y, CANVAS_W, CANVAS_H - GROUND_Y);

    // Perspective holographic grid lines on ground
    ctx.strokeStyle = `${theme.groundLine}30`;
    ctx.lineWidth = 1;
    const gridSpacing = 72;
    const gOff = scroll % gridSpacing;
    for (let gx = -gridSpacing; gx <= CANVAS_W + gridSpacing; gx += gridSpacing) {
      const topX = gx - gOff;
      ctx.beginPath();
      ctx.moveTo(topX, GROUND_Y);
      ctx.lineTo(topX - 42, CANVAS_H);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y + 26);
    ctx.lineTo(CANVAS_W, GROUND_Y + 26);
    ctx.moveTo(0, GROUND_Y + 52);
    ctx.lineTo(CANVAS_W, GROUND_Y + 52);
    ctx.stroke();

    // Glowing horizon rail
    ctx.strokeStyle = theme.groundLine;
    ctx.lineWidth = 3;
    ctx.shadowColor = theme.groundLine;
    ctx.shadowBlur = highQuality ? 10 : 0;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(CANVAS_W, GROUND_Y);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Scan pulse traveling along the ground rail
    const pulseX = ((time * 240) % (CANVAS_W + 200)) - 100;
    const pulseGrad = ctx.createLinearGradient(pulseX - 60, 0, pulseX + 60, 0);
    pulseGrad.addColorStop(0, "rgba(255,255,255,0)");
    pulseGrad.addColorStop(0.5, "#ffffffaa");
    pulseGrad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.strokeStyle = pulseGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pulseX - 60, GROUND_Y);
    ctx.lineTo(pulseX + 60, GROUND_Y);
    ctx.stroke();

    ctx.restore();
  }

  private drawBiomeWeather(
    ctx: CanvasRenderingContext2D,
    theme: EnvironmentTheme,
    time: number,
    alpha: number
  ): void {
    if (theme.id === "cyber_jungle") {
      // Diagonal cyber-rain
      ctx.strokeStyle = `rgba(68, 229, 160, ${alpha * 0.28})`;
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 28; i++) {
        const rx = ((i * 79 - time * 260) % (CANVAS_W + 80) + CANVAS_W + 80) % (CANVAS_W + 80) - 40;
        const ry = ((i * 53 + time * 420) % GROUND_Y);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 8, ry + 18);
        ctx.stroke();
      }
    } else if (theme.id === "frozen_planet") {
      // Drifting crystalline snow
      for (let i = 0; i < 36; i++) {
        const sx = ((i * 61 - time * 85) % CANVAS_W + CANVAS_W) % CANVAS_W;
        const sy = ((i * 41 + time * 68) % GROUND_Y);
        ctx.fillStyle = `rgba(225, 248, 255, ${alpha * 0.55})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.5 + (i % 3) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (theme.id === "volcanic_wasteland") {
      // Rising glowing embers
      for (let i = 0; i < 32; i++) {
        const ex = ((i * 83 - time * 110) % CANVAS_W + CANVAS_W) % CANVAS_W;
        const ey = GROUND_Y - (((i * 47 + time * 95) % GROUND_Y));
        ctx.fillStyle = `rgba(255, 145, 72, ${alpha * 0.65})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 1.8 + (i % 2), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (theme.id === "abandoned_future_city") {
      // Vertical data-rain streaks
      ctx.fillStyle = `rgba(192, 132, 252, ${alpha * 0.28})`;
      for (let i = 0; i < 22; i++) {
        const dx = ((i * 97 - time * 90) % CANVAS_W + CANVAS_W) % CANVAS_W;
        const dy = ((i * 71 + time * 210) % GROUND_Y);
        ctx.fillRect(dx, dy, 2, 14);
      }
    } else {
      // Ancient Lost World bioluminescent spores
      for (let i = 0; i < this.specks.length; i++) {
        const sp = this.specks[i];
        ctx.fillStyle = theme.accent;
        ctx.globalAlpha = alpha * sp.alpha;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
