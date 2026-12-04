import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { fabric } from 'fabric';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import QRCode from 'qrcode';
import {
  FiAward, FiDatabase, FiUploadCloud, FiGrid, FiPlus, FiTrash2,
  FiDownload, FiEye, FiRefreshCw, FiCheckCircle,
  FiSearch, FiMail, FiLayers, FiChevronLeft, FiChevronRight, FiRotateCcw, FiSave
} from 'react-icons/fi';
import {
  DEFAULT_CERT_UNLOCK_AT,
  makeWinnerLookupKey,
  isCertificatePortalLocked,
  fetchGlobalCertificateTemplate,
  saveGlobalCertificateTemplate
} from '../utils/certificateTemplateStore';
import './CertificateGenerator.css';

const DB_NAME = 'SmartCertGeneratorDB';
const STORE_NAME = 'AppStateStore';
const FORM_STORAGE_KEY = 'srishti_cert_generator_form_state';
const GRID_SIZE = 40;

const FONT_OPTIONS = [
  'Arial',
  'Times New Roman',
  'Roboto',
  'Oswald',
  'Playfair Display',
  'Great Vibes',
  'Courier Prime',
  'Akira Expanded'
];

const POSITION_PRESETS = [
  'Participation',
  '1st Place',
  '2nd Place',
  '3rd Place',
  'Winner',
  'Runner Up',
  'Special Mention',
  'Coordinator',
  'Volunteer'
];

function sanitizeSegment(val, fallback = 'NA') {
  const cleaned = String(val || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 14);
  return cleaned || fallback;
}

