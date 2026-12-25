<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { ChatConfig, ChatEvent } from './types/chat';
import { parseAuScript } from './utils/parser';
import { ChatSoundEngine, type SoundPreset } from './utils/sound';
import {
  type ChatThemeId,
  onGifReady,
  preloadGifsFromEvents,
  renderChatFrame,
} from './utils/canvasRenderer';
import { computeStateAt, getTotalTimelineMs } from './utils/timeline';
import { exportChatToMp4 } from './utils/mp4exporter';
import VideoSettingsModal, {
  type VideoSettingsState,
} from './components/VideoSettingsModal.vue';
import './styles/app.css';
import ScriptBuilder from './components/ScriptBuilder.vue';
import ClockTimePicker from './components/ClockTimePicker.vue';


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

const showMobileEditor = ref(false);

const builderEvents = ref<ChatEvent[]>(parseAuScript(initialScript));

const config = ref<ChatConfig>({
  contactName: 'Ayu',
  avatarDataUrl: null,
  clockTime: '9:41 AM',
  dateHeader: 'Today 9:41 AM',
  soundEnabled: true,
});

const themeId = ref<ChatThemeId>('imessage');
const soundOverride = ref<'auto' | SoundPreset>('auto');

const activeSoundPreset = computed<SoundPreset>(() => {
  if (soundOverride.value !== 'auto') return soundOverride.value;
  return themeId.value === 'messenger-amber' ? 'messenger' : 'imessage';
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
const isScrubbing = ref(false);
const currentMs = ref(0);
const statusMsg = ref('');

const sound = new ChatSoundEngine(activeSoundPreset.value);
let rafId: number | null = null;
let gifIdleRafId: number | null = null;
let cancelExport = false;

watch(
  activeSoundPreset,
  (preset) => {
    sound.setPreset(preset);
  },
  { immediate: true }
);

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
  const speed = Math.max(0.25, videoSettings.value.typingSpeed || 1);

  for (const ev of builderEvents.value) {
    if (ev.type === 'typing') {
      if (!videoSettings.value.showTypingIndicator) continue;
      if (pauseMs > 0) {
        result.push({
          id: `pause-${ev.id}`,
          type: 'delay',
          durationMs: pauseMs,
        });
      }
      result.push({
        ...ev,
        durationMs: Math.max(180, Math.round(ev.durationMs / speed)),
      });
    } else {
      result.push(ev);
    }
  }

  if (result.length > 0) {
    result.push({
      id: 'end-buffer',
      type: 'delay',
      durationMs: 750,
    });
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
  reader.onload = () => {
    const url = reader.result as string;
    config.value.avatarDataUrl = url;
    const img = new Image();
    img.onload = () => {
      avatarImg.value = img;
      renderAt(currentMs.value || totalMs.value);
    };
    img.src = url;
  };
  reader.readAsDataURL(file);
}

function renderAt(ms: number) {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const clamped = Math.max(0, Math.min(ms, totalMs.value));
  currentMs.value = clamped;
  const state = computeStateAt(effectiveEvents.value, clamped);
  renderChatFrame(ctx, config.value, { ...state, avatarImg: avatarImg.value }, themeId.value);
}

function showEndResult() {
  stopPlayback(false);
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
        renderChatFrame(
          ctx,
          config.value,
          {
            ...state,
            elapsedMs: now,
            avatarImg: avatarImg.value,
          },
          themeId.value
        );
      }
    }

    gifIdleRafId = requestAnimationFrame(tick);
  };

  gifIdleRafId = requestAnimationFrame(tick);
}

