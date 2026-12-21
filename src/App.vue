<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { ChatConfig, ChatEvent } from './types/chat';
import { parseAuScript } from './utils/parser';
import { ChatSoundEngine } from './utils/sound';
import { onGifReady, preloadGifsFromEvents, renderChatFrame } from './utils/canvasRenderer';
import { computeStateAt, getTotalTimelineMs } from './utils/timeline';
import { exportChatToMp4 } from './utils/mp4exporter';
import VideoSettingsModal, {
  type VideoSettingsState,
} from './components/VideoSettingsModal.vue';
import './styles/app.css';
import ScriptBuilder from './components/ScriptBuilder.vue';

const initialScript = `[typing A 1.0s]
A: Bam
[typing A 1.0s]
B: Apa
[react heart]
[pause 0.4s]
[typing A 1.2s]
A: Scrunchies gue ketinggalan :(
[typing A 1.0s]
B: Nanti w anter ke kantor ya
[react heart]
[read 9:41 AM]`;

const scriptText = ref(initialScript);
const builderEvents = ref<ChatEvent[]>(parseAuScript(initialScript));

const config = ref<ChatConfig>({
  contactName: 'Ayu',
  avatarDataUrl: null,
  clockTime: '9:41 AM',
  dateHeader: 'Today 9:41 AM',
  soundEnabled: true,
});

const videoSettings = ref<VideoSettingsState>({
  showTypingIndicator: true,
  pausePreset: 'natural',
  customPauseMs: 400,
  typingSpeed: 1,
});

const showSettingsModal = ref(false);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const avatarImg = ref<HTMLImageElement | null>(null);
const isPlaying = ref(false);
const isExportingMp4 = ref(false);
const currentMs = ref(0);
const statusMsg = ref('');

const sound = new ChatSoundEngine();
let rafId: number | null = null;
let gifIdleRafId: number | null = null;
let cancelExport = false;

const pauseBeforeTypingMs = computed(() => {
  switch (videoSettings.value.pausePreset) {
    case 'none':
      return 0;
    case 'quick':
      return 250;
    case 'natural':
      return 500;
    case 'deliberate':
      return 900;
    case 'custom':
      return Math.max(0, Number(videoSettings.value.customPauseMs) || 0);
  }
});

const effectiveEvents = computed<ChatEvent[]>(() => {
  const result: ChatEvent[] = [];
  const pauseMs = pauseBeforeTypingMs.value;
  const speed = videoSettings.value.typingSpeed;

  for (const ev of builderEvents.value) {
    if (ev.type === 'typing') {
      if (!videoSettings.value.showTypingIndicator) continue;
      if (ev.sender !== 'left') continue;
      if (pauseMs > 0) {
        result.push({
          id: `pause-${ev.id}`,
          type: 'delay',
          durationMs: pauseMs,
        });
      }
      result.push({
        ...ev,
        durationMs: Math.max(150, Math.round(ev.durationMs / speed)),
      });
    } else {
      result.push(ev);
    }
  }
  return result;
});

const totalMs = computed(() => getTotalTimelineMs(effectiveEvents.value));

const estSecondsBadge = computed(() => `${Math.max(1, Math.round(totalMs.value / 1000))}s`);

function formatSec(ms: number) {
  const sec = Math.floor(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function handleAvatarUpload(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const url = reader.result as string;
    config.value.avatarDataUrl = url;
    const img = new Image();
    img.src = url;
    try {
      if (img.decode) await img.decode();
    } catch {
      // Fallback ke onload
    }
    img.onload = () => {
      avatarImg.value = img;
      renderAt(currentMs.value || totalMs.value);
    };
    if (img.complete && img.naturalWidth > 0) {
      avatarImg.value = img;
      renderAt(currentMs.value || totalMs.value);
    }
  };
  reader.readAsDataURL(file);
}

function renderAt(ms: number) {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  currentMs.value = ms;
  const state = computeStateAt(effectiveEvents.value, ms);
  renderChatFrame(ctx, config.value, { ...state, avatarImg: avatarImg.value });
}

function showEndResult() {
  stopPlayback();
  renderAt(totalMs.value);
  startGifIdleLoop();
}

async function toggleFullScreen() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  if (!document.fullscreenElement) {
    await canvas.requestFullscreen?.();
  } else {
    await document.exitFullscreen?.();
  }
}

function stopGifIdleLoop() {
  if (gifIdleRafId !== null) {
    cancelAnimationFrame(gifIdleRafId);
    gifIdleRafId = null;
  }
}

function startGifIdleLoop() {
  stopGifIdleLoop();
  const hasGif = effectiveEvents.value.some((e) => e.type === 'gif');
  if (!hasGif || isPlaying.value || isExportingMp4.value) return;

  const tick = (now: number) => {
    if (isPlaying.value || isExportingMp4.value) {
      gifIdleRafId = null;
      return;
    }

    if (!document.hidden) {
      const canvas = canvasRef.value;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        const state = computeStateAt(effectiveEvents.value, currentMs.value || totalMs.value);
        renderChatFrame(ctx, config.value, {
          ...state,
          elapsedMs: now,
          avatarImg: avatarImg.value,
        });
      }
    }

    gifIdleRafId = requestAnimationFrame(tick);
  };

  gifIdleRafId = requestAnimationFrame(tick);
}

