import { GROUND_Y } from "../game/constants.ts";
import type { ObstacleEntity } from "../types/game.ts";

export function drawIntelligentObstacle(
  ctx: CanvasRenderingContext2D,
  obs: ObstacleEntity,
  time: number,
  highContrast: boolean
): void {
  ctx.save();

  // Readable danger warning telegraphs before activation/shift
  if (obs.behavior === "lane_shifter" && obs.warnTimer > 0) {
    const cx = obs.x + obs.w * 0.5;
    const arrowDir = obs.laneTargetY < obs.y ? -1 : 1;
    ctx.save();
    ctx.strokeStyle = highContrast ? "#ffb347" : "rgba(255,179,71,0.75)";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, obs.y + obs.h * 0.5);
    ctx.lineTo(cx, obs.laneTargetY + obs.h * 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#ffb347";
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.fillText(arrowDir < 0 ? "▲ SHIFT" : "▼ SHIFT", cx, obs.laneTargetY - 6);
    ctx.restore();
  }

  if (obs.behavior === "telegraph_trap") {
    const cx = obs.x + obs.w * 0.5;
    if (!obs.armed) {
      // Safe warning zone telegraph
      const pulse = 0.45 + Math.abs(Math.sin(time * 16)) * 0.55;
      ctx.fillStyle = `rgba(255, 90, 110, ${0.24 * pulse})`;
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
      ctx.strokeStyle = "#ff5a6e";
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(obs.x, obs.y, obs.w, obs.h);
      ctx.setLineDash([]);
      ctx.fillStyle = "#ff8fa3";
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.fillText("⚠ LASER", cx, obs.y - 8);
      ctx.restore();
      return;
    } else {
      // Armed laser pylon
      ctx.shadowColor = "#ff5a6e";
      ctx.shadowBlur = 16;
      ctx.fillStyle = "#ff3b5c";
      ctx.fillRect(obs.x + 6, obs.y, obs.w - 12, obs.h);
      ctx.fillStyle = "#ffe3e8";
      ctx.fillRect(obs.x + 11, obs.y, obs.w - 22, obs.h);
      ctx.restore();
      return;
    }
  }

  if (obs.kind === "drone" || obs.kind === "shifter") {
    const hover = obs.behavior === "lane_shifter" ? 0 : Math.sin(obs.phase) * 4;
    const cx = obs.x + obs.w * 0.5;
    const cy = obs.y + obs.h * 0.5 + hover;

    ctx.shadowColor = obs.accent;
    ctx.shadowBlur = 12;
    ctx.fillStyle = obs.color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, obs.w * 0.46, obs.h * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Directional chevron warning for horizontal patrol drones
    if (obs.behavior === "horizontal_patrol") {
      ctx.fillStyle = "#38e8ff";
      ctx.font = "bold 12px monospace";
      ctx.textAlign = "right";
      ctx.fillText("◀◀", obs.x - 6, cy + 4);
    }

    ctx.strokeStyle = obs.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 22, cy - 6);
    ctx.lineTo(cx - 6, cy - 16);
    ctx.moveTo(cx + 22, cy - 6);
    ctx.lineTo(cx + 6, cy - 16);
    ctx.stroke();

    ctx.fillStyle = obs.behavior === "lane_shifter" ? "#ffb347" : "#ff4d6d";
    ctx.beginPath();
    ctx.arc(cx - 6, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (obs.kind === "stalker") {
    // Reactive cyber-stalker hazard with lock-on indicator
    const cx = obs.x + obs.w * 0.5;
    const cy = obs.y + obs.h * 0.5;
    ctx.fillStyle = obs.color;
    ctx.beginPath();
    ctx.roundRect(obs.x, obs.y + 8, obs.w, obs.h - 8, 8);
    ctx.fill();

    ctx.fillStyle = obs.accent;
    ctx.beginPath();
    ctx.moveTo(obs.x + 8, obs.y + 10);
    ctx.lineTo(obs.x + 2, obs.y);
    ctx.lineTo(obs.x + 18, obs.y + 10);
    ctx.fill();

    ctx.fillStyle = obs.reacted ? "#ff5a6e" : "#c084fc";
    ctx.beginPath();
    ctx.arc(obs.x + 12, obs.y + 18, 4, 0, Math.PI * 2);
    ctx.fill();

    if (obs.reacted && obs.warnTimer > 0) {
      ctx.strokeStyle = "#ff5a6e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    // Prehistoric-Tech Obelisk / Monolith
    ctx.fillStyle = obs.color;
    ctx.beginPath();
    ctx.moveTo(obs.x + 4, obs.y + obs.h);
    ctx.lineTo(obs.x + obs.w * 0.25, obs.y + 4);
    ctx.lineTo(obs.x + obs.w * 0.5, obs.y);
    ctx.lineTo(obs.x + obs.w * 0.78, obs.y + 6);
    ctx.lineTo(obs.x + obs.w - 3, obs.y + obs.h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = obs.accent;
    ctx.lineWidth = 2;
    ctx.shadowColor = obs.accent;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(obs.x + obs.w * 0.5, obs.y + 6);
    ctx.lineTo(obs.x + obs.w * 0.5, GROUND_Y - 5);
    ctx.stroke();
  }

  ctx.restore();
}