function stopPlayback(restartIdle = true) {
  cancelExport = true;
  isPlaying.value = false;
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  sound.stopTypingLoop();
  if (restartIdle && !isExportingMp4.value) {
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

function handleBuilderEventsUpdate(nextEvents: ChatEvent[]) {
  builderEvents.value = nextEvents;
  subscribeGifRedraw(nextEvents);
  void preloadGifsFromEvents(nextEvents);
}

function playPreview() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  stopGifIdleLoop();
  stopPlayback(false);
  const events = effectiveEvents.value.map((e) => ({ ...e }));
  if (!events.length) return;

  sound.setPreset(activeSoundPreset.value);
  if (config.value.soundEnabled) sound.init();

  isPlaying.value = true;
  statusMsg.value = '';
  const duration = totalMs.value;
  const startPerf = performance.now();

  let prevDraftText = '';
  let nextTapAtPerf = 0;
  const triggeredMessageIds = new Set<string>();
  const triggeredReactionIds = new Set<string>();

  subscribeGifRedraw(events);
  void preloadGifsFromEvents(events);

  const step = (now: number) => {
    const elapsed = Math.min(now - startPerf, duration);
    currentMs.value = elapsed;
    const state = computeStateAt(events, elapsed);

    const draft = state.composerDraft;
    const draftText = draft?.isTyping && !draft.isHesitating ? draft.visibleText : '';

    if (config.value.soundEnabled) {
      const textChanged = draftText !== prevDraftText && draftText.length > 0;
      if (textChanged && now >= nextTapAtPerf) {
        sound.playCue('key_tap');
        nextTapAtPerf = now + (75 + Math.random() * 75);
      }

      for (const r of state.activeReactions) {
        if (!triggeredReactionIds.has(r.id)) {
          triggeredReactionIds.add(r.id);
          sound.playCue('reaction');
        }
      }

      for (const msg of state.visibleMessages) {
        if (!triggeredMessageIds.has(msg.id)) {
          triggeredMessageIds.add(msg.id);
          sound.playCue(msg.sender === 'right' ? 'bubble_out' : 'bubble_in');
        }
      }
    }

    prevDraftText = draftText;

    renderChatFrame(ctx, config.value, { ...state, avatarImg: avatarImg.value }, themeId.value);

    if (elapsed < duration) {
      rafId = requestAnimationFrame(step);
    } else {
      stopPlayback(true);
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
  stopPlayback(false);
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
      themeId: themeId.value,
      soundPreset: activeSoundPreset.value,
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
  link.download = `${themeId.value}-au-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

watch(
  [builderEvents, config, videoSettings, themeId, soundOverride],
  () => {
    if (!isPlaying.value && !isExportingMp4.value && !isScrubbing.value) {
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
  stopPlayback(false);
});
</script>

<template>
  <div class="app-shell" :data-theme="themeId">
    <header class="topbar">
      <div class="brand">
        <span class="brand-dot"></span>
        <span>Chatsu</span>
      </div>
      <span class="brand-sub">
        {{ themeId === 'messenger-amber' ? 'Messenger Amber' : 'iMessage' }} 9:16 • MP4 & PNG Export
      </span>
    </header>

    <main class="workspace">
      <div
        v-if="showMobileEditor"
        class="editor-backdrop"
        @click="showMobileEditor = false"
      />

      <section class="editor-panel" :class="{ 'is-open': showMobileEditor }">
        <div class="panel-header-row">
          <h2 class="panel-title">Pengaturan & Naskah AU</h2>
          <button
            type="button"
            class="btn btn-outline mobile-only-close"
            @click="showMobileEditor = false"
          >
            Tutup
          </button>
        </div>

        <div class="meta-grid">
          <label class="field">
            <span>Theme & Sound</span>
            <select v-model="themeId">
              <option value="imessage">iMessage (default)</option>
              <option value="messenger-amber">Messenger Amber</option>
            </select>
          </label>
          <label class="field">
            <span>Sound Preset</span>
            <select v-model="soundOverride">
              <option value="auto">Auto (ngikut theme)</option>
              <option value="imessage">iMessage</option>
              <option value="messenger">Messenger</option>
              <option value="retro">Retro</option>
              <option value="minimal">Minimal</option>
            </select>
          </label>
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
            <ClockTimePicker v-model="config.clockTime" variant="popover"/>
          </label>
          <label class="field">
            <span>Header Tanggal</span>
            <input v-model="config.dateHeader" type="text" />
          </label>
        </div>

        <ScriptBuilder
          :events="builderEvents"
          :contact-name="config.contactName"
          @update:events="handleBuilderEventsUpdate"
        />

        <p v-if="statusMsg" class="status-banner">{{ statusMsg }}</p>
      </section>

      <section class="preview-panel">
        <canvas ref="canvasRef" width="1080" height="1920" class="phone-canvas" />

        <div class="control-bar">
          <button @click.stop="playPreview" :disabled="isPlaying" class="btn btn-primary">
            ▶ Play
          </button>

          <button
            type="button"
            @click.stop="showMobileEditor = true"
            class="btn btn-outline mobile-edit-btn"
          >
            ✎ Edit
          </button>

          <div class="scrubber-group">
            <span class="time-text">{{ formatSec(currentMs) }}</span>
            <input
              type="range"
              min="0"
              :max="totalMs"
              :value="currentMs"
              :disabled="isPlaying"
              @pointerdown.stop="isScrubbing = true"
              @pointerup.stop="isScrubbing = false"
              @change.stop="isScrubbing = false"
              @input="(e) => renderAt(Number((e.target as HTMLInputElement).value))"
              class="scrubber"
            />
            <span class="time-text">{{ formatSec(totalMs) }}</span>
          </div>

          <button @click.stop="showSettingsModal = true" class="btn btn-outline">
            🎬 Settings ({{ estSecondsBadge }})
          </button>

          <button @click.stop="takeScreenshot" :disabled="isExportingMp4" class="btn btn-outline">
            📷 PNG
          </button>

          <button @click.stop="exportMp4" :disabled="isPlaying" class="btn btn-export">
            {{ isExportingMp4 ? '⏳ Rendering...' : '⬇ MP4' }}
          </button>

          <button v-if="isPlaying" @click.stop="stopPlayback(true)" class="btn btn-danger">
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