function stopPlayback() {
  cancelExport = true;
  isPlaying.value = false;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  sound.stopTypingLoop();
  if (!isExportingMp4.value) {
    startGifIdleLoop();
  }
}

function subscribeGifRedraw(evs: ChatEvent[]) {
  for (const ev of evs) {
    if (ev.type === 'gif' && ev.gifUrl) {
      onGifReady(ev.gifUrl, () => {
        if (!isPlaying.value && !isExportingMp4.value) {
          renderAt(currentMs.value || totalMs.value);
          startGifIdleLoop();
        }
      });
    }
  }
}

function eventsToScript(events: ChatEvent[]): string {
  const lines: string[] = [];
  for (const ev of events) {
    if (ev.type === 'typing' && ev.sender === 'left') {
      lines.push(`[typing A ${(ev.durationMs / 1000).toFixed(1)}s]`);
    } else if (ev.type === 'delay') {
      lines.push(`[pause ${(ev.durationMs / 1000).toFixed(1)}s]`);
    } else if (ev.type === 'message') {
      const prefix = ev.sender === 'left' ? 'A' : 'B';
      lines.push(`${prefix}: ${ev.text}`);
      if (ev.readLabel) {
        lines.push(`[read ${ev.readLabel.replace(/^Read\s+/i, '')}]`);
      }
    } else if (ev.type === 'gif') {
      const prefix = ev.sender === 'left' ? 'A' : 'B';
      const label = ev.text || ev.alt || 'GIF';
      lines.push(`${prefix}: [gif ${label}]`);
      if (ev.readLabel) {
        lines.push(`[read ${ev.readLabel.replace(/^Read\s+/i, '')}]`);
      }
    } else if (ev.type === 'reaction') {
      lines.push(`[react ${ev.reaction}]`);
    }
  }
  return lines.join('\n');
}

function handleBuilderEventsUpdate(nextEvents: ChatEvent[]) {
  builderEvents.value = nextEvents;
  scriptText.value = eventsToScript(nextEvents);
  subscribeGifRedraw(nextEvents);
  void preloadGifsFromEvents(nextEvents);
}

function handleBulkScriptApply(nextText: string) {
  scriptText.value = nextText;
  const parsed = parseAuScript(nextText);
  const existingGifs = builderEvents.value.filter((e) => e.type === 'gif');

  if (existingGifs.length > 0 && !parsed.some((e) => e.type === 'gif')) {
    builderEvents.value = [...parsed, ...existingGifs];
  } else {
    builderEvents.value = parsed;
  }

  subscribeGifRedraw(builderEvents.value);
  void preloadGifsFromEvents(builderEvents.value);
}

function playPreview() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  stopGifIdleLoop();
  stopPlayback();
  const events = effectiveEvents.value.map((e) => ({ ...e }));
  if (!events.length) return;

  if (config.value.soundEnabled) sound.init();

  isPlaying.value = true;
  statusMsg.value = '';
  const duration = totalMs.value;
  const startPerf = performance.now();
  let prevDraftLen = 0;
  let lastDraftTapPerf = 0;
  const triggeredMessageIds = new Set<string>();
  const triggeredReactionIds = new Set<string>();

  subscribeGifRedraw(events);
  void preloadGifsFromEvents(events);

  const step = (now: number) => {
    const elapsed = Math.min(now - startPerf, duration);
    currentMs.value = elapsed;
    const state = computeStateAt(events, elapsed);

    const draft = state.composerDraft;
    const draftLen = draft?.isTyping ? draft.visibleText.length : 0;

    if (config.value.soundEnabled) {
      if (draftLen > prevDraftLen && now - lastDraftTapPerf > 95) {
        sound.playKeyTap();
        lastDraftTapPerf = now;
      }

      for (const r of state.activeReactions) {
        if (!triggeredReactionIds.has(r.id)) {
          triggeredReactionIds.add(r.id);
          sound.playReactionPop();
        }
      }

      for (const msg of state.visibleMessages) {
        if (!triggeredMessageIds.has(msg.id)) {
          triggeredMessageIds.add(msg.id);
          sound.playBubblePop(msg.sender);
        }
      }
    }

    prevDraftLen = draftLen;

    renderChatFrame(ctx, config.value, { ...state, avatarImg: avatarImg.value });

    if (elapsed < duration) {
      rafId = requestAnimationFrame(step);
    } else {
      stopPlayback();
    }
  };

  rafId = requestAnimationFrame(step);
}

