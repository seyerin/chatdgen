import type { ChatEvent } from '../types/chat';
import { getEventDurationMs } from './timeline';

export type SoundPreset = 'imessage' | 'messenger' | 'retro' | 'minimal';

export type SoundCue =
  | 'key_tap'
  | 'bubble_in'
  | 'bubble_out'
  | 'reaction'
  | 'media_in'
  | 'sticker_in'
  | 'delete'
  | 'notif';

export interface VoiceLayer {
  osc: 'sine' | 'triangle' | 'sawtooth' | 'noise';
  startFreq: number;
  endFreq: number;
  freqMs: number;
  delayMs?: number;
  durationMs: number;
  attackMs: number;
  gain: number;
  filter?: {
    type: BiquadFilterType;
    startHz: number;
    endHz: number;
    q: number;
  };
}

export interface CueRecipe {
  masterGain: number;
  layers: VoiceLayer[];
}

export const SOUND_RECIPES: Record<SoundPreset, Record<SoundCue, CueRecipe>> = {
  imessage: {
    key_tap: {
      masterGain: 0.72,
      layers: [
        {
          osc: 'noise',
          startFreq: 1950,
          endFreq: 1350,
          freqMs: 11,
          durationMs: 12,
          attackMs: 1,
          gain: 0.095,
          filter: { type: 'bandpass', startHz: 1950, endHz: 1400, q: 2.4 },
        },
        {
          osc: 'triangle',
          startFreq: 1120,
          endFreq: 580,
          freqMs: 7,
          durationMs: 9,
          attackMs: 0.6,
          gain: 0.03,
        },
      ],
    },
    bubble_out: {
      masterGain: 0.95,
      layers: [
        {
          osc: 'sine',
          startFreq: 421,
          endFreq: 691,
          freqMs: 46,
          durationMs: 72,
          attackMs: 4,
          gain: 0.125,
        },
        {
          osc: 'triangle',
          startFreq: 842,
          endFreq: 1180,
          freqMs: 32,
          delayMs: 6,
          durationMs: 50,
          attackMs: 3,
          gain: 0.028,
        },
      ],
    },
    bubble_in: {
      masterGain: 0.92,
      layers: [
        {
          osc: 'sine',
          startFreq: 351,
          endFreq: 576,
          freqMs: 48,
          durationMs: 76,
          attackMs: 5,
          gain: 0.115,
        },
        {
          osc: 'sine',
          startFreq: 480,
          endFreq: 410,
          freqMs: 40,
          delayMs: 32,
          durationMs: 48,
          attackMs: 4,
          gain: 0.026,
        },
      ],
    },
    reaction: {
      masterGain: 0.85,
      layers: [
        {
          osc: 'triangle',
          startFreq: 580,
          endFreq: 860,
          freqMs: 38,
          durationMs: 72,
          attackMs: 3,
          gain: 0.068,
          filter: { type: 'lowpass', startHz: 2600, endHz: 1500, q: 1.0 },
        },
        {
          osc: 'sine',
          startFreq: 1120,
          endFreq: 1380,
          freqMs: 30,
          delayMs: 16,
          durationMs: 56,
          attackMs: 3,
          gain: 0.022,
        },
      ],
    },
    media_in: {
      masterGain: 0.95,
      layers: [
        {
          osc: 'sine',
          startFreq: 190,
          endFreq: 95,
          freqMs: 60,
          durationMs: 100,
          attackMs: 3,
          gain: 0.11,
        },
        {
          osc: 'triangle',
          startFreq: 480,
          endFreq: 740,
          freqMs: 64,
          delayMs: 14,
          durationMs: 92,
          attackMs: 5,
          gain: 0.055,
        },
      ],
    },
    sticker_in: {
      masterGain: 0.92,
      layers: [
        {
          osc: 'triangle',
          startFreq: 520,
          endFreq: 820,
          freqMs: 45,
          durationMs: 84,
          attackMs: 3,
          gain: 0.088,
        },
        {
          osc: 'sine',
          startFreq: 760,
          endFreq: 1080,
          freqMs: 46,
          delayMs: 38,
          durationMs: 74,
          attackMs: 3,
          gain: 0.045,
        },
      ],
    },
    delete: {
      masterGain: 0.9,
      layers: [
        {
          osc: 'sawtooth',
          startFreq: 520,
          endFreq: 210,
          freqMs: 110,
          durationMs: 125,
          attackMs: 4,
          gain: 0.068,
          filter: { type: 'lowpass', startHz: 1750, endHz: 320, q: 1.3 },
        },
      ],
    },
    notif: {
      masterGain: 0.9,
      layers: [
        {
          osc: 'triangle',
          startFreq: 640,
          endFreq: 640,
          freqMs: 10,
          durationMs: 125,
          attackMs: 3,
          gain: 0.085,
        },
        {
          osc: 'sine',
          startFreq: 960,
          endFreq: 960,
          freqMs: 10,
          delayMs: 65,
          durationMs: 165,
          attackMs: 3,
          gain: 0.072,
        },
      ],
    },
  },
  messenger: {
    key_tap: {
      masterGain: 0.48,
      layers: [
        {
          osc: 'noise',
          startFreq: 1450,
          endFreq: 1020,
          freqMs: 8,
          durationMs: 10,
          attackMs: 1,
          gain: 0.065,
          filter: { type: 'bandpass', startHz: 1550, endHz: 1100, q: 2.0 },
        },
        {
          osc: 'sine',
          startFreq: 780,
          endFreq: 480,
          freqMs: 6,
          durationMs: 8,
          attackMs: 0.6,
          gain: 0.02,
        },
      ],
    },
    bubble_out: {
      masterGain: 0.92,
      layers: [
        {
          osc: 'sine',
          startFreq: 360,
          endFreq: 780,
          freqMs: 48,
          durationMs: 82,
          attackMs: 4,
          gain: 0.13,
          filter: { type: 'lowpass', startHz: 2300, endHz: 1650, q: 1.0 },
        },
        {
          osc: 'triangle',
          startFreq: 640,
          endFreq: 980,
          freqMs: 34,
          delayMs: 8,
          durationMs: 52,
          attackMs: 3,
          gain: 0.025,
        },
      ],
    },
    bubble_in: {
      masterGain: 0.88,
      layers: [
        {
          osc: 'sine',
          startFreq: 560,
          endFreq: 390,
          freqMs: 54,
          durationMs: 82,
          attackMs: 5,
          gain: 0.115,
          filter: { type: 'lowpass', startHz: 1850, endHz: 1200, q: 1.0 },
        },
        {
          osc: 'sine',
          startFreq: 430,
          endFreq: 590,
          freqMs: 42,
          delayMs: 48,
          durationMs: 56,
          attackMs: 4,
          gain: 0.032,
          filter: { type: 'lowpass', startHz: 1900, endHz: 1300, q: 0.9 },
        },
      ],
    },
    reaction: {
      masterGain: 0.8,
      layers: [
        {
          osc: 'triangle',
          startFreq: 580,
          endFreq: 840,
          freqMs: 38,
          durationMs: 75,
          attackMs: 3,
          gain: 0.068,
          filter: { type: 'lowpass', startHz: 2400, endHz: 1400, q: 1.0 },
        },
        {
          osc: 'sine',
          startFreq: 1040,
          endFreq: 1320,
          freqMs: 36,
          delayMs: 20,
          durationMs: 58,
          attackMs: 3,
          gain: 0.02,
        },
      ],
    },
    media_in: {
      masterGain: 0.92,
      layers: [
        {
          osc: 'sine',
          startFreq: 170,
          endFreq: 85,
          freqMs: 65,
          durationMs: 110,
          attackMs: 3,
          gain: 0.12,
        },
        {
          osc: 'triangle',
          startFreq: 440,
          endFreq: 700,
          freqMs: 70,
          delayMs: 16,
          durationMs: 96,
          attackMs: 5,
          gain: 0.055,
          filter: { type: 'lowpass', startHz: 2200, endHz: 1350, q: 0.9 },
        },
      ],
    },
    sticker_in: {
      masterGain: 0.9,
      layers: [
        {
          osc: 'triangle',
          startFreq: 420,
          endFreq: 760,
          freqMs: 48,
          durationMs: 84,
          attackMs: 3,
          gain: 0.092,
        },
        {
          osc: 'sine',
          startFreq: 600,
          endFreq: 940,
          freqMs: 50,
          delayMs: 42,
          durationMs: 78,
          attackMs: 3,
          gain: 0.042,
        },
      ],
    },
    delete: {
      masterGain: 0.88,
      layers: [
        {
          osc: 'sawtooth',
          startFreq: 480,
          endFreq: 170,
          freqMs: 125,
          durationMs: 135,
          attackMs: 4,
          gain: 0.072,
          filter: { type: 'lowpass', startHz: 1600, endHz: 280, q: 1.4 },
        },
      ],
    },
    notif: {
      masterGain: 0.9,
      layers: [
        {
          osc: 'triangle',
          startFreq: 560,
          endFreq: 560,
          freqMs: 10,
          durationMs: 135,
          attackMs: 3,
          gain: 0.09,
        },
        {
          osc: 'sine',
          startFreq: 840,
          endFreq: 840,
          freqMs: 10,
          delayMs: 70,
          durationMs: 180,
          attackMs: 3,
          gain: 0.075,
        },
      ],
    },
  },
  retro: {
    key_tap: {
      masterGain: 0.85,
      layers: [
        {
          osc: 'noise',
          startFreq: 2600,
          endFreq: 1800,
          freqMs: 10,
          durationMs: 15,
          attackMs: 0.8,
          gain: 0.13,
          filter: { type: 'bandpass', startHz: 2500, endHz: 1750, q: 3.0 },
        },
        {
          osc: 'sawtooth',
          startFreq: 920,
          endFreq: 420,
          freqMs: 12,
          durationMs: 14,
          attackMs: 0.6,
          gain: 0.035,
          filter: { type: 'lowpass', startHz: 2800, endHz: 900, q: 1.1 },
        },
      ],
    },
    bubble_out: {
      masterGain: 0.9,
      layers: [
        {
          osc: 'triangle',
          startFreq: 460,
          endFreq: 760,
          freqMs: 42,
          durationMs: 68,
          attackMs: 3,
          gain: 0.11,
        },
      ],
    },
    bubble_in: {
      masterGain: 0.88,
      layers: [
        {
          osc: 'triangle',
          startFreq: 390,
          endFreq: 540,
          freqMs: 44,
          durationMs: 72,
          attackMs: 3,
          gain: 0.1,
        },
      ],
    },
    reaction: {
      masterGain: 0.85,
      layers: [
        {
          osc: 'triangle',
          startFreq: 700,
          endFreq: 1050,
          freqMs: 35,
          durationMs: 65,
          attackMs: 2,
          gain: 0.075,
        },
      ],
    },
    media_in: {
      masterGain: 0.9,
      layers: [
        {
          osc: 'triangle',
          startFreq: 320,
          endFreq: 640,
          freqMs: 55,
          durationMs: 90,
          attackMs: 3,
          gain: 0.095,
        },
      ],
    },
    sticker_in: {
      masterGain: 0.88,
      layers: [
        {
          osc: 'triangle',
          startFreq: 540,
          endFreq: 880,
          freqMs: 45,
          durationMs: 80,
          attackMs: 3,
          gain: 0.09,
        },
      ],
    },
    delete: {
      masterGain: 0.85,
      layers: [
        {
          osc: 'sawtooth',
          startFreq: 440,
          endFreq: 140,
          freqMs: 115,
          durationMs: 125,
          attackMs: 3,
          gain: 0.07,
          filter: { type: 'lowpass', startHz: 1500, endHz: 260, q: 1.4 },
        },
      ],
    },
    notif: {
      masterGain: 0.88,
      layers: [
        {
          osc: 'triangle',
          startFreq: 620,
          endFreq: 620,
          freqMs: 10,
          durationMs: 100,
          attackMs: 2,
          gain: 0.085,
        },
        {
          osc: 'triangle',
          startFreq: 930,
          endFreq: 930,
          freqMs: 10,
          delayMs: 55,
          durationMs: 130,
          attackMs: 2,
          gain: 0.075,
        },
      ],
    },
  },
  minimal: {
    key_tap: {
      masterGain: 0,
      layers: [],
    },
    bubble_out: {
      masterGain: 0.72,
      layers: [
        {
          osc: 'sine',
          startFreq: 440,
          endFreq: 560,
          freqMs: 45,
          durationMs: 65,
          attackMs: 6,
          gain: 0.075,
          filter: { type: 'lowpass', startHz: 1600, endHz: 1100, q: 0.8 },
        },
      ],
    },
    bubble_in: {
      masterGain: 0.7,
      layers: [
        {
          osc: 'sine',
          startFreq: 380,
          endFreq: 470,
          freqMs: 48,
          durationMs: 70,
          attackMs: 6,
          gain: 0.07,
          filter: { type: 'lowpass', startHz: 1500, endHz: 1050, q: 0.8 },
        },
      ],
    },
    reaction: {
      masterGain: 0.65,
      layers: [
        {
          osc: 'sine',
          startFreq: 560,
          endFreq: 680,
          freqMs: 36,
          durationMs: 60,
          attackMs: 5,
          gain: 0.048,
          filter: { type: 'lowpass', startHz: 1800, endHz: 1150, q: 0.8 },
        },
      ],
    },
    media_in: {
      masterGain: 0.72,
      layers: [
        {
          osc: 'sine',
          startFreq: 260,
          endFreq: 360,
          freqMs: 55,
          durationMs: 85,
          attackMs: 6,
          gain: 0.068,
        },
      ],
    },
    sticker_in: {
      masterGain: 0.7,
      layers: [
        {
          osc: 'sine',
          startFreq: 420,
          endFreq: 580,
          freqMs: 48,
          durationMs: 75,
          attackMs: 6,
          gain: 0.062,
        },
      ],
    },
    delete: {
      masterGain: 0.68,
      layers: [
        {
          osc: 'sine',
          startFreq: 400,
          endFreq: 220,
          freqMs: 95,
          durationMs: 110,
          attackMs: 5,
          gain: 0.055,
        },
      ],
    },
    notif: {
      masterGain: 0.7,
      layers: [
        {
          osc: 'sine',
          startFreq: 580,
          endFreq: 580,
          freqMs: 10,
          durationMs: 120,
          attackMs: 6,
          gain: 0.06,
        },
      ],
    },
  },
};

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
  }
  return buf;
}

