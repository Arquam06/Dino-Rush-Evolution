import { CEILING_Y, GROUND_Y, PHYSICS } from "./constants.ts";
import type { DinoState, Rect } from "../types/game.ts";

export class DinoEntity {
  public state: DinoState;
  private jumpHeld = false;
  private duckHeld = false;

  constructor() {
    this.state = this.createInitialState();
  }

  private createInitialState(): DinoState {
    return {
      x: PHYSICS.dinoX,
      y: GROUND_Y - PHYSICS.dinoHeight,
      w: PHYSICS.dinoWidth,
      h: PHYSICS.dinoHeight,
      vy: 0,
      grounded: true,
      ducking: false,
      gravityInverted: false,
      airJumpsLeft: 0,
      maxAirJumps: 0,
      dashCooldown: 0,
      dashTimer: 0,
      slamActive: false,
      invulnTimer: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      stridePhase: 0,
      squashX: 1,
      squashY: 1,
      evolutionStage: 1,
    };
  }

  reset(evolutionStage = 1): void {
    this.state = this.createInitialState();
    this.setEvolutionStage(evolutionStage);
    this.jumpHeld = false;
    this.duckHeld = false;
  }

  setEvolutionStage(stage: number): void {
    this.state.evolutionStage = stage;
    this.state.maxAirJumps = stage >= 5 ? 2 : stage >= 2 ? 1 : 0;
    if (this.state.grounded) {
      this.state.airJumpsLeft = this.state.maxAirJumps;
    }
  }

  requestJump(): void {
    this.jumpHeld = true;
    this.state.jumpBufferTimer = PHYSICS.jumpBufferDuration;
  }

  releaseJump(): void {
    this.jumpHeld = false;
    const gDir = this.state.gravityInverted ? -1 : 1;
    // Variable jump height for crisp arcade control
    if (!this.state.grounded && this.state.vy * gDir < -220) {
      this.state.vy *= 0.56;
    }
  }

  setDuck(active: boolean): void {
    this.duckHeld = active;
  }

  triggerDash(): boolean {
    if (this.state.evolutionStage < 3 || this.state.dashCooldown > 0) {
      return false;
    }
    this.state.dashTimer = 0.24;
    this.state.dashCooldown = 3.2;
    this.state.vy = 0;
    this.state.squashX = 1.24;
    this.state.squashY = 0.78;
    return true;
  }

  update(
    dt: number,
    worldSpeed: number,
    onJump?: (isAirJump: boolean) => void,
    onLand?: (impactVelocity: number, triggeredSlam: boolean) => void,
    gravityScale = 1
  ): void {
    const s = this.state;
    const gDir = s.gravityInverted ? -1 : 1;

    if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - dt);
    if (s.dashCooldown > 0) s.dashCooldown = Math.max(0, s.dashCooldown - dt);
    if (s.dashTimer > 0) s.dashTimer = Math.max(0, s.dashTimer - dt);
    if (s.coyoteTimer > 0) s.coyoteTimer = Math.max(0, s.coyoteTimer - dt);
    if (s.jumpBufferTimer > 0) s.jumpBufferTimer = Math.max(0, s.jumpBufferTimer - dt);

    // Buffered jump execution (ground / coyote / air jump)
    if (s.jumpBufferTimer > 0) {
      if (s.grounded || s.coyoteTimer > 0) {
        s.vy = PHYSICS.jumpVelocity * gDir;
        s.grounded = false;
        s.coyoteTimer = 0;
        s.jumpBufferTimer = 0;
        s.ducking = false;
        s.squashX = 0.84;
        s.squashY = 1.22;
        onJump?.(false);
      } else if (s.airJumpsLeft > 0) {
        s.vy = PHYSICS.doubleJumpVelocity * gDir;
        s.airJumpsLeft -= 1;
        s.jumpBufferTimer = 0;
        s.ducking = false;
        s.squashX = 0.88;
        s.squashY = 1.18;
        onJump?.(true);
      }
    }

    // Ducking vs airborne fast-fall
    const wasGrounded = s.grounded;
    s.ducking = this.duckHeld && s.grounded;

    if (s.dashTimer <= 0) {
      let grav = PHYSICS.gravity * gravityScale * gDir;
      if (!s.grounded && this.duckHeld) {
        grav *= PHYSICS.fastFallMultiplier;
        if (s.evolutionStage >= 4) {
          s.slamActive = true;
        }
      }
      // Stage 5 subtle glide when holding jump while descending
      if (!s.grounded && s.evolutionStage >= 5 && this.jumpHeld && s.vy * gDir > 0) {
        grav *= 0.42;
      }
      s.vy += grav * dt;
      s.y += s.vy * dt;
    }

    const floorY = GROUND_Y - s.h;
    const ceilingY = CEILING_Y;

    if (!s.gravityInverted) {
      if (s.y >= floorY) {
        const impact = Math.abs(s.vy);
        s.y = floorY;
        s.vy = 0;
        s.grounded = true;
        s.coyoteTimer = PHYSICS.coyoteDuration;
        s.airJumpsLeft = s.maxAirJumps;
        if (!wasGrounded) {
          s.squashX = 1.16;
          s.squashY = 0.85;
          onLand?.(impact, s.slamActive);
          s.slamActive = false;
        }
      } else {
        if (wasGrounded) {
          s.coyoteTimer = PHYSICS.coyoteDuration;
        }
        s.grounded = false;
      }
      if (s.y < ceilingY) {
        s.y = ceilingY;
        if (s.vy < 0) s.vy = 0;
      }
    } else {
      // Gravity inverted: ceiling is the running surface
      if (s.y <= ceilingY) {
        const impact = Math.abs(s.vy);
        s.y = ceilingY;
        s.vy = 0;
        s.grounded = true;
        s.coyoteTimer = PHYSICS.coyoteDuration;
        s.airJumpsLeft = s.maxAirJumps;
        if (!wasGrounded) {
          s.squashX = 1.16;
          s.squashY = 0.85;
          onLand?.(impact, s.slamActive);
          s.slamActive = false;
        }
      } else {
        if (wasGrounded) {
          s.coyoteTimer = PHYSICS.coyoteDuration;
        }
        s.grounded = false;
      }
      if (s.y > floorY) {
        s.y = floorY;
        if (s.vy > 0) s.vy = 0;
      }
    }

    // Smooth squash & stretch recovery
    const relax = Math.min(1, dt * 14);
    s.squashX += (1 - s.squashX) * relax;
    s.squashY += (1 - s.squashY) * relax;

    // Running stride cadence
    if (s.grounded) {
      s.stridePhase += dt * (worldSpeed * 0.032);
    } else {
      s.stridePhase += dt * 4;
    }
  }

  getHitbox(): Rect {
    const s = this.state;
    if (s.ducking) {
      return {
        x: s.x + 6,
        y: s.gravityInverted ? s.y : s.y + (s.h - PHYSICS.dinoDuckHeight),
        w: s.w + 8,
        h: PHYSICS.dinoDuckHeight,
      };
    }
    return {
      x: s.x + 8,
      y: s.y + 4,
      w: s.w - 12,
      h: s.h - 6,
    };
  }
}
