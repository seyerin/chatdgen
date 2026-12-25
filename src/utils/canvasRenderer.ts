import type { ChatConfig, ReactionType, SenderSide } from '../types/chat';
import type { ComposerDraftState, VisibleMessageState } from './timeline';

export type ChatThemeId = 'imessage' | 'messenger-amber';

export interface ChatTheme {
  id: ChatThemeId;
  canvasBg: string;
  topBarBg: string;
  topBarBorder: string;
  accent: string;
  bubbleRightBg: string;
  bubbleLeftBg: string;
  textRight: string;
  textLeft: string;
  mutedText: string;
  pillBg: string;
  composerBg: string;
  composerBorder: string;
  composerPlaceholder: string;
  reactionBg: string;
  tailStyle: 'imessage' | 'pill';
  showHeaderLock: boolean;
  showHeaderSubtitle: boolean;
}

export const CHAT_THEMES: Record<ChatThemeId, ChatTheme> = {
  imessage: {
    id: 'imessage',
    canvasBg: '#ffffff',
    topBarBg: 'rgba(249, 249, 249, 0.96)',
    topBarBorder: '#e5e7eb',
    accent: '#007aff',
    bubbleRightBg: '#007aff',
    bubbleLeftBg: '#e9e9eb',
    textRight: '#ffffff',
    textLeft: '#111827',
    mutedText: '#8e8e93',
    pillBg: '#f1f5f9',
    composerBg: '#ffffff',
    composerBorder: '#e2e8f0',
    composerPlaceholder: 'iMessage',
    reactionBg: '#38bdf8',
    tailStyle: 'imessage',
    showHeaderLock: true,
    showHeaderSubtitle: false,
  },
  'messenger-amber': {
    id: 'messenger-amber',
    canvasBg: '#ffffff',
    topBarBg: '#ffffff',
    topBarBorder: '#f1f5f9',
    accent: '#f59e0b',
    bubbleRightBg: '#f59e0b',
    bubbleLeftBg: '#f1f5f9',
    textRight: '#111827',
    textLeft: '#111827',
    mutedText: '#64748b',
    pillBg: '#fef3c7',
    composerBg: '#ffffff',
    composerBorder: '#e2e8f0',
    composerPlaceholder: 'Aa',
    reactionBg: '#f59e0b',
    tailStyle: 'pill',
    showHeaderLock: false,
    showHeaderSubtitle: true,
  },
};

export interface ActiveReactionRender {
  targetMessageId: string;
  reaction: ReactionType;
  progress: number;
}

export interface RenderState {
  visibleMessages: VisibleMessageState[];
  activeTyping: { sender: SenderSide; elapsedMs: number } | null;
  activeReactions?: ActiveReactionRender[];
  composerDraft?: ComposerDraftState | null;
  elapsedMs: number;
  avatarImg: HTMLImageElement | null;
}

interface DecodedGifFrame {
  canvas: HTMLCanvasElement;
  durationMs: number;
}

interface GifCacheEntry {
  status: 'loading' | 'ready' | 'error';
  frames: DecodedGifFrame[];
  totalDurationMs: number;
  aspectRatio: number;
  fallbackImg?: HTMLImageElement;
}

type GifReadyListener = () => void;

const gifCache = new Map<string, GifCacheEntry>();
const gifListeners = new Map<string, Set<GifReadyListener>>();

const canvasScrollState = new WeakMap<
  HTMLCanvasElement,
  { scrollY: number; lastElapsedMs: number }
>();

function computeSmoothScrollY(
  canvas: HTMLCanvasElement,
  targetScrollY: number,
  elapsedMs: number
): number {
  const prev = canvasScrollState.get(canvas);
  if (!prev) {
    canvasScrollState.set(canvas, { scrollY: targetScrollY, lastElapsedMs: elapsedMs });
    return targetScrollY;
  }

  const dtMs = elapsedMs - prev.lastElapsedMs;
  if (dtMs < -120 || dtMs > 600) {
    canvasScrollState.set(canvas, { scrollY: targetScrollY, lastElapsedMs: elapsedMs });
    return targetScrollY;
  }

  const dtSec = Math.max(0.001, Math.min(0.08, dtMs / 1000));
  const lambda = 11.5;
  const alpha = 1 - Math.exp(-lambda * dtSec);
  const nextScrollY = prev.scrollY + (targetScrollY - prev.scrollY) * alpha;

  canvasScrollState.set(canvas, { scrollY: nextScrollY, lastElapsedMs: elapsedMs });
  return nextScrollY;
}

