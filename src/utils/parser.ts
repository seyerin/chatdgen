import type { ChatEvent, ReactionType } from '../types/chat';

export function parseAuScript(raw: string): ChatEvent[] {
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const events: ChatEvent[] = [];
  let lastMessageId: string | null = null;

  lines.forEach((line, idx) => {
    const id = `evt-${idx}-${Math.random().toString(36).slice(2, 7)}`;

    const typingMatch = line.match(/^\[typing\s+(A|B)\s+([\d.]+)(s|ms)\]$/i);
    if (typingMatch) {
      const side = typingMatch[1].toUpperCase() === 'A' ? 'left' : 'right';
      const val = parseFloat(typingMatch[2]);
      const durationMs = typingMatch[3].toLowerCase() === 's' ? val * 1000 : val;
      events.push({ id, type: 'typing', sender: side, durationMs });
      return;
    }

    const pauseMatch = line.match(/^\[pause\s+([\d.]+)(s|ms)\]$/i);
    if (pauseMatch) {
      const val = parseFloat(pauseMatch[1]);
      const durationMs = pauseMatch[2].toLowerCase() === 's' ? val * 1000 : val;
      events.push({ id, type: 'delay', durationMs });
      return;
    }

    const reactMatch = line.match(/^\[react\s+(heart|like|laugh)\]$/i);
    if (reactMatch) {
      if (lastMessageId) {
        events.push({
          id,
          type: 'reaction',
          reaction: reactMatch[1].toLowerCase() as ReactionType,
          targetMessageId: lastMessageId,
          durationMs: 350,
        });
      }
      return;
    }

    const readMatch = line.match(/^\[read\s+(.+)\]$/i);
    if (readMatch) {
      const lastMsg = [...events].reverse().find((e) => e.type === 'message');
      if (lastMsg && lastMsg.type === 'message') {
        lastMsg.readLabel = `Read ${readMatch[1]}`;
      }
      return;
    }

    const msgMatch = line.match(/^(A|B):\s*(.+)$/i);
    if (msgMatch) {
      const side = msgMatch[1].toUpperCase() === 'A' ? 'left' : 'right';
      lastMessageId = id;
      events.push({
        id,
        type: 'message',
        sender: side,
        text: msgMatch[2],
        time: '',
      });
    }
  });

  return events;
} 