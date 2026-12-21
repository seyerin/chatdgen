<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { ChatEvent, ReactionType, SenderSide } from '../types/chat';

const props = defineProps<{
  events: ChatEvent[];
  contactName: string;
  scriptText: string;
}>();

const emit = defineEmits<{
  (e: 'update:events', events: ChatEvent[]): void;
  (e: 'update:scriptText', value: string): void;
}>();

type ModeTab = 'write' | 'bulk';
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

const activeTab = ref<ModeTab>('write');
const draftKind = ref<DraftKind>('text');
const draftSender = ref<SenderSide>('left');
const draftText = ref('');
const draftGifUrl = ref('');
const draftGifDurationSec = ref(2.5);
const draftWaitEnabled = ref(true);
const draftWaitSeconds = ref(1.0);
const draftReaction = ref('');
const draftReadTime = ref('');
const expandedCardId = ref<string | null>(null);
const bulkDraft = ref(props.scriptText);

watch(
  () => props.scriptText,
  (val) => {
    if (activeTab.value === 'bulk' && bulkDraft.value !== val) {
      bulkDraft.value = val;
    }
  }
);

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

const cards = computed<MessageCardItem[]>(() => {
  const result: MessageCardItem[] = [];
  const evs = props.events;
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
      let reaction = '';
      i++;

      while (i < evs.length && evs[i].type === 'reaction') {
        const reactEv = evs[i] as Extract<ChatEvent, { type: 'reaction' }>;
        if (reactEv.targetMessageId === itemId) {
          reaction = reactEv.reaction;
        }
        i++;
      }

      const isGif = ev.type === 'gif';
      const evText = isGif ? ((ev as { text?: string; alt?: string }).text ?? (ev as { alt?: string }).alt ?? '') : ev.text;
      const evReadLabel = (ev as { readLabel?: string }).readLabel ?? '';
      const rawRead = evReadLabel ? evReadLabel.replace(/^Read\s+/i, '') : '';
      const evSender = (ev as { sender: SenderSide }).sender;
      const evGifUrl = isGif ? (ev as { gifUrl?: string }).gifUrl ?? '' : '';
      const evDurationMs = isGif ? (ev as { durationMs?: number }).durationMs ?? 2500 : 2500;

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
        });
      } else {
        out.push({
          id: makeId('delay'),
          type: 'delay',
          durationMs: ms,
        });
      }
    }

    const readLabel =
      item.showRead && item.readLabel.trim() ? `Read ${item.readLabel.trim()}` : undefined;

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
      });
    } else {
      out.push({
        id: item.id,
        type: 'message',
        sender: item.sender,
        text: item.text,
        time: '',
        readLabel,
      });
    }

    if (item.reaction) {
      out.push({
        id: makeId('react'),
        type: 'reaction',
        reaction: item.reaction as ReactionType,
        targetMessageId: item.id,
        durationMs: 350,
      });
    }
  }

  return out;
}

function commitCards(items: MessageCardItem[]) {
  emit('update:events', cardsToEvents(items));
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
    readLabel: draftReadTime.value.trim(),
    showRead: Boolean(draftReadTime.value.trim()),
  };

  commitCards([...cards.value, newCard]);
  draftText.value = '';
  draftGifUrl.value = '';
  draftReaction.value = '';
  draftReadTime.value = '';
}

function handleComposerKeydown(e: KeyboardEvent) {
  if (e.key !== 'Enter') return;
  if (e.shiftKey) return;

  e.preventDefault();
  if (e.metaKey || e.ctrlKey) {
    const other: SenderSide = draftSender.value === 'left' ? 'right' : 'left';
    appendMessage(other);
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
        ? {
            ...c,
            sender,
            waitEnabled: sender === 'left' ? c.waitEnabled : false,
          }
        : c
    )
  );
}

function toggleCardWait(id: string) {
  commitCards(
    cards.value.map((c) => (c.id === id ? { ...c, waitEnabled: !c.waitEnabled } : c))
  );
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
      c.id === id
        ? {
            ...c,
            showRead: !c.showRead,
            readLabel: c.readLabel || '9:41 AM',
          }
        : c
    )
  );
}

