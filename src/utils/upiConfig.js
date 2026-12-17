import { supabase } from '../supabaseClient';

export const UPI_CONFIG_EVENT_CODE = 'UPI_ACCOUNTS_CONFIG';

export const DEFAULT_UPI_ACCOUNTS = [
  {
    id: 'upi-primary',
    holderName: 'Abhiram C S',
    upiId: 'abhiramcs2007@okicici',
    limit: 20,
    usedCount: 0,
    active: true
  }
];

function sanitizeAccounts(list) {
  if (!Array.isArray(list)) return DEFAULT_UPI_ACCOUNTS;
  const cleaned = list
    .filter((acc) => acc && String(acc.upiId || '').includes('@'))
    .map((acc, idx) => ({
      id: String(acc.id || `upi-${idx + 1}`),
      holderName: String(acc.holderName || 'SRISHTI 2.7').trim(),
      upiId: String(acc.upiId || '').trim().toLowerCase(),
      limit: Math.max(1, Math.min(200, Number(acc.limit) || 20)),
      usedCount: Math.max(0, Number(acc.usedCount) || 0),
      active: acc.active !== false
    }));
  return cleaned.length > 0 ? cleaned : DEFAULT_UPI_ACCOUNTS;
}

export async function fetchUpiAccountsConfig() {
  try {
    const { data, error } = await supabase
      .from('events')
      .select('id, rules_text')
      .eq('event_code', UPI_CONFIG_EVENT_CODE)
      .maybeSingle();

    if (!error && data?.rules_text) {
      const parsed = JSON.parse(data.rules_text);
      return sanitizeAccounts(parsed);
    }
  } catch (_) {}
  return DEFAULT_UPI_ACCOUNTS;
}

export async function saveUpiAccountsConfig(accounts) {
  const clean = sanitizeAccounts(accounts);
  const jsonPayload = JSON.stringify(clean);

  const { data: existing } = await supabase
    .from('events')
    .select('id')
    .eq('event_code', UPI_CONFIG_EVENT_CODE)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabase
      .from('events')
      .update({
        name: 'UPI Receiving Accounts Config',
        category: 'SYSTEM',
        rules_text: jsonPayload,
        status: 'cancelled'
      })
      .eq('id', existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from('events')
      .insert([
        {
          event_code: UPI_CONFIG_EVENT_CODE,
          name: 'UPI Receiving Accounts Config',
          category: 'SYSTEM',
          date: '2027-01-08',
          start_time: '00:00:00',
          end_time: '23:59:00',
          venue: 'SYSTEM',
          status: 'cancelled',
          registration_type: 'individual',
          max_team_size: 1,
          registration_fee: 0,
          rules_text: jsonPayload
        }
      ]);
    if (error) throw error;
  }

  return clean;
}

export function selectActiveUpiAccount(accounts, liveUsageByUpi = {}) {
  const clean = sanitizeAccounts(accounts);
  const enabled = clean.filter((a) => a.active);
  const pool = enabled.length > 0 ? enabled : clean;

  const getCount = (acc) => Math.max(acc.usedCount || 0, liveUsageByUpi[acc.upiId] || 0);

  const underLimit = pool.find((acc) => getCount(acc) < acc.limit);
  if (underLimit) {
    return {
      account: underLimit,
      currentCount: getCount(underLimit),
      allAccountsFull: false
    };
  }

  // Fallback to the least-used enabled account so checkout never completely breaks
  const sorted = [...pool].sort((a, b) => getCount(a) - getCount(b));
  return {
    account: sorted[0],
    currentCount: getCount(sorted[0]),
    allAccountsFull: true
  };
}

export function generateUniqueUpiCode(eventId = '') {
  const shortTag = String(eventId || 'EVT')
    .replace(/^SRI\d*-/i, '')
    .replace(/[^A-Z0-9]/gi, '')
    .toUpperCase()
    .slice(0, 5) || 'EVT';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 4; i++) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SRI-${shortTag}-${rand}`;
}

export function buildUpiPaymentUri({ upiId, holderName, amount, uniqueCode, eventLabel }) {
  const fixedAmt = Math.max(1, Number(amount) || 0).toFixed(2);
  const cleanNote = `${uniqueCode} ${String(eventLabel || 'SRISHTI 2.7').replace(/[^a-zA-Z0-9 .-]/g, '')}`.trim().slice(0, 48);
  const params = new URLSearchParams({
    pa: String(upiId || '').trim(),
    pn: String(holderName || 'SRISHTI 2.7').trim(),
    am: fixedAmt,
    cu: 'INR',
    tr: uniqueCode,
    tn: cleanNote
  });
  return `upi://pay?${params.toString()}`;
}

export function parseUpiPaymentMeta(paymentReference = '') {
  const raw = String(paymentReference || '').trim();
  if (!raw) return { raw: '', utr: '', code: '', toUpi: '', proof: '', isUpiStruct: false };
  const utrMatch = raw.match(/UTR:([A-Za-z0-9]+)/i);
  const codeMatch = raw.match(/CODE:([A-Za-z0-9-]+)/i);
  const toMatch = raw.match(/TO:([^\s|]+)/i);
  const proofMatch = raw.match(/PROOF:([^\s|]+)/i);
  return {
    raw,
    utr: utrMatch ? utrMatch[1] : '',
    code: codeMatch ? codeMatch[1] : '',
    toUpi: toMatch ? toMatch[1].toLowerCase() : '',
    proof: proofMatch ? proofMatch[1] : '',
    isUpiStruct: Boolean(utrMatch || codeMatch || toMatch || proofMatch)
  };
}
