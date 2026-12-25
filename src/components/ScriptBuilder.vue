<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ChatEvent, ReactionType, SenderSide } from '../types/chat';
import { buildReadTime, type Meridiem, parseReadTime } from '../utils/timeFormat';
import ClockTimePicker from './ClockTimePicker.vue';

const props = defineProps<{
  events: ChatEvent[];
  contactName: string;
}>();

const emit = defineEmits<{
  (e: 'update:events', events: ChatEvent[]): void;
}>();

type DraftKind = 'text' | 'gif';

interface MessageCardItem {
  key: string;
  id: string;
  kind: DraftKind;
  sender: SenderSide;
  text: string;
  gifUrl: string;
  gifDurationSec: number;
  waitEnabled: boolean;
  waitSeconds: number;
  reaction: string;
  readLabel: string;
  showRead: boolean;
}

const draftKind = ref<DraftKind>('text');
const draftSender = ref<SenderSide>('left');
const draftText = ref('');
const draftGifUrl = ref('');
const draftGifDurationSec = ref(2.5);
const draftWaitEnabled = ref(true);
const draftWaitSeconds = ref(1.0);
const draftReaction = ref('');

// Default opsional; kalau user ubah jam/menit/AM-PM di ClockTimePicker langsung aktif
const draftReadEnabled = ref(false);
const draftReadLabel = ref('9:41 AM');

const expandedCardId = ref<string | null>(null);

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

const cards = computed<MessageCardItem[]>(() => {
  const result: MessageCardItem[] = [];
  const evs = props.events;

  // Map reaction berdasarkan targetMessageId dulu biar nggak geser/nyangkut saat delete
  const reactionByTarget = new Map<string, string>();
  for (const ev of evs) {
    if (ev.type === 'reaction') {
      reactionByTarget.set(ev.targetMessageId, ev.reaction);
    }
  }

  let i = 0;

  while (i < evs.length) {
    let waitMs = 0;
    let hasTyping = false;

    while (i < evs.length && (evs[i].type === 'delay' || evs[i].type === 'typing')) {
      const cur = evs[i];
      if (cur.type === 'delay') waitMs += cur.durationMs;
      if (cur.type === 'typing' && cur.sender === 'left') {
        hasTyping = true;
        waitMs = Math.max(waitMs, cur.durationMs);
      }
      i++;
    }

    if (i < evs.length && (evs[i].type === 'message' || evs[i].type === 'gif')) {
      const ev = evs[i] as Extract<ChatEvent, { type: 'message' | 'gif' }>;
      const itemId = ev.id;
      const reaction = reactionByTarget.get(itemId) ?? '';
      i++;

      // Lewati event reaction yang bersebelahan supaya nggak jadi item liar
      while (i < evs.length && evs[i].type === 'reaction') {
        i++;
      }

      const isGif = ev.type === 'gif';
      const evAny = ev as Record<string, unknown>;
      const evText = isGif
        ? String(evAny.text ?? evAny.alt ?? '')
        : String(evAny.text ?? '');
      const rawRead = String(evAny.readLabel ?? '').replace(/^Read\s+/i, '');
      const evSender = (evAny.sender as SenderSide) ?? 'left';
      const evGifUrl = isGif ? String(evAny.gifUrl ?? '') : '';
      const evDurationMs = isGif ? Number(evAny.durationMs ?? 2500) : 2500;

      result.push({
        key: itemId,
        id: itemId,
        kind: isGif ? 'gif' : 'text',
        sender: evSender,
        text: evText,
        gifUrl: evGifUrl,
        gifDurationSec: isGif ? Number((evDurationMs / 1000).toFixed(1)) : 2.5,
        waitEnabled: evSender === 'left' ? hasTyping || waitMs > 0 : waitMs > 0,
        waitSeconds: Number(((waitMs || 1000) / 1000).toFixed(1)),
        reaction,
        readLabel: rawRead,
        showRead: Boolean(rawRead),
      });
    } else {
      i++;
    }
  }

  return result;
});

