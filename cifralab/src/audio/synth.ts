import type { InstrumentType } from '../types/music';
import { midiToFrequency } from '../theory/notes';

class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.72;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public playSingleNote(midi: number, instrument: InstrumentType, delaySec = 0, durationSec = 1.4): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const startTime = ctx.currentTime + delaySec;
    const freq = midiToFrequency(midi);

    if (instrument === 'guitar') {
      this.triggerGuitarVoice(ctx, this.masterGain, freq, startTime, durationSec);
    } else if (instrument === 'bass') {
      this.triggerBassVoice(ctx, this.masterGain, freq, startTime, durationSec * 0.9);
    } else {
      this.triggerPianoVoice(ctx, this.masterGain, freq, startTime, durationSec * 1.15);
    }
  }

  public playChord(
    midiNotes: number[],
    instrument: InstrumentType,
    options?: { strum?: boolean; arpeggiate?: boolean }
  ): void {
    if (this.muted || midiNotes.length === 0) return;
    const sorted = [...midiNotes].sort((a, b) => a - b);
    const stepDelay = options?.arpeggiate
      ? 0.14
      : options?.strum !== false && instrument === 'guitar'
      ? 0.032
      : instrument === 'bass'
      ? 0.045
      : 0.012;

    sorted.forEach((midi, idx) => {
      this.playSingleNote(midi, instrument, idx * stepDelay, options?.arpeggiate ? 1.5 : 1.75);
    });
  }

  private triggerGuitarVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number
  ): void {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);

    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq * 1.0015, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(4800, freq * 7.5), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 2.1), startTime + Math.min(0.55, duration));
    filter.Q.value = 1.2;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.22, startTime + Math.min(0.008, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.055, startTime + Math.min(0.45, duration * 0.65));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    const mix2 = ctx.createGain();
    mix2.gain.value = 0.28;

    osc1.connect(filter);
    osc2.connect(mix2);
    mix2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration + 0.05);
  }

  private triggerBassVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number
  ): void {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(1800, freq * 5.2), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(160, freq * 1.8), startTime + Math.min(0.35, duration));

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.36, startTime + Math.min(0.012, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.11, startTime + Math.min(0.35, duration * 0.65));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration + 0.05);
  }

  private triggerPianoVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    duration: number
  ): void {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const osc3 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, startTime);

    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, startTime);

    const g2 = ctx.createGain();
    g2.gain.value = 0.24;
    const g3 = ctx.createGain();
    g3.gain.value = 0.09;

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(5400, freq * 8), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.5), startTime + Math.min(0.7, duration));

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(0.24, startTime + Math.min(0.006, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.075, startTime + Math.min(0.55, duration * 0.65));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    osc3.connect(g3);
    g3.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc1.start(startTime);
    osc2.start(startTime);
    osc3.start(startTime);
    osc1.stop(startTime + duration + 0.05);
    osc2.stop(startTime + duration + 0.05);
    osc3.stop(startTime + duration + 0.05);
  }
}

export const audioEngine = new StudioAudioEngine();
