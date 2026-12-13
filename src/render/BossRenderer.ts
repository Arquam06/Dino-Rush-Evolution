import { CANVAS_W, GROUND_Y } from "../game/constants.ts";
import type { BossDirector } from "../game/BossDirector.ts";

export function drawBossEncounter(
  ctx: CanvasRenderingContext2D,
  boss: BossDirector
): void {
  if (!boss.active) return;

  // Draw Hyper-Gate portal on far right during Final Escape
  if (boss.escapePhase) {
    ctx.save();
    const gx = CANVAS_W - 32;
    const pulse = 0.7 + Math.sin(boss.animPhase * 12) * 0.3;
    ctx.strokeStyle = `rgba(68, 229, 160, ${pulse})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(gx, GROUND_Y - 95, 22, 85, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Draw Boss Creature (facing left toward runner!)
  ctx.save();
  ctx.translate(boss.bossX, boss.bossY);
  const breath = Math.sin(boss.animPhase * 5) * 3;

  // Glow aura
  const aura = ctx.createRadialGradient(55, 65, 10, 55, 65, 95);
  aura.addColorStop(0, boss.escapePhase ? "rgba(255,90,110,0.45)" : "rgba(255,140,60,0.28)");
  aura.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(55, 65, 95, 0, Math.PI * 2);
  ctx.fill();

  // Armored Tail
  ctx.fillStyle = "#34131c";
  ctx.beginPath();
  ctx.moveTo(85, 72);
  ctx.lineTo(138, 42 + breath);
  ctx.lineTo(130, 82);
  ctx.closePath();
  ctx.fill();

  // Heavy Torso
  ctx.fillStyle = "#521b27";
  ctx.beginPath();
  ctx.roundRect(30, 38 + breath * 0.4, 66, 62, 14);
  ctx.fill();

  // Glowing Chrono Core
  ctx.fillStyle = "#ff5a6e";
  ctx.shadowColor = "#ff5a6e";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(56, 68 + breath * 0.4, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Massive Head & Jaw facing Left
  ctx.fillStyle = "#6c2333";
  ctx.beginPath();
  ctx.roundRect(-8, 12 + breath, 56, 36, 10);
  ctx.fill();

  ctx.fillStyle = "#3b131d";
  ctx.beginPath();
  ctx.roundRect(-4, 42 + breath * 1.4, 44, 14, 5);
  ctx.fill();

  // Visor Eye
  ctx.fillStyle = "#ffbe5c";
  ctx.beginPath();
  ctx.arc(8, 28 + breath, 5, 0, Math.PI * 2);
  ctx.fill();

  // Dorsal Mech Spines
  ctx.fillStyle = "#ff5a6e";
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(40 + i * 13, 38 + breath * 0.4);
    ctx.lineTo(46 + i * 13, 20 + breath * 0.4);
    ctx.lineTo(52 + i * 13, 38 + breath * 0.4);
    ctx.closePath();
    ctx.fill();
  }

  // Legs
  const stride = Math.sin(boss.animPhase * 9) * 10;
  ctx.fillStyle = "#411520";
  ctx.fillRect(38 + stride * 0.5, 96, 16, 42);
  ctx.fillRect(66 - stride * 0.5, 96, 16, 42);

  ctx.restore();

  // Draw Boss Projectiles & Warning Telegraphs
  for (let i = 0; i < boss.projectiles.length; i++) {
    const p = boss.projectiles[i];
    ctx.save();
    if (p.kind === "beam") {
      if (!p.armed) {
        ctx.fillStyle = "rgba(255, 90, 110, 0.2)";
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.strokeStyle = "#ff5a6e";
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(p.x, p.y, p.w, p.h);
        ctx.setLineDash([]);
        ctx.fillStyle = "#ff99a8";
        ctx.font = "bold 12px monospace";
        ctx.fillText("⚠ TITAN LASER LOCKING", 240, p.y - 6);
      } else {
        ctx.shadowColor = "#ff3b5c";
        ctx.shadowBlur = 18;
        ctx.fillStyle = "#ff3b5c";
        ctx.fillRect(p.x, p.y, p.w, p.h);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(p.x, p.y + 6, p.w, p.h - 12);
      }
    } else if (p.kind === "plasma") {
      if (!p.armed) {
        ctx.strokeStyle = "rgba(255, 179, 71, 0.65)";
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(0, p.y + p.h * 0.5);
        ctx.lineTo(p.x, p.y + p.h * 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.shadowColor = "#ffb347";
        ctx.shadowBlur = 14;
        ctx.fillStyle = "#ff7847";
        ctx.beginPath();
        ctx.ellipse(p.x + p.w * 0.5, p.y + p.h * 0.5, p.w * 0.5, p.h * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (p.kind === "shockwave") {
      if (!p.armed) {
        ctx.fillStyle = "rgba(255, 90, 110, 0.3)";
        ctx.fillRect(0, GROUND_Y - 10, CANVAS_W, 10);
      } else {
        ctx.fillStyle = "#ff5a6e";
        ctx.beginPath();
        ctx.moveTo(p.x, GROUND_Y);
        ctx.lineTo(p.x + p.w * 0.5, p.y);
        ctx.lineTo(p.x + p.w, GROUND_Y);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
