import type { ChatEvent, ReactionType, SenderSide } from '../types/chat';

export const MESSAGE_DURATION_MS = 450;
export const REACTION_DURATION_MS = 350;

export interface ActiveReactionState {
  id: string;
  targetMessageId: string;
  reaction: ReactionType;
  progress: number;
}

export interface VisibleMessageState {
  id: string;
  sender: SenderSide;
  kind?: 'text' | 'gif';
  gifUrl?: string;
  appearMs?: number;
  appearProgress?: number; // 0 -> ~1.04 -> 1
  text: string;
  visibleText: string;
  isTypingText: boolean;
  readLabel?: string;
}

export interface ComposerDraftState {
  sender: SenderSide;
  visibleText: string;
  fullText: string;
  isTyping: boolean;
  isHesitating?: boolean;
}

export interface ComputedChatState {
  visibleMessages: VisibleMessageState[];
  activeTyping: { sender: 'left'; elapsedMs: number } | null;
  activeReactions: ActiveReactionState[];
  composerDraft: ComposerDraftState | null;
  elapsedMs: number;
}

export function getMessageDurationMs(text: string): number {
  return Math.max(MESSAGE_DURATION_MS, Math.min(2200, text.length * 42));
}

export function easeOutBack(t: number, overshoot = 1.35): number {
  const clamped = Math.max(0, Math.min(1, t));
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(clamped - 1, 3) + overshoot * Math.pow(clamped - 1, 2);
}

export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export function getEventDurationMs(ev: ChatEvent): number {
  if (ev.type === 'message') return getMessageDurationMs(ev.text);
  if (ev.type === 'reaction') return REACTION_DURATION_MS;
  if (ev.type === 'gif') return Math.max(100, ev.durationMs || 450);
  return ev.durationMs;
}

export function getTotalTimelineMs(events: ChatEvent[]): number {
  return events.reduce((sum, ev) => sum + getEventDurationMs(ev), 0);
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function computeDraftWithHesitation(
  id: string,
  text: string,
  localElapsed: number,
  dur: number
): { visibleText: string; isTyping: boolean; isHesitating: boolean } {
  if (!text.length) {
    return { visibleText: '', isTyping: false, isHesitating: false };
  }

  const ratio = Math.min(1, Math.max(0, localElapsed / Math.max(1, dur)));
  if (ratio >= 1) {
    return { visibleText: text, isTyping: false, isHesitating: false };
  }

  // Jeda hesitate deterministik di ~45-65% durasi ketikan untuk teks >= 10 karakter
  const seed = hashSeed(id);
  const canHesitate = text.length >= 10 && dur >= 750;
  const hesitateStart = 0.44 + ((seed % 18) / 100); // 0.44 - 0.61
  const hesitateLen = 0.11 + (((seed >>> 4) % 7) / 100); // 0.11 - 0.17
  const hesitateEnd = hesitateStart + hesitateLen;

  let effectiveRatio = ratio;
  let isHesitating = false;

  if (canHesitate) {
    if (ratio >= hesitateStart && ratio < hesitateEnd) {
      effectiveRatio = hesitateStart;
      isHesitating = true;
    } else if (ratio >= hesitateEnd) {
      const postRatio = (ratio - hesitateEnd) / Math.max(0.01, 1 - hesitateEnd);
      effectiveRatio = hesitateStart + postRatio * (1 - hesitateStart);
    }
  }

  // Sedikit ease-in-out biar awal & akhir ketikan kerasa natural
  const eased =
    effectiveRatio < 0.5
      ? 2 * effectiveRatio * effectiveRatio
      : 1 - Math.pow(-2 * effectiveRatio + 2, 2) / 2;

  const charCount = Math.max(1, Math.min(text.length, Math.floor(text.length * eased)));

  return {
    visibleText: text.slice(0, charCount),
    isTyping: true,
    isHesitating,
  };
}

export function computeStateAt(events: ChatEvent[], elapsedMs: number): ComputedChatState {
  let cursor = 0;
  const visibleMessages: VisibleMessageState[] = [];
  let activeTyping: { sender: 'left'; elapsedMs: number } | null = null;
  const activeReactions: ActiveReactionState[] = [];
  let composerDraft: ComposerDraftState | null = null;

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const dur = getEventDurationMs(ev);
    const start = cursor;
    const end = cursor + dur;

    if (ev.type === 'message') {
      if (ev.sender === 'right') {
        if (elapsedMs >= start && elapsedMs < end) {
          const draft = computeDraftWithHesitation(ev.id, ev.text, elapsedMs - start, dur);
          composerDraft = {
            sender: 'right',
            visibleText: draft.visibleText,
            fullText: ev.text,
            isTyping: draft.isTyping,
            isHesitating: draft.isHesitating,
          };
        } else if (elapsedMs >= end) {
          const popT = Math.min(1, Math.max(0, (elapsedMs - end) / 220));
          visibleMessages.push({
            id: ev.id,
            sender: 'right',
            kind: 'text',
            appearMs: end,
            appearProgress: easeOutBack(popT, 1.15),
            text: ev.text,
            visibleText: ev.text,
            isTypingText: false,
            readLabel: ev.readLabel,
          });
        }
      } else if (elapsedMs >= end) {
        const popT = Math.min(1, Math.max(0, (elapsedMs - end) / 220));
        visibleMessages.push({
          id: ev.id,
          sender: 'left',
          kind: 'text',
          appearMs: end,
          appearProgress: easeOutBack(popT, 1.15),
          text: ev.text,
          visibleText: ev.text,
          isTypingText: false,
          readLabel: ev.readLabel,
        });
      }
    } else if (ev.type === 'typing') {
      const nextEv = events[i + 1];
      const nextIsOwnLeftItem =
        nextEv !== undefined &&
        (nextEv.type === 'message' || nextEv.type === 'gif') &&
        nextEv.sender === 'left';

      if (ev.sender === 'left' && nextIsOwnLeftItem && elapsedMs >= start && elapsedMs < end) {
        activeTyping = { sender: 'left', elapsedMs: elapsedMs - start };
      }
    } else if (ev.type === 'reaction') {
      if (elapsedMs >= end) {
        activeReactions.push({
          id: ev.id,
          targetMessageId: ev.targetMessageId,
          reaction: ev.reaction,
          progress: 1,
        });
      } else if (elapsedMs > start && elapsedMs < end) {
        const rawT = Math.min(1, Math.max(0, (elapsedMs - start) / dur));
        activeReactions.push({
          id: ev.id,
          targetMessageId: ev.targetMessageId,
          reaction: ev.reaction,
          progress: easeOutBack(rawT, 1.7),
        });
      }
    } else if (ev.type === 'gif') {
      if (elapsedMs >= start) {
        const caption = ev.text ?? ev.alt ?? '';
        const popT = Math.min(1, Math.max(0, (elapsedMs - start) / 240));
        visibleMessages.push({
          id: ev.id,
          sender: ev.sender,
          kind: 'gif',
          gifUrl: ev.gifUrl || '',
          appearMs: start,
          appearProgress: easeOutBack(popT, 1.12),
          text: caption,
          visibleText: caption,
          isTypingText: false,
          readLabel: ev.readLabel,
        });
      }
    }

    cursor = end;
  }

  return {
    visibleMessages,
    activeTyping,
    activeReactions,
    composerDraft,
    elapsedMs,
  };
}