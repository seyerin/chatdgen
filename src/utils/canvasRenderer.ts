import type { ChatConfig, ReactionType, SenderSide } from '../types/chat';
import type { ComposerDraftState, VisibleMessageState } from './timeline';

export interface ActiveReactionRender {
  targetMessageId: string;
  reaction: ReactionType;
  progress: number; // hasil easeOutBack (sekitar 0 -> ~1.05 -> 1)
}

export interface RenderState {
  visibleMessages: VisibleMessageState[];
  activeTyping: { sender: SenderSide; elapsedMs: number } | null;
  activeReactions?: ActiveReactionRender[];
  composerDraft?: ComposerDraftState | null;
  elapsedMs: number;
  avatarImg: HTMLImageElement | null;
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
  fill: string
) {
  const r = 34;
  ctx.fillStyle = fill;
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.fill();

  // Tail khas iMessage di sudut bawah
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
  ctx.fillStyle = '#38bdf8';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const symbol = reaction === 'heart' ? '♥' : reaction === 'like' ? '👍' : 'HA';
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

export function renderChatFrame(
  ctx: CanvasRenderingContext2D,
  config: ChatConfig,
  state: RenderState
) {
  const W = ctx.canvas.width; // 1080
  const H = ctx.canvas.height; // 1920

  // 1. Background putih bersih ala iOS
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Map reaction aktif berdasarkan targetMessageId
  const reactionByMsgId = new Map<string, ActiveReactionRender>();
  for (const r of state.activeReactions ?? []) {
    reactionByMsgId.set(r.targetMessageId, r);
  }

  // 2. Hitung layout bubble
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
    // Hitung ukuran bubble dari teks final supaya tidak melompat saat ngetik
    const finalLines = wrapText(ctx, msg.text, bubbleMaxW - padX * 2);
    const maxLineW = Math.max(...finalLines.map((l) => ctx.measureText(l).width), 60);
    const boxW = Math.min(bubbleMaxW, maxLineW + padX * 2);
    const boxH = finalLines.length * lineHeight + padY * 2;

    // Isi yang dirender mengikuti progres ketik real-time
    const lines = wrapText(ctx, msg.visibleText, bubbleMaxW - padX * 2);
    const activeReact = reactionByMsgId.get(msg.id);

    layouts.push({
      id: msg.id,
      sender: msg.sender,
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

  const scrollOffset = Math.max(0, totalContentH - viewportH + 30);

  // 3. Area pesan
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, viewportTop, W, viewportH);
  ctx.clip();

  let cursorY = viewportTop + 16 - scrollOffset;

  // Label tanggal di atas percakapan ("Today 9:41 AM")
  ctx.fillStyle = '#8e8e93';
  ctx.font = `500 24px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(config.dateHeader, W / 2, cursorY + 26);
  ctx.textAlign = 'left';
  cursorY += dateBlockH;

  for (const item of layouts) {
    const extraTop = item.reaction ? 18 : 0;
    cursorY += extraTop;

    const x = item.sender === 'right' ? W - 44 - item.boxW : 44;
    const bg = item.sender === 'right' ? '#007aff' : '#e9e9eb';

    if (item.isTyping && state.activeTyping) {
      drawBubbleWithTail(ctx, x, cursorY, item.boxW, item.boxH, item.sender, bg);
      const phase = state.activeTyping.elapsedMs / 180;
      ctx.fillStyle = item.sender === 'right' ? '#ffffff' : '#8e8e93';
      for (let i = 0; i < 3; i++) {
        const bounce = Math.sin(phase - i * 0.9) * 6;
        ctx.beginPath();
        ctx.arc(x + 40 + i * 30, cursorY + item.boxH / 2 + bounce, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      drawBubbleWithTail(ctx, x, cursorY, item.boxW, item.boxH, item.sender, bg);

      ctx.fillStyle = item.sender === 'right' ? '#ffffff' : '#111827';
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
          item.reactionProgress ?? 1
        );
      }

      if (item.readLabel) {
        ctx.fillStyle = '#8e8e93';
        ctx.font = `500 22px -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.textAlign = 'right';
        ctx.fillText(item.readLabel, W - 46, cursorY + item.boxH + 28);
        ctx.textAlign = 'left';
        cursorY += 30;
      }
    }

    cursorY += item.boxH + gap;
  }

  ctx.restore();

  // 4. Header iMessage (Blur-like translucent white + divider)
  ctx.fillStyle = 'rgba(249, 249, 249, 0.96)';
  ctx.fillRect(0, 0, W, topBarH);
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, topBarH - 2, W, 2);

  // Status bar (Jam kiri, sinyal & baterai kanan)
  ctx.fillStyle = '#111827';
  ctx.font = `600 30px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillText(config.clockTime, 56, 56);

  // Ikon baterai sederhana di kanan atas
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, W - 108, 34, 48, 24, 6);
  ctx.stroke();
  ctx.fillStyle = '#111827';
  ctx.fillRect(W - 103, 39, 38, 14);
  ctx.fillRect(W - 57, 41, 4, 10);

  // Tombol Back (<) kiri & FaceTime icon lingkaran kanan
  ctx.strokeStyle = '#007aff';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 132);
  ctx.lineTo(46, 150);
  ctx.lineTo(64, 168);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(W - 68, 150, 30, 0, Math.PI * 2);
  ctx.fillStyle = '#f1f5f9';
  ctx.fill();
  ctx.strokeStyle = '#007aff';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, W - 83, 140, 22, 18, 4);
  ctx.stroke();

  // Avatar bulat di tengah
  const avatarX = W / 2;
  const avatarY = 128;
  const avatarR = 48;
  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (state.avatarImg) {
    ctx.drawImage(state.avatarImg, avatarX - avatarR, avatarY - avatarR, avatarR * 2, avatarR * 2);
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

  // Pill nama kontak ("Riley >")
  ctx.font = `600 26px -apple-system, BlinkMacSystemFont, sans-serif`;
  const nameLabel = `${config.contactName} ›`;
  const headerPillW = ctx.measureText(nameLabel).width + 36;
  drawRoundedRect(ctx, W / 2 - headerPillW / 2, 190, headerPillW, 40, 20);
  ctx.fillStyle = '#f1f5f9';
  ctx.fill();

  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.fillText(nameLabel, W / 2, 218);

  // Ikon gembok kecil di bawah nama
  ctx.fillStyle = '#9ca3af';
  ctx.font = `500 20px sans-serif`;
  ctx.fillText('🔒', W / 2, 260);
  ctx.textAlign = 'left';

  // 5. Footer iMessage ("+ [ iMessage   ↑ ]")
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, H - bottomBarH, W, bottomBarH);

  // Tombol "+" bulat kiri
  ctx.beginPath();
  ctx.arc(72, H - 72, 30, 0, Math.PI * 2);
  ctx.fillStyle = '#f1f5f9';
  ctx.fill();
  ctx.fillStyle = '#64748b';
  ctx.font = `400 38px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('+', 72, H - 59);
  ctx.textAlign = 'left';

  // Input pill kanan + tombol kirim saat ada draft aktif
  const draft = state.composerDraft;
  const hasDraft = Boolean(draft && draft.visibleText.length > 0);
  const showSendBtn = Boolean(hasDraft && draft?.sender === 'right');

  const pillX = 124;
  const pillY = H - 106;
  const inputPillW = showSendBtn ? W - 244 : W - 168;
  const pillH = 68;

  drawRoundedRect(ctx, pillX, pillY, inputPillW, pillH, 34);
  ctx.strokeStyle = '#e2e8f0';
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
      ctx.fillStyle = '#007aff';
      ctx.fillRect(caretX, pillY + 18, 3, 32);
    }
  } else {
    ctx.fillStyle = '#9ca3af';
    ctx.fillText('iMessage', pillX + 30, H - 62);
  }
  ctx.restore();

  if (showSendBtn) {
    const sendX = W - 78;
    const sendY = H - 72;

    ctx.beginPath();
    ctx.arc(sendX, sendY, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#007aff';
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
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