function updateCardReadLabel(id: string, readLabel: string) {
  commitCards(cards.value.map((c) => (c.id === id ? { ...c, readLabel } : c)));
}

function duplicateCard(id: string) {
  const idx = cards.value.findIndex((c) => c.id === id);
  if (idx === -1) return;
  const copy: MessageCardItem = {
    ...cards.value[idx],
    id: makeId('msg'),
    key: makeId('msg'),
  };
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

function switchToBulk() {
  bulkDraft.value = props.scriptText;
  activeTab.value = 'bulk';
}

function applyBulkScript() {
  emit('update:scriptText', bulkDraft.value);
  activeTab.value = 'write';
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

    <div class="mode-tabs">
      <button
        type="button"
        class="mode-tab"
        :class="{ active: activeTab === 'write' }"
        @click="activeTab = 'write'"
      >
        💬 Write
      </button>
      <button
        type="button"
        class="mode-tab"
        :class="{ active: activeTab === 'bulk' }"
        @click="switchToBulk"
      >
        &lt;/&gt; Bulk edit
      </button>
    </div>

    <template v-if="activeTab === 'write'">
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
            <input
              type="file"
              accept="image/gif"
              class="compact-input"
              @change="handleGifUpload"
            />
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

          <input
            v-model="draftReadTime"
            type="text"
            placeholder="Read (e.g. 9:41 AM)"
            class="compact-input"
          />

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
                @change="updateCardSender(card.id, ($event.target as HTMLSelectElement).value as SenderSide)"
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
                :class="{ active: card.showRead }"
                @click="toggleCardRead(card.id)"
              >
                Read
              </button>
              <button
                type="button"
                class="action-chip"
                :class="{ active: expandedCardId === card.id }"
                @click="expandedCardId = expandedCardId === card.id ? null : card.id"
              >
                ⚙
              </button>
              <button type="button" class="action-chip" title="Duplicate" @click="duplicateCard(card.id)">
                ⧉
              </button>
              <button type="button" class="action-chip danger" title="Delete" @click="deleteCard(card.id)">
                🗑
              </button>
            </div>

            <div v-if="expandedCardId === card.id" class="card-drawer">
              <div v-if="card.sender === 'left'" class="drawer-row">
                <label class="inline-toggle">
                  <input
                    type="checkbox"
                    :checked="card.waitEnabled"
                    @change="toggleCardWait(card.id)"
                  />
                  <span>Wait before (••• kiri)</span>
                </label>
                <div class="drawer-right">
                  <input
                    type="number"
                    step="0.2"
                    min="0.2"
                    max="6"
                    :value="card.waitSeconds"
                    class="sec-input"
                    @input="updateCardWaitSec(card.id, Number(($event.target as HTMLInputElement).value))"
                  />
                  <span>s</span>
                </div>
              </div>

              <div v-if="card.kind === 'gif'" class="drawer-row">
                <span>Durasi GIF</span>
                <div class="drawer-right">
                  <input
                    type="number"
                    step="0.5"
                    min="0.8"
                    max="15"
                    :value="card.gifDurationSec"
                    class="sec-input"
                    @input="updateCardGifDuration(card.id, Number(($event.target as HTMLInputElement).value))"
                  />
                  <span>s</span>
                </div>
              </div>

              <div v-if="card.showRead" class="drawer-row">
                <span>Read timestamp</span>
                <input
                  type="text"
                  :value="card.readLabel"
                  placeholder="9:41 AM"
                  class="compact-input"
                  @input="updateCardReadLabel(card.id, ($event.target as HTMLInputElement).value)"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <div v-else class="bulk-panel">
      <textarea v-model="bulkDraft" rows="12" class="script-box" />
      <div class="bulk-actions">
        <button type="button" class="btn btn-primary" @click="applyBulkScript">
          Apply to Timeline
        </button>
        <button type="button" class="btn btn-outline" @click="activeTab = 'write'">
          Cancel
        </button>
      </div>
    </div>
  </div>
</template>