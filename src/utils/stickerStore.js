import { supabase } from '../supabaseClient';

const STORAGE_PREFIX = 'srishti_stickers_v1';
const DEVICE_SPIN_KEY = `${STORAGE_PREFIX}_device_spins`;
const REF_BY_CODE_KEY = `${STORAGE_PREFIX}_ref_converted`;
const INBOUND_REF_KEY = `${STORAGE_PREFIX}_inbound_ref`;
export const STICKER_UPDATE_EVENT = 'srishti:stickers-updated';

export const EVENT_STICKERS = [
  {
    id: 'evt-codex',
    title: 'CODERUSH',
    subtitle: 'Coding & Debugging',
    image: '/assets/stickers/evt-codex.png',
    matchTokens: ['SRI27-CODE', 'CODERUSH', 'CODING & DEBUGGING', 'CODING'],
    excludeTokens: ['RELAY', 'CODEX'],
    eventSlug: 'code'
  },
  {
    id: 'evt-quiz',
    title: 'INQUIZITIVE',
    subtitle: 'IT Quiz',
    image: '/assets/stickers/evt-quiz.png',
    matchTokens: ['SRI27-QUIZ', 'INQUIZITIVE', 'IT QUIZ', 'QUIZ'],
    excludeTokens: [],
    eventSlug: 'quiz'
  },
  {
    id: 'evt-relay',
    title: 'CODEX',
    subtitle: 'Relay Coding',
    image: '/assets/stickers/evt-relay.png',
    matchTokens: ['SRI27-RELAY', 'CODEX', 'RELAY CODING', 'RELAY'],
    excludeTokens: [],
    eventSlug: 'relay'
  },
  {
    id: 'evt-tracebot',
    title: 'TRACEBOT',
    subtitle: 'Line Robotics',
    image: '/assets/stickers/evt-tracebot.png',
    matchTokens: ['SRI17-TRACE', 'SRI27-TRACE', 'TRACEBOT', 'TRACE'],
    excludeTokens: [],
    eventSlug: 'trace'
  },
  {
    id: 'evt-hunt',
    title: 'HEIST & SEEK',
    subtitle: 'Treasure Hunt',
    image: '/assets/stickers/evt-hunt.png',
    matchTokens: ['SRI27-HUNT', 'HIEST', 'HEIST', 'TREASURE HUNT', 'TREASURE'],
    excludeTokens: [],
    eventSlug: 'hunt'
  }
];

export const SPIN_STICKERS = [
  {
    id: 'spin-shooting-star',
    title: 'Shooting Star',
    subtitle: 'Catch Button Spin Drop',
    image: '/assets/stickers/spin-shooting-star.png',
    kind: 'spin'
  },
  {
    id: 'spin-shadow-cat',
    title: 'Shadow Cat',
    subtitle: 'Catch Button Spin Drop',
    image: '/assets/stickers/spin-shadow-cat.png',
    kind: 'spin'
  },
  {
    id: 'spin-happy-cat',
    title: 'Laughing Cat',
    subtitle: 'Catch Button Spin Drop',
    image: '/assets/stickers/spin-happy-cat.png',
    kind: 'spin'
  },
  {
    id: 'spin-star-crest',
    title: 'Star Crest',
    subtitle: 'Catch Button Spin Drop',
    image: '/assets/stickers/spin-star-crest.png',
    kind: 'spin'
  }
];

export const MILESTONE_REFER_STICKER = {
  id: 'milestone-refer',
  title: 'Ally +1',
  subtitle: 'Refer a Friend Milestone',
  image: '/assets/stickers/milestone-refer.png',
  kind: 'milestone'
};

export const BONUS_STICKERS = [...SPIN_STICKERS, MILESTONE_REFER_STICKER];

const readJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
};

const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {}
};

const normalizeRegHaystack = (reg) => {
  const parts = [
    reg?.event_code,
    reg?.event_name,
    reg?.event_id,
    reg?.events?.event_code,
    reg?.events?.name
  ];
  return parts
    .filter(Boolean)
    .map((v) => String(v).toUpperCase().trim())
    .join(' | ');
};

/**
 * Determine which of the 5 Event Stickers are unlocked strictly via registrations.
 */
export function getUnlockedEventStickerIds(registrations = []) {
  if (!Array.isArray(registrations) || registrations.length === 0) return [];
  const unlocked = new Set();

  for (const reg of registrations) {
    const hay = normalizeRegHaystack(reg);
    if (!hay) continue;
    for (const sticker of EVENT_STICKERS) {
      const excluded = sticker.excludeTokens.some((tok) => hay.includes(tok));
      if (excluded) continue;
      if (sticker.matchTokens.some((tok) => hay.includes(tok))) {
        unlocked.add(sticker.id);
      }
    }
  }
  return Array.from(unlocked);
}

