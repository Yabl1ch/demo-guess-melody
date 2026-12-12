import type { MelodyPattern, SynthPreset } from '../types/game';
import { MELODY_PATTERNS } from './melodies';

const NOTE_SEMITONES: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

function noteToFreq(note: string): number {
  const match = /^([A-G][#b]?)(-?\d)$/.exec(note.trim());
  if (!match) {
    return 440;
  }
  const [, pitch, octStr] = match;
  const semitone = NOTE_SEMITONES[pitch];
  const octave = Number(octStr);
  if (semitone === undefined || Number.isNaN(octave)) {
    return 440;
  }
  const midi = (octave + 1) * 12 + semitone;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface SynthVoiceConfig {
  leadType: OscillatorType;
  leadFilterHz: number;
  attack: number;
  release: number;
  detuneCents: number;
  bassType: OscillatorType;
  bassFilterHz: number;
  delayMix: number;
}

const PRESET_CONFIGS: Record<SynthPreset, SynthVoiceConfig> = {
  cinematic: {
    leadType: 'sawtooth',
    leadFilterHz: 1900,
    attack: 0.035,
    release: 0.22,
    detuneCents: 6,
    bassType: 'triangle',
    bassFilterHz: 420,
    delayMix: 0.24,
  },
  rock: {
    leadType: 'sawtooth',
    leadFilterHz: 2400,
    attack: 0.012,
    release: 0.14,
    detuneCents: 8,
    bassType: 'sawtooth',
    bassFilterHz: 380,
    delayMix: 0.14,
  },
  dance: {
    leadType: 'triangle',
    leadFilterHz: 3200,
    attack: 0.008,
    release: 0.18,
    detuneCents: 5,
    bassType: 'sine',
    bassFilterHz: 340,
    delayMix: 0.22,
  },
  chiptune: {
    leadType: 'square',
    leadFilterHz: 2900,
    attack: 0.006,
    release: 0.08,
    detuneCents: 2,
    bassType: 'triangle',
    bassFilterHz: 520,
    delayMix: 0.1,
  },
  lofi: {
    leadType: 'sine',
    leadFilterHz: 1700,
    attack: 0.025,
    release: 0.3,
    detuneCents: 9,
    bassType: 'sine',
    bassFilterHz: 300,
    delayMix: 0.28,
  },
};

export interface PlaybackSnapshot {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  sourceType: 'synth' | 'custom';
}

class StudioSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayGain: GainNode | null = null;
  private volume = 0.78;

  // Active synth playback state
  private activeNodes = new Set<AudioScheduledSourceNode>();
  private synthPattern: MelodyPattern | null = null;
  private synthStartCtxTime = 0;
  private synthOffsetSec = 0;
  private synthDurationSec = 12;
  private synthPlaying = false;
  private synthEndedTimer: number | null = null;

  // Active custom audio element state
  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private customUrl: string | null = null;
  private customPlaying = false;

  private listeners = new Set<(snapshot: PlaybackSnapshot) => void>();

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;

      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.24;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.22;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1800;

      this.delayGain = this.ctx.createGain();
      this.delayGain.gain.value = 0.2;

      this.delayNode.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(this.delayNode);
      delayFilter.connect(this.delayGain);
      this.delayGain.connect(compressor);

      compressor.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public subscribe(listener: (snapshot: PlaybackSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public getSnapshot(): PlaybackSnapshot {
    if (this.customUrl && this.audioEl) {
      const dur = Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0 ? this.audioEl.duration : 15;
      return {
        isPlaying: this.customPlaying,
        currentTime: Math.min(this.audioEl.currentTime || 0, dur),
        duration: dur,
        sourceType: 'custom',
      };
    }

    let current = this.synthOffsetSec;
    if (this.synthPlaying && this.ctx) {
      current = Math.min(
        this.synthDurationSec,
        Math.max(0, this.ctx.currentTime - this.synthStartCtxTime),
      );
    }

    return {
      isPlaying: this.synthPlaying,
      currentTime: current,
      duration: this.synthDurationSec,
      sourceType: 'synth',
    };
  }

  public setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
    if (this.audioEl) {
      this.audioEl.volume = 1;
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public loadRound(patternId: string, customAudioUrl?: string): void {
    this.stop();

    if (customAudioUrl) {
      this.customUrl = customAudioUrl;
      this.synthPattern = null;
      this.setupCustomAudio(customAudioUrl);
      this.emit();
      return;
    }

    this.customUrl = null;
    this.cleanupCustomAudio();
    const pattern = MELODY_PATTERNS[patternId] ?? MELODY_PATTERNS['cinema-100'];
    this.synthPattern = pattern;
    this.synthDurationSec = (pattern.totalBeats / pattern.bpm) * 60;
    this.synthOffsetSec = 0;
    this.synthPlaying = false;
    this.emit();
  }

  private setupCustomAudio(url: string): void {
    this.cleanupCustomAudio();
    const audio = new Audio();
    audio.src = url;
    audio.preload = 'metadata';
    audio.crossOrigin = 'anonymous';
    audio.addEventListener('loadedmetadata', () => this.emit());
    audio.addEventListener('ended', () => {
      this.customPlaying = false;
      this.emit();
    });
    audio.addEventListener('error', (err) => {
      console.error('[StudioSoundEngine] Failed to load custom audio:', err);
      this.customPlaying = false;
      this.emit();
    });
    this.audioEl = audio;
  }

  private cleanupCustomAudio(): void {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
      this.audioEl = null;
    }
    if (this.mediaSource) {
      try {
        this.mediaSource.disconnect();
      } catch (err) {
        console.warn('[StudioSoundEngine] Disconnect mediaSource:', err);
      }
      this.mediaSource = null;
    }
    this.customPlaying = false;
  }

  public async play(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    if (this.customUrl && this.audioEl) {
      if (!this.mediaSource && this.masterGain) {
        this.mediaSource = ctx.createMediaElementSource(this.audioEl);
        this.mediaSource.connect(this.masterGain);
      }
      if (this.audioEl.ended || (this.audioEl.duration && this.audioEl.currentTime >= this.audioEl.duration - 0.05)) {
        this.audioEl.currentTime = 0;
      }
      try {
        await this.audioEl.play();
        this.customPlaying = true;
      } catch (err) {
        console.error('[StudioSoundEngine] Custom audio play failed:', err);
        this.customPlaying = false;
      }
      this.emit();
      return;
    }

    if (!this.synthPattern) {
      return;
    }

    if (this.synthOffsetSec >= this.synthDurationSec - 0.1) {
      this.synthOffsetSec = 0;
    }

    this.stopActiveSynthNodes();
    this.scheduleSynthFrom(this.synthPattern, this.synthOffsetSec);
    this.synthPlaying = true;
    this.emit();
  }

  public pause(): void {
    if (this.customUrl && this.audioEl) {
      this.audioEl.pause();
      this.customPlaying = false;
      this.emit();
      return;
    }

    if (this.synthPlaying && this.ctx) {
      this.synthOffsetSec = Math.min(
        this.synthDurationSec,
        Math.max(0, this.ctx.currentTime - this.synthStartCtxTime),
      );
      this.stopActiveSynthNodes();
      this.synthPlaying = false;
      this.emit();
    }
  }

  public async togglePlay(): Promise<void> {
    const snap = this.getSnapshot();
    if (snap.isPlaying) {
      this.pause();
    } else {
      await this.play();
    }
  }

  public async restart(): Promise<void> {
    if (this.customUrl && this.audioEl) {
      this.audioEl.currentTime = 0;
      await this.play();
      return;
    }
    this.stopActiveSynthNodes();
    this.synthOffsetSec = 0;
    this.synthPlaying = false;
    await this.play();
  }

  public seek(seconds: number): void {
    const snap = this.getSnapshot();
    const clamped = Math.max(0, Math.min(snap.duration, seconds));

    if (this.customUrl && this.audioEl) {
      this.audioEl.currentTime = clamped;
      this.emit();
      return;
    }

    const wasPlaying = this.synthPlaying;
    this.stopActiveSynthNodes();
    this.synthOffsetSec = clamped;
    if (wasPlaying && this.synthPattern) {
      this.scheduleSynthFrom(this.synthPattern, clamped);
      this.synthPlaying = true;
    }
    this.emit();
  }

  public stop(): void {
    this.stopActiveSynthNodes();
    this.synthPlaying = false;
    this.synthOffsetSec = 0;

    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
      this.customPlaying = false;
    }
    this.emit();
  }

  private stopActiveSynthNodes(): void {
    if (this.synthEndedTimer !== null) {
      window.clearTimeout(this.synthEndedTimer);
      this.synthEndedTimer = null;
    }
    this.activeNodes.forEach((node) => {
      try {
        node.stop();
        node.disconnect();
      } catch (err) {
        // Node may already have stopped naturally
        console.debug('[StudioSoundEngine] Node stop ignored:', err);
      }
    });
    this.activeNodes.clear();
  }

  private scheduleSynthFrom(pattern: MelodyPattern, offsetSec: number): void {
    const ctx = this.ensureContext();
    const cfg = PRESET_CONFIGS[pattern.preset];
    const secPerBeat = 60 / pattern.bpm;
    const now = ctx.currentTime + 0.03;

    this.synthStartCtxTime = now - offsetSec;

    if (this.delayGain) {
      this.delayGain.gain.setValueAtTime(cfg.delayMix, now);
    }

    for (const ev of pattern.notes) {
      const evStartSec = ev.start * secPerBeat;
      const evDurSec = Math.max(0.06, ev.duration * secPerBeat);
      const evEndSec = evStartSec + evDurSec;

      if (evEndSec <= offsetSec) {
        continue;
      }

      const startAt = now + Math.max(0, evStartSec - offsetSec);
      const actualDur = Math.max(0.05, evEndSec - Math.max(evStartSec, offsetSec));
      const freq = noteToFreq(ev.note);
      const role = ev.role ?? 'lead';
      const baseGain = ev.gain ?? (role === 'lead' ? 0.34 : role === 'bass' ? 0.26 : 0.14);

      this.triggerNote(ctx, freq, startAt, actualDur, baseGain, role, cfg);
    }

    const remainingMs = Math.max(80, (this.synthDurationSec - offsetSec) * 1000 + 180);
    this.synthEndedTimer = window.setTimeout(() => {
      this.synthPlaying = false;
      this.synthOffsetSec = 0;
      this.activeNodes.clear();
      this.emit();
    }, remainingMs);
  }

  private triggerNote(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
    role: 'lead' | 'bass' | 'chord',
    cfg: SynthVoiceConfig,
  ): void {
    if (!this.masterGain) {
      return;
    }

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const baseCutoff = role === 'bass' ? cfg.bassFilterHz : role === 'chord' ? 1400 : cfg.leadFilterHz;
    filter.frequency.setValueAtTime(baseCutoff * 1.4, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(220, baseCutoff * 0.72), startTime + duration);
    filter.Q.value = role === 'lead' ? 1.8 : 0.8;

    const env = ctx.createGain();
    const attack = role === 'chord' ? 0.06 : cfg.attack;
    const release = Math.min(cfg.release, duration * 0.7);
    const stopTime = startTime + duration + release;

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    env.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain * 0.65), startTime + duration);
    env.gain.exponentialRampToValueAtTime(0.0001, stopTime);

    filter.connect(env);
    env.connect(this.masterGain);
    if (role !== 'bass' && this.delayNode) {
      env.connect(this.delayNode);
    }

    const osc1 = ctx.createOscillator();
    osc1.type = role === 'bass' ? cfg.bassType : role === 'chord' ? 'triangle' : cfg.leadType;
    osc1.frequency.setValueAtTime(freq, startTime);
    osc1.connect(filter);
    osc1.start(startTime);
    osc1.stop(stopTime + 0.02);
    this.activeNodes.add(osc1);
    osc1.onended = () => {
      this.activeNodes.delete(osc1);
    };

    // Subtle warm chorus double-voice for lead notes
    if (role === 'lead' && cfg.detuneCents > 0) {
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq, startTime);
      osc2.detune.setValueAtTime(cfg.detuneCents, startTime);
      const subGain = ctx.createGain();
      subGain.gain.value = 0.45;
      osc2.connect(subGain);
      subGain.connect(filter);
      osc2.start(startTime);
      osc2.stop(stopTime + 0.02);
      this.activeNodes.add(osc2);
      osc2.onended = () => {
        this.activeNodes.delete(osc2);
      };
    }
  }

  public playChime(kind: 'reveal' | 'award' | 'timeup'): void {
    try {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const now = ctx.currentTime + 0.01;
      const notes =
        kind === 'award'
          ? ['C5', 'E5', 'G5', 'C6']
          : kind === 'reveal'
            ? ['A4', 'C#5', 'E5']
            : ['E4', 'C4'];

      notes.forEach((n, idx) => {
        if (!this.masterGain) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === 'timeup' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(noteToFreq(n), now + idx * 0.075);

        gain.gain.setValueAtTime(0.0001, now + idx * 0.075);
        gain.gain.linearRampToValueAtTime(0.22, now + idx * 0.075 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.075 + 0.36);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now + idx * 0.075);
        osc.stop(now + idx * 0.075 + 0.4);
      });
    } catch (err) {
      console.warn('[StudioSoundEngine] Chime playback skipped:', err);
    }
  }
}

export const soundEngine = new StudioSoundEngine();