function applyBiquadOffline(
  samples: Float32Array,
  sampleRate: number,
  type: BiquadFilterType,
  startHz: number,
  endHz: number,
  q: number
) {
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  const n = samples.length;

  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0;
    const freq = Math.max(30, startHz + (endHz - startHz) * t);
    const omega = (2 * Math.PI * freq) / sampleRate;
    const alpha = Math.sin(omega) / (2 * Math.max(0.2, q));
    const cosW = Math.cos(omega);

    let b0 = 1;
    let b1 = 0;
    let b2 = 0;
    let a0 = 1;
    let a1 = 0;
    let a2 = 0;

    switch (type) {
      case 'lowpass':
        b0 = (1 - cosW) / 2;
        b1 = 1 - cosW;
        b2 = (1 - cosW) / 2;
        a0 = 1 + alpha;
        a1 = -2 * cosW;
        a2 = 1 - alpha;
        break;
      case 'bandpass':
      default:
        b0 = alpha;
        b1 = 0;
        b2 = -alpha;
        a0 = 1 + alpha;
        a1 = -2 * cosW;
        a2 = 1 - alpha;
        break;
    }

    const x0 = samples[i];
    const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    samples[i] = y0;
  }
}

function synthLayerPcm(
  layer: VoiceLayer,
  sampleRate: number,
  volumeScale: number
): Float32Array {
  const durSec = Math.max(0.005, layer.durationMs / 1000);
  const len = Math.max(1, Math.ceil(durSec * sampleRate));
  const out = new Float32Array(len);
  const atkSec = Math.min(durSec * 0.4, Math.max(0.0005, layer.attackMs / 1000));
  const curveSec = Math.max(0.004, layer.freqMs / 1000);
  const peak = layer.gain * volumeScale;

  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const ratio = Math.min(1, t / curveSec);
    const freq =
      layer.osc === 'noise'
        ? layer.startFreq
        : Math.max(
            30,
            layer.startFreq *
              Math.pow(Math.max(30, layer.endFreq) / Math.max(30, layer.startFreq), ratio)
          );

    let sample = 0;
    if (layer.osc === 'noise') {
      sample = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    } else {
      phase += (2 * Math.PI * freq) / sampleRate;
      if (layer.osc === 'sine') sample = Math.sin(phase);
      else if (layer.osc === 'triangle') sample = (2 / Math.PI) * Math.asin(Math.sin(phase));
      else sample = 2 * ((phase / (2 * Math.PI)) % 1) - 1;
    }

    const env =
      t < atkSec
        ? peak * (t / atkSec)
        : peak * Math.pow(0.001, (t - atkSec) / Math.max(0.001, durSec - atkSec));

    out[i] = sample * env;
  }

  if (layer.filter) {
    applyBiquadOffline(
      out,
      sampleRate,
      layer.filter.type,
      layer.filter.startHz,
      layer.filter.endHz,
      layer.filter.q
    );
  }

  return out;
}

