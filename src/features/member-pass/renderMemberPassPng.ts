import { generateQrMatrix } from '../../lib/qr/qrGenerator';
import {
  buildMemberInviteUrl,
  formatMemberPassNumber,
} from '../../lib/referral/referralStorage';

export interface MemberPassRenderInput {
  name: string;
  institution: string;
  courseOrFocus?: string;
  memberNumber?: number;
  referralCode: string;
  referralsCount?: number;
  createdAt?: string;
}

export interface RenderedMemberPassAsset {
  blob: Blob;
  file: File;
  dataUrl: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }
  lines.push(current);

  if (lines.length > maxLines) {
    lines.length = maxLines;
  }
  const lastIdx = lines.length - 1;
  while (lines[lastIdx] && ctx.measureText(lines[lastIdx]).width > maxWidth && lines[lastIdx].length > 3) {
    lines[lastIdx] = `${lines[lastIdx].slice(0, -2)}…`;
  }
  return lines;
}

function formatSignupDatePt(iso?: string): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  return date.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Generates a crisp 1080×1350 PNG (4:5 portrait, ideal for WhatsApp & Instagram Stories)
 * completely client-side via HTML5 Canvas, zero server memory overhead.
 */
export async function renderMemberPassPng(
  input: MemberPassRenderInput,
): Promise<RenderedMemberPassAsset> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('O navegador não suporta renderização Canvas 2D.');
  }

  const memberCode = formatMemberPassNumber(input.memberNumber);
  const inviteUrl = buildMemberInviteUrl(input.referralCode);
  const formattedDate = formatSignupDatePt(input.createdAt);

  // 1. Deep Obsidian Navy backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#070D1B');
  bgGrad.addColorStop(0.5, '#0C1A32');
  bgGrad.addColorStop(1, '#061529');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Ambient noble gold & electric cyan halos
  const cyanHalo = ctx.createRadialGradient(width * 0.85, height * 0.16, 20, width * 0.85, height * 0.16, 520);
  cyanHalo.addColorStop(0, 'rgba(6, 182, 212, 0.28)');
  cyanHalo.addColorStop(1, 'rgba(6, 182, 212, 0)');
  ctx.fillStyle = cyanHalo;
  ctx.fillRect(0, 0, width, height);

  const goldHalo = ctx.createRadialGradient(width * 0.15, height * 0.84, 20, width * 0.15, height * 0.84, 520);
  goldHalo.addColorStop(0, 'rgba(245, 196, 81, 0.24)');
  goldHalo.addColorStop(1, 'rgba(245, 196, 81, 0)');
  ctx.fillStyle = goldHalo;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  ctx.lineWidth = 1;
  for (let gx = 60; gx < width; gx += 60) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 60; gy < height; gy += 60) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  // 2. Main Holographic Member Pass Card
  const cardX = 64;
  const cardY = 64;
  const cardW = width - 128;
  const cardH = height - 128;

  // Outer noble gold -> electric cyan border
  const borderGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  borderGrad.addColorStop(0, '#F5C451');
  borderGrad.addColorStop(0.45, '#38BDF8');
  borderGrad.addColorStop(0.75, '#06B6D4');
  borderGrad.addColorStop(1, '#F5C451');

  ctx.save();
  drawRoundedRect(ctx, cardX - 4, cardY - 4, cardW + 8, cardH + 8, 44);
  ctx.fillStyle = borderGrad;
  ctx.fill();
  ctx.restore();

  // Inner card surface
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  const cardBg = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  cardBg.addColorStop(0, '#0D1B31');
  cardBg.addColorStop(0.55, '#102744');
  cardBg.addColorStop(1, '#082E47');
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.clip();

  // Specular holographic diagonal sheen
  const sheen = ctx.createLinearGradient(cardX, cardY + 120, cardX + cardW, cardY + 620);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.48, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(0.52, 'rgba(56,189,248,0.08)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // 3. Card Header: Kudu Mascot Portrait + Brand + Metallic Gold EMV Chip
  const headerY = cardY + 56;
  const mascotSize = 104;
  const mascotX = cardX + 56;
  const mascotImg = await loadImage('/assets/aistudio/screen_f834d45d.png');

  ctx.save();
  drawRoundedRect(ctx, mascotX, headerY, mascotSize, mascotSize, 26);
  ctx.fillStyle = '#0F2544';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.7)';
  ctx.stroke();
  ctx.clip();
  if (mascotImg) {
    ctx.drawImage(mascotImg, mascotX, headerY, mascotSize, mascotSize);
  } else {
    ctx.fillStyle = '#F5C451';
    ctx.font = 'bold 48px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('K', mascotX + mascotSize / 2, headerY + mascotSize / 2);
  }
  ctx.restore();

  // Brand title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 36px "Inter", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('KUDULA', mascotX + mascotSize + 28, headerY + 46);

  ctx.fillStyle = '#67E8F9';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('LEARNING STUDIO · PASSE OFICIAL', mascotX + mascotSize + 28, headerY + 80);

  // Gold EMV chip on top-right
  const chipW = 86;
  const chipH = 62;
  const chipX = cardX + cardW - 56 - chipW;
  const chipY = headerY + 18;
  const chipGrad = ctx.createLinearGradient(chipX, chipY, chipX + chipW, chipY + chipH);
  chipGrad.addColorStop(0, '#FDE68A');
  chipGrad.addColorStop(0.5, '#D4AF37');
  chipGrad.addColorStop(1, '#92400E');
  drawRoundedRect(ctx, chipX, chipY, chipW, chipH, 12);
  ctx.fillStyle = chipGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(chipX + chipW * 0.35, chipY);
  ctx.lineTo(chipX + chipW * 0.35, chipY + chipH);
  ctx.moveTo(chipX + chipW * 0.65, chipY);
  ctx.lineTo(chipX + chipW * 0.65, chipY + chipH);
  ctx.moveTo(chipX, chipY + chipH * 0.5);
  ctx.lineTo(chipX + chipW, chipY + chipH * 0.5);
  ctx.stroke();

  // 4. Founder Badge Line
  const badgeY = headerY + mascotSize + 58;
  drawRoundedRect(ctx, cardX + 56, badgeY, 440, 48, 24);
  ctx.fillStyle = 'rgba(245, 196, 81, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 196, 81, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#F5C451';
  ctx.font = '800 21px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`★  MEMBRO FUNDADOR  •  ${memberCode}`, cardX + 82, badgeY + 31);

  // 5. Member Full Name & Academic Institution
  const nameStartY = badgeY + 110;
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('MEMBRO TITULAR', cardX + 56, nameStartY - 30);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 54px "Inter", system-ui, sans-serif';
  const nameLines = wrapText(ctx, input.name || 'Estudante Kudula', cardW - 112, 2);
  nameLines.forEach((line, idx) => {
    ctx.fillText(line, cardX + 56, nameStartY + 26 + idx * 62);
  });

  const instY = nameStartY + 26 + nameLines.length * 62 + 8;
  ctx.fillStyle = '#BAE6FD';
  ctx.font = '600 26px "Inter", system-ui, sans-serif';
  const instLabel = input.courseOrFocus
    ? `${input.institution} · ${input.courseOrFocus}`
    : input.institution;
  const instLines = wrapText(ctx, instLabel, cardW - 112, 2);
  instLines.forEach((line, idx) => {
    ctx.fillText(line, cardX + 56, instY + idx * 36);
  });

  // 6. Metadata Glass Strip (Member #, Referral Code, Issue Date)
  const metaY = Math.max(instY + instLines.length * 36 + 44, cardY + 540);
  const metaH = 148;
  drawRoundedRect(ctx, cardX + 56, metaY, cardW - 112, metaH, 24);
  ctx.fillStyle = 'rgba(7, 15, 29, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const colW = (cardW - 112) / 3;
  const metaCols = [
    { label: 'N.º DE MEMBRO', value: memberCode, color: '#F5C451' },
    { label: 'CÓDIGO DE CONVITE', value: input.referralCode, color: '#67E8F9' },
    { label: 'DESDE', value: formattedDate.toUpperCase(), color: '#F8FAFC' },
  ];
  metaCols.forEach((col, idx) => {
    const cx = cardX + 56 + idx * colW + 28;
    if (idx > 0) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.beginPath();
      ctx.moveTo(cardX + 56 + idx * colW, metaY + 24);
      ctx.lineTo(cardX + 56 + idx * colW, metaY + metaH - 24);
      ctx.stroke();
    }
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 15px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(col.label, cx, metaY + 52);

    ctx.fillStyle = col.color;
    ctx.font = '800 30px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(col.value, cx, metaY + 104);
  });

  // 7. Tutor Kudu Welcome Note + Scannable QR Code Panel
  const bottomPanelY = metaY + metaH + 38;
  const bottomPanelH = cardY + cardH - bottomPanelY - 56;
  drawRoundedRect(ctx, cardX + 56, bottomPanelY, cardW - 112, bottomPanelH, 28);
  ctx.fillStyle = 'rgba(10, 22, 42, 0.76)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Left: Tutor Kudu message + Invite URL
  const qrBoxSize = 248;
  const qrBoxX = cardX + cardW - 56 - qrBoxSize - 32;
  const qrBoxY = bottomPanelY + Math.max(28, (bottomPanelH - qrBoxSize) / 2);
  const noteMaxW = qrBoxX - (cardX + 92) - 32;

  ctx.fillStyle = '#67E8F9';
  ctx.font = '700 17px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('NOTA DO TUTOR KUDU', cardX + 92, bottomPanelY + 58);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '500 25px "Inter", system-ui, sans-serif';
  const kuduNote =
    '“Estuda com rigor a partir das tuas sebentas, citações verificadas e voz em tempo real. Partilha o teu passe e convida colegas para o Learning Studio.”';
  const noteLines = wrapText(ctx, kuduNote, noteMaxW, 5);
  noteLines.forEach((line, idx) => {
    ctx.fillText(line, cardX + 92, bottomPanelY + 102 + idx * 36);
  });

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 16px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('LINK DE CONVITE PESSOAL', cardX + 92, bottomPanelY + bottomPanelH - 72);

  ctx.fillStyle = '#F5C451';
  ctx.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
  const urlLines = wrapText(ctx, inviteUrl, noteMaxW, 1);
  if (urlLines[0]) {
    ctx.fillText(urlLines[0], cardX + 92, bottomPanelY + bottomPanelH - 38);
  }

  // Right: Crisp White Container + Real Scannable QR Code
  drawRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const qr = generateQrMatrix(inviteUrl);
  const quiet = 2;
  const qrPadding = 16;
  const usable = qrBoxSize - qrPadding * 2;
  const modulePx = usable / (qr.size + quiet * 2);

  ctx.fillStyle = '#0A1324';
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r][c]) {
        const px = qrBoxX + qrPadding + (c + quiet) * modulePx;
        const py = qrBoxY + qrPadding + (r + quiet) * modulePx;
        ctx.fillRect(px, py, Math.ceil(modulePx), Math.ceil(modulePx));
      }
    }
  }

  ctx.restore();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Não foi possível exportar a imagem do Passe Kudula.'));
      },
      'image/png',
      1.0,
    );
  });

  const file = new File([blob], 'passe-kudula.png', { type: 'image/png' });
  const dataUrl = canvas.toDataURL('image/png');
  return { blob, file, dataUrl };
}