function notifyGifReady(url: string) {
  const set = gifListeners.get(url);
  if (!set) return;
  for (const cb of set) cb();
  set.clear();
}

export function onGifReady(url: string, cb: GifReadyListener): () => void {
  const entry = gifCache.get(url);
  if (entry && (entry.status === 'ready' || entry.status === 'error')) {
    cb();
    return () => {};
  }
  let set = gifListeners.get(url);
  if (!set) {
    set = new Set();
    gifListeners.set(url, set);
  }
  set.add(cb);
  return () => {
    set?.delete(cb);
  };
}

function getGifCacheEntry(url: string): GifCacheEntry | null {
  if (!url) return null;

  const existing = gifCache.get(url);
  if (existing) return existing;

  const entry: GifCacheEntry = {
    status: 'loading',
    frames: [],
    totalDurationMs: 1000,
    aspectRatio: 0.82,
  };
  gifCache.set(url, entry);

  void (async () => {
    try {
      const canUseImageDecoder =
        typeof window !== 'undefined' &&
        'ImageDecoder' in window &&
        typeof (window as unknown as { ImageDecoder?: unknown }).ImageDecoder === 'function';

      if (canUseImageDecoder) {
        const res = await fetch(url);
        const buf = await res.arrayBuffer();
        const ImageDecoderCtor = (
          window as unknown as {
            ImageDecoder: new (init: { data: ArrayBuffer; type: string }) => {
              tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } };
              decode: (opts: { frameIndex: number }) => Promise<{
                image: {
                  displayWidth: number;
                  displayHeight: number;
                  duration?: number;
                  close: () => void;
                };
              }>;
              close: () => void;
            };
          }
        ).ImageDecoder;

        const decoder = new ImageDecoderCtor({ data: buf, type: 'image/gif' });
        await decoder.tracks.ready;

        const frameCount = Math.max(1, decoder.tracks.selectedTrack.frameCount || 1);
        const frames: DecodedGifFrame[] = [];
        let accMs = 0;

        for (let idx = 0; idx < frameCount; idx++) {
          const { image } = await decoder.decode({ frameIndex: idx });
          const fw = Math.max(1, image.displayWidth || 320);
          const fh = Math.max(1, image.displayHeight || 320);

          if (idx === 0) {
            entry.aspectRatio = fh / fw;
          }

          const frameCanvas = document.createElement('canvas');
          frameCanvas.width = fw;
          frameCanvas.height = fh;
          const fctx = frameCanvas.getContext('2d');
          if (fctx) {
            fctx.drawImage(image as unknown as CanvasImageSource, 0, 0, fw, fh);
          }

          const durUs = image.duration && image.duration > 0 ? image.duration : 100_000;
          const durationMs = Math.max(20, Math.round(durUs / 1000));
          image.close();

          frames.push({ canvas: frameCanvas, durationMs });
          accMs += durationMs;
        }

        decoder.close();

        if (frames.length > 0) {
          entry.frames = frames;
          entry.totalDurationMs = Math.max(100, accMs);
          entry.status = 'ready';
          notifyGifReady(url);
          return;
        }
      }
    } catch {
      // Fallback ke HTMLImageElement bila ImageDecoder gagal atau tidak didukung
    }

    const img = new Image();
    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      const nw = Math.max(1, img.naturalWidth || 1);
      const nh = Math.max(1, img.naturalHeight || 1);
      entry.aspectRatio = nh / nw;
      entry.fallbackImg = img;
      entry.status = 'ready';
      notifyGifReady(url);
    };
    img.onerror = () => {
      entry.status = 'error';
      notifyGifReady(url);
    };
    img.src = url;
  })();

  return entry;
}