export function computeKeyTapTimesMs(events: ChatEvent[], preset: SoundPreset): number[] {
  if (preset === 'minimal') return [];

  const times: number[] = [];
  let cursorMs = 0;

  for (const ev of events) {
    const durMs = getEventDurationMs(ev);
    const evAny = ev as ChatEvent & { text?: string };

    if (ev.type === 'message' && ev.sender === 'right') {
      const textLen = (evAny.text ?? '').length;
      const canHesitate = textLen >= 10 && durMs >= 750;
      const seed = hashSeed(ev.id);
      const hesitateStartMs = durMs * (0.44 + (seed % 18) / 100);
      const hesitateEndMs = hesitateStartMs + durMs * (0.11 + ((seed >>> 4) % 7) / 100);

      let t = 0;
      let stepIdx = 0;
      const baseStep = preset === 'messenger' ? 150 : preset === 'retro' ? 130 : 112;

      while (t < durMs) {
        const inHesitate = canHesitate && t >= hesitateStartMs && t < hesitateEndMs;
        if (!inHesitate) {
          times.push(cursorMs + t);
        }
        const jitter = (hashSeed(`${ev.id}:${stepIdx}`) % 55) - 18;
        t += Math.max(75, baseStep + jitter);
        stepIdx++;
      }
    }

    cursorMs += durMs;
  }

  return times;
}

