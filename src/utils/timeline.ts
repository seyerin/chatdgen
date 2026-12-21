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
}

export interface ComputedChatState {
  visibleMessages: VisibleMessageState[];
  activeTyping: { sender: 'left'; elapsedMs: number } | null;
  activeReactions: ActiveReactionState[];
  composerDraft: ComposerDraftState | null;
  elapsedMs: number;
}

export function getMessageDurationMs(text: string): number {
  return Math.max(MESSAGE_DURATION_MS, Math.min(2000, text.length * 35));
}

export function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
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
          const localElapsed = elapsedMs - start;
          const ratio = Math.min(1, Math.max(0, localElapsed / dur));
          const charCount =
            ratio >= 1 ? ev.text.length : Math.max(1, Math.floor(ev.text.length * ratio));

          composerDraft = {
            sender: 'right',
            visibleText: ev.text.slice(0, charCount),
            fullText: ev.text,
            isTyping: ratio < 1,
          };
        } else if (elapsedMs >= end) {
          visibleMessages.push({
            id: ev.id,
            sender: 'right',
            kind: 'text',
            appearMs: start,
            text: ev.text,
            visibleText: ev.text,
            isTypingText: false,
            readLabel: ev.readLabel,
          });
        }
      } else if (elapsedMs >= end) {
        visibleMessages.push({
          id: ev.id,
          sender: 'left',
          kind: 'text',
          appearMs: start,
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

      if (
        ev.sender === 'left' &&
        nextIsOwnLeftItem &&
        elapsedMs >= start &&
        elapsedMs < end
      ) {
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
          progress: easeOutBack(rawT),
        });
      }
    } else if (ev.type === 'gif') {
      if (elapsedMs >= start) {
        const caption = ev.text ?? ev.alt ?? '';
        visibleMessages.push({
          id: ev.id,
          sender: ev.sender,
          kind: 'gif',
          gifUrl: ev.gifUrl || '',
          appearMs: start,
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