<script setup lang="ts">
export type PausePreset = 'none' | 'quick' | 'natural' | 'deliberate' | 'custom';
export type TypingSpeed = 0.5 | 0.75 | 1 | 2;

export interface VideoSettingsState {
  showTypingIndicator: boolean;
  pausePreset: PausePreset;
  customPauseMs: number;
  typingSpeed: TypingSpeed;
}

const props = defineProps<{
  open: boolean;
  isPlaying: boolean;
  soundEnabled: boolean;
  estSecondsBadge: string;
  formattedTotalDuration: string;
  settings: VideoSettingsState;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'play'): void;
  (e: 'show-end'): void;
  (e: 'toggle-audio'): void;
  (e: 'toggle-fullscreen'): void;
  (e: 'update:settings', val: VideoSettingsState): void;
}>();

function updateField<K extends keyof VideoSettingsState>(key: K, value: VideoSettingsState[K]) {
  emit('update:settings', {
    ...props.settings,
    [key]: value,
  });
}
</script>

<template>
  <div v-if="open" class="modal-backdrop" @click.self="emit('close')">
    <div class="settings-card">
      <div class="settings-header">
        <div class="settings-title-wrap">
          <div class="settings-icon">🎬</div>
          <div>
            <h3 class="settings-title">Video settings</h3>
            <p class="settings-sub">Playback, audio, fullscreen, and timing</p>
          </div>
        </div>
        <div class="settings-header-right">
          <span class="duration-pill">{{ estSecondsBadge }}</span>
          <button class="close-btn" @click="emit('close')">✕</button>
        </div>
      </div>

      <div class="quick-actions-grid">
        <button
          class="action-tile"
          :disabled="isPlaying"
          @click="() => { emit('close'); emit('play'); }"
        >
          <span class="tile-icon">▶</span>
          <span>Play</span>
        </button>

        <button
          class="action-tile"
          @click="() => { emit('close'); emit('show-end'); }"
        >
          <span class="tile-icon">⏭</span>
          <span>Show End Result</span>
        </button>

        <button
          class="action-tile"
          :class="{ active: soundEnabled }"
          @click="emit('toggle-audio')"
        >
          <span class="tile-icon">{{ soundEnabled ? '🔊' : '🔇' }}</span>
          <span>Audio</span>
        </button>

        <button
          class="action-tile"
          @click="() => { emit('close'); emit('toggle-fullscreen'); }"
        >
          <span class="tile-icon">⛶</span>
          <span>Full Screen</span>
        </button>
      </div>

      <div class="settings-section">
        <span class="section-label">Timing</span>
        <div
          class="switch-card"
          @click="updateField('showTypingIndicator', !settings.showTypingIndicator)"
        >
          <span>Show typing indicator</span>
          <button
            type="button"
            class="switch"
            :class="{ on: settings.showTypingIndicator }"
            aria-label="Show typing indicator"
          >
            <span class="switch-thumb"></span>
          </button>
        </div>
      </div>

      <div class="settings-section">
        <span class="section-label">Pause before typing</span>
        <div class="pill-row">
          <button
            v-for="item in [
              { id: 'none', label: 'None' },
              { id: 'quick', label: 'Quick' },
              { id: 'natural', label: 'Natural' },
              { id: 'deliberate', label: 'Deliberate' },
              { id: 'custom', label: 'Custom' },
            ]"
            :key="item.id"
            type="button"
            class="pill-btn"
            :class="{ selected: settings.pausePreset === item.id }"
            @click="updateField('pausePreset', item.id as PausePreset)"
          >
            {{ item.label }}
          </button>
        </div>

        <div v-if="settings.pausePreset === 'custom'" class="custom-pause-row">
          <span>Jeda (ms):</span>
          <input
            :value="settings.customPauseMs"
            @input="
              updateField(
                'customPauseMs',
                Number(($event.target as HTMLInputElement).value) || 0
              )
            "
            type="number"
            min="0"
            max="5000"
            step="50"
            class="custom-pause-input"
          />
        </div>
      </div>

      <div class="settings-section">
        <span class="section-label">Typing speed</span>
        <div class="speed-grid">
          <button
            v-for="sp in [
              { val: 0.5, label: 'Slow · 0.5×' },
              { val: 0.75, label: 'Relaxed · 0.75×' },
              { val: 1, label: 'Normal · 1×' },
              { val: 2, label: 'Fast · 2×' },
            ]"
            :key="sp.val"
            type="button"
            class="speed-btn"
            :class="{ selected: settings.typingSpeed === sp.val }"
            @click="updateField('typingSpeed', sp.val as TypingSpeed)"
          >
            {{ sp.label }}
          </button>
        </div>
      </div>

      <div class="est-footer">
        <span>Est. Duration:</span>
        <strong>{{ formattedTotalDuration }}</strong>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.35);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 50;
}

.settings-card {
  width: 100%;
  max-width: 400px;
  background: #ffffff;
  border-radius: 24px;
  padding: 20px;
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.22);
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.settings-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.settings-title-wrap {
  display: flex;
  align-items: center;
  gap: 12px;
}

.settings-icon {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: #eef2ff;
  color: #4f46e5;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  flex-shrink: 0;
}

.settings-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: #0f172a;
}

.settings-sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: #64748b;
}

.settings-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.duration-pill {
  background: #eef2ff;
  color: #4f46e5;
  font-size: 12px;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 999px;
}

.close-btn {
  border: none;
  background: transparent;
  color: #64748b;
  font-size: 16px;
  cursor: pointer;
  padding: 4px 6px;
}

.quick-actions-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.action-tile {
  border: 1px solid transparent;
  background: #f4f6f9;
  color: #1e293b;
  border-radius: 16px;
  padding: 14px 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  text-align: center;
}

.action-tile.active {
  background: #eef2ff;
  border-color: #c7d2fe;
  color: #3730a3;
}

.action-tile:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.tile-icon {
  font-size: 18px;
}

.settings-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-label {
  font-size: 13px;
  font-weight: 600;
  color: #475569;
}

.switch-card {
  background: #f4f6f9;
  border-radius: 14px;
  padding: 12px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
  color: #0f172a;
  cursor: pointer;
}

.switch {
  width: 44px;
  height: 24px;
  border-radius: 999px;
  border: none;
  background: #cbd5e1;
  padding: 2px;
  cursor: pointer;
  display: flex;
  align-items: center;
  transition: background 0.18s ease;
}

.switch.on {
  background: #4353ff;
}

.switch-thumb {
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: #ffffff;
  transition: transform 0.18s ease;
}

.switch.on .switch-thumb {
  transform: translateX(20px);
}

.pill-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pill-btn {
  border: 1px solid #e2e8f0;
  background: #f4f6f9;
  color: #334155;
  border-radius: 12px;
  padding: 8px 11px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.pill-btn.selected {
  background: #eef2ff;
  border-color: #4353ff;
  color: #4353ff;
}

.custom-pause-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: #475569;
}

.custom-pause-input {
  width: 90px;
  padding: 6px 8px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  font-size: 12px;
  background: #ffffff;
  color: #0f172a;
}

.speed-grid {
  background: #f4f6f9;
  padding: 6px;
  border-radius: 16px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.speed-btn {
  border: none;
  background: transparent;
  color: #334155;
  padding: 10px 8px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.speed-btn.selected {
  background: #4353ff;
  color: #ffffff;
  box-shadow: 0 4px 12px rgba(67, 83, 255, 0.28);
}

.est-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  color: #475569;
  padding-top: 4px;
  border-top: 1px solid #f1f5f9;
}
</style>