export class ChatSoundEngine {
  private ctx: AudioContext | null = null;
  private dest: MediaStreamAudioDestinationNode | null = null;
  private typingInterval: number | null = null;
  private preset: SoundPreset = 'imessage';
  private customBuffers = new Map<SoundCue, AudioBuffer>();
  private keyTapCache = new Map<string, Float32Array[]>();

  constructor(preset: SoundPreset = 'imessage') {
    this.preset = preset;
  }

  setPreset(preset: SoundPreset) {
    this.preset = preset;
  }

  getPreset(): SoundPreset {
    return this.preset;
  }

  setCustomCueBuffer(cue: SoundCue, buffer: AudioBuffer | null) {
    if (buffer) {
      this.customBuffers.set(cue, buffer);
    } else {
      this.customBuffers.delete(cue);
    }
  }

  init() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.dest = this.ctx.createMediaStreamDestination();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  getAudioStreamTrack(): MediaStreamTrack | null {
    return this.dest?.stream.getAudioTracks()[0] ?? null;
  }

  private connectOutput(node: AudioNode) {
    if (!this.ctx) return;
    node.connect(this.ctx.destination);
    if (this.dest) {
      node.connect(this.dest);
    }
  }

  playCue(cue: SoundCue) {
    this.init();
    if (!this.ctx) return;

    const custom = this.customBuffers.get(cue);
    if (custom) {
      const src = this.ctx.createBufferSource();
      src.buffer = custom;
      this.connectOutput(src);
      src.start();
      return;
    }

    const recipe = SOUND_RECIPES[this.preset][cue];
    if (recipe.masterGain <= 0 || recipe.layers.length === 0) return;

    const now = this.ctx.currentTime;

    for (const layer of recipe.layers) {
      const delaySec = (layer.delayMs ?? 0) / 1000;
      const durSec = layer.durationMs / 1000;
      const atkSec = Math.min(durSec * 0.4, Math.max(0.0005, layer.attackMs / 1000));
      const startAt = now + delaySec;

      const gain = this.ctx.createGain();
      const peak = Math.max(0.002, layer.gain * recipe.masterGain);
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.linearRampToValueAtTime(peak, startAt + atkSec);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + durSec);

      let head: AudioNode;
      if (layer.osc === 'noise') {
        const src = this.ctx.createBufferSource();
        src.buffer = createNoiseBuffer(this.ctx, durSec);
        src.start(startAt);
        head = src;
      } else {
        const osc = this.ctx.createOscillator();
        osc.type = layer.osc;
        const curveSec = Math.max(0.004, layer.freqMs / 1000);
        osc.frequency.setValueAtTime(Math.max(30, layer.startFreq), startAt);
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(30, layer.endFreq),
          startAt + curveSec
        );
        osc.start(startAt);
        osc.stop(startAt + durSec + 0.02);
        head = osc;
      }

