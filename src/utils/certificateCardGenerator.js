import QRCode from 'qrcode';

function loadImg(src) {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
    if (img.complete && img.naturalWidth > 0) resolve(img);
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fitText(ctx, text, maxWidth, startSize, fontFamily, weight = 'bold') {
  let size = startSize;
  const clean = String(text || '');
  while (size > 16) {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    if (ctx.measureText(clean).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

export function buildCertificateCode(eventCode, participantCode) {
  const ev = String(eventCode || 'FEST').toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 14) || 'FEST';
  const pt = String(participantCode || 'DELEGATE').toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 14) || 'DELEGATE';
  return `SRI27-${ev}-${pt}`;
}

/**
 * Generates a high-resolution (1600x1130) SRISHTI 2.7 event certificate PNG Data URL.
 */
export async function generateEventCertificatePng({
  participantName = 'Participant',
  participantCode = 'SRI27-PASS',
  college = 'St Thomas College, Thrissur',
  department = '',
  eventName = 'SRISHTI 2.7 Event',
  eventCode = 'FEST',
  eventCategory = 'TECHNO-CULTURAL',
  venue = 'St Thomas College, Thrissur',
  eventDate = '10-11 Dec 2026',
  isAttended = false
}) {
  const W = 1600;
  const H = 1130;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const certCode = buildCertificateCode(eventCode, participantCode);
  const qrPayload = JSON.stringify({
    cert: certCode,
    code: participantCode,
    name: participantName,
    event: eventName
  });

  const [logoImg, qrDataUrl] = await Promise.all([
    loadImg('/assets/logo.png'),
    QRCode.toDataURL(qrPayload, {
      width: 240,
      margin: 1,
      color: { dark: '#05070d', light: '#ffffff' }
    }).catch(() => null)
  ]);
  const qrImg = qrDataUrl ? await loadImg(qrDataUrl) : null;

  // 1. Deep Obsidian Base & Radial Glow
  ctx.fillStyle = '#05070d';
  ctx.fillRect(0, 0, W, H);

  const glowTop = ctx.createRadialGradient(W * 0.5, H * 0.16, 40, W * 0.5, H * 0.16, 680);
  glowTop.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
  glowTop.addColorStop(1, 'rgba(5, 7, 13, 0)');
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, W, H);

  const glowBottom = ctx.createRadialGradient(W * 0.85, H * 0.88, 20, W * 0.85, H * 0.88, 520);
  glowBottom.addColorStop(0, 'rgba(14, 165, 233, 0.12)');
  glowBottom.addColorStop(1, 'rgba(5, 7, 13, 0)');
  ctx.fillStyle = glowBottom;
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 50) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 50) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // 2. Outer & Inner Frame
  roundRect(ctx, 42, 42, W - 84, H - 84, 24);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  roundRect(ctx, 60, 60, W - 120, H - 120, 18);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Corner Accent Brackets
  const bLen = 42;
  const corners = [
    [60, 60, 1, 1],
    [W - 60, 60, -1, 1],
    [60, H - 60, 1, -1],
    [W - 60, H - 60, -1, -1]
  ];
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  corners.forEach(([cx, cy, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(cx + dx * bLen, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * bLen);
    ctx.stroke();
  });

  // 3. Top Header (Logo + College + Fest Edition)
  ctx.textAlign = 'center';
  if (logoImg) {
    ctx.drawImage(logoImg, W / 2 - 36, 94, 72, 72);
  }

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('SRISHTI 2.7  •  NATIONAL LEVEL TECHNO-CULTURAL FEST', W / 2, 198);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 17px Inter, system-ui, sans-serif';
  ctx.fillText('ST. THOMAS COLLEGE (AUTONOMOUS), THRISSUR  •  DEPARTMENT OF COMPUTER SCIENCE', W / 2, 228);

  // Horizontal divider
  const divGrad = ctx.createLinearGradient(280, 260, W - 280, 260);
  divGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
  divGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.6)');
  divGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(280, 260);
  ctx.lineTo(W - 280, 260);
  ctx.stroke();

  // 4. Certificate Heading
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 58px "Akira Expanded", Inter, system-ui, sans-serif';
  ctx.fillText('CERTIFICATE', W / 2, 344);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('OF PARTICIPATION', W / 2, 384);

  // 5. Presentation Line & Recipient Name
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 22px Inter, system-ui, sans-serif';
  ctx.fillText('THIS IS PROUDLY PRESENTED TO', W / 2, 456);

  const cleanName = String(participantName || 'Participant').toUpperCase();
  const nameSize = fitText(ctx, cleanName, W - 260, 62, 'Inter, system-ui, sans-serif', '800');
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${nameSize}px Inter, system-ui, sans-serif`;
  ctx.fillText(cleanName, W / 2, 534);

  // Name underline
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(360, 558);
  ctx.lineTo(W - 360, 558);
  ctx.stroke();

  // College & Department
  const subParts = [college, department].filter(Boolean).join('  •  ');
  const subSize = fitText(ctx, subParts, W - 280, 24, 'Inter, system-ui, sans-serif', '600');
  ctx.fillStyle = '#38bdf8';
  ctx.font = `600 ${subSize}px Inter, system-ui, sans-serif`;
  ctx.fillText(subParts, W / 2, 598);

  // 6. Event Details Citation
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '400 23px Inter, system-ui, sans-serif';
  ctx.fillText(
    isAttended
      ? 'for active participation and verified attendance in the event'
      : 'for official registration and participation in the event',
    W / 2,
    662
  );

  // Event Pill Box
  const eventBoxW = Math.min(920, Math.max(520, ctx.measureText(eventName).width + 220));
  const eventBoxX = (W - eventBoxW) / 2;
  roundRect(ctx, eventBoxX, 688, eventBoxW, 92, 16);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.09)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const evSize = fitText(ctx, String(eventName).toUpperCase(), eventBoxW - 60, 34, 'Inter, system-ui, sans-serif', '800');
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${evSize}px Inter, system-ui, sans-serif`;
  ctx.fillText(String(eventName).toUpperCase(), W / 2, 734);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 16px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`${eventCategory}  •  ${venue}  •  ${eventDate}`, W / 2, 764);

  // 7. Footer: Signatures + Certificate ID + QR
  ctx.textAlign = 'left';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1.2;

  // Left signature
  ctx.beginPath();
  ctx.moveTo(140, 955);
  ctx.lineTo(420, 955);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 17px Inter, system-ui, sans-serif';
  ctx.fillText('Faculty Coordinator', 140, 984);
  ctx.fillStyle = '#71717a';
  ctx.font = '500 14px Inter, system-ui, sans-serif';
  ctx.fillText('Department of Computer Science', 140, 1006);

  // Center signature
  ctx.textAlign = 'center';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 140, 955);
  ctx.lineTo(W / 2 + 140, 955);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 17px Inter, system-ui, sans-serif';
  ctx.fillText('Convener • SRISHTI 2.7', W / 2, 984);
  ctx.fillStyle = '#71717a';
  ctx.font = '500 14px Inter, system-ui, sans-serif';
  ctx.fillText('St Thomas College, Thrissur', W / 2, 1006);

  // Right QR & Certificate ID
  if (qrImg) {
    roundRect(ctx, W - 260, 860, 140, 140, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.drawImage(qrImg, W - 252, 868, 124, 124);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 14px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`CERT ID: ${certCode}`, W - 120, 1026);
  ctx.fillStyle = '#71717a';
  ctx.font = '500 13px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`DELEGATE: ${participantCode}`, W - 120, 1048);

  return canvas.toDataURL('image/png', 1.0);
}
