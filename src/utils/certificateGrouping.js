/**
 * Pure helpers for expanding team registrations into individual certificate rows,
 * grouping recipients hierarchically (Event -> Team -> Member Names),
 * and packaging multi-attachment team email bundles for the Team Leader.
 */

export function sanitizeSegment(val, fallback = 'NA') {
  const cleaned = String(val || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 14);
  return cleaned || fallback;
}

export function sanitizeFilePart(val, fallback = 'Item') {
  const cleaned = String(val || '')
    .replace(/[^a-z0-9 \-_]+/gi, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

export function parseTeamMembersList(raw) {
  if (!raw) return [];
  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch (_) {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((m) => m && typeof m === 'object' && (m.name || m.college || m.email || m.phone || m.roll))
    .map((m, idx) => ({
      member_index: Number(m.member_index) || idx + 2,
      name: String(m.name || '').trim(),
      email: String(m.email || '').trim(),
      phone: String(m.phone || '').trim(),
      roll: String(m.roll || '').trim(),
      college: String(m.college || '').trim(),
      department: String(m.department || '').trim(),
      year: String(m.year || '').trim(),
      participant_code: String(m.participant_code || '').trim()
    }));
}

export function makeWinnerKey(participantCode, eventCode) {
  const p = String(participantCode || '').trim().toUpperCase();
  const e = String(eventCode || '').trim().toUpperCase();
  return `${p}::${e}`;
}

export function makeSentBundleKey(eventKey, teamKey) {
  return `${String(eventKey || 'FEST').trim()}::${String(teamKey || 'TEAM').trim()}`;
}

export function isSoloTeamName(name) {
  const norm = String(name || '').trim().toLowerCase();
  return !norm || norm === 'individual' || norm === 'solo' || norm === 'none' || norm === 'n/a' || norm === '-';
}

export function applyTemplateTokens(pattern, tokenMap = {}, extraHeaders = []) {
  let result = String(pattern || '');
  const keys = Array.from(new Set([...Object.keys(tokenMap), ...extraHeaders]));
  keys.forEach((h) => {
    const escaped = String(h).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    result = result.replace(new RegExp(`\\{${escaped}\\}`, 'gi'), String(tokenMap[h] ?? ''));
  });
  return result;
}

/**
 * Expands Supabase registrations / attendance / participants into individual certificate rows.
 * For team registrations (`registration.team_members`), produces 1 row for the Team Leader
 * PLUS 1 row per teammate, all linked by `_teamKey` and targeting `_leaderEmail`.
 */
export function expandDbCandidateRows({
  participants = [],
  registrations = [],
  eventAttendance = [],
  arrivalCheckins = [],
  events = [],
  eligibilityFilter = 'verified_registrations',
  positionOverrides = {},
  winnersMap = {},
  defaultPosition = 'Participation'
}) {
  const gateCheckedInSet = new Set();
  arrivalCheckins.forEach((a) => {
    if (a.participant_id) gateCheckedInSet.add(a.participant_id);
    if (a.participants?.participant_code) gateCheckedInSet.add(a.participants.participant_code);
  });

  const eventAttendanceMap = new Map();
  eventAttendance.forEach((att) => {
    const pKey = att.participant_id || att.participants?.participant_code || '';
    const eKey = att.event_id || att.events?.event_code || '';
    if (pKey && eKey) eventAttendanceMap.set(`${pKey}::${eKey}`, att);
    if (pKey) eventAttendanceMap.set(`${pKey}::ANY`, att);
  });

  const eventsByIdOrCode = new Map();
  events.forEach((ev) => {
    if (ev.id) eventsByIdOrCode.set(ev.id, ev);
    if (ev.event_code) eventsByIdOrCode.set(ev.event_code, ev);
  });

  const participantsByIdOrCode = new Map();
  participants.forEach((p) => {
    if (p.id) participantsByIdOrCode.set(p.id, p);
    if (p.participant_code) participantsByIdOrCode.set(p.participant_code, p);
  });

  const seen = new Set();
  const rows = [];

  const pushRegistrationRows = ({ participant, event, registration, attendedRecord }) => {
    if (!participant) return;
    const leaderCode = participant.participant_code || participant.id || 'DELEGATE';
    const leaderName = String(participant.name || 'Participant').trim() || 'Participant';
    const leaderEmail = String(participant.email || '').trim();
    const evObj = event || (registration?.event_id ? eventsByIdOrCode.get(registration.event_id) : null);
    const evCode = evObj?.event_code || 'FEST';
    const evName = evObj?.name || evObj?.label || 'SRISHTI 2.7';
    const evKey = String(evObj?.id || evCode);

    const teammates = parseTeamMembersList(registration?.team_members);
    const isTeam = teammates.length > 0;
    const rawTeamName = String(registration?.team_name || '').trim();
    const resolvedTeamName = !isSoloTeamName(rawTeamName)
      ? rawTeamName
      : isTeam
        ? `${leaderName}'s Team`
        : 'Individual';
    const regKey = registration?.id || `${participant.id || leaderCode}::${evKey}`;
    const teamKey = isTeam ? `${evKey}::TEAM::${regKey}` : `${evKey}::SOLO::${regKey}`;
    const teamSize = 1 + teammates.length;

    const gateCheckedIn = gateCheckedInSet.has(participant.id) || gateCheckedInSet.has(leaderCode);
    const hasEventAttended = Boolean(
      attendedRecord ||
      eventAttendanceMap.get(`${participant.id}::${evObj?.id}`) ||
      eventAttendanceMap.get(`${leaderCode}::${evCode}`)
    );

    const buildRow = ({
      rowKey,
      name,
      pCode,
      email,
      phone,
      college,
      department,
      year,
      roll,
      isLeader,
      memberIndex
    }) => {
      if (seen.has(rowKey)) return null;
      seen.add(rowKey);

      const certCode = `SRI27-${sanitizeSegment(evCode, 'FEST')}-${sanitizeSegment(pCode, 'PART')}`;
      const winnerKey = makeWinnerKey(pCode, evCode);
      const savedWinner = winnersMap[winnerKey];
      const position = positionOverrides[rowKey] ?? savedWinner?.position ?? defaultPosition;

      return {
        _rowKey: rowKey,
        _regId: registration?.id || null,
        _eventId: evObj?.id || null,
        _eventKey: evKey,
        _eventName: evName,
        _eventCode: evCode,
        _teamKey: teamKey,
        _teamName: resolvedTeamName,
        _isTeam: isTeam,
        _teamSize: teamSize,
        _isLeader: isLeader,
        _memberIndex: memberIndex,
        _leaderName: leaderName,
        _leaderEmail: leaderEmail,
        _leaderCode: leaderCode,
        _memberEmail: email,
        _memberPhone: phone,
        _memberRoll: roll || '',
        _gateCheckedIn: gateCheckedIn,
        _eventAttended: hasEventAttended,
        _inheritedAttendance: !isLeader && hasEventAttended,
        _paymentStatus: registration?.payment_status || 'none',
        _deliveryEmail: leaderEmail,
        Name: name,
        ParticipantCode: pCode,
        Email: email,
        Phone: phone,
        College: college,
        Department: department,
        Year: year,
        Event: evName,
        EventCode: evCode,
        Category: evObj?.category || 'FEST',
        Venue: evObj?.venue || 'Campus Venue',
        Date: evObj?.date || '2026-12-10',
        TeamName: resolvedTeamName,
        LeaderName: leaderName,
        LeaderEmail: leaderEmail,
        Role: isTeam ? (isLeader ? 'Team Leader' : `Teammate #${memberIndex}`) : 'Individual',
        Position: position,
        CertificateID: certCode
      };
    };

    // 1. Primary participant / Team Leader
    const leaderRowKey = `${participant.id || leaderCode}::${evKey}`;
    const leaderRow = buildRow({
      rowKey: leaderRowKey,
      name: leaderName,
      pCode: leaderCode,
      email: leaderEmail,
      phone: participant.phone || '',
      college: participant.college || 'St Thomas College, Thrissur',
      department: participant.department || '',
      year: participant.year || '',
      roll: '',
      isLeader: true,
      memberIndex: 1
    });
    if (leaderRow) rows.push(leaderRow);

    // 2. All teammates listed in registration.team_members
    teammates.forEach((m, idx) => {
      const memberIdx = m.member_index || idx + 2;
      const memberCode = m.participant_code || `${leaderCode}-M${memberIdx}`;
      const memberName = m.name || m.email || m.roll || `Teammate ${memberIdx}`;
      const memberRowKey = `${regKey}::${evKey}::M${memberIdx}`;
      const memberRow = buildRow({
        rowKey: memberRowKey,
        name: memberName,
        pCode: memberCode,
        email: m.email || '',
        phone: m.phone || '',
        college: m.college || participant.college || 'St Thomas College, Thrissur',
        department: m.department || m.roll || participant.department || '',
        year: m.year || participant.year || '',
        roll: m.roll || '',
        isLeader: false,
        memberIndex: memberIdx
      });
      if (memberRow) rows.push(memberRow);
    });
  };

  if (eligibilityFilter === 'all_participants') {
    participants.forEach((p) => {
      pushRegistrationRows({ participant: p, event: null, registration: null });
    });
  } else if (eligibilityFilter === 'event_attended') {
    eventAttendance.forEach((att) => {
      const participant =
        participantsByIdOrCode.get(att.participant_id) ||
        participantsByIdOrCode.get(att.participants?.participant_code) ||
        att.participants;
      const event =
        eventsByIdOrCode.get(att.event_id) ||
        eventsByIdOrCode.get(att.events?.event_code) ||
        att.events;
      const matchingReg = registrations.find(
        (r) =>
          (r.participant_id === participant?.id || r.participants?.participant_code === participant?.participant_code) &&
          (r.event_id === event?.id || r.events?.event_code === event?.event_code)
      );
      pushRegistrationRows({ participant, event, registration: matchingReg, attendedRecord: att });
    });
  } else {
    registrations.forEach((reg) => {
      const participant =
        participantsByIdOrCode.get(reg.participant_id) ||
        participantsByIdOrCode.get(reg.participants?.participant_code) ||
        reg.participants;
      const event =
        eventsByIdOrCode.get(reg.event_id) ||
        eventsByIdOrCode.get(reg.events?.event_code) ||
        reg.events;

      if (!participant) return;

      if (eligibilityFilter === 'verified_registrations') {
        const st = String(reg.payment_status || '').toLowerCase();
        if (st !== 'verified' && st !== 'paid' && st !== 'confirmed' && st !== 'free') return;
      }
      if (eligibilityFilter === 'gate_checked_in') {
        const isGate = gateCheckedInSet.has(participant.id) || gateCheckedInSet.has(participant.participant_code);
        if (!isGate) return;
      }

      pushRegistrationRows({ participant, event, registration: reg });
    });
  }

  return rows;
}

/**
 * Normalizes CSV rows so they work with the exact same Event -> Team -> Member grouping UI.
 * Blank / "Individual" team names stay separate solo entries rather than colliding.
 */
export function normalizeCsvRows(csvData = []) {
  return csvData.map((raw, idx) => {
    const row = { ...raw };
    const name = String(row.Name || row.name || `Row ${idx + 1}`).trim();
    const evName = String(row.Event || row.event || 'Imported Event').trim();
    const evCode = String(row.EventCode || row.event_code || sanitizeSegment(evName, 'CSV')).trim();
    const rawTeam = String(row.TeamName || row.team_name || '').trim();
    const isTeam = !isSoloTeamName(rawTeam);
    const leaderEmail = String(row.LeaderEmail || row.leader_email || row.Email || row.email || '').trim();
    const leaderName = String(row.LeaderName || row.leader_name || name).trim();
    const eventKey = evCode || evName;
    const teamKey = isTeam
      ? `${eventKey}::CSVTEAM::${rawTeam.toLowerCase()}`
      : `${eventKey}::CSVSOLO::${idx}`;
    const roleVal = String(row.Role || row.role || '').toLowerCase();
    const isLeader = !isTeam || roleVal.includes('lead') || roleVal === '1' || leaderEmail.toLowerCase() === String(row.Email || row.email || '').trim().toLowerCase();

    return {
      ...row,
      _rowKey: `csv-${idx}`,
      _eventKey: eventKey,
      _eventName: evName,
      _eventCode: evCode,
      _teamKey: teamKey,
      _teamName: isTeam ? rawTeam : 'Individual',
      _isTeam: isTeam,
      _isLeader: isLeader,
      _memberIndex: idx + 1,
      _leaderName: leaderName,
      _leaderEmail: leaderEmail,
      _leaderCode: String(row.ParticipantCode || row.participant_code || '').trim(),
      _deliveryEmail: leaderEmail,
      Name: name,
      Event: evName,
      EventCode: evCode,
      TeamName: isTeam ? rawTeam : 'Individual'
    };
  });
}

/**
 * Groups flat certificate rows into:
 * Event[] -> Team[] -> Member[]
 */
export function groupRowsByEventAndTeam(rows = [], { sortMembers = 'leader_first' } = {}) {
  const eventMap = new Map();

  rows.forEach((row) => {
    const eventKey = row._eventKey || row.EventCode || row.Event || 'FEST';
    const eventName = row._eventName || row.Event || 'SRISHTI 2.7';
    const eventCode = row._eventCode || row.EventCode || 'FEST';

    if (!eventMap.has(eventKey)) {
      eventMap.set(eventKey, {
        eventKey,
        eventName,
        eventCode,
        teamMap: new Map()
      });
    }

    const evGroup = eventMap.get(eventKey);
    const teamKey = row._teamKey || `${eventKey}::${row._rowKey}`;
    if (!evGroup.teamMap.has(teamKey)) {
      evGroup.teamMap.set(teamKey, {
        teamKey,
        sentKey: makeSentBundleKey(eventKey, teamKey),
        eventKey,
        eventName,
        eventCode,
        teamName: row._teamName || row.TeamName || 'Individual',
        isTeam: Boolean(row._isTeam),
        leaderName: row._leaderName || row.Name || 'Participant',
        leaderEmail: row._leaderEmail || row._deliveryEmail || '',
        leaderCode: row._leaderCode || row.ParticipantCode || '',
        members: []
      });
    }

    const teamGroup = evGroup.teamMap.get(teamKey);
    if (!teamGroup.leaderEmail && (row._leaderEmail || row._deliveryEmail)) {
      teamGroup.leaderEmail = row._leaderEmail || row._deliveryEmail;
    }
    if (row._isLeader) {
      teamGroup.leaderName = row._leaderName || row.Name || teamGroup.leaderName;
      teamGroup.leaderCode = row._leaderCode || row.ParticipantCode || teamGroup.leaderCode;
    }
    teamGroup.members.push(row);
  });

  const eventsList = Array.from(eventMap.values()).map((ev) => {
    const teams = Array.from(ev.teamMap.values()).map((t) => {
      // Detect multi-member CSV teams even if row._isTeam was derived from TeamName
      const isMulti = t.isTeam || t.members.length > 1;
      const sortedMembers = [...t.members].sort((a, b) => {
        if (sortMembers === 'name_az') {
          return String(a.Name || '').localeCompare(String(b.Name || ''), undefined, { sensitivity: 'base' });
        }
        if (Boolean(a._isLeader) !== Boolean(b._isLeader)) {
          return a._isLeader ? -1 : 1;
        }
        const idxDiff = (Number(a._memberIndex) || 99) - (Number(b._memberIndex) || 99);
        if (idxDiff !== 0) return idxDiff;
        return String(a.Name || '').localeCompare(String(b.Name || ''), undefined, { sensitivity: 'base' });
      });

      const resolvedLeader = sortedMembers.find((m) => m._isLeader) || sortedMembers[0];
      const resolvedLeaderEmail = t.leaderEmail || resolvedLeader?._leaderEmail || resolvedLeader?.Email || '';
      const resolvedLeaderName = t.leaderName || resolvedLeader?._leaderName || resolvedLeader?.Name || 'Participant';

      return {
        ...t,
        isTeam: isMulti,
        teamName: isMulti && isSoloTeamName(t.teamName) ? `${resolvedLeaderName}'s Team` : t.teamName,
        leaderName: resolvedLeaderName,
        leaderEmail: resolvedLeaderEmail,
        members: sortedMembers
      };
    });

    teams.sort((a, b) => {
      if (a.isTeam !== b.isTeam) return a.isTeam ? -1 : 1;
      const labelA = a.isTeam ? a.teamName : a.leaderName;
      const labelB = b.isTeam ? b.teamName : b.leaderName;
      return String(labelA || '').localeCompare(String(labelB || ''), undefined, { sensitivity: 'base' });
    });

    const totalMembers = teams.reduce((sum, t) => sum + t.members.length, 0);
    const teamCount = teams.filter((t) => t.isTeam).length;
    const soloCount = teams.length - teamCount;

    return {
      eventKey: ev.eventKey,
      eventName: ev.eventName,
      eventCode: ev.eventCode,
      teams,
      totalMembers,
      teamCount,
      soloCount
    };
  });

  eventsList.sort((a, b) =>
    String(a.eventName || '').localeCompare(String(b.eventName || ''), undefined, { sensitivity: 'base' })
  );

  return eventsList;
}

/**
 * Builds email subject, body, and attachment list for a single (Event, Team) bundle
 * addressed exclusively to the Team Leader.
 */
export function buildTeamEmailContent({
  teamGroup,
  includedMembers,
  certsByRowKey = {},
  subjectTemplate,
  bodyTemplate,
  availableHeaders = []
}) {
  const memberNames = includedMembers.map((m) => m.Name || m.ParticipantCode || 'Participant');
  const memberListBullet = includedMembers
    .map((m, idx) => {
      const roleTag = teamGroup.isTeam ? (m._isLeader ? 'Team Leader' : `Teammate #${m._memberIndex || idx + 1}`) : 'Participant';
      const awardTag = m.Position && m.Position !== 'Participation' ? ` — ${m.Position}` : '';
      const certIdTag = m.CertificateID ? ` (${m.CertificateID})` : '';
      return `• ${m.Name} [${roleTag}]${awardTag}${certIdTag}`;
    })
    .join('\n');

  const leadRow = includedMembers.find((m) => m._isLeader) || includedMembers[0] || {};
  const tokenMap = {
    ...leadRow,
    Name: teamGroup.leaderName || leadRow.Name || 'Participant',
    LeaderName: teamGroup.leaderName || leadRow.Name || 'Participant',
    LeaderEmail: teamGroup.leaderEmail || '',
    TeamName: teamGroup.isTeam ? teamGroup.teamName : 'Individual',
    Event: teamGroup.eventName,
    EventCode: teamGroup.eventCode,
    MemberCount: String(includedMembers.length),
    TeamSize: String(includedMembers.length),
    MemberNames: memberNames.join(', '),
    MemberList: memberListBullet
  };

  const subject =
    applyTemplateTokens(subjectTemplate, tokenMap, availableHeaders).trim() ||
    (teamGroup.isTeam
      ? `SRISHTI 2.7 Team Certificates — ${teamGroup.eventName} (${teamGroup.teamName})`
      : `Your Official SRISHTI 2.7 Certificate — ${teamGroup.eventName}`);

  const body = applyTemplateTokens(bodyTemplate, tokenMap, availableHeaders);

  const attachments = [];
  const usedNames = new Set();
  includedMembers.forEach((m, idx) => {
    const cert = certsByRowKey[m._rowKey];
    if (!cert?.dataUrl) return;
    const base64Png = String(cert.dataUrl).split(',')[1] || '';
    if (!base64Png) return;
    let baseName = sanitizeFilePart(cert.fileName || `${m.ParticipantCode}_${m.Name}_Cert`, `Certificate_${idx + 1}`);
    let candidate = `${baseName}.png`;
    let suffix = 2;
    while (usedNames.has(candidate.toLowerCase())) {
      candidate = `${baseName}_${suffix}.png`;
      suffix++;
    }
    usedNames.add(candidate.toLowerCase());
    attachments.push({
      rowKey: m._rowKey,
      memberName: m.Name,
      fileName: candidate,
      base64Png
    });
  });

  return {
    to: String(teamGroup.leaderEmail || '').trim(),
    subject,
    body,
    attachments
  };
}

function wrapBase64(b64) {
  if (!b64) return '';
  const clean = String(b64).replace(/\s+/g, '');
  const lines = clean.match(/.{1,76}/g);
  return lines ? lines.join('\r\n') : clean;
}

function sanitizeHeaderValue(val) {
  return String(val || '').replace(/[\r\n]+/g, ' ').trim();
}

function encodeMimeWordUtf8(val) {
  const clean = sanitizeHeaderValue(val);
  const bytes = new TextEncoder().encode(clean);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

/**
 * Builds an RFC 2045 multipart/mixed email containing 1 or more PNG certificate attachments.
 */
export function buildMultipartEmailMime({
  senderEmail = '',
  senderName = '',
  to = '',
  subject = '',
  body = '',
  attachments = []
}) {
  const boundary = `srishti_cert_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const cleanSenderName = sanitizeHeaderValue(senderName).replace(/"/g, '\\"');
  const fromHeader = cleanSenderName
    ? `"${cleanSenderName}" <${sanitizeHeaderValue(senderEmail)}>`
    : sanitizeHeaderValue(senderEmail);

  const lines = [
    `From: ${fromHeader}`,
    `To: ${sanitizeHeaderValue(to)}`,
    `Subject: ${encodeMimeWordUtf8(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    String(body || '').replace(/\r?\n/g, '\r\n'),
    ''
  ];

  attachments.forEach((att) => {
    const safeFileName = sanitizeHeaderValue(att.fileName || 'certificate.png').replace(/"/g, '');
    lines.push(
      `--${boundary}`,
      `Content-Type: image/png; name="${safeFileName}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${safeFileName}"`,
      '',
      wrapBase64(att.base64Png),
      ''
    );
  });

  lines.push(`--${boundary}--`, '');
  return lines.join('\r\n');
}

export function utf8ToBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
