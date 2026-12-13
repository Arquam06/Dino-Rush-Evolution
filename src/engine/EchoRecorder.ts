import type { DinoState, EchoFrame } from "../types/game.ts";

const ECHO_PREV_KEY = "dre_echo_prev_v1";
const ECHO_BEST_KEY = "dre_echo_best_v1";
const RECORD_INTERVAL = 0.05; // 20Hz compressed trajectory
const MAX_FRAMES = 2400; // up to 2 minutes of crisp ghost data

export interface EchoReplaySample {
  xOffset: number;
  y: number;
  ducking: boolean;
  gravityInverted: boolean;
  evolutionStage: number;
  score: number;
  label: string;
}

export class EchoRecorder {
  private recording: EchoFrame[] = [];
  private playback: EchoFrame[] = [];
  private recordTimer = 0;
  private bestEchoScore = 0;
  private playbackLabel = "ECHO";

  constructor() {
    this.loadStoredEcho(false);
  }

  loadStoredEcho(preferBest: boolean): void {
    this.playback = [];
    this.bestEchoScore = 0;
    try {
      const bestRaw = localStorage.getItem(ECHO_BEST_KEY);
      const prevRaw = localStorage.getItem(ECHO_PREV_KEY);

      const bestParsed = bestRaw ? (JSON.parse(bestRaw) as { score: number; frames: EchoFrame[] }) : null;
      const prevParsed = prevRaw ? (JSON.parse(prevRaw) as { score: number; frames: EchoFrame[] }) : null;

      if (preferBest && bestParsed?.frames?.length) {
        this.playback = bestParsed.frames;
        this.bestEchoScore = bestParsed.score;
        this.playbackLabel = "BEST ECHO";
      } else if (prevParsed?.frames?.length) {
        this.playback = prevParsed.frames;
        this.bestEchoScore = prevParsed.score;
        this.playbackLabel = "PREV ECHO";
      } else if (bestParsed?.frames?.length) {
        this.playback = bestParsed.frames;
        this.bestEchoScore = bestParsed.score;
        this.playbackLabel = "BEST ECHO";
      }
    } catch {
      this.playback = [];
    }
  }

  startRecording(preferBestEcho: boolean): void {
    this.recording = [];
    this.recordTimer = 0;
    this.loadStoredEcho(preferBestEcho);
  }

  hasGhost(): boolean {
    return this.playback.length > 2;
  }

  setPlaybackFrames(frames: EchoFrame[], label = "ECHO"): void {
    this.playback = frames;
    this.playbackLabel = label;
    this.bestEchoScore = frames.length ? frames[frames.length - 1].score : 0;
  }

  getBestEchoScore(): number {
    return this.bestEchoScore;
  }

  record(dt: number, elapsed: number, dino: DinoState, score: number): void {
    this.recordTimer += dt;
    if (this.recordTimer < RECORD_INTERVAL) return;
    this.recordTimer = 0;

    if (this.recording.length >= MAX_FRAMES) return;
    this.recording.push({
      t: Math.round(elapsed * 100) / 100,
      x: Math.round(dino.x),
      y: Math.round(dino.y),
      ducking: dino.ducking,
      gravityInverted: dino.gravityInverted,
      evolutionStage: dino.evolutionStage,
      score: Math.floor(score),
    });
  }

  trimToElapsed(elapsed: number): void {
    while (
      this.recording.length > 0 &&
      this.recording[this.recording.length - 1].t > elapsed
    ) {
      this.recording.pop();
    }
  }

  finishRun(finalScore: number): void {
    if (this.recording.length < 5) return;
    try {
      localStorage.setItem(
        ECHO_PREV_KEY,
        JSON.stringify({ score: finalScore, frames: this.recording })
      );
      const bestRaw = localStorage.getItem(ECHO_BEST_KEY);
      const prevBest = bestRaw ? ((JSON.parse(bestRaw) as { score: number }).score ?? 0) : 0;
      if (finalScore >= prevBest) {
        localStorage.setItem(
          ECHO_BEST_KEY,
          JSON.stringify({ score: finalScore, frames: this.recording })
        );
      }
    } catch {
      // ignore storage quota errors
    }
  }

  sampleAt(elapsed: number, currentPlayerScore: number): EchoReplaySample | null {
    if (this.playback.length < 2) return null;

    // Binary search for time bracket
    let lo = 0;
    let hi = this.playback.length - 1;
    if (elapsed > this.playback[hi].t) {
      return null; // Echo run finished
    }

    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.playback[mid].t <= elapsed) lo = mid;
      else hi = mid;
    }

    const a = this.playback[lo];
    const b = this.playback[hi];
    const span = Math.max(0.001, b.t - a.t);
    const alpha = Math.min(1, Math.max(0, (elapsed - a.t) / span));

    const y = a.y + (b.y - a.y) * alpha;
    const score = Math.floor(a.score + (b.score - a.score) * alpha);
    const scoreDiff = score - Math.floor(currentPlayerScore);
    const xOffset = Math.max(-75, Math.min(190, scoreDiff * 0.45));

    return {
      xOffset,
      y,
      ducking: alpha < 0.5 ? a.ducking : b.ducking,
      gravityInverted: alpha < 0.5 ? a.gravityInverted : b.gravityInverted,
      evolutionStage: alpha < 0.5 ? a.evolutionStage : b.evolutionStage,
      score,
      label: this.playbackLabel,
    };
  }
}
