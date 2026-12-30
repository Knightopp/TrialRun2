import { fabric } from 'fabric';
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

function resolveTokenValue(fieldMap, fieldKey) {
  if (!fieldKey) return '';
  if (fieldMap[fieldKey] !== undefined) return String(fieldMap[fieldKey]);
  const lower = String(fieldKey).toLowerCase();
  const matchKey = Object.keys(fieldMap).find((k) => k.toLowerCase() === lower);
  return matchKey ? String(fieldMap[matchKey] ?? '') : '';
}

async function ensureFontsLoaded(canvasObjects = []) {
  if (typeof document === 'undefined' || !document.fonts) return;
  const families = new Set();
  canvasObjects.forEach((o) => {
    if (o?.fontFamily) families.add(o.fontFamily);
  });
  await Promise.all(
    Array.from(families).map((fam) =>
      document.fonts.load(`400 32px "${fam}"`).catch(() => {})
    )
  );
  await document.fonts.ready.catch(() => {});
}

export async function renderFromAdminTemplate(globalTemplate, fieldMap) {
  const bgImgEl = await loadImg(globalTemplate.templateImage);
  if (!bgImgEl || !bgImgEl.width || !bgImgEl.height) return null;

  const objects = Array.isArray(globalTemplate.canvasObjects) ? globalTemplate.canvasObjects : [];
  await ensureFontsLoaded(objects);

  const staticCanvas = new fabric.StaticCanvas(null, {
    width: bgImgEl.width,
    height: bgImgEl.height
  });

  const bgInstance = new fabric.Image(bgImgEl, {
    selectable: false,
    evented: false,
    originX: 'left',
    originY: 'top'
  });

  await new Promise((resolve) => {
    staticCanvas.setBackgroundImage(bgInstance, resolve);
  });

  if (objects.length > 0) {
    const enlivened = await new Promise((resolve) => {
      fabric.util.enlivenObjects(objects, resolve);
    });

    const qrTasks = [];
    enlivened.forEach((obj) => {
      if (obj.id === 'grid-line') return;
      if (obj.type === 'text' && obj.id) {
        const val = resolveTokenValue(fieldMap, obj.id);
        obj.set({ text: val });
        staticCanvas.add(obj);
      } else if (obj.isQrCode && obj.columnHeader) {
        const qrVal = resolveTokenValue(fieldMap, obj.columnHeader) || fieldMap.ParticipantCode || 'SRISHTI-2.7';
        staticCanvas.add(obj);
        qrTasks.push(
          QRCode.toDataURL(qrVal, {
            width: 320,
            margin: 1,
            color: { dark: '#000000', light: '#ffffff' }
          })
            .then((url) => loadImg(url))
            .then((qrImgEl) => {
              if (qrImgEl) obj.setElement(qrImgEl);
            })
            .catch(() => {})
        );
      } else {
        staticCanvas.add(obj);
      }
    });

    if (qrTasks.length > 0) {
      await Promise.all(qrTasks);
    }
  }

  staticCanvas.renderAll();
  const dataUrl = staticCanvas.toDataURL({ format: 'png', quality: 1.0 });
  staticCanvas.dispose();
  return dataUrl;
}

/**
 * Generates a high-resolution SRISHTI 2.7 event certificate PNG Data URL.
 * Uses the Admin's saved global template when published; otherwise falls back to the built-in card design.
 */