function drawGifFrame(
  ctx: CanvasRenderingContext2D,
  url: string,
  x: number,
  y: number,
  w: number,
  h: number,
  localElapsedMs: number
) {
  const entry = getGifCacheEntry(url);
  if (!entry || entry.status === 'error') {
    ctx.fillStyle = '#fee2e2';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.fillStyle = '#991b1b';
    ctx.font = '700 22px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GIF ERR', x + w / 2, y + h / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    return;
  }

  let source: CanvasImageSource | null = null;
  let sw = w;
  let sh = h;

  if (entry.status === 'ready' && entry.frames.length > 0) {
    const total = Math.max(1, entry.totalDurationMs);
    const mod = ((localElapsedMs % total) + total) % total;
    let cursor = 0;
    let chosen = entry.frames[entry.frames.length - 1];

    for (const f of entry.frames) {
      cursor += Math.max(1, f.durationMs);
      if (mod < cursor) {
        chosen = f;
        break;
      }
    }
    source = chosen.canvas;
    sw = chosen.canvas.width;
    sh = chosen.canvas.height;
  } else if (entry.fallbackImg && entry.fallbackImg.complete && entry.fallbackImg.naturalWidth > 0) {
    source = entry.fallbackImg;
    sw = entry.fallbackImg.naturalWidth;
    sh = entry.fallbackImg.naturalHeight;
  }

  if (!source) {
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(x, y, w, h);
    return;
  }

  const scale = Math.min(w / sw, h / sh);
  const drawW = sw * scale;
  const drawH = sh * scale;
  const drawX = x + (w - drawW) / 2;
  const drawY = y + (h - drawH) / 2;
  ctx.drawImage(source, drawX, drawY, drawW, drawH);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBubbleWithTail(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  side: SenderSide,
  fill: string,
  tailStyle: ChatTheme['tailStyle'] = 'imessage'
) {
  const r = tailStyle === 'pill' ? 38 : 34;
  ctx.fillStyle = fill;
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.fill();

  if (tailStyle === 'pill') return;

  ctx.beginPath();
  if (side === 'right') {
    ctx.moveTo(x + w - 16, y + h - 8);
    ctx.quadraticCurveTo(x + w + 2, y + h, x + w + 14, y + h + 2);
    ctx.quadraticCurveTo(x + w - 2, y + h + 6, x + w - 26, y + h);
  } else {
    ctx.moveTo(x + 16, y + h - 8);
    ctx.quadraticCurveTo(x - 2, y + h, x - 14, y + h + 2);
    ctx.quadraticCurveTo(x + 2, y + h + 6, x + 26, y + h);
  }
  ctx.closePath();
  ctx.fill();
}

function drawReactionBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  reaction: ReactionType,
  theme: ChatTheme,
  progress = 1
) {
  if (progress <= 0) return;

  const scale = Math.max(0, progress);
  const alpha = Math.min(1, Math.max(0, progress));

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fillStyle = theme.reactionBg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = theme.canvasBg;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "Apple Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const symbol = reaction === 'heart' ? '❤️' : reaction === 'like' ? '👍' : '😂';
  ctx.fillText(symbol, 0, 1);
  ctx.restore();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

export async function preloadGifUrl(url: string, timeoutMs = 12000): Promise<void> {
  if (!url) return;
  const entry = getGifCacheEntry(url);
  if (!entry) return;
  if (entry.status === 'ready' || entry.status === 'error') return;

  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const cur = gifCache.get(url);
    if (!cur || cur.status === 'ready' || cur.status === 'error') return;
    await new Promise((r) => setTimeout(r, 50));
  }
}

export async function preloadGifsFromEvents(
  events: Array<{ type: string; gifUrl?: string }>,
  timeoutMs = 12000
): Promise<void> {
  const urls = Array.from(
    new Set(
      events
        .filter((e) => e.type === 'gif' && typeof e.gifUrl === 'string' && e.gifUrl.length > 0)
        .map((e) => e.gifUrl as string)
    )
  );
  await Promise.all(urls.map((u) => preloadGifUrl(u, timeoutMs)));
}