function openIdb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key, val) {
  try {
    const db = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(val, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('IndexedDB write error:', err);
  }
}

async function idbGet(key) {
  try {
    const db = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.error('IndexedDB read error:', err);
    return null;
  }
}

async function idbClear() {
  try {
    const db = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error('IndexedDB clear error:', err);
  }
}

async function generateQrDataUrl(value) {
  try {
    return await QRCode.toDataURL(String(value || 'SRISHTI-2.7'), {
      width: 320,
      margin: 1,
      color: { dark: '#000000', light: '#ffffff' }
    });
  } catch (err) {
    console.error('QR generation error:', err);
    return 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  }
}

function buildMimeMessage(senderEmail, senderName, to, subject, body, base64Png, fileName) {
  const boundary = 'boundary_' + Math.random().toString(36).substring(2);
  const fromHeader = senderName ? `${senderName} <${senderEmail}>` : senderEmail;
  return [
    `From: ${fromHeader}`,
    `To: ${to}`,
    `Subject: =?utf-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 7bit',
    '',
    body,
    '',
    `--${boundary}`,
    `Content-Type: image/png; name="${fileName}"`,
    'Content-Transfer-Encoding: base64',
    `Content-Disposition: attachment; filename="${fileName}"`,
    '',
    base64Png,
    '',
    `--${boundary}--`
  ].join('\r\n');
}

function base64urlEncode(str) {
  const base64 = btoa(unescape(encodeURIComponent(str)));
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function applyTemplateTokens(pattern, row, headers) {
  let result = String(pattern || '');
  headers.forEach((h) => {
    const escaped = h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    result = result.replace(new RegExp(`\\{${escaped}\\}`, 'gi'), String(row[h] ?? ''));
  });
  return result;
}

export default function CertificateGenerator({
  events = [],
  participants = [],
  registrations = [],
  arrivalCheckins = [],
  eventAttendance = [],
  currentStaff = null,
  isDataLoading = false,
  onRefreshDb = null,
  showToast = () => {}
}) {
  // Top-level sub-view: 'studio' | 'recipients'
  const [subView, setSubView] = useState('studio');
  // Data source mode: 'database' | 'csv'
  const [dataSourceMode, setDataSourceMode] = useState('database');

  // Database filter states (read-only from existing Supabase tables)
  const [selectedEventId, setSelectedEventId] = useState('all');
  const [eligibilityFilter, setEligibilityFilter] = useState(() =>
    eventAttendance.length > 0 ? 'event_attended' : 'verified_registrations'
  );
  const [defaultPosition, setDefaultPosition] = useState('Participation');
  const [positionOverrides, setPositionOverrides] = useState({});
  const [excludedKeys, setExcludedKeys] = useState({});
  const [recipientSearch, setRecipientSearch] = useState('');

  // CSV mode states
  const [csvData, setCsvData] = useState([]);
  const [csvFileName, setCsvFileName] = useState('');

  // Canvas & Studio states
  const wrapperRef = useRef(null);
  const canvasElRef = useRef(null);
  const fabricRef = useRef(null);
  const templateInputRef = useRef(null);
  const csvInputRef = useRef(null);
  const isGridRef = useRef(false);

  const [hasTemplate, setHasTemplate] = useState(false);
  const [templateFileName, setTemplateFileName] = useState('');
  const [templateDataUrl, setTemplateDataUrl] = useState('');
  const [templateSlot, setTemplateSlot] = useState('participation'); // 'participation' | 'winner'
  const [winnerTemplateDataUrl, setWinnerTemplateDataUrl] = useState('');
  const [winnerTemplateFileName, setWinnerTemplateFileName] = useState('');
  const [winnerCanvasObjects, setWinnerCanvasObjects] = useState([]);
  const [partCanvasObjects, setPartCanvasObjects] = useState([]);
  const [winnersMap, setWinnersMap] = useState({}); // { "SRI271003::SRI27-RELAY": { participantCode, eventCode, position } }
  const [unlockAt, setUnlockAt] = useState(DEFAULT_CERT_UNLOCK_AT);
  const [isPublishingGlobal, setIsPublishingGlobal] = useState(false);
  const [publishedMeta, setPublishedMeta] = useState(null); // { updatedAt, updatedBy, templateName, unlockAt }
  const [isGridEnabled, setIsGridEnabled] = useState(false);
  const [isQrEnabled, setIsQrEnabled] = useState(false);
  const [qrColumn, setQrColumn] = useState('ParticipantCode');
  const [layers, setLayers] = useState([]);
  const [activeLayerId, setActiveLayerId] = useState(null);
  const [activeProps, setActiveProps] = useState(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [isPreviewingRealData, setIsPreviewingRealData] = useState(false);

  // Generation & Filename states
  const [fileNamePattern, setFileNamePattern] = useState('{ParticipantCode}_{Name}_Cert');
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [generatedCerts, setGeneratedCerts] = useState([]);

  // Email dispatch (Gmail API OAuth from bulk_certificate_generator)
  const [showEmailPanel, setShowEmailPanel] = useState(false);
  const [emailColumn, setEmailColumn] = useState('Email');
  const [emailSenderName, setEmailSenderName] = useState('SRISHTI 2.7 Organizing Team');
  const [emailSubject, setEmailSubject] = useState('Your Official SRISHTI 2.7 Certificate — {Event}');
  const [emailBody, setEmailBody] = useState(
    'Hello {Name},\n\nCongratulations! Please find attached your official SRISHTI 2.7 certificate for {Event}.\nDelegate ID: {ParticipantCode}\nCertificate ID: {CertificateID}\n\nWarm regards,\nSRISHTI 2.7 Team\nSt Thomas College, Thrissur'
  );
  const [googleAccessToken, setGoogleAccessToken] = useState(null);
  const [googleUserEmail, setGoogleUserEmail] = useState('');
  const [emailStatus, setEmailStatus] = useState('');
  const [isSendingEmails, setIsSendingEmails] = useState(false);
  const tokenClientRef = useRef(null);

  // ---------------------------------------------------------------------------
  // 1. READ RECIPIENT DATA FROM EXISTING CONNECTED SUPABASE TABLES
  // ---------------------------------------------------------------------------
  const gateCheckedInSet = useMemo(() => {
    const set = new Set();
    arrivalCheckins.forEach((a) => {
      if (a.participant_id) set.add(a.participant_id);
      if (a.participants?.participant_code) set.add(a.participants.participant_code);
    });
    return set;
  }, [arrivalCheckins]);

  const eventAttendanceMap = useMemo(() => {
    const map = new Map();
    eventAttendance.forEach((att) => {
      const pKey = att.participant_id || att.participants?.participant_code || '';
      const eKey = att.event_id || att.events?.event_code || '';
      if (pKey && eKey) map.set(`${pKey}::${eKey}`, att);
      if (pKey) map.set(`${pKey}::ANY`, att);
    });
    return map;
  }, [eventAttendance]);

  const eventsByIdOrCode = useMemo(() => {
    const map = new Map();
    events.forEach((ev) => {
      if (ev.id) map.set(ev.id, ev);
      if (ev.event_code) map.set(ev.event_code, ev);
    });
    return map;
  }, [events]);

  const participantsByIdOrCode = useMemo(() => {
    const map = new Map();
    participants.forEach((p) => {
      if (p.id) map.set(p.id, p);
      if (p.participant_code) map.set(p.participant_code, p);
    });
    return map;
  }, [participants]);

  const dbAllCandidateRows = useMemo(() => {
    const seen = new Set();
    const rows = [];

    const makeRow = ({ participant, event, registration, attendedRecord }) => {
      if (!participant) return null;
      const pCode = participant.participant_code || participant.id || 'DELEGATE';
      const evObj = event || (registration?.event_id ? eventsByIdOrCode.get(registration.event_id) : null);
      const evCode = evObj?.event_code || 'FEST';
      const evName = evObj?.name || evObj?.label || 'SRISHTI 2.7';
      const rowKey = `${participant.id || pCode}::${evObj?.id || evCode}`;

      if (seen.has(rowKey)) return null;
      seen.add(rowKey);

      const certCode = `SRI27-${sanitizeSegment(evCode, 'FEST')}-${sanitizeSegment(pCode, 'PART')}`;
      const gateCheckedIn = gateCheckedInSet.has(participant.id) || gateCheckedInSet.has(pCode);
      const hasEventAttended = Boolean(
        attendedRecord ||
        eventAttendanceMap.get(`${participant.id}::${evObj?.id}`) ||
        eventAttendanceMap.get(`${pCode}::${evCode}`)
      );
      const winnerKey = makeWinnerLookupKey(pCode, evCode);
      const savedWinner = winnersMap[winnerKey];
      const position = positionOverrides[rowKey] ?? savedWinner?.position ?? defaultPosition;

      return {
        _rowKey: rowKey,
        _eventId: evObj?.id || null,
        _gateCheckedIn: gateCheckedIn,
        _eventAttended: hasEventAttended,
        _paymentStatus: registration?.payment_status || 'none',
        Name: participant.name || 'Participant',
        ParticipantCode: pCode,
        Email: participant.email || '',
        Phone: participant.phone || '',
        College: participant.college || 'St Thomas College, Thrissur',
        Department: participant.department || '',
        Year: participant.year || '',
        Event: evName,
        EventCode: evCode,
        Category: evObj?.category || 'FEST',
        Venue: evObj?.venue || 'Campus Venue',
        Date: evObj?.date || '2026-12-10',
        TeamName: registration?.team_name || 'Individual',
        Position: position,
        CertificateID: certCode
      };
    };

    if (eligibilityFilter === 'all_participants') {
      participants.forEach((p) => {
        const row = makeRow({ participant: p, event: null, registration: null });
        if (row) rows.push(row);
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
        const row = makeRow({ participant, event, registration: matchingReg, attendedRecord: att });
        if (row) rows.push(row);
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

        const row = makeRow({ participant, event, registration: reg });
        if (row) rows.push(row);
      });
    }

    return rows;
  }, [
    participants,
    registrations,
    eventAttendance,
    eligibilityFilter,
    eventsByIdOrCode,
    participantsByIdOrCode,
    gateCheckedInSet,
    eventAttendanceMap,
    positionOverrides,
    winnersMap,
    defaultPosition
  ]);

  const filteredDbRows = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    return dbAllCandidateRows.filter((row) => {
      if (selectedEventId !== 'all') {
        const targetEv = eventsByIdOrCode.get(selectedEventId);
        const matchesEvent =
          row._eventId === selectedEventId ||
          (targetEv && (row.EventCode === targetEv.event_code || row.Event === targetEv.name));
        if (!matchesEvent) return false;
      }
      if (q) {
        const hay = `${row.Name} ${row.ParticipantCode} ${row.Email} ${row.College} ${row.Event} ${row.CertificateID}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dbAllCandidateRows, selectedEventId, eventsByIdOrCode, recipientSearch]);

  const activeRows = useMemo(() => {
    if (dataSourceMode === 'csv') return csvData;
    return filteredDbRows.filter((r) => !excludedKeys[r._rowKey]);
  }, [dataSourceMode, csvData, filteredDbRows, excludedKeys]);

  const availableHeaders = useMemo(() => {
    if (dataSourceMode === 'csv') {
      return csvData.length > 0 ? Object.keys(csvData[0]) : [];
    }
    return [
      'Name',
      'ParticipantCode',
      'College',
      'Department',
      'Year',
      'Event',
      'EventCode',
      'Category',
      'Venue',
      'Date',
      'TeamName',
      'Position',
      'CertificateID',
      'Email',
      'Phone'
    ];
  }, [dataSourceMode, csvData]);

  useEffect(() => {
    if (previewIndex >= activeRows.length && activeRows.length > 0) {
      setPreviewIndex(0);
    }
  }, [activeRows.length, previewIndex]);

  // ---------------------------------------------------------------------------
  // 2. FABRIC CANVAS INITIALIZATION & LOCAL BROWSER PERSISTENCE
  // ---------------------------------------------------------------------------
  const syncLayerList = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const objs = canvas.getObjects().filter((o) => (o.type === 'text' && o.id) || o.isQrCode);
    const active = canvas.getActiveObject();
    setLayers(
      objs.map((o, idx) => ({
        uid: o._uid || `${o.id || 'layer'}-${idx}`,
        ref: o,
        label: o.isQrCode ? `QR: {${o.columnHeader}}` : o.text,
        isQrCode: Boolean(o.isQrCode)
      }))
    );
    setActiveLayerId(active ? (active._uid || active.id) : null);
  }, []);

  const syncActiveProperties = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (!active) {
      setActiveProps(null);
      setActiveLayerId(null);
      return;
    }
    setActiveLayerId(active._uid || active.id);
    if (active.type === 'text') {
      setActiveProps({
        kind: 'text',
        field: active.id,
        fontFamily: active.fontFamily || 'Arial',
        fontSize: Math.round(active.fontSize || 40),
        fill: active.fill || '#000000',
        fontWeight: active.fontWeight || 'normal',
        fontStyle: active.fontStyle || 'normal',
        originX: active.originX || 'center'
      });
    } else if (active.isQrCode) {
      setActiveProps({
        kind: 'qr',
        columnHeader: active.columnHeader || ''
      });
    } else {
      setActiveProps(null);
    }
  }, []);

  const saveCanvasToIdb = useCallback(() => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const json = canvas
      .getObjects()
      .filter((o) => o.id !== 'grid-line')
      .map((o) => o.toJSON(['id', 'isQrCode', 'columnHeader', '_uid']));
    idbSet('canvasObjects', json);
  }, []);

  const fitImageToScreen = useCallback((imgW, imgH) => {
    const canvas = fabricRef.current;
    if (!canvas || !imgW || !imgH) return;
    const cw = canvas.getWidth();
    const ch = canvas.getHeight();
    const padding = 28;
    const scale = Math.min((cw - padding) / imgW, (ch - padding) / imgH);
    const panX = (cw - imgW * scale) / 2;
    const panY = (ch - imgH * scale) / 2;
    canvas.setViewportTransform([scale, 0, 0, scale, panX, panY]);
    canvas.renderAll();
  }, []);

  const drawGrid = useCallback((enabled) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    canvas.getObjects().forEach((o) => {
      if (o.id === 'grid-line') canvas.remove(o);
    });
    if (!enabled || !canvas.backgroundImage) {
      canvas.renderAll();
      return;
    }
    const w = canvas.backgroundImage.width;
    const h = canvas.backgroundImage.height;
    for (let i = 0; i < w / GRID_SIZE; i++) {
      const line = new fabric.Line([i * GRID_SIZE, 0, i * GRID_SIZE, h], {
        stroke: '#38bdf8',
        strokeWidth: 1,
        selectable: false,
        evented: false,
        id: 'grid-line',
        opacity: 0.25
      });
      canvas.add(line);
      line.sendToBack();
    }
    for (let i = 0; i < h / GRID_SIZE; i++) {
      const line = new fabric.Line([0, i * GRID_SIZE, w, i * GRID_SIZE], {
        stroke: '#38bdf8',
        strokeWidth: 1,
        selectable: false,
        evented: false,
        id: 'grid-line',
        opacity: 0.25
      });
      canvas.add(line);
      line.sendToBack();
    }
    if (canvas.backgroundImage) canvas.backgroundImage.sendToBack();
    canvas.renderAll();
  }, []);

  const loadTemplateFromDataUrl = useCallback(
    (dataUrl, savedObjects = null) => {
      const canvas = fabricRef.current;
      if (!canvas || !dataUrl) return;

      const imgObj = new Image();
      imgObj.crossOrigin = 'anonymous';
      imgObj.onload = () => {
        canvas.clear();
        canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
        const imgInstance = new fabric.Image(imgObj, {
          selectable: false,
          evented: false,
          originX: 'left',
          originY: 'top'
        });
        canvas.setBackgroundImage(imgInstance, () => {
          fitImageToScreen(imgInstance.width, imgInstance.height);
          setHasTemplate(true);

          if (Array.isArray(savedObjects) && savedObjects.length > 0) {
            fabric.util.enlivenObjects(savedObjects, (enlivened) => {
              enlivened.forEach((obj, idx) => {
                if (!obj._uid) obj._uid = `${obj.id || 'obj'}-${Date.now()}-${idx}`;
                canvas.add(obj);
              });
              drawGrid(isGridRef.current);
              canvas.renderAll();
              syncLayerList();
              saveCanvasToIdb();
            });
          } else {
            drawGrid(isGridRef.current);
            syncLayerList();
            saveCanvasToIdb();
          }
        });
      };
      imgObj.src = dataUrl;
    },
    [fitImageToScreen, drawGrid, syncLayerList, saveCanvasToIdb]
  );

  useEffect(() => {
    isGridRef.current = isGridEnabled;
    drawGrid(isGridEnabled);
  }, [isGridEnabled, drawGrid]);

  useEffect(() => {
    try {
      localStorage.setItem(
        FORM_STORAGE_KEY,
        JSON.stringify({
          fileNamePattern,
          qrColumn,
          isQrEnabled,
          isGridEnabled,
          emailSubject,
          emailBody,
          emailSenderName,
          emailColumn
        })
      );
    } catch (_) {}
  }, [fileNamePattern, qrColumn, isQrEnabled, isGridEnabled, emailSubject, emailBody, emailSenderName, emailColumn]);

  useEffect(() => {
    if (!canvasElRef.current || !wrapperRef.current) return undefined;

    const canvas = new fabric.Canvas(canvasElRef.current, {
      selection: false,
      preserveObjectStacking: true,
      allowTouchScrolling: false
    });
    fabricRef.current = canvas;

    const resizeCanvas = () => {
      const wrapper = wrapperRef.current;
      if (!wrapper || !fabricRef.current) return;
      canvas.setWidth(Math.max(300, wrapper.clientWidth));
      canvas.setHeight(Math.max(300, wrapper.clientHeight));
      if (canvas.backgroundImage) {
        fitImageToScreen(canvas.backgroundImage.width, canvas.backgroundImage.height);
      } else {
        canvas.renderAll();
      }
    };
    resizeCanvas();

    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(wrapperRef.current);

    let isMouseDown = false;
    let isDragging = false;
    let lastPosX = 0;
    let lastPosY = 0;
    let dragStartX = 0;
    let dragStartY = 0;

    canvas.on('mouse:down', (opt) => {
      if (opt.target) {
        isDragging = false;
        isMouseDown = false;
        return;
      }
      isMouseDown = true;
      isDragging = false;
      const evt = opt.e;
      const cx = evt.touches ? evt.touches[0].clientX : evt.clientX;
      const cy = evt.touches ? evt.touches[0].clientY : evt.clientY;
      lastPosX = cx;
      lastPosY = cy;
      dragStartX = cx;
      dragStartY = cy;
    });

    canvas.on('mouse:move', (opt) => {
      if (!isMouseDown) return;
      const evt = opt.e;
      const cx = evt.touches ? evt.touches[0].clientX : evt.clientX;
      const cy = evt.touches ? evt.touches[0].clientY : evt.clientY;
      if (!isDragging) {
        if (Math.hypot(cx - dragStartX, cy - dragStartY) < 8) return;
        isDragging = true;
      }
      const vpt = canvas.viewportTransform;
      vpt[4] += cx - lastPosX;
      vpt[5] += cy - lastPosY;
      canvas.requestRenderAll();
      lastPosX = cx;
      lastPosY = cy;
    });

    canvas.on('mouse:up', () => {
      isMouseDown = false;
      isDragging = false;
    });

    canvas.on('mouse:wheel', (opt) => {
      let zoom = canvas.getZoom();
      zoom *= 0.999 ** opt.e.deltaY;
      zoom = Math.min(5, Math.max(0.1, zoom));
      canvas.zoomToPoint({ x: opt.e.offsetX, y: opt.e.offsetY }, zoom);
      opt.e.preventDefault();
      opt.e.stopPropagation();
    });

    canvas.on('object:moving', (options) => {
      if (!isGridRef.current) return;
      options.target.set({
        left: Math.round(options.target.left / GRID_SIZE) * GRID_SIZE,
        top: Math.round(options.target.top / GRID_SIZE) * GRID_SIZE
      });
    });

    const onSelect = () => {
      syncActiveProperties();
      syncLayerList();
    };
    const onMutate = () => {
      syncLayerList();
      saveCanvasToIdb();
    };

    canvas.on('selection:created', onSelect);
    canvas.on('selection:updated', onSelect);
    canvas.on('selection:cleared', onSelect);
    canvas.on('object:added', onMutate);
    canvas.on('object:modified', onMutate);
    canvas.on('object:removed', onMutate);
    canvas.on('text:changed', onMutate);

    (async () => {
      try {
        const rawForm = localStorage.getItem(FORM_STORAGE_KEY);
        if (rawForm) {
          const parsed = JSON.parse(rawForm);
          if (parsed.fileNamePattern) setFileNamePattern(parsed.fileNamePattern);
          if (parsed.qrColumn) setQrColumn(parsed.qrColumn);
          if (typeof parsed.isQrEnabled === 'boolean') setIsQrEnabled(parsed.isQrEnabled);
          if (typeof parsed.isGridEnabled === 'boolean') setIsGridEnabled(parsed.isGridEnabled);
          if (parsed.emailSubject) setEmailSubject(parsed.emailSubject);
          if (parsed.emailBody) setEmailBody(parsed.emailBody);
          if (parsed.emailSenderName) setEmailSenderName(parsed.emailSenderName);
          if (parsed.emailColumn) setEmailColumn(parsed.emailColumn);
        }
      } catch (_) {}

      const savedCsv = await idbGet('csvData');
      const savedCsvName = await idbGet('csvFileName');
      if (Array.isArray(savedCsv) && savedCsv.length > 0) {
        setCsvData(savedCsv);
        if (savedCsvName) setCsvFileName(savedCsvName);
      }

      const savedTplDataUrl = await idbGet('templateDataUrl');
      const savedTplName = await idbGet('templateFileName');
      const savedObjs = await idbGet('canvasObjects');

      const remotePublished = await fetchGlobalCertificateTemplate();
      if (remotePublished) {
        setPublishedMeta({
          updatedAt: remotePublished.updatedAt,
          updatedBy: remotePublished.updatedBy,
          templateName: remotePublished.templateName,
          unlockAt: remotePublished.unlockAt || DEFAULT_CERT_UNLOCK_AT
        });
        if (remotePublished.unlockAt) setUnlockAt(remotePublished.unlockAt);
        if (remotePublished.winners) setWinnersMap(remotePublished.winners);
        if (remotePublished.winnerTemplateImage) {
          setWinnerTemplateDataUrl(remotePublished.winnerTemplateImage);
          setWinnerTemplateFileName(remotePublished.winnerTemplateName || 'Winner Certificate Template');
          setWinnerCanvasObjects(remotePublished.winnerCanvasObjects || []);
        }
        if (remotePublished.canvasObjects) {
          setPartCanvasObjects(remotePublished.canvasObjects);
        }
      }

      if (savedTplDataUrl) {
        setTemplateDataUrl(savedTplDataUrl);
        if (savedTplName) setTemplateFileName(savedTplName);
        loadTemplateFromDataUrl(savedTplDataUrl, savedObjs);
      } else if (remotePublished?.templateImage) {
        setTemplateDataUrl(remotePublished.templateImage);
        setTemplateFileName(remotePublished.templateName || 'Official Certificate Template');
        if (remotePublished.fileNamePattern) setFileNamePattern(remotePublished.fileNamePattern);
        if (remotePublished.qrColumn) setQrColumn(remotePublished.qrColumn);
        loadTemplateFromDataUrl(remotePublished.templateImage, remotePublished.canvasObjects || []);
      }
    })();

    return () => {
      ro.disconnect();
      canvas.dispose();
      fabricRef.current = null;
    };
  }, [fitImageToScreen, loadTemplateFromDataUrl, saveCanvasToIdb, syncActiveProperties, syncLayerList]);

  // ---------------------------------------------------------------------------
  // 3. TEMPLATE & CSV FILE HANDLERS
  // ---------------------------------------------------------------------------
  const serializeCanvasLayers = () => {
    const canvas = fabricRef.current;
    if (!canvas) return [];
    return canvas
      .getObjects()
      .filter((o) => o.id !== 'grid-line')
      .map((o) => {
        const serialized = o.toJSON(['id', 'isQrCode', 'columnHeader', '_uid']);
        if (serialized.type === 'text' && serialized.id) {
          serialized.text = `{${serialized.id}}`;
        }
        return serialized;
      });
  };

  const handleSwitchTemplateSlot = (nextSlot) => {
    if (nextSlot === templateSlot) return;
    const currentObjs = serializeCanvasLayers();
    if (templateSlot === 'participation') {
      setPartCanvasObjects(currentObjs);
    } else {
      setWinnerCanvasObjects(currentObjs);
    }

    setTemplateSlot(nextSlot);
    const canvas = fabricRef.current;
    if (nextSlot === 'winner') {
      if (winnerTemplateDataUrl) {
        loadTemplateFromDataUrl(winnerTemplateDataUrl, winnerCanvasObjects);
      } else if (canvas) {
        canvas.clear();
        canvas.setBackgroundImage(null, canvas.renderAll.bind(canvas));
        setHasTemplate(false);
        setLayers([]);
        setActiveProps(null);
      }
    } else {
      if (templateDataUrl) {
        loadTemplateFromDataUrl(templateDataUrl, partCanvasObjects.length > 0 ? partCanvasObjects : currentObjs);
      } else if (canvas) {
        canvas.clear();
        canvas.setBackgroundImage(null, canvas.renderAll.bind(canvas));
        setHasTemplate(false);
        setLayers([]);
        setActiveProps(null);
      }
    }
  };

  const handleTemplateFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUrl = ev.target.result;
      if (templateSlot === 'winner') {
        setWinnerTemplateDataUrl(dataUrl);
        setWinnerTemplateFileName(file.name);
        setWinnerCanvasObjects([]);
        loadTemplateFromDataUrl(dataUrl, null);
        showToast(`Loaded WINNER template "${file.name}". Place fields and click "Save & Publish for Everyone"!`, 'success');
      } else {
        setTemplateDataUrl(dataUrl);
        setTemplateFileName(file.name);
        setPartCanvasObjects([]);
        await idbSet('templateDataUrl', dataUrl);
        await idbSet('templateFileName', file.name);
        loadTemplateFromDataUrl(dataUrl, null);
        showToast(`Loaded PARTICIPATION template "${file.name}". Place fields and click "Save & Publish for Everyone"!`, 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePublishForEveryone = async (overrideUnlockAt = null) => {
    const activeParticipationTpl = templateDataUrl || (await idbGet('templateDataUrl'));
    if (!activeParticipationTpl && !winnerTemplateDataUrl && Object.keys(winnersMap).length === 0) {
      showToast('Upload at least a certificate template image first.', 'warning');
      return;
    }

    const currentObjs = serializeCanvasLayers();
    const finalPartObjs = templateSlot === 'participation' ? currentObjs : partCanvasObjects;
    const finalWinnerObjs = templateSlot === 'winner' ? currentObjs : winnerCanvasObjects;
    if (templateSlot === 'participation') setPartCanvasObjects(currentObjs);
    else setWinnerCanvasObjects(currentObjs);

    // Sync any positionOverrides into winnersMap cleanly
    const mergedWinners = { ...winnersMap };
    dbAllCandidateRows.forEach((r) => {
      const wKey = makeWinnerLookupKey(r.ParticipantCode, r.EventCode);
      const pos = positionOverrides[r._rowKey] ?? r.Position;
      if (pos && pos.toLowerCase() !== 'participation') {
        mergedWinners[wKey] = {
          participantCode: r.ParticipantCode,
          eventCode: r.EventCode,
          position: pos
        };
      } else if (positionOverrides[r._rowKey]?.toLowerCase() === 'participation') {
        delete mergedWinners[wKey];
      }
    });
    setWinnersMap(mergedWinners);

    const targetUnlockAt = typeof overrideUnlockAt === 'string' ? overrideUnlockAt : unlockAt;

    setIsPublishingGlobal(true);
    const res = await saveGlobalCertificateTemplate({
      templateImage: activeParticipationTpl || null,
      templateName: templateFileName || 'SRISHTI 2.7 Official Certificate',
      canvasObjects: finalPartObjs,
      winnerTemplateImage: winnerTemplateDataUrl || null,
      winnerTemplateName: winnerTemplateFileName || 'SRISHTI 2.7 Winner Certificate',
      winnerCanvasObjects: finalWinnerObjs,
      winners: mergedWinners,
      unlockAt: targetUnlockAt || DEFAULT_CERT_UNLOCK_AT,
      fileNamePattern,
      qrColumn,
      updatedBy: currentStaff?.email || currentStaff?.name || 'admin'
    });
    setIsPublishingGlobal(false);

    if (res.ok) {
      setUnlockAt(res.template.unlockAt);
      setPublishedMeta({
        updatedAt: res.template.updatedAt,
        updatedBy: res.template.updatedBy,
        templateName: res.template.templateName,
        unlockAt: res.template.unlockAt
      });
      const lockedState = isCertificatePortalLocked(res.template);
      setStatusMessage(
        lockedState
          ? `Saved & published! Certificates locked until ${new Date(res.template.unlockAt).toLocaleString()}.`
          : 'Saved & published! Certificates are unlocked live for all participants.'
      );
      showToast('Certificate templates, winners & release schedule published!', 'success');
    } else {
      showToast(`Could not publish template: ${res.error}`, 'error');
    }
  };

  const handleLoadPublishedTemplate = async () => {
    const remote = await fetchGlobalCertificateTemplate();
    if (!remote) {
      showToast('No published certificate config found yet.', 'info');
      return;
    }
    if (remote.unlockAt) setUnlockAt(remote.unlockAt);
    if (remote.winners) setWinnersMap(remote.winners);
    if (remote.fileNamePattern) setFileNamePattern(remote.fileNamePattern);
    if (remote.qrColumn) setQrColumn(remote.qrColumn);
    setPartCanvasObjects(remote.canvasObjects || []);
    setWinnerCanvasObjects(remote.winnerCanvasObjects || []);
    setWinnerTemplateDataUrl(remote.winnerTemplateImage || '');
    setWinnerTemplateFileName(remote.winnerTemplateName || 'Winner Certificate Template');

    if (remote.templateImage) {
      setTemplateDataUrl(remote.templateImage);
      setTemplateFileName(remote.templateName || 'Official Certificate Template');
      await idbSet('templateDataUrl', remote.templateImage);
      await idbSet('templateFileName', remote.templateName || 'Official Certificate Template');
      if (templateSlot === 'participation') {
        loadTemplateFromDataUrl(remote.templateImage, remote.canvasObjects || []);
      }
    }
    if (templateSlot === 'winner' && remote.winnerTemplateImage) {
      loadTemplateFromDataUrl(remote.winnerTemplateImage, remote.winnerCanvasObjects || []);
    }

    setPublishedMeta({
      updatedAt: remote.updatedAt,
      updatedBy: remote.updatedBy,
      templateName: remote.templateName,
      unlockAt: remote.unlockAt || DEFAULT_CERT_UNLOCK_AT
    });
    showToast('Loaded live published certificate configuration.', 'success');
  };

  const handleCsvFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = new Uint8Array(ev.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        const parsed = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]]);
        if (parsed.length === 0) {
          showToast('Spreadsheet has no data rows.', 'error');
          return;
        }
        setCsvData(parsed);
        setCsvFileName(file.name);
        setDataSourceMode('csv');
        await idbSet('csvData', parsed);
        await idbSet('csvFileName', file.name);
        const cols = Object.keys(parsed[0]);
        if (cols.length > 0) {
          setQrColumn(cols[0]);
          const emailCol = cols.find((c) => /email|mail/i.test(c)) || cols[0];
          setEmailColumn(emailCol);
        }
        showToast(`Parsed ${parsed.length} rows from ${file.name}`, 'success');
      } catch (err) {
        console.error('Spreadsheet parse error:', err);
        showToast('Could not read CSV/Excel file.', 'error');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // ---------------------------------------------------------------------------
  // 4. CANVAS LAYER OPERATIONS
  // ---------------------------------------------------------------------------
  const addTextLayer = (fieldName) => {
    const canvas = fabricRef.current;
    if (!canvas || !canvas.backgroundImage) {
      showToast('Upload a certificate template image first.', 'warning');
      return;
    }
    const vpt = canvas.viewportTransform;
    const cx = (-vpt[4] + canvas.getWidth() / 2) / vpt[0];
    const cy = (-vpt[5] + canvas.getHeight() / 2) / vpt[3];

    const uid = `${fieldName}-${Date.now()}`;
    const text = new fabric.Text(`{${fieldName}}`, {
      left: cx,
      top: cy,
      fontFamily: 'Arial',
      fontSize: Math.round(42 / canvas.getZoom()),
      fill: '#0f172a',
      originX: 'center',
      originY: 'center',
      textAlign: 'center',
      id: fieldName,
      _uid: uid
    });
    canvas.add(text);
    canvas.setActiveObject(text);
    canvas.renderAll();
    syncLayerList();
    syncActiveProperties();
  };

  const addQrLayer = async (sourceCol) => {
    const canvas = fabricRef.current;
    if (!canvas || !canvas.backgroundImage) {
      showToast('Upload a certificate template image first.', 'warning');
      return;
    }
    const col = sourceCol || qrColumn;
    if (!col) {
      showToast('Select a QR source column first.', 'warning');
      return;
    }
    const vpt = canvas.viewportTransform;
    const cx = (-vpt[4] + canvas.getWidth() / 2) / vpt[0];
    const cy = (-vpt[5] + canvas.getHeight() / 2) / vpt[3];

    const dataUrl = await generateQrDataUrl(`{QR:${col}}`);
    const qrImg = new Image();
    qrImg.onload = () => {
      const uid = `qr-${col}-${Date.now()}`;
      const fabricImg = new fabric.Image(qrImg, {
        left: cx,
        top: cy,
        originX: 'center',
        originY: 'center',
        id: `qr-${col}`,
        _uid: uid,
        isQrCode: true,
        columnHeader: col
      });
      fabricImg.scaleToWidth(150 / canvas.getZoom());
      canvas.add(fabricImg);
      canvas.setActiveObject(fabricImg);
      canvas.renderAll();
      syncLayerList();
      syncActiveProperties();
    };
    qrImg.src = dataUrl;
  };

  const updateSelectedTextProp = (prop, value) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (!active || active.type !== 'text') return;

    if (prop === 'originX') {
      const center = active.getCenterPoint();
      active.set({ originX: value, textAlign: value });
      active.setPositionByOrigin(center, value, active.originY || 'center');
    } else {
      active.set(prop, value);
    }
    canvas.requestRenderAll();
    saveCanvasToIdb();
    syncActiveProperties();
  };

  const deleteSelectedLayer = () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const active = canvas.getActiveObject();
    if (!active) return;
    canvas.remove(active);
    canvas.discardActiveObject();
    canvas.renderAll();
    syncLayerList();
    syncActiveProperties();
    saveCanvasToIdb();
  };

  const handleZoom = (factor) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    let z = canvas.getZoom() * factor;
    z = Math.min(5, Math.max(0.1, z));
    canvas.setZoom(z);
    canvas.renderAll();
  };

  const handleResetZoom = () => {
    const canvas = fabricRef.current;
    if (!canvas || !canvas.backgroundImage) return;
    fitImageToScreen(canvas.backgroundImage.width, canvas.backgroundImage.height);
  };

  // ---------------------------------------------------------------------------
  // 5. PREVIEW & PLACEHOLDER RESTORE
  // ---------------------------------------------------------------------------
  const populateCanvasForRow = async (row) => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const qrPromises = [];

    canvas.getObjects().forEach((obj) => {
      if (obj.type === 'text' && obj.id) {
        const val = row[obj.id] !== undefined && row[obj.id] !== null ? String(row[obj.id]) : '';
        obj.set({ text: val });
      } else if (obj.isQrCode && obj.columnHeader) {
        const val = row[obj.columnHeader] !== undefined ? String(row[obj.columnHeader]) : '';
        qrPromises.push(
          generateQrDataUrl(val).then(
            (url) =>
              new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                  obj.setElement(img);
                  resolve();
                };
                img.src = url;
              })
          )
        );
      }
    });

    if (qrPromises.length > 0) await Promise.all(qrPromises);
    canvas.renderAll();
    syncLayerList();
  };

  const handlePreviewRow = async (targetIdx = previewIndex) => {
    const canvas = fabricRef.current;
    if (!canvas || !canvas.backgroundImage) {
      showToast('Upload a certificate template first.', 'warning');
      return;
    }
    if (activeRows.length === 0) {
      showToast('No recipient rows match the current filter.', 'warning');
      return;
    }
    const idx = Math.max(0, Math.min(targetIdx, activeRows.length - 1));
    setPreviewIndex(idx);
    await populateCanvasForRow(activeRows[idx]);
    setIsPreviewingRealData(true);
  };

  const handleRestorePlaceholders = async () => {
    const canvas = fabricRef.current;
    if (!canvas) return;
    const qrPromises = [];
    canvas.getObjects().forEach((obj) => {
      if (obj.type === 'text' && obj.id) {
        obj.set({ text: `{${obj.id}}` });
      } else if (obj.isQrCode && obj.columnHeader) {
        qrPromises.push(
          generateQrDataUrl(`{QR:${obj.columnHeader}}`).then(
            (url) =>
              new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                  obj.setElement(img);
                  resolve();
                };
                img.src = url;
              })
          )
        );
      }
    });
    if (qrPromises.length > 0) await Promise.all(qrPromises);
    canvas.renderAll();
    syncLayerList();
    setIsPreviewingRealData(false);
  };

  // ---------------------------------------------------------------------------
  // 6. BATCH CERTIFICATE GENERATION (ZIP DOWNLOAD)
  // ---------------------------------------------------------------------------
  const handleBatchGenerate = async () => {
    const canvas = fabricRef.current;
    if (!canvas || !canvas.backgroundImage) {
      showToast('Upload a certificate template image first.', 'warning');
      return;
    }
    if (activeRows.length === 0) {
      showToast('No recipients selected.', 'warning');
      return;
    }
    const designLayers = canvas.getObjects().filter((o) => (o.type === 'text' && o.id) || o.isQrCode);
    if (designLayers.length === 0) {
      showToast('Add at least one text field or QR code onto the template first.', 'warning');
      return;
    }

    setIsGenerating(true);
    setStatusMessage('Initializing certificate engine...');

    try {
      canvas.discardActiveObject();
      const wasGrid = isGridRef.current;
      if (wasGrid) drawGrid(false);

      const originalVpt = canvas.viewportTransform.slice();
      const origW = canvas.getWidth();
      const origH = canvas.getHeight();
      const bgW = canvas.backgroundImage.width;
      const bgH = canvas.backgroundImage.height;

      const originalTexts = new Map();
      canvas.getObjects().forEach((o) => {
        if (o.type === 'text' && o.id) originalTexts.set(o, o.text);
      });

      const zip = new JSZip();
      const pattern = fileNamePattern.trim() || `{${availableHeaders[0] || 'Name'}}_Certificate`;
      const results = [];

      canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      canvas.setWidth(bgW);
      canvas.setHeight(bgH);

      for (let i = 0; i < activeRows.length; i++) {
        const row = activeRows[i];
        setStatusMessage(`Rendering (${i + 1}/${activeRows.length}): ${row.Name || row.ParticipantCode || ''}...`);
        await new Promise((r) => setTimeout(r, 0));

        await populateCanvasForRow(row);
        const blob = await new Promise((r) => canvas.getElement().toBlob(r, 'image/png'));
        const dataUrl = canvas.toDataURL({ format: 'png', quality: 1.0 });
        const rawFname = applyTemplateTokens(pattern, row, availableHeaders) || `Certificate_${i + 1}`;
        const sanitized = rawFname.replace(/[^a-z0-9 \-_]/gi, '_').trim() || `Certificate_${i + 1}`;
        zip.file(`${sanitized}.png`, blob);
        results.push({ row, fileName: sanitized, dataUrl });
      }

      originalTexts.forEach((txt, obj) => obj.set({ text: txt }));
      canvas.setWidth(origW);
      canvas.setHeight(origH);
      canvas.setViewportTransform(originalVpt);
      if (wasGrid) drawGrid(true);
      canvas.renderAll();

      setStatusMessage('Packaging certificates.zip...');
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      saveAs(zipBlob, `srishti_certificates_${new Date().toISOString().slice(0, 10)}.zip`);
      setGeneratedCerts(results);

      setStatusMessage(`Done! ${activeRows.length} certificates downloaded as ZIP.`);
      showToast(`Generated & downloaded ${activeRows.length} certificates!`, 'success');
    } catch (err) {
      console.error('Certificate batch error:', err);
      setStatusMessage(`Error: ${err.message || 'Generation failed'}`);
      showToast(`Generation failed: ${err.message}`, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleResetWorkspace = async () => {
    if (!window.confirm('Clear the uploaded template image, placed layers, and cached CSV from this browser?')) {
      return;
    }
    localStorage.removeItem(FORM_STORAGE_KEY);
    await idbClear();
    const canvas = fabricRef.current;
    if (canvas) {
      canvas.clear();
      canvas.setBackgroundImage(null, canvas.renderAll.bind(canvas));
    }
    setHasTemplate(false);
    setTemplateFileName('');
    setTemplateDataUrl('');
    setCsvData([]);
    setCsvFileName('');
    setLayers([]);
    setActiveProps(null);
    setGeneratedCerts([]);
    setStatusMessage('');
    showToast('Certificate workspace reset.', 'info');
  };

  // ---------------------------------------------------------------------------
  // 7. GOOGLE OAUTH GMAIL DISPATCH (from bulk_certificate_generator)
  // ---------------------------------------------------------------------------
  const handleConnectGoogle = () => {
    const initClient = () => {
      try {
        tokenClientRef.current = window.google.accounts.oauth2.initTokenClient({
          client_id: '972249221035-787q8a3ijndkr71d5c42alj0jbca81b1.apps.googleusercontent.com',
          scope: 'https://www.googleapis.com/auth/gmail.send https://www.googleapis.com/auth/userinfo.email',
          callback: async (resp) => {
            if (resp.error) {
              showToast(`Google Auth failed: ${resp.error}`, 'error');
              return;
            }
            setGoogleAccessToken(resp.access_token);
            try {
              const info = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
                headers: { Authorization: `Bearer ${resp.access_token}` }
              }).then((r) => r.json());
              setGoogleUserEmail(info.email || 'Connected');
            } catch (_) {
              setGoogleUserEmail('Connected');
            }
          }
        });
        tokenClientRef.current.requestAccessToken({ prompt: 'consent' });
      } catch (_) {
        showToast('Could not initialize Google Sign-In.', 'error');
      }
    };

    if (window.google?.accounts?.oauth2) {
      initClient();
      return;
    }
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (!existing) {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = initClient;
      document.head.appendChild(s);
    } else {
      existing.addEventListener('load', initClient, { once: true });
    }
  };

  const handleSendBulkEmails = async () => {
    if (!googleAccessToken) {
      showToast('Connect your Google account first.', 'warning');
      return;
    }
    if (generatedCerts.length === 0) {
      showToast('Generate certificates first so PNG attachments are ready.', 'warning');
      return;
    }
    setIsSendingEmails(true);
    let sent = 0;
    let failed = 0;

    for (let i = 0; i < generatedCerts.length; i++) {
      const cert = generatedCerts[i];
      const recipient = String(cert.row[emailColumn] || '').trim();
      if (!recipient) {
        failed++;
        continue;
      }
      setEmailStatus(`Sending (${i + 1}/${generatedCerts.length}) to ${recipient}...`);
      const subj = applyTemplateTokens(emailSubject, cert.row, availableHeaders) || 'Your SRISHTI 2.7 Certificate';
      const body = applyTemplateTokens(emailBody, cert.row, availableHeaders);
      const rawBase64 = cert.dataUrl.split(',')[1];
      const mime = buildMimeMessage(googleUserEmail, emailSenderName, recipient, subj, body, rawBase64, `${cert.fileName}.png`);
      const raw = base64urlEncode(mime);

      try {
        const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${googleAccessToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ raw })
        });
        if (res.ok) sent++;
        else failed++;
      } catch (_) {
        failed++;
      }
      await new Promise((r) => setTimeout(r, 750));
    }

    setEmailStatus(`Completed! Sent: ${sent}, Failed/Skipped: ${failed}`);
    setIsSendingEmails(false);
    showToast(`Email dispatch finished: ${sent} sent, ${failed} failed`, sent > 0 ? 'success' : 'warning');
  };

  // ---------------------------------------------------------------------------
  // RENDER
  // ---------------------------------------------------------------------------
  return (
    <div className="cert-studio-root">
      {/* Top Control Header */}
      <div className="cert-topbar">
        <div className="cert-topbar-left">
          <h2 className="cert-topbar-title">
            <FiAward style={{ color: '#38bdf8' }} />
            <span>Bulk Certificate Studio</span>
          </h2>
          <p className="cert-topbar-sub">
            Reads participant & event details directly from your existing database (read-only) to design, preview, and bulk-export certificates.
          </p>
        </div>

        <div className="cert-topbar-actions">
          <div className="cert-mode-pills">
            <button
              type="button"
              className={`cert-mode-pill ${subView === 'studio' ? 'active' : ''}`}
              onClick={() => setSubView('studio')}
            >
              <FiLayers /> Studio
            </button>
            <button
              type="button"
              className={`cert-mode-pill ${subView === 'recipients' ? 'active' : ''}`}
              onClick={() => setSubView('recipients')}
            >
              <FiCheckCircle /> Recipients ({activeRows.length})
            </button>
          </div>

          {onRefreshDb && (
            <button
              type="button"
              className="cert-btn cert-btn-ghost"
              onClick={onRefreshDb}
              disabled={isDataLoading}
              title="Refresh participant & registration data from Supabase"
            >
              <FiRefreshCw className={isDataLoading ? 'spin' : ''} /> Refresh Data
            </button>
          )}
          <button
            type="button"
            className="cert-btn cert-btn-sky"
            onClick={() => handlePublishForEveryone()}
            disabled={(!hasTemplate && !templateDataUrl && !winnerTemplateDataUrl) || isPublishingGlobal}
            title="Save participation & winner templates, winner awards, and lock schedule globally"
          >
            <FiSave /> {isPublishingGlobal ? 'Publishing...' : 'Save & Publish for Everyone'}
          </button>
          <button type="button" className="cert-btn cert-btn-danger" onClick={handleResetWorkspace}>
            <FiRotateCcw /> Reset Canvas
          </button>
        </div>
      </div>

      {/* Template Slot Switcher & Release Lock Schedule Bar */}
      <div className="cert-db-banner ok" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div className="cert-mode-pills">
            <button
              type="button"
              className={`cert-mode-pill ${templateSlot === 'participation' ? 'active' : ''}`}
              onClick={() => handleSwitchTemplateSlot('participation')}
            >
              Participation Template
            </button>
            <button
              type="button"
              className={`cert-mode-pill ${templateSlot === 'winner' ? 'active' : ''}`}
              onClick={() => handleSwitchTemplateSlot('winner')}
            >
              🏆 Winner / Merit Template
            </button>
          </div>
          <span style={{ fontSize: '0.76rem', color: '#cbd5e1' }}>
            {isCertificatePortalLocked({ unlockAt })
              ? `🔒 Locked until ${new Date(unlockAt).toLocaleString()} (${Object.keys(winnersMap).length} winners assigned)`
              : `🔓 Unlocked live (${Object.keys(winnersMap).length} winners assigned)`}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="cert-btn cert-btn-ghost"
            onClick={() => {
              setUnlockAt(DEFAULT_CERT_UNLOCK_AT);
              handlePublishForEveryone(DEFAULT_CERT_UNLOCK_AT);
            }}
            title="Lock participant certificates until Jan 8, 2027 5:00 PM IST"
          >
            Lock Until Jan 8, 5 PM
          </button>
          <button
            type="button"
            className="cert-btn cert-btn-ghost"
            onClick={() => {
              const nowIso = new Date(Date.now() - 60_000).toISOString();
              setUnlockAt(nowIso);
              handlePublishForEveryone(nowIso);
            }}
            title="Unlock certificates immediately"
          >
            Unlock Now
          </button>
          {publishedMeta && (
            <button type="button" className="cert-btn cert-btn-ghost" onClick={handleLoadPublishedTemplate}>
              Reload Published
            </button>
          )}
        </div>
      </div>

      {/* Source Selector & Read-Only Connected Database Filters */}
      <div className="cert-db-filter-bar">
        <div className="cert-field-group">
          <span className="cert-field-label">Data Source</span>
          <div className="cert-mode-pills" style={{ width: '100%' }}>
            <button
              type="button"
              className={`cert-mode-pill ${dataSourceMode === 'database' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => setDataSourceMode('database')}
            >
              <FiDatabase /> Connected DB
            </button>
            <button
              type="button"
              className={`cert-mode-pill ${dataSourceMode === 'csv' ? 'active' : ''}`}
              style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => setDataSourceMode('csv')}
            >
              <FiUploadCloud /> CSV / Excel
            </button>
          </div>
        </div>

        {dataSourceMode === 'database' ? (
          <>
            <div className="cert-field-group">
              <span className="cert-field-label">Event Scope</span>
              <select
                className="cert-select"
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
              >
                <option value="all">All Events</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name || ev.label} ({ev.event_code})
                  </option>
                ))}
              </select>
            </div>

            <div className="cert-field-group">
              <span className="cert-field-label">Filter Registered / Attended</span>
              <select
                className="cert-select"
                value={eligibilityFilter}
                onChange={(e) => setEligibilityFilter(e.target.value)}
              >
                <option value="event_attended">Event Attended Only ({eventAttendance.length})</option>
                <option value="gate_checked_in">Gate Checked-In Only ({arrivalCheckins.length})</option>
                <option value="verified_registrations">Verified / Paid Registrations</option>
                <option value="all_registrations">All Registrations ({registrations.length})</option>
                <option value="all_participants">All Participants ({participants.length})</option>
              </select>
            </div>

            <div className="cert-field-group">
              <span className="cert-field-label">Default Position / Award</span>
              <select
                className="cert-select"
                value={defaultPosition}
                onChange={(e) => setDefaultPosition(e.target.value)}
              >
                {POSITION_PRESETS.map((pos) => (
                  <option key={pos} value={pos}>{pos}</option>
                ))}
              </select>
            </div>
          </>
        ) : (
          <div className="cert-field-group" style={{ gridColumn: 'span 3' }}>
            <span className="cert-field-label">Upload Excel / CSV File (1st row = column headers)</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <button
                type="button"
                className="cert-btn cert-btn-sky"
                onClick={() => csvInputRef.current?.click()}
              >
                <FiUploadCloud /> {csvFileName ? `Loaded: ${csvFileName} (${csvData.length} rows)` : 'Choose CSV / XLSX File'}
              </button>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                style={{ display: 'none' }}
                onChange={(e) => handleCsvFile(e.target.files?.[0])}
              />
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* VIEW 1: INTERACTIVE STUDIO (CANVAS + CONTROLS) */}
      {/* ===================================================================== */}
      {subView === 'studio' && (
        <div className="cert-studio-workspace">
          {/* Left Main Canvas */}
          <div className="cert-canvas-stage">
            <div className="cert-canvas-hud-top">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.78rem', color: '#a1a1aa' }}>
                <span style={{ color: '#ffffff', fontWeight: 700 }}>
                  {hasTemplate ? templateFileName || 'Template Loaded' : 'No Template'}
                </span>
                <span>•</span>
                <span>
                  {activeRows.length} {dataSourceMode === 'database' ? 'DB' : 'CSV'} recipient{activeRows.length === 1 ? '' : 's'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <button
                  type="button"
                  className="cert-btn cert-btn-ghost"
                  style={{ padding: '0.35rem 0.55rem' }}
                  onClick={() => handlePreviewRow(Math.max(0, previewIndex - 1))}
                  disabled={activeRows.length === 0 || !hasTemplate}
                  title="Previous recipient"
                >
                  <FiChevronLeft />
                </button>
                <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono)', color: '#e4e4e7', minWidth: '88px', textAlign: 'center' }}>
                  {activeRows.length > 0 ? `Row ${previewIndex + 1} / ${activeRows.length}` : '0 rows'}
                </span>
                <button
                  type="button"
                  className="cert-btn cert-btn-ghost"
                  style={{ padding: '0.35rem 0.55rem' }}
                  onClick={() => handlePreviewRow(Math.min(activeRows.length - 1, previewIndex + 1))}
                  disabled={activeRows.length === 0 || !hasTemplate}
                  title="Next recipient"
                >
                  <FiChevronRight />
                </button>

                {isPreviewingRealData ? (
                  <button
                    type="button"
                    className="cert-btn cert-btn-sky"
                    style={{ padding: '0.35rem 0.7rem', fontSize: '0.74rem' }}
                    onClick={handleRestorePlaceholders}
                  >
                    Show {'{Placeholders}'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="cert-btn cert-btn-sky"
                    style={{ padding: '0.35rem 0.7rem', fontSize: '0.74rem' }}
                    onClick={() => handlePreviewRow(previewIndex)}
                    disabled={!hasTemplate || activeRows.length === 0}
                  >
                    <FiEye /> Preview Row
                  </button>
                )}
              </div>
            </div>

            <div ref={wrapperRef} className="cert-canvas-wrapper">
              <canvas ref={canvasElRef} aria-label="Certificate design canvas" />
              {!hasTemplate && (
                <div className="cert-canvas-empty">
                  <FiUploadCloud size={42} style={{ color: '#38bdf8' }} />
                  <div style={{ fontSize: '1rem', fontWeight: 700, color: '#e4e4e7' }}>
                    Upload a Certificate Template Image
                  </div>
                  <div style={{ fontSize: '0.8rem', maxWidth: '340px' }}>
                    Drop or upload your PNG/JPG certificate background on the right, then click fields like <code>{'{Name}'}</code> and <code>QR</code> to position them.
                  </div>
                </div>
              )}
            </div>

            <div className="cert-zoom-controls">
              <button type="button" className="cert-zoom-btn" onClick={() => handleZoom(1.15)} title="Zoom In">+</button>
              <button type="button" className="cert-zoom-btn" onClick={handleResetZoom} title="Fit to Screen">⟲</button>
              <button type="button" className="cert-zoom-btn" onClick={() => handleZoom(0.87)} title="Zoom Out">−</button>
            </div>
          </div>

          {/* Right Control Sidebar */}
          <div className="cert-sidebar">
            {/* Step 1: Upload Template */}
            <div className="cert-step-card">
              <div className="cert-step-header">
                <h3 className="cert-step-title">
                  <span className="cert-step-badge">1</span>
                  Certificate Template
                </h3>
              </div>

              <div
                className="cert-dropzone"
                onClick={() => templateInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.add('dragover');
                }}
                onDragLeave={(e) => e.currentTarget.classList.remove('dragover')}
                onDrop={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.remove('dragover');
                  handleTemplateFile(e.dataTransfer.files?.[0]);
                }}
              >
                <FiUploadCloud size={20} style={{ color: '#38bdf8' }} />
                {hasTemplate ? (
                  <span>
                    Loaded: <strong style={{ color: '#38bdf8' }}>{templateFileName}</strong> (click to replace)
                  </span>
                ) : (
                  <span>Drag & drop PNG/JPG template or <strong>browse</strong></span>
                )}
                <input
                  ref={templateInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={(e) => handleTemplateFile(e.target.files?.[0])}
                />
              </div>
            </div>

            {/* Step 2: Tools */}
            <div className="cert-step-card">
              <div className="cert-step-header">
                <h3 className="cert-step-title">
                  <span className="cert-step-badge">2</span>
                  Alignment Tools
                </h3>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer', fontSize: '0.82rem' }}>
                <input
                  type="checkbox"
                  checked={isGridEnabled}
                  onChange={(e) => setIsGridEnabled(e.target.checked)}
                />
                <FiGrid style={{ color: '#38bdf8' }} />
                <span>Snap to 40px Grid</span>
              </label>
            </div>

            {/* Step 3: QR Code Generator */}
            <div className="cert-step-card">
              <div className="cert-step-header">
                <h3 className="cert-step-title">
                  <span className="cert-step-badge">3</span>
                  QR Code Generator
                </h3>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer', fontSize: '0.82rem' }}>
                <input
                  type="checkbox"
                  checked={isQrEnabled}
                  onChange={(e) => setIsQrEnabled(e.target.checked)}
                />
                <span>Enable QR Code Layer</span>
              </label>

              {isQrEnabled && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.25rem' }}>
                  <span className="cert-field-label">QR Source Column</span>
                  <select
                    className="cert-select"
                    value={qrColumn}
                    onChange={(e) => setQrColumn(e.target.value)}
                  >
                    {availableHeaders.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="cert-btn cert-btn-sky"
                    onClick={() => addQrLayer(qrColumn)}
                  >
                    <FiPlus /> Add QR Code to Canvas
                  </button>
                </div>
              )}
            </div>

            {/* Step 4: Dynamic Fields */}
            <div className="cert-step-card">
              <div className="cert-step-header">
                <h3 className="cert-step-title">
                  <span className="cert-step-badge">4</span>
                  Dynamic Fields
                </h3>
              </div>
              {availableHeaders.length === 0 ? (
                <p style={{ fontSize: '0.76rem', color: '#71717a', margin: 0 }}>
                  Upload a CSV/Excel file or switch to Connected DB to see available fields.
                </p>
              ) : (
                <div className="cert-fields-wrap">
                  {availableHeaders.map((h) => (
                    <button
                      key={h}
                      type="button"
                      className="cert-field-chip"
                      onClick={() => addTextLayer(h)}
                    >
                      + {`{${h}}`}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Step 5: Active Layers */}
            {layers.length > 0 && (
              <div className="cert-step-card">
                <div className="cert-step-header">
                  <h3 className="cert-step-title">
                    <span className="cert-step-badge">5</span>
                    Active Layers ({layers.length})
                  </h3>
                </div>
                <div className="cert-layers-list">
                  {layers.map((layer) => {
                    const isSelected = activeLayerId === (layer.ref._uid || layer.ref.id);
                    return (
                      <button
                        key={layer.uid}
                        type="button"
                        className={`cert-layer-btn ${isSelected ? 'active' : ''}`}
                        onClick={() => {
                          const canvas = fabricRef.current;
                          if (!canvas) return;
                          canvas.setActiveObject(layer.ref);
                          canvas.renderAll();
                          syncActiveProperties();
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {layer.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 6: Selected Layer Properties */}
            {activeProps && (
              <div className="cert-step-card active-prop">
                <div className="cert-step-header">
                  <h3 className="cert-step-title" style={{ color: '#38bdf8' }}>
                    {activeProps.kind === 'qr' ? 'Edit QR Code Layer' : `Edit {${activeProps.field}}`}
                  </h3>
                </div>

                {activeProps.kind === 'text' ? (
                  <>
                    <div className="cert-field-group">
                      <span className="cert-field-label">Font Family</span>
                      <select
                        className="cert-select"
                        value={activeProps.fontFamily}
                        onChange={(e) => updateSelectedTextProp('fontFamily', e.target.value)}
                      >
                        {FONT_OPTIONS.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      <div className="cert-field-group">
                        <span className="cert-field-label">Size (px)</span>
                        <input
                          type="number"
                          className="cert-input"
                          value={activeProps.fontSize}
                          min={8}
                          max={300}
                          onChange={(e) => updateSelectedTextProp('fontSize', Math.max(8, parseInt(e.target.value, 10) || 24))}
                        />
                      </div>
                      <div className="cert-field-group">
                        <span className="cert-field-label">Color</span>
                        <input
                          type="color"
                          className="cert-input"
                          style={{ height: '36px', padding: '2px 4px', cursor: 'pointer' }}
                          value={activeProps.fill}
                          onChange={(e) => updateSelectedTextProp('fill', e.target.value)}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      <button
                        type="button"
                        className={`cert-btn ${activeProps.fontWeight === 'bold' ? 'cert-btn-sky' : 'cert-btn-ghost'}`}
                        onClick={() =>
                          updateSelectedTextProp('fontWeight', activeProps.fontWeight === 'bold' ? 'normal' : 'bold')
                        }
                      >
                        <strong>B</strong> Bold
                      </button>
                      <button
                        type="button"
                        className={`cert-btn ${activeProps.fontStyle === 'italic' ? 'cert-btn-sky' : 'cert-btn-ghost'}`}
                        onClick={() =>
                          updateSelectedTextProp('fontStyle', activeProps.fontStyle === 'italic' ? 'normal' : 'italic')
                        }
                      >
                        <em>I</em> Italic
                      </button>
                    </div>

                    <div className="cert-field-group">
                      <span className="cert-field-label">Alignment (Origin)</span>
                      <select
                        className="cert-select"
                        value={activeProps.originX}
                        onChange={(e) => updateSelectedTextProp('originX', e.target.value)}
                      >
                        <option value="left">Left (Expand Right)</option>
                        <option value="center">Center (Balanced)</option>
                        <option value="right">Right (Expand Left)</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="cert-field-group">
                    <span className="cert-field-label">QR Data Field</span>
                    <input className="cert-input" readOnly value={`{${activeProps.columnHeader}}`} />
                  </div>
                )}

                <button type="button" className="cert-btn cert-btn-danger" onClick={deleteSelectedLayer}>
                  <FiTrash2 /> Delete Layer
                </button>
              </div>
            )}

            {/* Step 7: Export & Download ZIP */}
            <div className="cert-step-card">
              <div className="cert-step-header">
                <h3 className="cert-step-title">
                  <span className="cert-step-badge">6</span>
                  Generate & Download
                </h3>
              </div>

              <div className="cert-field-group">
                <span className="cert-field-label">Filename Pattern</span>
                <input
                  className="cert-input"
                  value={fileNamePattern}
                  onChange={(e) => setFileNamePattern(e.target.value)}
                  placeholder="{ParticipantCode}_{Name}_Cert"
                />
              </div>

              <button
                type="button"
                className="cert-btn cert-btn-sky"
                disabled={(!hasTemplate && !templateDataUrl && !winnerTemplateDataUrl) || isPublishingGlobal}
                onClick={() => handlePublishForEveryone()}
              >
                <FiSave />
                {isPublishingGlobal ? 'Publishing...' : 'Save & Publish for Everyone'}
              </button>

              <button
                type="button"
                className="cert-btn cert-btn-success"
                disabled={isGenerating || !hasTemplate || activeRows.length === 0}
                onClick={handleBatchGenerate}
              >
                <FiDownload />
                {isGenerating ? 'Generating...' : `Generate ${activeRows.length} & Download ZIP`}
              </button>

              {statusMessage && (
                <div style={{ fontSize: '0.76rem', color: '#38bdf8', fontFamily: 'var(--font-mono)', lineHeight: 1.4 }}>
                  {statusMessage}
                </div>
              )}

              {generatedCerts.length > 0 && (
                <button
                  type="button"
                  className="cert-btn cert-btn-sky"
                  onClick={() => setShowEmailPanel((v) => !v)}
                >
                  <FiMail /> {showEmailPanel ? 'Hide Email Dispatch' : `Email ${generatedCerts.length} Certificates`}
                </button>
              )}
            </div>

            {/* Step 8: Optional Gmail API Dispatch */}
            {showEmailPanel && generatedCerts.length > 0 && (
              <div className="cert-step-card active-prop">
                <div className="cert-step-header">
                  <h3 className="cert-step-title" style={{ color: '#34d399' }}>
                    <FiMail /> Send via Gmail
                  </h3>
                </div>

                {!googleAccessToken ? (
                  <button type="button" className="cert-btn cert-btn-primary" onClick={handleConnectGoogle}>
                    Connect Google Account
                  </button>
                ) : (
                  <div style={{ fontSize: '0.76rem', color: '#34d399', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Connected: {googleUserEmail}</span>
                    <button
                      type="button"
                      className="cert-btn cert-btn-ghost"
                      style={{ padding: '0.25rem 0.5rem', fontSize: '0.7rem' }}
                      onClick={() => {
                        setGoogleAccessToken(null);
                        setGoogleUserEmail('');
                      }}
                    >
                      Disconnect
                    </button>
                  </div>
                )}

                <div className="cert-field-group">
                  <span className="cert-field-label">Email Column</span>
                  <select className="cert-select" value={emailColumn} onChange={(e) => setEmailColumn(e.target.value)}>
                    {availableHeaders.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>

                <div className="cert-field-group">
                  <span className="cert-field-label">Sender Name</span>
                  <input className="cert-input" value={emailSenderName} onChange={(e) => setEmailSenderName(e.target.value)} />
                </div>

                <div className="cert-field-group">
                  <span className="cert-field-label">Subject</span>
                  <input className="cert-input" value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} />
                </div>

                <div className="cert-field-group">
                  <span className="cert-field-label">Message Body</span>
                  <textarea className="cert-textarea" rows={4} value={emailBody} onChange={(e) => setEmailBody(e.target.value)} />
                </div>

                <button
                  type="button"
                  className="cert-btn cert-btn-primary"
                  disabled={!googleAccessToken || isSendingEmails}
                  onClick={handleSendBulkEmails}
                >
                  <FiMail /> {isSendingEmails ? 'Sending...' : `Send to ${generatedCerts.length} Recipients`}
                </button>
                {emailStatus && (
                  <div style={{ fontSize: '0.74rem', color: '#a1a1aa' }}>{emailStatus}</div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: RECIPIENTS LIST & POSITION EDITOR */}
      {/* ===================================================================== */}
      {subView === 'recipients' && (
        <div className="cert-panel-card">
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', color: '#ffffff' }}>
                Recipients from Database ({activeRows.length} selected of {dataSourceMode === 'csv' ? csvData.length : filteredDbRows.length})
              </h3>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#a1a1aa' }}>
                Pulled read-only from participants, registrations, gate check-ins, and event attendance.
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <div style={{ position: 'relative', minWidth: '220px' }}>
                <FiSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#71717a' }} />
                <input
                  className="cert-input"
                  style={{ paddingLeft: '2rem' }}
                  placeholder="Search recipient, code, event..."
                  value={recipientSearch}
                  onChange={(e) => setRecipientSearch(e.target.value)}
                />
              </div>
              {dataSourceMode === 'database' && (
                <>
                  <button
                    type="button"
                    className="cert-btn cert-btn-ghost"
                    onClick={() => setExcludedKeys({})}
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    className="cert-btn cert-btn-ghost"
                    onClick={() => {
                      const next = {};
                      filteredDbRows.forEach((r) => {
                        next[r._rowKey] = true;
                      });
                      setExcludedKeys(next);
                    }}
                  >
                    Deselect All
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="cert-table-wrap">
            <table className="cert-table">
              <thead>
                <tr>
                  {dataSourceMode === 'database' && <th>Include</th>}
                  <th>Recipient</th>
                  <th>Code / College</th>
                  <th>Event</th>
                  {dataSourceMode === 'database' && <th>Verification</th>}
                  <th>Position / Award</th>
                  <th>Preview</th>
                </tr>
              </thead>
              <tbody>
                {(dataSourceMode === 'csv' ? csvData : filteredDbRows).map((row, idx) => {
                  const key = row._rowKey || `csv-${idx}`;
                  const isIncluded = dataSourceMode === 'csv' || !excludedKeys[key];
                  return (
                    <tr key={key} style={{ opacity: isIncluded ? 1 : 0.45 }}>
                      {dataSourceMode === 'database' && (
                        <td>
                          <input
                            type="checkbox"
                            checked={isIncluded}
                            onChange={(e) =>
                              setExcludedKeys((prev) => ({
                                ...prev,
                                [key]: !e.target.checked
                              }))
                            }
                          />
                        </td>
                      )}
                      <td>
                        <div style={{ fontWeight: 700, color: '#ffffff' }}>{row.Name || row.name}</div>
                        <div style={{ fontSize: '0.72rem', color: '#71717a' }}>{row.Email || ''}</div>
                      </td>
                      <td>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: '#38bdf8' }}>
                          {row.ParticipantCode || '—'}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: '#71717a' }}>{row.College || ''}</div>
                      </td>
                      <td>{row.Event || '—'}</td>
                      {dataSourceMode === 'database' && (
                        <td>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                            <span className={`cert-badge ${row._eventAttended ? 'ok' : 'warn'}`}>
                              {row._eventAttended ? 'Attended' : 'No Event Scan'}
                            </span>
                            <span className={`cert-badge ${row._gateCheckedIn ? 'ok' : 'warn'}`}>
                              {row._gateCheckedIn ? 'Gate In' : 'No Gate'}
                            </span>
                          </div>
                        </td>
                      )}
                      <td>
                        {dataSourceMode === 'database' ? (
                          <select
                            className="cert-select"
                            style={{ minWidth: '155px', padding: '0.35rem 0.55rem', fontSize: '0.76rem' }}
                            value={row.Position}
                            onChange={(e) => {
                              const nextPos = e.target.value;
                              const wKey = makeWinnerLookupKey(row.ParticipantCode, row.EventCode);
                              setPositionOverrides((prev) => ({
                                ...prev,
                                [key]: nextPos
                              }));
                              setWinnersMap((prev) => {
                                const next = { ...prev };
                                if (nextPos && nextPos.toLowerCase() !== 'participation') {
                                  next[wKey] = {
                                    participantCode: row.ParticipantCode,
                                    eventCode: row.EventCode,
                                    position: nextPos
                                  };
                                } else {
                                  delete next[wKey];
                                }
                                return next;
                              });
                            }}
                          >
                            {POSITION_PRESETS.map((pos) => (
                              <option key={pos} value={pos}>{pos}</option>
                            ))}
                          </select>
                        ) : (
                          <span>{row.Position || '—'}</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="cert-btn cert-btn-sky"
                          style={{ padding: '0.35rem 0.65rem', fontSize: '0.72rem' }}
                          onClick={async () => {
                            setSubView('studio');
                            const activeIdx = activeRows.findIndex((r) => (r._rowKey || r) === (row._rowKey || row));
                            if (activeIdx >= 0) await handlePreviewRow(activeIdx);
                          }}
                        >
                          <FiEye /> Canvas
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {(dataSourceMode === 'csv' ? csvData : filteredDbRows).length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: '#71717a' }}>
                      No recipients match your current filter. Try changing the Event Scope or Filter above.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
