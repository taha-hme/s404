export class WordBlitzAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(params: {
    freqStart: number;
    freqEnd: number;
    duration: number;
    type: OscillatorType;
    gain: number;
    delay?: number;
  }): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + (params.delay ?? 0);
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = params.type;
    osc.frequency.setValueAtTime(params.freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, params.freqEnd),
      now + params.duration
    );

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(params.gain, now + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + params.duration);

    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + params.duration + 0.02);
  }

  playFire(): void {
    this.playTone({
      freqStart: 620,
      freqEnd: 290,
      duration: 0.075,
      type: 'triangle',
      gain: 0.07,
    });
  }

  playDash(): void {
    this.playTone({
      freqStart: 280,
      freqEnd: 540,
      duration: 0.12,
      type: 'sine',
      gain: 0.08,
    });
  }

  playWordCapture(combo: number): void {
    const step = Math.min(8, Math.max(0, combo - 1));
    const base = 440 * Math.pow(1.06, step);
    this.playTone({
      freqStart: base,
      freqEnd: base * 1.25,
      duration: 0.11,
      type: 'sine',
      gain: 0.11,
    });
    this.playTone({
      freqStart: base * 1.5,
      freqEnd: base * 1.5,
      duration: 0.14,
      type: 'triangle',
      gain: 0.09,
      delay: 0.055,
    });
  }

  playEnemyHit(): void {
    this.playTone({
      freqStart: 220,
      freqEnd: 150,
      duration: 0.06,
      type: 'square',
      gain: 0.045,
    });
  }

  playEnemyDestroy(): void {
    this.playTone({
      freqStart: 320,
      freqEnd: 110,
      duration: 0.13,
      type: 'sawtooth',
      gain: 0.065,
    });
  }

  playDamage(): void {
    this.playTone({
      freqStart: 190,
      freqEnd: 75,
      duration: 0.22,
      type: 'sawtooth',
      gain: 0.12,
    });
  }

  playWaveClear(): void {
    this.playTone({ freqStart: 523.25, freqEnd: 523.25, duration: 0.1, type: 'triangle', gain: 0.09 });
    this.playTone({
      freqStart: 659.25,
      freqEnd: 659.25,
      duration: 0.1,
      type: 'triangle',
      gain: 0.09,
      delay: 0.08,
    });
    this.playTone({
      freqStart: 783.99,
      freqEnd: 987.77,
      duration: 0.18,
      type: 'triangle',
      gain: 0.1,
      delay: 0.16,
    });
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