function cardsToEvents(items: MessageCardItem[]): ChatEvent[] {
  const out: ChatEvent[] = [];

  for (const item of items) {
    const sec = Math.max(0.2, Number(item.waitSeconds) || 1);
    const ms = Math.round(sec * 1000);

    if (item.waitEnabled) {
      if (item.sender === 'left') {
        out.push({
          id: makeId('typing'),
          type: 'typing',
          sender: 'left',
          durationMs: ms,
        } as ChatEvent);
      } else {
        out.push({
          id: makeId('delay'),
          type: 'delay',
          durationMs: ms,
        } as ChatEvent);
      }
    }

    const cleanedRead = item.readLabel.replace(/^Read\s+/i, '').trim();
    const readLabel = item.showRead && cleanedRead ? `Read ${cleanedRead}` : undefined;

    if (item.kind === 'gif') {
      out.push({
        id: item.id,
        type: 'gif',
        sender: item.sender,
        gifUrl: item.gifUrl.trim(),
        text: item.text.trim() || undefined,
        alt: item.text.trim() || undefined,
        durationMs: Math.max(800, Math.round((Number(item.gifDurationSec) || 2.5) * 1000)),
        readLabel,
      } as ChatEvent);
    } else {
      out.push({
        id: item.id,
        type: 'message',
        sender: item.sender,
        text: item.text,
        time: '',
        readLabel,
      } as ChatEvent);
    }

    if (item.reaction) {
      out.push({
        id: makeId('react'),
        type: 'reaction',
        reaction: item.reaction as ReactionType,
        targetMessageId: item.id,
        durationMs: 350,
      } as ChatEvent);
    }
  }

  return out;
}

function commitCards(items: MessageCardItem[]) {
  emit('update:events', cardsToEvents(items));
}

function normalizeTimeLabel(raw: string): string {
  const parts = parseReadTime(raw);
  return buildReadTime(parts.hour, parts.minute, parts.period as Meridiem);
}

function handleDraftReadChange(nextLabel: string) {
  draftReadLabel.value = normalizeTimeLabel(nextLabel);
  draftReadEnabled.value = true;
}

function clearDraftRead() {
  draftReadEnabled.value = false;
}

function handleGifUpload(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    draftGifUrl.value = String(reader.result || '');
  };
  reader.readAsDataURL(file);
}

function appendMessage(side: SenderSide) {
  const cleanText = draftText.value.trim();
  const cleanGif = draftGifUrl.value.trim();

  if (draftKind.value === 'gif') {
    if (!cleanGif) return;
  } else if (!cleanText) {
    return;
  }

  const readLabel = draftReadEnabled.value ? normalizeTimeLabel(draftReadLabel.value) : '';

  const newCard: MessageCardItem = {
    key: makeId('msg'),
    id: makeId('msg'),
    kind: draftKind.value,
    sender: side,
    text: cleanText,
    gifUrl: cleanGif,
    gifDurationSec: Math.max(0.8, Number(draftGifDurationSec.value) || 2.5),
    waitEnabled: side === 'left' ? draftWaitEnabled.value : false,
    waitSeconds: Number(draftWaitSeconds.value) || 1,
    reaction: draftReaction.value,
    readLabel,
    showRead: Boolean(readLabel),
  };

  commitCards([...cards.value, newCard]);
  draftText.value = '';
  draftGifUrl.value = '';
  draftReaction.value = '';
  draftReadEnabled.value = false;
}

function handleComposerKeydown(e: KeyboardEvent) {
  if (e.key !== 'Enter' || e.shiftKey) return;
  e.preventDefault();
  if (e.metaKey || e.ctrlKey) {
    appendMessage(draftSender.value === 'left' ? 'right' : 'left');
  } else {
    appendMessage(draftSender.value);
  }
}

function updateCardText(id: string, text: string) {
  commitCards(cards.value.map((c) => (c.id === id ? { ...c, text } : c)));
}

function updateCardGifDuration(id: string, sec: number) {
  commitCards(
    cards.value.map((c) =>
      c.id === id ? { ...c, gifDurationSec: Math.max(0.8, Number(sec) || 2.5) } : c
    )
  );
}

function updateCardSender(id: string, sender: SenderSide) {
  commitCards(
    cards.value.map((c) =>
      c.id === id
        ? { ...c, sender, waitEnabled: sender === 'left' ? c.waitEnabled : false }
        : c
    )
  );
}

function toggleCardWait(id: string) {
  commitCards(cards.value.map((c) => (c.id === id ? { ...c, waitEnabled: !c.waitEnabled } : c)));
}

function updateCardWaitSec(id: string, sec: number) {
  commitCards(
    cards.value.map((c) =>
      c.id === id ? { ...c, waitSeconds: Math.max(0.2, Number(sec) || 1) } : c
    )
  );
}

function setCardReaction(id: string, reaction: string) {
  commitCards(
    cards.value.map((c) =>
      c.id === id ? { ...c, reaction: c.reaction === reaction ? '' : reaction } : c
    )
  );
}

function toggleCardRead(id: string) {
  commitCards(
    cards.value.map((c) =>
      c.id === id ? { ...c, showRead: !c.showRead, readLabel: c.readLabel || '9:41 AM' } : c
    )
  );
}

function updateCardReadLabel(id: string, nextLabel: string) {
  const formatted = normalizeTimeLabel(nextLabel);
  commitCards(
    cards.value.map((c) =>
      c.id === id ? { ...c, showRead: true, readLabel: formatted } : c
    )
  );
}

