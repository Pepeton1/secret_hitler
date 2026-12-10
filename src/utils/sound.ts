class SoundFX {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(m: boolean) {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playNoiseBurst(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    filterFreq: number,
    q: number,
    peakGain: number
  ) {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + duration * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(startTime);
    source.stop(startTime + duration);
  }

  public playFlip() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playStamp(isFascist = false) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isFascist ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(isFascist ? 140 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.18);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  public playLiberalCheers() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Crowd applause & cheering swell
    this.playNoiseBurst(ctx, now, 2.2, 1100, 0.8, 0.14);
    this.playNoiseBurst(ctx, now + 0.18, 1.9, 1750, 1.1, 0.09);

    // Bright celebratory chord arpeggio
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.68);
    });
  }

  public playFascistMarch() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Martial drum cadence + rally crowd roar
    [0, 0.22, 0.44].forEach((offset) => {
      const drum = ctx.createOscillator();
      const dGain = ctx.createGain();
      drum.type = 'sine';
      const t = now + offset;
      drum.frequency.setValueAtTime(115, t);
      drum.frequency.exponentialRampToValueAtTime(42, t + 0.16);
      dGain.gain.setValueAtTime(0.24, t);
      dGain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
      drum.connect(dGain);
      dGain.connect(ctx.destination);
      drum.start(t);
      drum.stop(t + 0.2);
    });

    // Crowd roar swell
    this.playNoiseBurst(ctx, now + 0.35, 2.0, 580, 1.3, 0.16);

    // Dramatic low brass unison chord
    [110.0, 130.81, 164.81, 220.0].forEach((freq) => {
      const brass = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      brass.type = 'sawtooth';
      brass.frequency.setValueAtTime(freq, now + 0.45);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(700, now + 0.45);
      gain.gain.setValueAtTime(0.001, now + 0.45);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.58);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
      brass.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      brass.start(now + 0.45);
      brass.stop(now + 1.85);
    });
  }

  public playPowerAlert() {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [330, 440, 554.37].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.07, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.32);
    });
  }

  public playVictory(isLiberal: boolean) {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Celebratory crowd & ceremonial brass fanfare
    this.playNoiseBurst(ctx, now + 0.15, 2.8, 1250, 0.9, 0.12);

    const sequence = isLiberal
      ? [
          { f: 392.0, t: 0, d: 0.16 },
          { f: 523.25, t: 0.16, d: 0.16 },
          { f: 659.25, t: 0.32, d: 0.18 },
          { f: 783.99, t: 0.52, d: 0.35 },
          { f: 659.25, t: 0.9, d: 0.18 },
          { f: 1046.5, t: 1.1, d: 1.1 },
        ]
      : [
          { f: 220.0, t: 0, d: 0.18 },
          { f: 261.63, t: 0.18, d: 0.18 },
          { f: 329.63, t: 0.36, d: 0.2 },
          { f: 440.0, t: 0.58, d: 0.4 },
          { f: 392.0, t: 1.0, d: 0.18 },
          { f: 440.0, t: 1.2, d: 1.1 },
        ];

    sequence.forEach(({ f, t, d }) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1900, now + t);
      gain.gain.setValueAtTime(0.001, now + t);
      gain.gain.linearRampToValueAtTime(0.085, now + t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t + d);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + t);
      osc.stop(now + t + d + 0.04);
    });
  }
}

export const soundFX = new SoundFX();
