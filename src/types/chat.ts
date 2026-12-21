export type SenderSide = 'left' | 'right';
export type ReactionType = 'heart' | 'thumbsup' | 'thumbsdown' | 'haha' | 'emphasis' | 'question' | string;

export type ChatEvent =
  | {
      id: string;
      type: 'typing';
      sender: SenderSide;
      durationMs: number;
    }
  | {
      id: string;
      type: 'message';
      sender: SenderSide;
      text: string;
      time: string;
      readLabel?: string;
    }
  | {
      id: string;
      type: 'gif';
      sender: SenderSide;
      gifUrl: string;
      text?: string;
      alt?: string;
      durationMs: number;
      readLabel?: string;
    }
  | {
      id: string;
      type: 'reaction';
      reaction: ReactionType;
      targetMessageId: string;
      durationMs: number;
    }
  | {
      id: string;
      type: 'delay';
      durationMs: number;
    };

export interface ChatConfig {
  contactName: string;
  avatarDataUrl: string | null;
  clockTime: string;
  dateHeader: string;
  soundEnabled: boolean;
}