function clearCardRead(id: string) {
  commitCards(cards.value.map((c) => (c.id === id ? { ...c, showRead: false } : c)));
}

function duplicateCard(id: string) {
  const idx = cards.value.findIndex((c) => c.id === id);
  if (idx === -1) return;
  const copy: MessageCardItem = { ...cards.value[idx], id: makeId('msg'), key: makeId('msg') };
  const next = [...cards.value];
  next.splice(idx + 1, 0, copy);
  commitCards(next);
}

function deleteCard(id: string) {
  commitCards(cards.value.filter((c) => c.id !== id));
  if (expandedCardId.value === id) expandedCardId.value = null;
}

function moveCard(id: string, dir: -1 | 1) {
  const idx = cards.value.findIndex((c) => c.id === id);
  const target = idx + dir;
  if (idx === -1 || target < 0 || target >= cards.value.length) return;
  const next = [...cards.value];
  const [moved] = next.splice(idx, 1);
  next.splice(target, 0, moved);
  commitCards(next);
}

function clearAllCards() {
  commitCards([]);
}
</script>

<template>
  <div class="studio-editor">
    <div class="studio-header">
      <div class="studio-title-wrap">
        <span class="studio-title">Messages</span>
        <span class="count-pill">{{ cards.length }}</span>
      </div>
      <button type="button" class="ghost-danger" title="Hapus semua pesan" @click="clearAllCards">
        🗑
      </button>
    </div>

    <div class="composer-box">
      <div class="kind-switch">
        <button
          type="button"
          class="action-chip"
          :class="{ active: draftKind === 'text' }"
          @click="draftKind = 'text'"
        >
          Text
        </button>
        <button
          type="button"
          class="action-chip"
          :class="{ active: draftKind === 'gif' }"
          @click="draftKind = 'gif'"
        >
          GIF
        </button>
      </div>

      <template v-if="draftKind === 'text'">
        <textarea
          v-model="draftText"
          rows="3"
          placeholder="Type message..."
          class="composer-textarea"
          @keydown="handleComposerKeydown"
        />
        <p class="composer-hint">
          Enter adds the message · Ctrl/Cmd + Enter adds it as the other side · Shift + Enter for a line break
        </p>
      </template>

      <template v-else>
        <div class="gif-composer">
          <input type="file" accept="image/gif" class="compact-input" @change="handleGifUpload" />
          <input
            v-model="draftGifUrl"
            type="text"
            placeholder="Atau paste URL / data URL GIF..."
            class="compact-input"
          />
          <label class="inline-toggle">
            <span>Durasi</span>
            <input
              v-model.number="draftGifDurationSec"
              type="number"
              step="0.5"
              min="0.8"
              max="15"
              class="sec-input"
            />
            <span>s</span>
          </label>
          <input
            v-model="draftText"
            type="text"
            placeholder="Caption / alt (opsional)"
            class="compact-input"
          />
          <img v-if="draftGifUrl" :src="draftGifUrl" alt="GIF preview" class="gif-thumb" />
        </div>
      </template>

      <div class="send-as-block">
        <span class="send-as-label">Send as</span>
        <div class="send-as-grid">
          <button
            type="button"
            class="sender-pill"
            :class="{ active: draftSender === 'left' }"
            @click="draftSender = 'left'"
          >
            <span class="dot left-dot" />
            {{ contactName || 'Ayu' }}
          </button>
          <button
            type="button"
            class="sender-pill"
            :class="{ active: draftSender === 'right' }"
            @click="draftSender = 'right'"
          >
            <span class="dot right-dot" />
            Me
          </button>
        </div>
      </div>

      <div class="composer-extras">
        <label v-if="draftSender === 'left'" class="inline-toggle">
          <input v-model="draftWaitEnabled" type="checkbox" />
          <span>••• Wait before</span>
          <input
            v-model.number="draftWaitSeconds"
            type="number"
            step="0.2"
            min="0.2"
            max="6"
            class="sec-input"
          />
          <span>sec</span>
        </label>

        <select v-model="draftReaction" class="compact-select">
          <option value="">No reaction</option>
          <option value="heart">❤️ Heart</option>
          <option value="like">👍 Like</option>
          <option value="laugh">😂 Laugh</option>
        </select>

        <div class="time-picker-group">
          <label class="inline-toggle">
            <input v-model="draftReadEnabled" type="checkbox" />
            <span>Read</span>
          </label>

          <ClockTimePicker
            :model-value="draftReadLabel"
            variant="compact"
            @update:model-value="handleDraftReadChange"
          />

          <button
            v-if="draftReadEnabled"
            type="button"
            class="action-chip"
            @click="clearDraftRead"
          >
            Clear
          </button>
        </div>

        <button type="button" class="btn btn-primary" @click="appendMessage(draftSender)">
          Send
        </button>
      </div>
    </div>

    <div class="message-cards">
      <div
        v-for="(card, index) in cards"
        :key="card.key"
        class="msg-card-shell"
        :class="{ 'is-me': card.sender === 'right' }"
      >
        <div class="reorder-col">
          <button
            type="button"
            class="reorder-btn"
            :disabled="index === 0"
            @click="moveCard(card.id, -1)"
          >
            ⌃
          </button>
          <span class="drag-grip">⋮⋮</span>
          <button
            type="button"
            class="reorder-btn"
            :disabled="index === cards.length - 1"
            @click="moveCard(card.id, 1)"
          >
            ⌄
          </button>
        </div>

        <div class="msg-card-body">
          <div class="msg-card-top">
            <select
              :value="card.sender"
              class="sender-select"
              @change="
                updateCardSender(card.id, ($event.target as HTMLSelectElement).value as SenderSide)
              "
            >
              <option value="left">{{ contactName || 'Ayu' }}</option>
              <option value="right">Me</option>
            </select>

            <span class="meta-muted">
              {{ card.showRead && card.readLabel ? `Read ${card.readLabel}` : 'No time' }}
            </span>
            <span v-if="card.kind === 'gif'" class="count-pill">GIF · {{ card.gifDurationSec }}s</span>
            <span v-if="card.reaction" class="reaction-chip">
              {{ card.reaction === 'heart' ? '❤️' : card.reaction === 'like' ? '👍' : '😂' }}
            </span>
          </div>

          <template v-if="card.kind === 'gif'">
            <img :src="card.gifUrl" :alt="card.text || 'GIF'" class="gif-thumb" />
            <input
              :value="card.text"
              type="text"
              placeholder="Caption (opsional)"
              class="compact-input"
              @input="updateCardText(card.id, ($event.target as HTMLInputElement).value)"
            />
          </template>

          <textarea
            v-else
            :value="card.text"
            rows="2"
            class="card-textarea"
            @input="updateCardText(card.id, ($event.target as HTMLTextAreaElement).value)"
          />

          <div class="card-actions">
            <button
              type="button"
              class="action-chip"
              :class="{ active: card.reaction === 'heart' }"
              @click="setCardReaction(card.id, 'heart')"
            >
              ❤️
            </button>
            <button
              type="button"
              class="action-chip"
              :class="{ active: card.reaction === 'like' }"
              @click="setCardReaction(card.id, 'like')"
            >
              👍
            </button>
            <button
              type="button"
              class="action-chip"
              :class="{ active: card.reaction === 'laugh' }"
              @click="setCardReaction(card.id, 'laugh')"
            >
              😂
            </button>

            <button
              type="button"
              class="action-chip"
              :class="{ active: expandedCardId === card.id }"
              @click="expandedCardId = expandedCardId === card.id ? null : card.id"
            >
              ⏱ Timing & Read
            </button>

            <button type="button" class="action-chip" @click="duplicateCard(card.id)">
              Duplicate
            </button>
            <button type="button" class="action-chip danger" @click="deleteCard(card.id)">
              Delete
            </button>
          </div>

          <div v-if="expandedCardId === card.id" class="card-timing-drawer">
            <label v-if="card.sender === 'left'" class="inline-toggle">
              <input
                type="checkbox"
                :checked="card.waitEnabled"
                @change="toggleCardWait(card.id)"
              />
              <span>••• Wait</span>
              <input
                type="number"
                step="0.2"
                min="0.2"
                max="6"
                class="sec-input"
                :value="card.waitSeconds"
                @input="
                  updateCardWaitSec(card.id, Number(($event.target as HTMLInputElement).value))
                "
              />
              <span>s</span>
            </label>

            <label v-if="card.kind === 'gif'" class="inline-toggle">
              <span>GIF durasi</span>
              <input
                type="number"
                step="0.5"
                min="0.8"
                max="15"
                class="sec-input"
                :value="card.gifDurationSec"
                @input="
                  updateCardGifDuration(card.id, Number(($event.target as HTMLInputElement).value))
                "
              />
              <span>s</span>
            </label>

            <div class="time-picker-group">
              <label class="inline-toggle">
                <input type="checkbox" :checked="card.showRead" @change="toggleCardRead(card.id)" />
                <span>Read</span>
              </label>

              <ClockTimePicker
                :model-value="card.readLabel || '9:41 AM'"
                variant="compact"
                @update:model-value="(val) => updateCardReadLabel(card.id, val)"
              />

              <button
                v-if="card.showRead"
                type="button"
                class="action-chip"
                @click="clearCardRead(card.id)"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>