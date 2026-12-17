import { supabase } from '../supabaseClient';

export const SPONSORS_CONFIG_EVENT_CODE = 'SPONSORS_LIST_CONFIG';

export const DEFAULT_SPONSORS = [
  {
    id: 'sp-1',
    name: 'Google for Developers',
    tier: 'TITLE SPONSOR',
    logo: '',
    website: 'https://developers.google.com'
  },
  {
    id: 'sp-2',
    name: 'Kerala Startup Mission',
    tier: 'INNOVATION PARTNER',
    logo: '',
    website: 'https://startupmission.kerala.gov.in'
  },
  {
    id: 'sp-3',
    name: 'Red Bull',
    tier: 'ENERGY PARTNER',
    logo: '',
    website: 'https://www.redbull.com'
  },
  {
    id: 'sp-4',
    name: 'GitHub Education',
    tier: 'TECH PARTNER',
    logo: '',
    website: 'https://education.github.com'
  },
  {
    id: 'sp-5',
    name: 'Intel OneAPI',
    tier: 'PLATINUM PARTNER',
    logo: '',
    website: 'https://intel.com'
  },
  {
    id: 'sp-6',
    name: 'IEDC Thrissur',
    tier: 'ECOSYSTEM PARTNER',
    logo: '',
    website: 'https://stthomas.ac.in'
  }
];

const LOCAL_STORAGE_KEY = 'srishti27_sponsors_list';

function sanitizeSponsors(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((sp) => sp && String(sp.name || '').trim())
    .map((sp, idx) => ({
      id: String(sp.id || `sp-${Date.now()}-${idx}`),
      name: String(sp.name || '').trim(),
      tier: String(sp.tier || 'PARTNER').trim(),
      logo: String(sp.logo || '').trim(),
      website: String(sp.website || '').trim()
    }));
}

export async function fetchSponsors() {
  // 1. Primary Global Source: shared config row in Supabase public.events
  try {
    const { data, error } = await supabase
      .from('events')
      .select('id, rules_text')
      .eq('event_code', SPONSORS_CONFIG_EVENT_CODE)
      .maybeSingle();

    if (!error && data && typeof data.rules_text === 'string') {
      const parsed = JSON.parse(data.rules_text);
      const clean = sanitizeSponsors(parsed);
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(clean));
      } catch (_) {}
      return clean;
    }
  } catch (_) {}

  // 2. Legacy table fallback if ever created
  try {
    const { data, error } = await supabase
      .from('sponsors')
      .select('*')
      .order('created_at', { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0) {
      const clean = sanitizeSponsors(data);
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(clean));
      } catch (_) {}
      return clean;
    }
  } catch (_) {}

  // 3. Offline / local cache fallback before defaults
  try {
    const cached = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed)) {
        return sanitizeSponsors(parsed);
      }
    }
  } catch (_) {}

  return DEFAULT_SPONSORS;
}

export async function saveSponsorsToStore(sponsorsList) {
  const clean = sanitizeSponsors(sponsorsList);
  const jsonPayload = JSON.stringify(clean);

  const { data: existing, error: lookupErr } = await supabase
    .from('events')
    .select('id')
    .eq('event_code', SPONSORS_CONFIG_EVENT_CODE)
    .maybeSingle();

  if (lookupErr) throw lookupErr;

  if (existing?.id) {
    const { error } = await supabase
      .from('events')
      .update({
        name: 'Official Sponsors List Config',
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
          event_code: SPONSORS_CONFIG_EVENT_CODE,
          name: 'Official Sponsors List Config',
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

  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, jsonPayload);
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