async function exportMp4() {
  const targetCanvas = canvasRef.value;
  if (!targetCanvas) {
    statusMsg.value = 'Canvas belum siap.';
    return;
  }

  stopGifIdleLoop();
  stopPlayback();
  const events = effectiveEvents.value.map((e) => ({ ...e }));
  if (!events.length) return;

  cancelExport = false;
  isPlaying.value = true;
  isExportingMp4.value = true;

  try {
    await preloadGifsFromEvents(events);

    const result = await exportChatToMp4({
      canvas: targetCanvas,
      config: config.value,
      events,
      totalMs: totalMs.value,
      avatarImg: avatarImg.value,
      sound,
      isCancelled: () => cancelExport,
      onProgress: (elapsedMs, text) => {
        currentMs.value = elapsedMs;
        statusMsg.value = text;
      },
    });

    statusMsg.value =
      result === 'completed'
        ? 'Selesai! File .mp4 berhasil di-download.'
        : 'Export dibatalkan.';
  } catch (err) {
    statusMsg.value = `Error saat export MP4: ${(err as Error).message}`;
  } finally {
    isExportingMp4.value = false;
    isPlaying.value = false;
    renderAt(totalMs.value);
    startGifIdleLoop();
  }
}

function takeScreenshot() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const link = document.createElement('a');
  link.download = `imessage-au-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

watch(
  [builderEvents, config, videoSettings],
  () => {
    if (!isPlaying.value && !isExportingMp4.value) {
      renderAt(totalMs.value);
      startGifIdleLoop();
    }
  },
  { deep: true }
);

onMounted(() => {
  renderAt(totalMs.value);
  subscribeGifRedraw(effectiveEvents.value);
  startGifIdleLoop();
});

onBeforeUnmount(() => {
  stopGifIdleLoop();
  stopPlayback();
});
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-dot"></span>
        <span>AU Chat Studio</span>
      </div>
      <span class="brand-sub">iMessage 9:16 • MP4 & PNG Export</span>
    </header>

    <main class="workspace">
      <section class="editor-panel">
        <h2 class="panel-title">Pengaturan & Naskah AU</h2>

        <div class="meta-grid">
          <label class="field">
            <span>Nama Kontak</span>
            <input v-model="config.contactName" type="text" />
          </label>
          <label class="field">
            <span>Foto Profil</span>
            <input type="file" accept="image/*" @change="handleAvatarUpload" class="file-input" />
          </label>
          <label class="field">
            <span>Jam Status Bar</span>
            <input v-model="config.clockTime" type="text" />
          </label>
          <label class="field">
            <span>Header Tanggal</span>
            <input v-model="config.dateHeader" type="text" />
          </label>
        </div>

        <ScriptBuilder
          :events="builderEvents"
          :contact-name="config.contactName"
          :script-text="scriptText"
          @update:events="handleBuilderEventsUpdate"
          @update:script-text="handleBulkScriptApply"
        />

        <details class="raw-script-details">
          <summary>Mode Teks Naskah (opsional)</summary>
          <label class="field script-field">
            <textarea
              :value="scriptText"
              class="script-box"
              @input="handleBulkScriptApply(($event.target as HTMLTextAreaElement).value)"
            />
          </label>
        </details>

        <p v-if="statusMsg" class="status-banner">{{ statusMsg }}</p>
      </section>

      <section class="preview-panel">
        <canvas ref="canvasRef" width="1080" height="1920" class="phone-canvas" />

        <div class="control-bar">
          <button @click="playPreview" :disabled="isPlaying" class="btn btn-primary">
            ▶ Play
          </button>

          <div class="scrubber-group">
            <span class="time-text">{{ formatSec(currentMs) }}</span>
            <input
              type="range"
              min="0"
              :max="totalMs"
              :value="currentMs"
              :disabled="isPlaying"
              @input="(e) => renderAt(Number((e.target as HTMLInputElement).value))"
              class="scrubber"
            />
            <span class="time-text">{{ formatSec(totalMs) }}</span>
          </div>

          <button @click="showSettingsModal = true" class="btn btn-outline">
            🎬 Settings ({{ estSecondsBadge }})
          </button>

          <button @click="takeScreenshot" :disabled="isExportingMp4" class="btn btn-outline">
            📷 PNG
          </button>

          <button @click="exportMp4" :disabled="isPlaying" class="btn btn-export">
            {{ isExportingMp4 ? '⏳ Rendering...' : '⬇ MP4' }}
          </button>

          <button v-if="isPlaying" @click="stopPlayback" class="btn btn-danger">
            Stop
          </button>
        </div>
      </section>
    </main>

    <VideoSettingsModal
      :open="showSettingsModal"
      :is-playing="isPlaying"
      :sound-enabled="config.soundEnabled"
      :est-seconds-badge="estSecondsBadge"
      :formatted-total-duration="formatSec(totalMs)"
      :settings="videoSettings"
      @update:settings="videoSettings = $event"
      @close="showSettingsModal = false"
      @play="playPreview"
      @show-end="showEndResult"
      @toggle-audio="config.soundEnabled = !config.soundEnabled"
      @toggle-fullscreen="toggleFullScreen"
    />
  </div>
</template>