const getParticipantSpinKey = (participantCode, email) => {
  const id = (participantCode || email || '').toString().trim().toLowerCase();
  return id ? `${STORAGE_PREFIX}_spins_${id}` : '';
};

/**
 * Return unlocked spin + milestone sticker IDs for this participant (merged with device catch spins).
 */
export function getBonusStickerState(participantCode = '', email = '') {
  const deviceSpins = readJson(DEVICE_SPIN_KEY, []);
  const pKey = getParticipantSpinKey(participantCode, email);
  const participantSpins = pKey ? readJson(pKey, []) : [];

  const unlockedSet = new Set([
    ...(Array.isArray(deviceSpins) ? deviceSpins : []),
    ...(Array.isArray(participantSpins) ? participantSpins : [])
  ]);

  const cleanCode = (participantCode || '').toString().trim().toUpperCase();
  const refMap = readJson(REF_BY_CODE_KEY, {});
  if (cleanCode && Number(refMap[cleanCode] || 0) > 0) {
    unlockedSet.add(MILESTONE_REFER_STICKER.id);
  }

  return {
    unlockedIds: Array.from(unlockedSet),
    referralCount: cleanCode ? Number(refMap[cleanCode] || 0) : 0
  };
}

/**
 * Collect all spin & milestone sticker IDs unlocked on the current browser origin.
 */
export function getAllLocalSpinStickerIds() {
  const validBonusIds = new Set(BONUS_STICKERS.map((s) => s.id));
  const collected = new Set();

  const deviceList = readJson(DEVICE_SPIN_KEY, []);
  if (Array.isArray(deviceList)) {
    deviceList.forEach((id) => {
      if (validBonusIds.has(id)) collected.add(id);
    });
  }

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(`${STORAGE_PREFIX}_spins_`)) {
        const list = readJson(k, []);
        if (Array.isArray(list)) {
          list.forEach((id) => {
            if (validBonusIds.has(id)) collected.add(id);
          });
        }
      }
    }
  } catch (_) {}

  return Array.from(collected);
}

/**
 * Claim spin/milestone stickers passed across hosts via `?claim_stickers=...`
 * and cleanly strip the query parameter from the address bar.
 */
