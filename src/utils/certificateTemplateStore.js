import { supabase } from '../supabaseClient';

const CERT_TEMPLATE_EVENT_CODE = 'CERT_TEMPLATE_CONFIG';
const LOCAL_STORAGE_KEY = 'srishti_global_cert_template';

// Default lock: January 8, 2027 at 5:00 PM IST (+05:30)
export const DEFAULT_CERT_UNLOCK_AT = '2027-01-08T17:00:00+05:30';

export function makeWinnerLookupKey(participantCode, eventCode) {
  const p = String(participantCode || '').trim().toUpperCase();
  const e = String(eventCode || '').trim().toUpperCase();
  return `${p}::${e}`;
}

export function getEffectiveUnlockAt(templateConfig) {
  const raw = templateConfig?.unlockAt || DEFAULT_CERT_UNLOCK_AT;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(DEFAULT_CERT_UNLOCK_AT);
  }
  return parsed;
}

export function isCertificatePortalLocked(templateConfig, nowMs = Date.now()) {
  const unlockDate = getEffectiveUnlockAt(templateConfig);
  return nowMs < unlockDate.getTime();
}

export function getLocalGlobalCertificateTemplate() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_) {
    return null;
  }
}

/**
 * Downscales very large template images so they load quickly for every participant
 * on /profile while staying crisp for PNG export.
 */
export function optimizeTemplateImage(dataUrl, maxWidth = 1800) {
  return new Promise((resolve) => {
    if (!dataUrl || typeof window === 'undefined') return resolve(dataUrl);
    const img = new Image();
    img.onload = () => {
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const targetW = Math.round(img.width * scale);
      const targetH = Math.round(img.height * scale);

      if (scale === 1 && dataUrl.length < 550 * 1024) {
        return resolve(dataUrl);
      }

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(dataUrl);

      ctx.drawImage(img, 0, 0, targetW, targetH);
      const jpegUrl = canvas.toDataURL('image/jpeg', 0.88);
      const pngUrl = scale === 1 ? dataUrl : canvas.toDataURL('image/png');
      resolve(pngUrl.length < 650 * 1024 ? pngUrl : jpegUrl);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Fetches the global certificate configuration published by Admin from Supabase `events`
 * (using the existing hidden SYSTEM config pattern — no new DB tables required).
 */
export async function fetchGlobalCertificateTemplate() {
  try {
    const { data, error } = await supabase
      .from('events')
      .select('venue, updated_at')
      .eq('event_code', CERT_TEMPLATE_EVENT_CODE)
      .maybeSingle();

    if (!error && data?.venue) {
      const parsed = JSON.parse(data.venue);
      if (parsed && typeof parsed === 'object') {
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(parsed));
        } catch (_) {}
        return parsed;
      }
    }
  } catch (err) {
    console.debug('[Certificates] Cloud template fetch fallback:', err);
  }
  return getLocalGlobalCertificateTemplate();
}

/**
 * Saves & publishes the admin's participation + winner certificate designs,
 * winner assignments, and release lock timestamp globally for all participants.
 */
export async function saveGlobalCertificateTemplate({
  templateImage = null,
  templateName = 'SRISHTI 2.7 Official Certificate',
  canvasObjects = [],
  winnerTemplateImage = null,
  winnerTemplateName = '',
  winnerCanvasObjects = [],
  winners = {},
  unlockAt = DEFAULT_CERT_UNLOCK_AT,
  fileNamePattern = '{ParticipantCode}_{Name}_Cert',
  qrColumn = 'ParticipantCode',
  updatedBy = 'admin'
}) {
  const optimizedMain = templateImage ? await optimizeTemplateImage(templateImage) : null;
  const optimizedWinner = winnerTemplateImage ? await optimizeTemplateImage(winnerTemplateImage) : null;

  const payload = {
    templateName,
    templateImage: optimizedMain,
    canvasObjects,
    winnerTemplateName,
    winnerTemplateImage: optimizedWinner,
    winnerCanvasObjects,
    winners: winners && typeof winners === 'object' ? winners : {},
    unlockAt: unlockAt || DEFAULT_CERT_UNLOCK_AT,
    fileNamePattern,
    qrColumn,
    updatedBy,
    updatedAt: new Date().toISOString()
  };

  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
  } catch (_) {}

  try {
    const serialized = JSON.stringify(payload);
    const { data: existing, error: fetchErr } = await supabase
      .from('events')
      .select('id')
      .eq('event_code', CERT_TEMPLATE_EVENT_CODE)
      .maybeSingle();

    if (fetchErr) throw fetchErr;

    if (existing?.id) {
      const { error: updateErr } = await supabase
        .from('events')
        .update({
          name: '[SYSTEM] Certificate Template',
          category: 'SYSTEM',
          status: 'copper_hidden',
          venue: serialized,
          updated_at: new Date().toISOString()
        })
        .eq('id', existing.id);
      if (updateErr) throw updateErr;
    } else {
      const baseInsert = {
        event_code: CERT_TEMPLATE_EVENT_CODE,
        name: '[SYSTEM] Certificate Template',
        category: 'SYSTEM',
        status: 'copper_hidden',
        venue: serialized,
        date: '2026-12-10',
        start_time: '10:00:00',
        end_time: '12:00:00',
        registration_type: 'individual',
        registration_fee: 0,
        is_spot_registration_enabled: false
      };

      const { error: insertErr } = await supabase.from('events').insert([baseInsert]);
      if (insertErr) {
        const retry = await supabase
          .from('events')
          .insert([{ ...baseInsert, status: 'completed' }]);
        if (retry.error) throw retry.error;
      }
    }

    return { ok: true, template: payload };
  } catch (err) {
    console.error('Failed to publish global certificate template:', err);
    return { ok: false, error: err.message || 'Database save failed' };
  }
}
