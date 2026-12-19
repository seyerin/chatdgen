import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import type { ChatConfig, ChatEvent } from '../types/chat';
import { renderChatFrame } from './canvasRenderer';
import type { ChatSoundEngine } from './sound';
import { computeStateAt } from './timeline';

export interface ExportMp4Options {
  canvas: HTMLCanvasElement;
  config: ChatConfig;
  events: ChatEvent[];
  totalMs: number;
  avatarImg: HTMLImageElement | null;
  sound: ChatSoundEngine;
  isCancelled: () => boolean;
  onProgress?: (elapsedMs: number, statusText: string) => void;
}

export async function exportChatToMp4({
  canvas,
  config,
  events,
  totalMs,
  avatarImg,
  sound,
  isCancelled,
  onProgress,
}: ExportMp4Options): Promise<'completed' | 'cancelled'> {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Context 2D canvas tidak tersedia.');
  }

  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    throw new Error(
      'Browser ini belum support WebCodecs. Coba buka di Chrome atau Edge terbaru.'
    );
  }

  if (!events.length) {
    throw new Error('Tidak ada event naskah untuk di-export.');
  }

  onProgress?.(0, 'Menyiapkan encoder MP4...');

  const fps = 30;
  const frameDurationUs = Math.round(1_000_000 / fps);
  const durationMs = Math.max(totalMs, 500);
  const totalFrames = Math.ceil((durationMs / 1000) * fps);

  const sampleRate = 48000;
  const numChannels = 1;
  const canEncodeAudio =
    Boolean(config.soundEnabled) &&
    typeof AudioEncoder !== 'undefined' &&
    typeof AudioData !== 'undefined';

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: {
      codec: 'avc',
      width: canvas.width,
      height: canvas.height,
    },
    audio: canEncodeAudio
      ? {
          codec: 'aac',
          sampleRate,
          numberOfChannels: numChannels,
        }
      : undefined,
    fastStart: 'in-memory',
  });

  let encoderError = '';
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      muxer.addVideoChunk(chunk, meta);
    },
    error: (err) => {
      encoderError = err.message || 'Gagal encode video';
    },
  });

  encoder.configure({
    codec: 'avc1.42002A',
    width: canvas.width,
    height: canvas.height,
    bitrate: 5_000_000,
    framerate: fps,
  });

  let audioEncoderError = '';
  let audioEncoder: AudioEncoder | null = null;
  if (canEncodeAudio) {
    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        muxer.addAudioChunk(chunk, meta);
      },
      error: (err) => {
        audioEncoderError = err.message || 'Gagal encode audio';
        console.warn('Audio encoder error:', err);
      },
    });

    try {
      audioEncoder.configure({
        codec: 'mp4a.40.2',
        sampleRate,
        numberOfChannels: numChannels,
        bitrate: 128_000,
      });
    } catch (err) {
      audioEncoderError = (err as Error).message || 'Audio encoder configure gagal';
      console.warn('Audio encoder configure error:', err);
    }
  }

  try {
    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      if (isCancelled()) break;
      if (encoderError) throw new Error(encoderError);

      const elapsedMs = Math.min((frameIdx / fps) * 1000, durationMs);
      const pct = Math.round(((frameIdx + 1) / totalFrames) * 100);
      onProgress?.(elapsedMs, `Rendering MP4... ${pct}%`);

      const state = computeStateAt(events, elapsedMs);
      renderChatFrame(ctx, config, { ...state, avatarImg });

      const timestampUs = frameIdx * frameDurationUs;
      const frame = new VideoFrame(canvas, {
        timestamp: timestampUs,
        duration: frameDurationUs,
      });

      try {
        if (encoder.state === 'configured') {
          encoder.encode(frame, { keyFrame: frameIdx % fps === 0 });
        }
      } finally {
        frame.close();
      }

      if (encoderError) throw new Error(encoderError);

      if (frameIdx % 5 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (isCancelled()) {
      return 'cancelled';
    }

    if (audioEncoder && audioEncoder.state === 'configured' && !audioEncoderError) {
      const pcm = sound.renderTimelinePcm(events, durationMs, sampleRate);
      const chunkSize = 2048;

      for (let offset = 0; offset < pcm.length; offset += chunkSize) {
        if (audioEncoder.state !== 'configured' || audioEncoderError) break;

        const size = Math.min(chunkSize, pcm.length - offset);
        const slice = new Float32Array(pcm.subarray(offset, offset + size));
        const timestampUs = Math.round((offset / sampleRate) * 1_000_000);

        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: size,
          numberOfChannels: numChannels,
          timestamp: timestampUs,
          data: slice,
        });

        try {
          audioEncoder.encode(audioData);
        } finally {
          audioData.close();
        }
      }

      if (audioEncoder.state === 'configured' && !audioEncoderError) {
        await audioEncoder.flush();
      }
    }

    if (encoder.state === 'configured') {
      await encoder.flush();
    }
    muxer.finalize();

    const buffer = (muxer.target as ArrayBufferTarget).buffer;
    const blob = new Blob([buffer], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `imessage-au-${Date.now()}.mp4`;
    a.click();
    URL.revokeObjectURL(url);

    return 'completed';
  } finally {
    try {
      if (encoder.state !== 'closed') encoder.close();
    } catch {
      // ignore
    }
    try {
      if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
    } catch {
      // ignore
    }
  }
}