export function consumeClaimStickersFromUrl(participantCode = '', email = '') {
  try {
    const url = new URL(window.location.href);
    const raw = url.searchParams.get('claim_stickers');
    if (!raw) return [];

    const validBonusIds = new Set(BONUS_STICKERS.map((s) => s.id));
    const incoming = raw
      .split(',')
      .map((s) => s.trim())
      .filter((id) => validBonusIds.has(id));

    if (incoming.length > 0) {
      const deviceSpins = new Set(readJson(DEVICE_SPIN_KEY, []));
      incoming.forEach((id) => deviceSpins.add(id));
      writeJson(DEVICE_SPIN_KEY, Array.from(deviceSpins));

      const sessionEmail = (email || (() => {
        try { return (localStorage.getItem('srishti_session') || '').replace(/['"]+/g, '').trim().toLowerCase(); } catch (_) { return ''; }
      })());
      const pKey = getParticipantSpinKey(participantCode, sessionEmail);
      if (pKey) {
        const pSpins = new Set(readJson(pKey, []));
        incoming.forEach((id) => pSpins.add(id));
        writeJson(pKey, Array.from(pSpins));
      }

      window.dispatchEvent(new CustomEvent(STICKER_UPDATE_EVENT));
    }

    url.searchParams.delete('claim_stickers');
    const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(window.history.state, '', cleanUrl);
    return incoming;
  } catch (_) {
    return [];
  }
}

/**
 * Unlock a spin sticker locally (synchronously persisted across device & session keys),
 * notify open views, and best-effort log when authenticated.
 */
export function recordSpinStickerUnlock(stickerId, { participantCode = '', email = '' } = {}) {
  if (!SPIN_STICKERS.some((s) => s.id === stickerId)) return [];

  const deviceSpins = new Set(readJson(DEVICE_SPIN_KEY, []));
  deviceSpins.add(stickerId);
  writeJson(DEVICE_SPIN_KEY, Array.from(deviceSpins));

  const sessionEmail = (email || (() => {
    try { return (localStorage.getItem('srishti_session') || '').replace(/['"]+/g, '').trim().toLowerCase(); } catch (_) { return ''; }
  })());
  const pKey = getParticipantSpinKey(participantCode, sessionEmail);
  if (pKey) {
    const pSpins = new Set(readJson(pKey, []));
    pSpins.add(stickerId);
    writeJson(pKey, Array.from(pSpins));
  }

  try {
    window.dispatchEvent(new CustomEvent(STICKER_UPDATE_EVENT));
  } catch (_) {}

  return Array.from(deviceSpins);
}

/**
 * Pick next spin drop, prioritizing locked stickers so every successful catch gives new progress.
 */
export function pickSpinRewardSticker(participantCode = '', email = '') {
  const { unlockedIds } = getBonusStickerState(participantCode, email);
  const lockedPool = SPIN_STICKERS.filter((s) => !unlockedIds.includes(s.id));
  const pool = lockedPool.length > 0 ? lockedPool : SPIN_STICKERS;
  const winner = pool[Math.floor(Math.random() * pool.length)];
  return {
    sticker: winner,
    isDuplicate: !lockedPool.some((s) => s.id === winner.id)
  };
}

/**
 * Capture an inbound `?ref=<CODE>` referral code cleanly so a subsequent registration unlocks Ally +1.
 */
export function captureInboundReferralFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = (params.get('ref') || '').trim().toUpperCase();
    if (!ref || ref.length < 3 || ref.length > 32) return '';
    localStorage.setItem(INBOUND_REF_KEY, ref);
    return ref;
  } catch (_) {
    return '';
  }
}

export function getInboundReferralCode() {
  try {
    return (localStorage.getItem(INBOUND_REF_KEY) || '').trim().toUpperCase();
  } catch (_) {
    return '';
  }
}

/**
 * When a participant finishes registering via a referral link (`?ref=CODE`),
 * credit the referrer's milestone locally and best-effort log the conversion.
 */
export async function completeInboundReferralConversion({ newParticipantCode = '', newEmail = '' } = {}) {
  const refCode = getInboundReferralCode();
  const cleanNew = (newParticipantCode || '').trim().toUpperCase();
  if (!refCode || (cleanNew && refCode === cleanNew)) return false;

  const refMap = readJson(REF_BY_CODE_KEY, {});
  refMap[refCode] = Number(refMap[refCode] || 0) + 1;
  writeJson(REF_BY_CODE_KEY, refMap);

  // Also ensure referrer milestone shows on shared device if needed
  const pKey = getParticipantSpinKey(refCode, '');
  if (pKey) {
    const pSpins = new Set(readJson(pKey, []));
    pSpins.add(MILESTONE_REFER_STICKER.id);
    writeJson(pKey, Array.from(pSpins));
  }

  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) {
      fetch('/api/track', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          action: 'STICKER_REFERRAL_CONVERTED',
          status: 'SUCCESS',
          user_email: newEmail || 'referral',
          participant_code: refCode,
          metadata: { referred_participant: cleanNew || 'NEW', referrer_code: refCode }
        })
      }).catch(() => {});
    }
  } catch (_) {}

  try {
    localStorage.removeItem(INBOUND_REF_KEY);
  } catch (_) {}

  return true;
}

/**
 * Sync sticker unlocks & referral milestones from Supabase audit_logs if available.
 */
export async function syncStickerStateFromCloud(participantCode = '', email = '') {
  const cleanCode = (participantCode || '').trim().toUpperCase();
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanCode && !cleanEmail) return;

  try {
    const filters = [];
    if (cleanCode) filters.push(`participant_code.eq.${cleanCode}`);
    if (cleanEmail) filters.push(`user_email.eq.${cleanEmail}`);

    const { data } = await supabase
      .from('audit_logs')
      .select('action, metadata, participant_code')
      .in('action', ['STICKER_SPIN_UNLOCK', 'STICKER_REFERRAL_CONVERTED'])
      .or(filters.join(','))
      .limit(50);

    if (!Array.isArray(data) || data.length === 0) return;

    const pKey = getParticipantSpinKey(cleanCode, cleanEmail);
    const merged = new Set(pKey ? readJson(pKey, []) : []);

    data.forEach((row) => {
      if (row.action === 'STICKER_SPIN_UNLOCK' && row.metadata?.sticker_id) {
        merged.add(row.metadata.sticker_id);
      }
      if (row.action === 'STICKER_REFERRAL_CONVERTED') {
        merged.add(MILESTONE_REFER_STICKER.id);
        if (cleanCode) {
          const refMap = readJson(REF_BY_CODE_KEY, {});
          refMap[cleanCode] = Math.max(Number(refMap[cleanCode] || 0), 1);
          writeJson(REF_BY_CODE_KEY, refMap);
        }
      }
    });

    if (pKey && merged.size > 0) {
      writeJson(pKey, Array.from(merged));
    }
  } catch (_) {}
}
