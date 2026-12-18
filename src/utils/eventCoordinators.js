import { supabase } from '../supabaseClient';

// Event Coordinators Store & Global Synchronizer
// Ensures Admin Panel edits sync globally via public.events (COORDINATORS_MAP_CONFIG)
// and seamlessly power event details drawers, sidebars, and registration views.

export const COORDINATORS_CONFIG_EVENT_CODE = 'COORDINATORS_MAP_CONFIG';

const HUNT_COORDS = [
  { name: 'Gift P Tom', phone: '+91 85474 70163' },
  { name: 'Nandana R', phone: '+91 80759 08093' }
];

const RELAY_COORDS = [
  { name: 'Haifa Ashraf C.A', phone: '+91 70256 72586' },
  { name: 'Krishna P.V', phone: '+91 77367 73425' }
];

const QUIZ_COORDS = [
  { name: 'Sreyesh P.K', phone: '+91 99471 61874' },
  { name: 'Vandana N.R', phone: '+91 95398 64911' }
];

const CODERUSH_COORDS = [
  { name: 'Anna Jacob', phone: '+91 96054 33923' },
  { name: 'Meera U', phone: '+91 82811 32001' }
];

const TRACEBOT_COORDS = [
  { name: 'Akash', phone: '+91 80890 45861' },
  { name: 'Abhiram', phone: '+91 91888 11692' }
];

export const DEFAULT_EVENT_COORDINATORS = {
  'SRI27-HUNT': HUNT_COORDS,
  'SRI27-TREASURE': HUNT_COORDS,
  'HEIST & SEEK': HUNT_COORDS,
  'HIEST & SEEK': HUNT_COORDS,
  'TREASURE HUNT': HUNT_COORDS,
  'SRI27-RELAY': RELAY_COORDS,
  'RELAY CODING': RELAY_COORDS,
  'SRI27-QUIZ': QUIZ_COORDS,
  'INQUIZITIVE': QUIZ_COORDS,
  'SRI27-CODE': CODERUSH_COORDS,
  'CODERUSH': CODERUSH_COORDS,
  'CODEX': CODERUSH_COORDS,
  'CODING & DEBUGGING': CODERUSH_COORDS,
  'SRI17-TRACE': TRACEBOT_COORDS,
  'SRI27-TRACE': TRACEBOT_COORDS,
  'SRI27-TRACEBOT': TRACEBOT_COORDS,
  'TRACEBOT': TRACEBOT_COORDS
};

const LEGACY_PLACEHOLDER_NAMES = new Set([
  'alex johnson',
  'sarah williams',
  'rahul menon',
  'ananya nair',
  'arjun krishna',
  'devika s',
  'siddharth v',
  'meera raj',
  'kevin george',
  'sneha paul',
  'rohit sharma',
  'pooja k'
]);

const STORAGE_KEY = 'srishti_event_coordinators_v2';

export function normalizeEventKey(val) {
  if (!val) return '';
  return String(val).trim().toUpperCase();
}

function isLegacyPlaceholderList(list) {
  if (!Array.isArray(list) || list.length === 0) return false;
  return list.every((item) => LEGACY_PLACEHOLDER_NAMES.has(String(item?.name || '').trim().toLowerCase()));
}

export function parseCoordinatorsList(input) {
  if (!input) return [];
  if (Array.isArray(input)) {
    return input
      .map((item) => {
        if (typeof item === 'string') {
          const parts = item.split(':');
          return { name: parts[0]?.trim() || 'Coordinator', phone: parts[1]?.trim() || '' };
        }
        return {
          name: item?.name?.trim() || 'Coordinator',
          phone: item?.phone?.trim() || ''
        };
      })
      .filter((c) => c.name || c.phone);
  }
  if (typeof input === 'string') {
    try {
      const parsed = JSON.parse(input);
      if (Array.isArray(parsed)) return parseCoordinatorsList(parsed);
    } catch (_) {}
    return input
      .split(/[\n,]+/)
      .map((entry) => {
        const parts = entry.split(':');
        if (parts.length >= 2) {
          return { name: parts[0].trim(), phone: parts.slice(1).join(':').trim() };
        }
        return { name: entry.trim(), phone: '' };
      })
      .filter((c) => c.name);
  }
  return [];
}

export function getSavedCoordinatorsOverrides() {
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const clean = {};
        Object.entries(parsed).forEach(([k, v]) => {
          const list = parseCoordinatorsList(v);
          if (list.length > 0 && !isLegacyPlaceholderList(list)) {
            clean[normalizeEventKey(k)] = list;
          }
        });
        return clean;
      }
    }
  } catch (_) {}
  return {};
}

export function getAllCoordinatorsMap() {
  return { ...DEFAULT_EVENT_COORDINATORS, ...getSavedCoordinatorsOverrides() };
}