export function renderChatFrame(
  ctx: CanvasRenderingContext2D,
  config: ChatConfig,
  state: RenderState,
  themeId: ChatThemeId = 'imessage'
) {
  const theme = CHAT_THEMES[themeId] ?? CHAT_THEMES.imessage;
  const W = ctx.canvas.width; // 1080
  const H = ctx.canvas.height; // 1920

  ctx.fillStyle = theme.canvasBg;
  ctx.fillRect(0, 0, W, H);

  const reactionByMsgId = new Map<string, ActiveReactionRender>();
  for (const r of state.activeReactions ?? []) {
    reactionByMsgId.set(r.targetMessageId, r);
  }

  const bubbleMaxW = 690;
  const fontSize = 35;
  const lineHeight = 46;
  const padX = 28;
  const padY = 18;
  const gap = 20;

  ctx.font = `400 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;

  interface BubbleLayout {
    id?: string;
    sender: SenderSide;
    kind: 'text' | 'gif';
    gifUrl?: string;
    gifElapsedMs?: number;
    appearProgress: number;
    lines: string[];
    boxW: number;
    boxH: number;
    reaction?: ReactionType;
    reactionProgress?: number;
    readLabel?: string;
    isTyping?: boolean;
    isTypingText?: boolean;
  }

  const layouts: BubbleLayout[] = [];

  for (const msg of state.visibleMessages) {
    const msgAny = msg as VisibleMessageState & {
      kind?: 'text' | 'gif';
      gifUrl?: string;
      appearMs?: number;
      appearProgress?: number;
    };
    const activeReact = reactionByMsgId.get(msg.id);
    const appearProgress = msgAny.appearProgress ?? 1;

    if (msgAny.kind === 'gif' && msgAny.gifUrl) {
      const cached = gifCache.get(msgAny.gifUrl);
      const ratio = cached?.aspectRatio && cached.aspectRatio > 0 ? cached.aspectRatio : 0.82;
      const gifW = 460;
      const gifH = Math.max(240, Math.min(540, Math.round(gifW * ratio)));
      const captionLines = msg.text ? wrapText(ctx, msg.text, gifW - 32) : [];
      const captionH = captionLines.length > 0 ? captionLines.length * 36 + 16 : 0;

      layouts.push({
        id: msg.id,
        sender: msg.sender,
        kind: 'gif',
        gifUrl: msgAny.gifUrl,
        gifElapsedMs: Math.max(0, state.elapsedMs - (msgAny.appearMs ?? 0)),
        appearProgress,
        lines: captionLines,
        boxW: gifW,
        boxH: gifH + captionH,
        reaction: activeReact?.reaction,
        reactionProgress: activeReact?.progress ?? 1,
        readLabel: msg.readLabel,
      });
      continue;
    }

    const finalLines = wrapText(ctx, msg.text, bubbleMaxW - padX * 2);
    const maxLineW = Math.max(...finalLines.map((l) => ctx.measureText(l).width), 60);
    const boxW = Math.min(bubbleMaxW, maxLineW + padX * 2);
    const boxH = finalLines.length * lineHeight + padY * 2;
    const lines = wrapText(ctx, msg.visibleText, bubbleMaxW - padX * 2);

    layouts.push({
      id: msg.id,
      sender: msg.sender,
      kind: 'text',
      appearProgress,
      lines,
      boxW,
      boxH,
      reaction: activeReact?.reaction,
      reactionProgress: activeReact?.progress ?? 1,
      readLabel: msg.readLabel,
      isTypingText: msg.isTypingText,
    });
  }

  if (state.activeTyping) {
    layouts.push({
      sender: state.activeTyping.sender,
      kind: 'text',
      appearProgress: 1,
      lines: ['•••'],
      boxW: 140,
      boxH: 76,
      isTyping: true,
    });
  }

  const topBarH = 295;
  const bottomBarH = 140;
  const viewportTop = topBarH;
  const viewportBottom = H - bottomBarH;
  const viewportH = viewportBottom - viewportTop;

  const dateBlockH = 70;
  const totalContentH =
    dateBlockH +
    layouts.reduce((acc, item) => acc + item.boxH + gap + (item.readLabel ? 30 : 0), 0);

  const targetScrollY = Math.max(0, totalContentH - viewportH + 36);
  const scrollOffset = computeSmoothScrollY(ctx.canvas, targetScrollY, state.elapsedMs);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, viewportTop, W, viewportH);
  ctx.clip();

  let cursorY = viewportTop + 16 - scrollOffset;

  ctx.fillStyle = theme.mutedText;
  ctx.font = `500 24px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(config.dateHeader, W / 2, cursorY + 26);
  ctx.textAlign = 'left';
  cursorY += dateBlockH;

  for (const item of layouts) {
    const extraTop = item.reaction ? 18 : 0;
    cursorY += extraTop;

    const x = item.sender === 'right' ? W - 44 - item.boxW : 44;
    const bg = item.sender === 'right' ? theme.bubbleRightBg : theme.bubbleLeftBg;
    const fg = item.sender === 'right' ? theme.textRight : theme.textLeft;

    const pop = item.appearProgress ?? 1;
    const liftY = item.isTyping ? 0 : (1 - Math.min(1.08, pop)) * 22;
    const alpha = item.isTyping ? 1 : Math.min(1, Math.max(0, pop * 1.25));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(0, liftY);

    if (item.isTyping && state.activeTyping) {
      drawBubbleWithTail(ctx, x, cursorY, item.boxW, item.boxH, item.sender, bg, theme.tailStyle);
      const phase = state.activeTyping.elapsedMs / 180;
      ctx.fillStyle = item.sender === 'right' ? theme.textRight : theme.mutedText;
      for (let i = 0; i < 3; i++) {
        const bounce = Math.sin(phase - i * 0.9) * 6;
        ctx.beginPath();
        ctx.arc(x + 40 + i * 30, cursorY + item.boxH / 2 + bounce, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (item.kind === 'gif' && item.gifUrl) {
      const hasCaption = item.lines.length > 0;
      const captionH = hasCaption ? item.lines.length * 36 + 16 : 0;
      const imgH = item.boxH - captionH;

      drawBubbleWithTail(ctx, x, cursorY, item.boxW, item.boxH, item.sender, bg, theme.tailStyle);

      ctx.save();
      drawRoundedRect(ctx, x + 8, cursorY + 8, item.boxW - 16, imgH - 16, 26);
      ctx.clip();
      drawGifFrame(
        ctx,
        item.gifUrl,
        x + 8,
        cursorY + 8,
        item.boxW - 16,
        imgH - 16,
        item.gifElapsedMs ?? state.elapsedMs
      );
      ctx.restore();

      if (hasCaption) {
        ctx.fillStyle = fg;
        ctx.font = `400 28px -apple-system, BlinkMacSystemFont, sans-serif`;
        item.lines.forEach((line, idx) => {
          ctx.fillText(line, x + 20, cursorY + imgH + (idx + 0.7) * 34);
        });
      }

      if (item.reaction) {
        const badgeX = item.sender === 'right' ? x + 8 : x + item.boxW - 8;
        drawReactionBadge(
          ctx,
          badgeX,
          cursorY - 6,
          item.reaction,
          theme,
          item.reactionProgress ?? 1
        );
      }

      if (item.readLabel) {
        ctx.fillStyle = theme.mutedText;
        ctx.font = `500 22px -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.textAlign = 'right';
        ctx.fillText(item.readLabel, W - 46, cursorY + item.boxH + 28);
        ctx.textAlign = 'left';
        cursorY += 30;
      }
    } else {
      drawBubbleWithTail(ctx, x, cursorY, item.boxW, item.boxH, item.sender, bg, theme.tailStyle);

      ctx.fillStyle = fg;
      ctx.font = `400 ${fontSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
      item.lines.forEach((line, idx) => {
        const textY = cursorY + padY + (idx + 0.78) * lineHeight;
        ctx.fillText(line, x + padX, textY);

        if (item.isTypingText && idx === item.lines.length - 1) {
          const caretX = x + padX + ctx.measureText(line).width + 4;
          ctx.fillRect(caretX, cursorY + padY + idx * lineHeight + 6, 3, lineHeight - 10);
        }
      });

      if (item.reaction) {
        const badgeX = item.sender === 'right' ? x + 8 : x + item.boxW - 8;
        drawReactionBadge(
          ctx,
          badgeX,
          cursorY - 6,
          item.reaction,
          theme,
          item.reactionProgress ?? 1
        );
      }

      if (item.readLabel) {
        ctx.fillStyle = theme.mutedText;
        ctx.font = `500 22px -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.textAlign = 'right';
        ctx.fillText(item.readLabel, W - 46, cursorY + item.boxH + 28);
        ctx.textAlign = 'left';
        cursorY += 30;
      }
    }

    ctx.restore();

    cursorY += item.boxH + gap;
  }

  ctx.restore();

  // Top bar
  ctx.fillStyle = theme.topBarBg;
  ctx.fillRect(0, 0, W, topBarH);
  ctx.fillStyle = theme.topBarBorder;
  ctx.fillRect(0, topBarH - 2, W, 2);

  ctx.fillStyle = '#111827';
  ctx.font = `600 30px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(config.clockTime, 56, 56);

  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, W - 108, 34, 48, 24, 6);
  ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.fillRect(W - 103, 39, 38, 14);
  ctx.fillRect(W - 57, 41, 4, 10);

  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 132);
  ctx.lineTo(46, 150);
  ctx.lineTo(64, 168);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(W - 68, 150, 30, 0, Math.PI * 2);
  ctx.fillStyle = theme.pillBg;
  ctx.fill();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, W - 83, 140, 22, 18, 4);
  ctx.stroke();

  const avatarX = W / 2;
  const avatarY = 128;
  const avatarR = 48;
  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (state.avatarImg) {
    const img = state.avatarImg;
    const sw = img.naturalWidth || img.width || avatarR * 2;
    const sh = img.naturalHeight || img.height || avatarR * 2;
    const destSize = avatarR * 2;
    const scale = Math.max(destSize / sw, destSize / sh);
    const drawW = sw * scale;
    const drawH = sh * scale;
    const drawX = avatarX - drawW / 2;
    const drawY = avatarY - drawH / 2;
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  } else {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(avatarX - avatarR, avatarY - avatarR, avatarR * 2, avatarR * 2);
    ctx.fillStyle = '#334155';
    ctx.font = `700 38px -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((config.contactName[0] || 'R').toUpperCase(), avatarX, avatarY + 2);
  }
  ctx.restore();

  ctx.font = `600 26px -apple-system, BlinkMacSystemFont, sans-serif`;
  const nameLabel = theme.tailStyle === 'pill' ? config.contactName : `${config.contactName} ›`;
  const headerPillW = ctx.measureText(nameLabel).width + 36;
  drawRoundedRect(ctx, W / 2 - headerPillW / 2, 190, headerPillW, 40, 20);
  ctx.fillStyle = theme.pillBg;
  ctx.fill();

  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.fillText(nameLabel, W / 2, 218);

  if (theme.showHeaderSubtitle) {
    ctx.fillStyle = theme.mutedText;
    ctx.font = `500 20px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText('Active now', W / 2, 260);
  } else if (theme.showHeaderLock) {
    ctx.fillStyle = '#9ca3af';
    ctx.font = `500 20px sans-serif`;
    ctx.fillText('🔒', W / 2, 260);
  }
  ctx.textAlign = 'left';

  // Bottom composer bar
  ctx.fillStyle = theme.composerBg;
  ctx.fillRect(0, H - bottomBarH, W, bottomBarH);

  ctx.beginPath();
  ctx.arc(72, H - 72, 30, 0, Math.PI * 2);
  ctx.fillStyle = theme.pillBg;
  ctx.fill();
  ctx.fillStyle = theme.accent;
  ctx.font = `400 38px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('+', 72, H - 59);
  ctx.textAlign = 'left';

  const draft = state.composerDraft;
  const hasDraft = Boolean(draft && draft.visibleText.length > 0);
  const showSendBtn = Boolean(hasDraft && draft?.sender === 'right');

  const pillX = 124;
  const pillY = H - 106;
  const inputPillW = showSendBtn ? W - 244 : W - 168;
  const pillH = 68;

  drawRoundedRect(ctx, pillX, pillY, inputPillW, pillH, 34);
  ctx.strokeStyle = theme.composerBorder;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.rect(pillX + 24, pillY + 4, inputPillW - 44, pillH - 8);
  ctx.clip();

  ctx.font = `400 28px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textBaseline = 'alphabetic';

  if (hasDraft && draft) {
    ctx.fillStyle = '#111827';
    const textX = pillX + 30;
    const textY = H - 62;

    const textW = ctx.measureText(draft.visibleText).width;
    const maxVisibleW = inputPillW - 64;
    const scrollX = textW > maxVisibleW ? textW - maxVisibleW : 0;

    ctx.fillText(draft.visibleText, textX - scrollX, textY);

    const showCaret = draft.isTyping ? Math.floor(state.elapsedMs / 450) % 2 === 0 : false;
    if (showCaret) {
      const caretX = textX - scrollX + textW + 4;
      ctx.fillStyle = theme.accent;
      ctx.fillRect(caretX, pillY + 18, 3, 32);
    }
  } else {
    ctx.fillStyle = theme.mutedText;
    ctx.fillText(theme.composerPlaceholder, pillX + 30, H - 62);
  }
  ctx.restore();

  if (showSendBtn) {
    const sendX = W - 78;
    const sendY = H - 72;

    ctx.beginPath();
    ctx.arc(sendX, sendY, 30, 0, Math.PI * 2);
    ctx.fillStyle = theme.accent;
    ctx.fill();

    ctx.strokeStyle = theme.textRight;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(sendX, sendY + 11);
    ctx.lineTo(sendX, sendY - 11);
    ctx.moveTo(sendX - 9, sendY - 2);
    ctx.lineTo(sendX, sendY - 11);
    ctx.lineTo(sendX + 9, sendY - 2);
    ctx.stroke();
  }
}