      if (layer.filter) {
        const filter = this.ctx.createBiquadFilter();
        filter.type = layer.filter.type;
        filter.Q.value = layer.filter.q;
        filter.frequency.setValueAtTime(Math.max(30, layer.filter.startHz), startAt);
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(30, layer.filter.endHz),
          startAt + durSec
        );
        head.connect(filter);
        head = filter;
      }

      head.connect(gain);
      this.connectOutput(gain);
    }
  }

  playKeyTap() {
    this.playCue('key_tap');
  }

  startTypingLoop() {
    this.stopTypingLoop();
  }

  stopTypingLoop() {
    if (this.typingInterval !== null) {
      clearInterval(this.typingInterval);
      this.typingInterval = null;
    }
  }

  playBubblePop(sender: 'left' | 'right') {
    this.playCue(sender === 'right' ? 'bubble_out' : 'bubble_in');
  }

  playReactionPop() {
    this.playCue('reaction');
  }

  private getCachedKeyTapLayers(
    preset: SoundPreset,
    sampleRate: number,
    volumeScale: number
  ): Array<{ delayMs: number; buf: Float32Array }> {
    const recipe = SOUND_RECIPES[preset].key_tap;
    if (recipe.masterGain <= 0 || recipe.layers.length === 0) return [];

    const key = `${preset}:${sampleRate}:${volumeScale.toFixed(3)}`;
    let bufs = this.keyTapCache.get(key);
    if (!bufs) {
      bufs = recipe.layers.map((layer) =>
        synthLayerPcm(layer, sampleRate, recipe.masterGain * volumeScale)
      );
      this.keyTapCache.set(key, bufs);
    }

    return recipe.layers.map((layer, idx) => ({
      delayMs: layer.delayMs ?? 0,
      buf: bufs![idx],
    }));
  }

  renderTimelinePcm(
    events: ChatEvent[],
    durationMs: number,
    sampleRate = 48000,
    preset: SoundPreset = this.preset
  ): Float32Array {
    const totalSamples = Math.max(1, Math.ceil((durationMs / 1000) * sampleRate));
    const pcm = new Float32Array(totalSamples);
    const palette = SOUND_RECIPES[preset];

    const mixCueAt = (cue: SoundCue, startSec: number, volumeScale = 1) => {
      const recipe = palette[cue];
      if (recipe.masterGain <= 0 || recipe.layers.length === 0) return;

      for (const layer of recipe.layers) {
        const layerStart = Math.floor((startSec + (layer.delayMs ?? 0) / 1000) * sampleRate);
        if (layerStart >= totalSamples) continue;

        const buf = synthLayerPcm(layer, sampleRate, recipe.masterGain * volumeScale);
        const copyLen = Math.min(buf.length, totalSamples - layerStart);
        for (let i = 0; i < copyLen; i++) {
          pcm[layerStart + i] += buf[i];
        }
      }
    };

    const tapScale = preset === 'messenger' ? 0.55 : preset === 'retro' ? 0.85 : 0.72;
    const cachedTapLayers = this.getCachedKeyTapLayers(preset, sampleRate, tapScale);
    const tapTimesMs = computeKeyTapTimesMs(events, preset);

    for (const tapMs of tapTimesMs) {
      for (const { delayMs, buf } of cachedTapLayers) {
        const layerStart = Math.floor(((tapMs + delayMs) / 1000) * sampleRate);
        if (layerStart >= totalSamples) continue;
        const copyLen = Math.min(buf.length, totalSamples - layerStart);
        for (let i = 0; i < copyLen; i++) {
          pcm[layerStart + i] += buf[i];
        }
      }
    }

    let cursorMs = 0;
    for (const ev of events) {
      const durMs = getEventDurationMs(ev);
      const evAny = ev as ChatEvent & { kind?: string };

      if (ev.type === 'message') {
        if (ev.sender === 'right') {
          mixCueAt('bubble_out', (cursorMs + durMs) / 1000, 1);
        } else {
          mixCueAt('bubble_in', (cursorMs + durMs) / 1000, 1);
        }
      } else if (ev.type === 'gif') {
        const cue: SoundCue = evAny.kind === 'sticker' ? 'sticker_in' : 'media_in';
        mixCueAt(cue, (cursorMs + durMs) / 1000, 1);
      } else if (ev.type === 'reaction') {
        mixCueAt('reaction', cursorMs / 1000, 1);
      }

      cursorMs += durMs;
    }

    const fadeSamples = Math.min(totalSamples, Math.floor(0.12 * sampleRate));
    for (let i = 0; i < fadeSamples; i++) {
      const idx = totalSamples - 1 - i;
      pcm[idx] *= i / fadeSamples;
    }

    for (let i = 0; i < totalSamples; i++) {
      pcm[i] = Math.tanh(pcm[i] * 1.05);
    }

    return pcm;
  }
}