export async function generateEventCertificatePng({
  participantName = 'Participant',
  participantCode = 'SRI27-PASS',
  participantEmail = '',
  participantPhone = '',
  college = 'St Thomas College, Thrissur',
  department = '',
  year = '',
  eventName = 'SRISHTI 2.7 Event',
  eventCode = 'FEST',
  eventCategory = 'TECHNO-CULTURAL',
  venue = 'St Thomas College, Thrissur',
  eventDate = '10-11 Dec 2026',
  teamName = 'Individual',
  position = 'Participation',
  isWinner = false,
  isAttended = false,
  globalTemplate = null
}) {
  const certCode = buildCertificateCode(eventCode, participantCode);
  const selectedTemplate = isWinner && globalTemplate?.winnerTemplateImage
    ? {
        templateImage: globalTemplate.winnerTemplateImage,
        canvasObjects: globalTemplate.winnerCanvasObjects || []
      }
    : globalTemplate?.templateImage
      ? {
          templateImage: globalTemplate.templateImage,
          canvasObjects: globalTemplate.canvasObjects || []
        }
      : null;

  if (selectedTemplate?.templateImage) {
    try {
      const fieldMap = {
        Name: participantName,
        ParticipantCode: participantCode,
        Email: participantEmail,
        Phone: participantPhone,
        College: college,
        Department: department,
        Year: year,
        Event: eventName,
        EventCode: eventCode,
        Category: eventCategory,
        Venue: venue,
        Date: eventDate,
        TeamName: teamName,
        Position: position,
        CertificateID: certCode
      };
      const rendered = await renderFromAdminTemplate(selectedTemplate, fieldMap);
      if (rendered) return rendered;
    } catch (err) {
      console.warn('Admin template render fallback:', err);
    }
  }

  // Fallback built-in SRISHTI 2.7 certificate canvas (1600x1130)
  // Winners receive a distinct gold-accented Certificate of Merit; participants receive cyan Certificate of Participation.
  const accentHex = isWinner ? '#f59e0b' : '#38bdf8';
  const accentSoft = isWinner ? 'rgba(245, 158, 11, 0.14)' : 'rgba(56, 189, 248, 0.14)';
  const accentBorder = isWinner ? 'rgba(245, 158, 11, 0.45)' : 'rgba(56, 189, 248, 0.42)';
  const W = 1600;
  const H = 1130;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const qrPayload = JSON.stringify({
    name: participantName,
    event: eventName,
    award: position,
    college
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

  ctx.fillStyle = '#05070d';
  ctx.fillRect(0, 0, W, H);

  const glowTop = ctx.createRadialGradient(W * 0.5, H * 0.16, 40, W * 0.5, H * 0.16, 680);
  glowTop.addColorStop(0, accentSoft);
  glowTop.addColorStop(1, 'rgba(5, 7, 13, 0)');
  ctx.fillStyle = glowTop;
  ctx.fillRect(0, 0, W, H);

  const glowBottom = ctx.createRadialGradient(W * 0.85, H * 0.88, 20, W * 0.85, H * 0.88, 520);
  glowBottom.addColorStop(0, accentSoft);
  glowBottom.addColorStop(1, 'rgba(5, 7, 13, 0)');
  ctx.fillStyle = glowBottom;
  ctx.fillRect(0, 0, W, H);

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

  roundRect(ctx, 42, 42, W - 84, H - 84, 24);
  ctx.strokeStyle = accentBorder;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  roundRect(ctx, 60, 60, W - 120, H - 120, 18);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const bLen = 42;
  const corners = [
    [60, 60, 1, 1],
    [W - 60, 60, -1, 1],
    [60, H - 60, 1, -1],
    [W - 60, H - 60, -1, -1]
  ];
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  corners.forEach(([cx, cy, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(cx + dx * bLen, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * bLen);
    ctx.stroke();
  });

  ctx.textAlign = 'center';
  if (logoImg) {
    ctx.drawImage(logoImg, W / 2 - 36, 94, 72, 72);
  }

  ctx.fillStyle = accentHex;
  ctx.font = '700 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('SRISHTI 2.7  •  NATIONAL LEVEL TECHNO-CULTURAL FEST', W / 2, 198);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 17px Inter, system-ui, sans-serif';
  ctx.fillText('ST. THOMAS COLLEGE (AUTONOMOUS), THRISSUR  •  DEPARTMENT OF COMPUTER SCIENCE', W / 2, 228);

  const divGrad = ctx.createLinearGradient(280, 260, W - 280, 260);
  divGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
  divGrad.addColorStop(0.5, accentBorder);
  divGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(280, 260);
  ctx.lineTo(W - 280, 260);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 58px "Akira Expanded", Inter, system-ui, sans-serif';
  ctx.fillText('CERTIFICATE', W / 2, 344);

  ctx.fillStyle = isWinner ? '#fbbf24' : '#cbd5e1';
  ctx.font = '700 22px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(isWinner ? `OF MERIT  •  ${String(position || 'WINNER').toUpperCase()}` : 'OF PARTICIPATION', W / 2, 384);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 22px Inter, system-ui, sans-serif';
  ctx.fillText('THIS IS PROUDLY PRESENTED TO', W / 2, 456);

  const cleanName = String(participantName || 'Participant').toUpperCase();
  const nameSize = fitText(ctx, cleanName, W - 260, 62, 'Inter, system-ui, sans-serif', '800');
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${nameSize}px Inter, system-ui, sans-serif`;
  ctx.fillText(cleanName, W / 2, 534);

  ctx.strokeStyle = accentBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(360, 558);
  ctx.lineTo(W - 360, 558);
  ctx.stroke();

  const subParts = [college, department].filter(Boolean).join('  •  ');
  const subSize = fitText(ctx, subParts, W - 280, 24, 'Inter, system-ui, sans-serif', '600');
  ctx.fillStyle = accentHex;
  ctx.font = `600 ${subSize}px Inter, system-ui, sans-serif`;
  ctx.fillText(subParts, W / 2, 598);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '400 23px Inter, system-ui, sans-serif';
  ctx.fillText(
    isWinner
      ? `for securing ${String(position || 'Top Honors')} in the event`
      : isAttended
        ? 'for active participation and verified attendance in the event'
        : 'for official participation in the event',
    W / 2,
    662
  );

  const eventBoxW = Math.min(920, Math.max(520, ctx.measureText(eventName).width + 220));
  const eventBoxX = (W - eventBoxW) / 2;
  roundRect(ctx, eventBoxX, 688, eventBoxW, 92, 16);
  ctx.fillStyle = accentSoft;
  ctx.fill();
  ctx.strokeStyle = accentBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const evSize = fitText(ctx, String(eventName).toUpperCase(), eventBoxW - 60, 34, 'Inter, system-ui, sans-serif', '800');
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${evSize}px Inter, system-ui, sans-serif`;
  ctx.fillText(String(eventName).toUpperCase(), W / 2, 734);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 16px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`${eventCategory}  •  ${venue}  •  ${eventDate}`, W / 2, 764);

  ctx.textAlign = 'left';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1.2;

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

  if (qrImg) {
    roundRect(ctx, W - 260, 860, 140, 140, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.drawImage(qrImg, W - 252, 868, 124, 124);
  }

  return canvas.toDataURL('image/png', 1.0);
}
