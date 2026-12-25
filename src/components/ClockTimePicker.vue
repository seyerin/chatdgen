<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  buildReadTime,
  HOURS,
  type Meridiem,
  MINUTES,
  parseReadTime,
} from '../utils/timeFormat';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    disabled?: boolean;
    variant?: 'compact' | 'popover';
    presets?: string[];
  }>(),
  {
    disabled: false,
    variant: 'compact',
    presets: () => ['9:41 AM', '12:00 PM', '6:30 PM', '11:15 PM'],
  }
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

const open = ref(false);
const rootRef = ref<HTMLElement | null>(null);

const parts = computed(() => parseReadTime(props.modelValue));
const hourNum = computed(() => Number(parts.value.hour));
const minuteNum = computed(() => Number(parts.value.minute));

const hourAngle = computed(() => ((hourNum.value % 12) / 12) * 360);
const minuteAngle = computed(() => (minuteNum.value / 60) * 360);

function updatePart(part: 'hour' | 'minute' | 'period', value: string) {
  const next = { ...parts.value };
  if (part === 'hour') next.hour = value;
  if (part === 'minute') next.minute = value;
  if (part === 'period') next.period = value as Meridiem;
  emit('update:modelValue', buildReadTime(next.hour, next.minute, next.period));
}

function handleDialClick(e: MouseEvent) {
  if (props.disabled) return;
  const svg = e.currentTarget as SVGSVGElement;
  const rect = svg.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = e.clientX - cx;
  const dy = e.clientY - cy;

  let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
  if (deg < 0) deg += 360;

  const hourIndex = Math.round(deg / 30) % 12;
  const nextHour = hourIndex === 0 ? '12' : String(hourIndex);
  updatePart('hour', nextHour);
}

function onDocClick(e: MouseEvent) {
  if (!open.value) return;
  if (rootRef.value && !rootRef.value.contains(e.target as Node)) {
    open.value = false;
  }
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false;
}

onMounted(() => {
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onKeyDown);
});

onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick);
  document.removeEventListener('keydown', onKeyDown);
});
</script>

<template>
  <div ref="rootRef" class="clock-picker">
    <div class="time-picker-group">
      <select
        :value="parts.hour"
        :disabled="disabled"
        aria-label="Jam"
        class="compact-select"
        @change="updatePart('hour', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="h in HOURS" :key="h" :value="h">{{ h }}</option>
      </select>

      <span class="meta-muted">:</span>

      <select
        :value="parts.minute"
        :disabled="disabled"
        aria-label="Menit"
        class="compact-select"
        @change="updatePart('minute', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="m in MINUTES" :key="m" :value="m">{{ m }}</option>
      </select>

      <select
        :value="parts.period"
        :disabled="disabled"
        aria-label="AM atau PM"
        class="compact-select"
        @change="updatePart('period', ($event.target as HTMLSelectElement).value)"
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </select>

      <button
        v-if="variant === 'popover'"
        type="button"
        class="action-chip"
        :disabled="disabled"
        @click="open = !open"
      >
        🕒
      </button>
    </div>

    <div v-if="variant === 'popover' && open && !disabled" class="clock-popover">
      <svg
        viewBox="0 0 160 160"
        class="clock-dial"
        role="img"
        aria-label="Dial jam"
        @click="handleDialClick"
      >
        <circle cx="80" cy="80" r="72" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2" />
        <line
          x1="80"
          y1="80"
          x2="80"
          y2="34"
          stroke="#0f172a"
          stroke-width="3.5"
          stroke-linecap="round"
          :transform="`rotate(${hourAngle} 80 80)`"
        />
        <line
          x1="80"
          y1="80"
          x2="80"
          y2="22"
          stroke="var(--accent, #007aff)"
          stroke-width="2"
          stroke-linecap="round"
          :transform="`rotate(${minuteAngle} 80 80)`"
        />
        <circle cx="80" cy="80" r="4" fill="#0f172a" />
      </svg>

      <div class="clock-presets">
        <button
          v-for="preset in presets"
          :key="preset"
          type="button"
          class="action-chip"
          :class="{ active: modelValue === preset }"
          @click="emit('update:modelValue', preset); open = false"
        >
          {{ preset }}
        </button>
      </div>
    </div>
  </div>
</template>