import type { SettingsState } from "../types/game.ts";

const PENTATONIC_RATIOS = [1, 1.1892, 1.3348, 1.4983, 1.7818, 2.0, 2.3784, 1.4983];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private settings: SettingsState;
  private ambientOsc: OscillatorNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicBaseHz = 73.42;

  constructor(settings: SettingsState) {
    this.settings = { ...settings };
  }

  updateSettings(next: SettingsState): void {
    this.settings = { ...next };
    if (!this.settings.soundEnabled) {
      this.stopAmbient();
      this.stopMusic();
    } else {
      if (this.ambientGain && this.ctx) {
        this.ambientGain.gain.setTargetAtTime(
          0.022 * this.settings.ambientVolume,
          this.ctx.currentTime,
          0.15
        );
      }
      if (!this.settings.musicEnabled || this.settings.musicVolume <= 0.01) {
        this.stopMusic();
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.settings.soundEnabled) return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    channel: "sfx" | "music" = "sfx"
  ): void {
    const ac = this.ensureContext();
    if (!ac) return;
    const scale =
      channel === "music" ? this.settings.musicVolume : this.settings.sfxVolume;
    const v = Math.max(0.0001, volume * scale);
    if (v <= 0.0002) return;

    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);

    gain.gain.setValueAtTime(v, t0);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  startAmbient(baseHz = 73.42): void {
    this.musicBaseHz = baseHz;
    const ac = this.ensureContext();
    if (!ac) return;

    if (this.settings.ambientVolume > 0.01) {
      if (!this.ambientOsc || !this.ambientGain || !this.ambientFilter) {
        const osc = ac.createOscillator();
        const filter = ac.createBiquadFilter();
        const gain = ac.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(baseHz, ac.currentTime);
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(220, ac.currentTime);
        gain.gain.setValueAtTime(0.0001, ac.currentTime);
        gain.gain.linearRampToValueAtTime(
          0.022 * this.settings.ambientVolume,
          ac.currentTime + 0.8
        );
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ac.destination);
        osc.start();
        this.ambientOsc = osc;
        this.ambientFilter = filter;
        this.ambientGain = gain;
      } else {
        this.ambientOsc.frequency.setTargetAtTime(baseHz, ac.currentTime, 0.8);
        this.ambientGain.gain.setTargetAtTime(
          0.022 * this.settings.ambientVolume,
          ac.currentTime,
          0.5
        );
      }
    }

    this.startMusic(baseHz);
  }

  startMusic(baseHz = this.musicBaseHz): void {
    this.musicBaseHz = baseHz;
    if (!this.settings.soundEnabled || !this.settings.musicEnabled) return;
    if (this.settings.musicVolume <= 0.01) return;
    if (this.musicTimer !== null) return;

    this.musicTimer = window.setInterval(() => {
      if (
        !this.settings.soundEnabled ||
        !this.settings.musicEnabled ||
        this.settings.musicVolume <= 0.01
      ) {
        return;
      }
      const ratio = PENTATONIC_RATIOS[this.musicStep % PENTATONIC_RATIOS.length];
      const melodyHz = this.musicBaseHz * 3 * ratio;
      this.tone(melodyHz, melodyHz * 0.995, 0.22, "sine", 0.024, 0, "music");

      if (this.musicStep % 2 === 0) {
        this.tone(this.musicBaseHz * 1.5, this.musicBaseHz * 1.48, 0.26, "triangle", 0.02, 0, "music");
      }
      this.musicStep += 1;
    }, 260);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  setAmbientFrequency(hz: number): void {
    this.musicBaseHz = hz;
    if (this.ambientOsc && this.ctx) {
      this.ambientOsc.frequency.setTargetAtTime(hz, this.ctx.currentTime, 0.9);
    }
  }

  stopAmbient(): void {
    this.stopMusic();
    if (this.ambientOsc && this.ambientGain && this.ctx) {
      try {
        this.ambientGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.12);
        const osc = this.ambientOsc;
        setTimeout(() => {
          try {
            osc.stop();
            osc.disconnect();
          } catch {
            // ignore already stopped
          }
        }, 250);
      } catch {
        // ignore
      }
    }
    this.ambientOsc = null;
    this.ambientGain = null;
    this.ambientFilter = null;
  }

  playJump(airJump = false): void {
    if (airJump) {
      this.tone(420, 920, 0.14, "sine", 0.06);
      this.tone(620, 1180, 0.1, "triangle", 0.04, 0.03);
    } else {
      this.tone(240, 590, 0.13, "triangle", 0.065);
    }
  }

  playLand(): void {
    this.tone(130, 55, 0.08, "sine", 0.04);
  }

  playCollect(highRisk = false): void {
    if (highRisk) {
      this.tone(720, 1280, 0.12, "sine", 0.055);
      this.tone(980, 1620, 0.14, "triangle", 0.045, 0.05);
    } else {
      this.tone(640, 1120, 0.13, "sine", 0.05);
    }
  }

  playPowerUp(): void {
    this.tone(360, 740, 0.16, "triangle", 0.06);
    this.tone(540, 1080, 0.18, "sine", 0.05, 0.07);
  }

  playShieldBreak(): void {
    this.tone(460, 160, 0.22, "sawtooth", 0.065);
    this.tone(880, 320, 0.16, "triangle", 0.05);
  }

  playHit(): void {
    this.tone(160, 42, 0.34, "sawtooth", 0.09);
    this.tone(95, 34, 0.4, "square", 0.05, 0.04);
  }

  playCombo(combo: number): void {
    const base = Math.min(1100, 420 + combo * 45);
    this.tone(base, base * 1.35, 0.1, "sine", 0.045);
  }

  playEvolution(): void {
    const notes = [330, 440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      this.tone(n, n * 1.12, 0.22, "triangle", 0.06, idx * 0.075);
    });
  }

  playRewind(): void {
    this.tone(980, 260, 0.32, "sine", 0.07);
    this.tone(640, 190, 0.35, "triangle", 0.05, 0.06);
  }

  playDash(): void {
    this.tone(520, 210, 0.16, "sawtooth", 0.045);
  }

  playWarning(): void {
    this.tone(740, 620, 0.12, "square", 0.04);
    this.tone(740, 620, 0.12, "square", 0.04, 0.16);
  }

  playUiClick(): void {
    this.tone(520, 740, 0.05, "sine", 0.03);
  }
}
