import type { ChatEvent } from '../types/chat';
import { getEventDurationMs } from './timeline';

export class ChatSoundEngine {
  private ctx: AudioContext | null = null;
  private dest: MediaStreamAudioDestinationNode | null = null;
  private typingInterval: number | null = null;

  init() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.dest = this.ctx.createMediaStreamDestination();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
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

  playKeyTap() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.014);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1650 + Math.random() * 450;
    filter.Q.value = 2.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.014);

    noise.connect(filter);
    filter.connect(gain);
    this.connectOutput(gain);

    noise.start(now);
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
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    const baseFreq = sender === 'right' ? 540 : 450;
    osc.frequency.setValueAtTime(baseFreq * 0.78, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.28, now + 0.048);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);

    osc.connect(gain);
    this.connectOutput(gain);

    osc.start(now);
    osc.stop(now + 0.072);
  }

  playReactionPop() {
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(600, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.038);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);

    osc.connect(gain);
    this.connectOutput(gain);

    osc.start(now);
    osc.stop(now + 0.056);
  }

  renderTimelinePcm(
    events: ChatEvent[],
    durationMs: number,
    sampleRate = 48000
  ): Float32Array {
    const totalSamples = Math.max(1, Math.ceil((durationMs / 1000) * sampleRate));
    const pcm = new Float32Array(totalSamples);

    const addKeyTapAt = (startSec: number, volumeScale = 1) => {
      const durSec = 0.014;
      const startSample = Math.floor(startSec * sampleRate);
      const len = Math.min(Math.floor(durSec * sampleRate), totalSamples - startSample);
      if (len <= 0) return;

      const centerFreq = 1650 + Math.random() * 450;
      const q = 2.6;
      const omega = (2 * Math.PI * centerFreq) / sampleRate;
      const alpha = Math.sin(omega) / (2 * q);
      const b0 = alpha;
      const b2 = -alpha;
      const a0 = 1 + alpha;
      const a1 = -2 * Math.cos(omega);
      const a2 = 1 - alpha;

      let x1 = 0;
      let x2 = 0;
      let y1 = 0;
      let y2 = 0;
      for (let i = 0; i < len; i++) {
        const rawNoise = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
        const filtered = (b0 * rawNoise + b2 * x2 - a1 * y1 - a2 * y2) / a0;
        x2 = x1;
        x1 = rawNoise;
        y2 = y1;
        y1 = filtered;

        const t = i / sampleRate;
        const env = t < durSec ? 0.085 * Math.pow(0.001 / 0.085, t / durSec) : 0;
        pcm[startSample + i] += filtered * env * 2.6 * volumeScale;
      }
    };

    const addBubblePopAt = (startSec: number, sender: 'left' | 'right') => {
      const durSec = 0.072;
      const startSample = Math.floor(startSec * sampleRate);
      const len = Math.min(Math.floor(durSec * sampleRate), totalSamples - startSample);
      if (len <= 0) return;

      const baseFreq = sender === 'right' ? 540 : 450;
      const fStart = baseFreq * 0.78;
      const fEnd = baseFreq * 1.28;
      let phase = 0;

      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const freqRatio = Math.min(1, t / 0.048);
        const freq = fStart * Math.pow(fEnd / fStart, freqRatio);
        phase += (2 * Math.PI * freq) / sampleRate;

        let gain = 0.001;
        if (t <= 0.006) {
          gain = 0.001 + (0.12 - 0.001) * (t / 0.006);
        } else if (t <= 0.068) {
          gain = 0.12 * Math.pow(0.001 / 0.12, (t - 0.006) / (0.068 - 0.006));
        } else {
          gain = 0;
        }

        pcm[startSample + i] += Math.sin(phase) * gain;
      }
    };

    const addReactionPopAt = (startSec: number) => {
      const durSec = 0.056;
      const startSample = Math.floor(startSec * sampleRate);
      const len = Math.min(Math.floor(durSec * sampleRate), totalSamples - startSample);
      if (len <= 0) return;

      const fStart = 600;
      const fEnd = 880;
      let phase = 0;

      for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const freqRatio = Math.min(1, t / 0.038);
        const freq = fStart * Math.pow(fEnd / fStart, freqRatio);
        phase += (2 * Math.PI * freq) / sampleRate;

        let gain = 0.001;
        if (t <= 0.005) {
          gain = 0.001 + (0.07 - 0.001) * (t / 0.005);
        } else if (t <= 0.052) {
          gain = 0.07 * Math.pow(0.001 / 0.07, (t - 0.005) / (0.052 - 0.005));
        } else {
          gain = 0;
        }

        pcm[startSample + i] += Math.sin(phase) * gain;
      }
    };

    let cursorMs = 0;
    for (const ev of events) {
      const durMs = getEventDurationMs(ev);

      if (ev.type === 'message') {
        if (ev.sender === 'right') {
          for (let t = 0; t < durMs; t += 96) {
            addKeyTapAt((cursorMs + t) / 1000, 0.65);
          }
          addBubblePopAt((cursorMs + durMs) / 1000, 'right');
        } else {
          addBubblePopAt((cursorMs + durMs) / 1000, 'left');
        }
      } else if (ev.type === 'gif') {
        addBubblePopAt((cursorMs + durMs) / 1000, ev.sender);
      } else if (ev.type === 'reaction') {
        addReactionPopAt(cursorMs / 1000);
      }

      cursorMs += durMs;
    }

    for (let i = 0; i < totalSamples; i++) {
      pcm[i] = Math.max(-1, Math.min(1, pcm[i]));
    }

    return pcm;
  }
}