function findMatchingCoordinatorsInMap(map, code, labelKey) {
  if (code && map[code]?.length > 0) {
    return parseCoordinatorsList(map[code]);
  }
  const stripped = code.replace(/^SRI\d+-/, '');
  const sri27 = stripped ? `SRI27-${stripped}` : '';
  const sri17 = stripped ? `SRI17-${stripped}` : '';

  for (const candidate of [stripped, sri27, sri17]) {
    if (candidate && map[candidate]?.length > 0) {
      return parseCoordinatorsList(map[candidate]);
    }
  }

  if (labelKey) {
    if (map[labelKey]?.length > 0) {
      return parseCoordinatorsList(map[labelKey]);
    }
    for (const [k, list] of Object.entries(map)) {
      if (k && (labelKey.includes(k) || k.includes(labelKey))) {
        const parsed = parseCoordinatorsList(list);
        if (parsed.length > 0) return parsed;
      }
    }
  }
  return [];
}

export function getEventCoordinators(eventOrCode) {
  if (!eventOrCode) return [];

  const code = normalizeEventKey(
    typeof eventOrCode === 'string'
      ? eventOrCode
      : (eventOrCode.event_code || eventOrCode.id || '')
  );
  const labelKey = typeof eventOrCode === 'object'
    ? normalizeEventKey(eventOrCode.name || eventOrCode.label || '')
    : '';

  // 1. Check live Admin overrides (COORDINATORS_MAP_CONFIG / local v2 store) first
  const overrides = getSavedCoordinatorsOverrides();
  const fromOverride = findMatchingCoordinatorsInMap(overrides, code, labelKey);
  if (fromOverride.length > 0) return fromOverride;

  // 2. Check coordinators stored directly on event object (ignore stale placeholder names)
  if (typeof eventOrCode === 'object' && eventOrCode.coordinators) {
    const parsed = parseCoordinatorsList(eventOrCode.coordinators);
    if (parsed.length > 0 && !isLegacyPlaceholderList(parsed)) {
      return parsed;
    }
  }

  // 3. Official poster defaults
  const fromDefaults = findMatchingCoordinatorsInMap(DEFAULT_EVENT_COORDINATORS, code, labelKey);
  if (fromDefaults.length > 0) return fromDefaults;

  return TRACEBOT_COORDS;
}

export function saveEventCoordinators(eventCodeOrId, coordinatorsList) {
  const code = normalizeEventKey(eventCodeOrId);
  if (!code) return [];

  const cleanList = parseCoordinatorsList(coordinatorsList);
  const nextOverrides = { ...getSavedCoordinatorsOverrides(), [code]: cleanList };

  if (code.startsWith('SRI27-') || code.startsWith('SRI17-')) {
    nextOverrides[code.replace(/^SRI\d+-/, '')] = cleanList;
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextOverrides));
    window.dispatchEvent(new Event('storage'));
    window.dispatchEvent(
      new CustomEvent('srishti_coordinators_updated', {
        detail: { eventCode: code, coordinators: cleanList }
      })
    );
  } catch (err) {
    console.warn('Could not save coordinators locally:', err);
  }

  return cleanList;
}

export async function saveGlobalCoordinatorsMapToCloud(nextOverrides = null) {
  const mapToSave = nextOverrides || getSavedCoordinatorsOverrides();
  const jsonPayload = JSON.stringify({ version: 2, map: mapToSave });

  const { data: existing } = await supabase
    .from('events')
    .select('id')
    .eq('event_code', COORDINATORS_CONFIG_EVENT_CODE)
    .maybeSingle();

  if (existing?.id) {
    await supabase
      .from('events')
      .update({
        name: 'Official Coordinators Map Config',
        category: 'SYSTEM',
        rules_text: jsonPayload,
        status: 'active'
      })
      .eq('id', existing.id);
  } else {
    await supabase
      .from('events')
      .insert([
        {
          event_code: COORDINATORS_CONFIG_EVENT_CODE,
          name: 'Official Coordinators Map Config',
          category: 'SYSTEM',
          date: '2027-01-08',
          start_time: '00:00:00',
          end_time: '23:59:00',
          venue: 'SYSTEM',
          status: 'active',
          registration_type: 'individual',
          max_team_size: 1,
          registration_fee: 0,
          rules_text: jsonPayload
        }
      ]);
  }
}

export async function fetchGlobalCoordinatorsMap() {
  try {
    const { data, error } = await supabase
      .from('events')
      .select('rules_text')
      .eq('event_code', COORDINATORS_CONFIG_EVENT_CODE)
      .maybeSingle();

    if (!error && data?.rules_text) {
      const parsed = JSON.parse(data.rules_text);
      const map = parsed?.map && typeof parsed.map === 'object' ? parsed.map : parsed;
      if (map && typeof map === 'object') {
        const clean = {};
        Object.entries(map).forEach(([k, v]) => {
          const list = parseCoordinatorsList(v);
          if (list.length > 0 && !isLegacyPlaceholderList(list)) {
            clean[normalizeEventKey(k)] = list;
          }
        });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
        window.dispatchEvent(new CustomEvent('srishti_coordinators_updated', { detail: { map: clean } }));
        return clean;
      }
    }
  } catch (_) {}
  return getSavedCoordinatorsOverrides();
}
