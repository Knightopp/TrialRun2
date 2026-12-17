import { supabase } from '../supabaseClient';

export const SPONSORS_CONFIG_EVENT_CODE = 'SPONSORS_LIST_CONFIG';

export const DEFAULT_SPONSORS = [
  {
    id: 'sp-josco',
    name: 'Josco Jewellers',
    tier: 'OFFICIAL SPONSOR',
    logo: '/assets/josco-jewellers.png',
    website: 'https://www.joscojewellers.com'
  }
];

const LOCAL_STORAGE_KEY = 'srishti27_sponsors_list_v2';

const LEGACY_STOCK_NAMES = new Set([
  'google for developers',
  'kerala startup mission',
  'red bull',
  'github education',
  'intel oneapi',
  'iedc thrissur'
]);

function isLegacySeedList(list) {
  if (!Array.isArray(list) || list.length === 0) return false;
  return list.every((sp) => LEGACY_STOCK_NAMES.has(String(sp?.name || '').trim().toLowerCase()));
}

function sanitizeSponsors(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((sp) => sp && String(sp.name || '').trim())
    .map((sp, idx) => ({
      id: String(sp.id || `sp-${Date.now()}-${idx}`),
      name: String(sp.name || '').trim(),
      tier: String(sp.tier || 'OFFICIAL SPONSOR').trim(),
      logo: String(sp.logo || '').trim(),
      website: String(sp.website || '').trim()
    }));
}

export async function fetchSponsors() {
  // 1. Primary Global Source: v2 shared config row in Supabase public.events
  try {
    const { data, error } = await supabase
      .from('events')
      .select('id, rules_text')
      .eq('event_code', SPONSORS_CONFIG_EVENT_CODE)
      .maybeSingle();

    if (!error && data && typeof data.rules_text === 'string') {
      const parsed = JSON.parse(data.rules_text);
      if (parsed && !Array.isArray(parsed) && parsed.version >= 2 && Array.isArray(parsed.sponsors)) {
        const clean = sanitizeSponsors(parsed.sponsors);
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(clean));
        } catch (_) {}
        return clean;
      }
      if (Array.isArray(parsed) && parsed.length > 0 && !isLegacySeedList(parsed)) {
        const clean = sanitizeSponsors(parsed);
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(clean));
        } catch (_) {}
        return clean;
      }
    }
  } catch (_) {}

  // 2. Public sponsors table fallback (global across all PCs/devices)
  try {
    const { data, error } = await supabase
      .from('sponsors')
      .select('*')
      .order('display_order', { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0 && !isLegacySeedList(data)) {
      const clean = sanitizeSponsors(data);
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(clean));
      } catch (_) {}
      return clean;
    }
  } catch (_) {}

  // 3. Offline / local cache fallback before default (Josco Jewellers)
  try {
    const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && !isLegacySeedList(parsed)) {
        return sanitizeSponsors(parsed);
      }
    }
  } catch (_) {}

  return DEFAULT_SPONSORS;
}

export async function saveSponsorsToStore(sponsorsList) {
  const clean = sanitizeSponsors(sponsorsList);
  const versionedPayload = JSON.stringify({ version: 2, sponsors: clean });
  let savedToCloud = false;
  let lastError = null;

  // A. Persist to dedicated public.sponsors table (global read/write across all PCs)
  try {
    const { error: delErr } = await supabase
      .from('sponsors')
      .delete()
      .not('id', 'is', null);

    if (!delErr) {
      if (clean.length > 0) {
        const rows = clean.map((sp, idx) => ({
          id: sp.id,
          name: sp.name,
          tier: sp.tier || 'OFFICIAL SPONSOR',
          logo: sp.logo || '/assets/josco-jewellers.png',
          website: sp.website || '',
          display_order: idx + 1
        }));
        const { error: insErr } = await supabase.from('sponsors').insert(rows);
        if (insErr) lastError = insErr;
        else savedToCloud = true;
      } else {
        savedToCloud = true;
      }
    } else {
      lastError = delErr;
    }
  } catch (err) {
    lastError = err;
  }

  // B. Also persist to public.events config row (status 'active' so public SELECT reads it cleanly)
  try {
    const { data: existing, error: lookupErr } = await supabase
      .from('events')
      .select('id')
      .eq('event_code', SPONSORS_CONFIG_EVENT_CODE)
      .maybeSingle();

    if (!lookupErr) {
      if (existing?.id) {
        const { error } = await supabase
          .from('events')
          .update({
            name: 'Official Sponsors List Config',
            category: 'SYSTEM',
            rules_text: versionedPayload,
            status: 'active'
          })
          .eq('id', existing.id);
        if (!error) savedToCloud = true;
        else lastError = lastError || error;
      } else {
        const { error } = await supabase
          .from('events')
          .insert([
            {
              event_code: SPONSORS_CONFIG_EVENT_CODE,
              name: 'Official Sponsors List Config',
              category: 'SYSTEM',
              date: '2027-01-08',
              start_time: '00:00:00',
              end_time: '23:59:00',
              venue: 'SYSTEM',
              status: 'active',
              registration_type: 'individual',
              max_team_size: 1,
              registration_fee: 0,
              rules_text: versionedPayload
            }
          ]);
        if (!error) savedToCloud = true;
        else lastError = lastError || error;
      }
    }
  } catch (err) {
    lastError = lastError || err;
  }

  if (!savedToCloud && lastError) {
    throw lastError;
  }

  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(clean));
    window.dispatchEvent(new CustomEvent('srishti_sponsors_updated', { detail: clean }));
  } catch (_) {}

  return clean;
}

export async function addSponsorToStore(newSponsor) {
  const current = await fetchSponsors();
  const sponsorWithId = {
    ...newSponsor,
    id: newSponsor.id || `sp-${Date.now()}`
  };
  const updated = [...current, sponsorWithId];
  return await saveSponsorsToStore(updated);
}

export async function deleteSponsorFromStore(sponsorId) {
  const current = await fetchSponsors();
  const updated = current.filter((s) => s.id !== sponsorId);
  return await saveSponsorsToStore(updated);
}
