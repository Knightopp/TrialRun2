import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { fabric } from 'fabric';
import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import QRCode from 'qrcode';
import {
  FiAward, FiDatabase, FiUploadCloud, FiGrid, FiPlus, FiTrash2,
  FiDownload, FiEye, FiRefreshCw, FiUsers,
  FiSearch, FiMail, FiLayers, FiChevronLeft, FiChevronRight,
  FiChevronDown, FiChevronUp, FiRotateCcw, FiSave, FiSend,
  FiX, FiAlertTriangle, FiFolder
} from 'react-icons/fi';
import {
  DEFAULT_CERT_UNLOCK_AT,
  makeWinnerLookupKey,
  isCertificatePortalLocked,
  fetchGlobalCertificateTemplate,
  saveGlobalCertificateTemplate
} from '../utils/certificateTemplateStore';
import {
  generateEventCertificatePng,
  renderFromAdminTemplate
} from '../utils/certificateCardGenerator';
import {
  sanitizeFilePart,
  expandDbCandidateRows,
  normalizeCsvRows,
  groupRowsByEventAndTeam,
  buildTeamEmailContent,
  buildMultipartEmailMime,
  utf8ToBase64Url,
  applyTemplateTokens
} from '../utils/certificateGrouping';
import { supabase } from '../supabaseClient';
import { MAIN_BASE_URL } from '../utils/appHosts';
import './CertificateGenerator.css';

const DB_NAME = 'SmartCertGeneratorDB';
const STORE_NAME = 'AppStateStore';
const FORM_STORAGE_KEY = 'srishti_cert_generator_form_state';
const SENT_BUNDLES_STORAGE_KEY = 'srishti_cert_sent_bundles_v1';
const GRID_SIZE = 40;

const DEFAULT_TEAM_EMAIL_SUBJECT = 'SRISHTI 2.7 Certificates — {Event} ({TeamName})';
const DEFAULT_TEAM_EMAIL_BODY =
  'Hello {LeaderName},\n\nCongratulations on participating in {Event} at SRISHTI 2.7!\nPlease find attached all {MemberCount} official certificate(s) for {TeamName}:\n\n{MemberList}\n\nPlease share each teammate\'s certificate with them.\n\nWarm regards,\nSRISHTI 2.7 Team\nSt Thomas College, Thrissur';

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

function loadSentBundles() {
  try {
    const raw = localStorage.getItem(SENT_BUNDLES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function formatSentTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (_) {
    return '';
  }
}

function getSiteCertEndpoint() {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    // Avoid 308 redirect from apex srishti27.in -> www.srishti27.in (browsers block CORS preflight redirects)
    // and route register.srishti27.in to the main Vercel project where SRISHTI_GMAIL_APP_PASSWORD is set.
    if (host === 'www.srishti27.in' || host === 'srishti2-7.vercel.app') {
      return '/api/send_certificates';
    }
    if (host === 'srishti27.in' || host === 'register.srishti27.in') {
      return 'https://www.srishti27.in/api/send_certificates';
    }
    if (host === 'localhost' || host === '127.0.0.1') {
      return '/api/send_certificates';
    }
  }
  const raw = (MAIN_BASE_URL || 'https://www.srishti27.in').replace(/\/+$/, '');
  const normalized = raw === 'https://srishti27.in' ? 'https://www.srishti27.in' : raw;
  return `${normalized}/api/send_certificates`;
}

function reencodePngToJpegBase64(base64Png, maxWidth = 1800, quality = 0.88) {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !base64Png) {
      resolve({ contentBase64: base64Png, mimeType: 'image/png', ext: '.png' });
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ contentBase64: base64Png, mimeType: 'image/png', ext: '.png' });
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const jpgUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({
          contentBase64: jpgUrl.split(',')[1] || base64Png,
          mimeType: 'image/jpeg',
          ext: '.jpg'
        });
      } catch (_) {
        resolve({ contentBase64: base64Png, mimeType: 'image/png', ext: '.png' });
      }
    };
    img.onerror = () => resolve({ contentBase64: base64Png, mimeType: 'image/png', ext: '.png' });
    img.src = `data:image/png;base64,${base64Png}`;
  });
}

async function prepareAttachmentsForSiteMailer(attachments, maxTotalChars = 3_200_000) {
  const initialTotal = attachments.reduce((sum, a) => sum + String(a.base64Png || '').length, 0);
  if (initialTotal <= maxTotalChars) {
    return attachments.map((a) => ({
      filename: a.fileName,
      contentBase64: a.base64Png,
      mimeType: 'image/png'
    }));
  }

  // Gently compress large multi-member bundles so they stay cleanly under Vercel's ~4.5 MB body limit
  const presets = [
    { maxWidth: 1800, quality: 0.88 },
    { maxWidth: 1500, quality: 0.8 },
    { maxWidth: 1280, quality: 0.72 },
    { maxWidth: 1100, quality: 0.65 }
  ];

  let latest = [];
  for (const preset of presets) {
    latest = await Promise.all(
      attachments.map(async (a) => {
        const res = await reencodePngToJpegBase64(a.base64Png, preset.maxWidth, preset.quality);
        const filename = res.ext === '.jpg'
          ? String(a.fileName || 'certificate.png').replace(/\.png$/i, '.jpg')
          : a.fileName;
        return {
          filename,
          contentBase64: res.contentBase64,
          mimeType: res.mimeType
        };
      })
    );
    const total = latest.reduce((sum, a) => sum + String(a.contentBase64 || '').length, 0);
    if (total <= maxTotalChars) break;
  }
  return latest;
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
  // Top-level sub-view: 'studio' | 'recipients' | 'review'
  const [subView, setSubView] = useState('studio');
  // Data source mode: 'database' | 'csv'
  const [dataSourceMode, setDataSourceMode] = useState('database');

  // Database & grouping filter states (read-only from existing Supabase tables)
  const [selectedEventId, setSelectedEventId] = useState('all');
  const [eligibilityFilter, setEligibilityFilter] = useState(() =>
    eventAttendance.length > 0 ? 'event_attended' : 'verified_registrations'
  );
  const [defaultPosition, setDefaultPosition] = useState('Participation');
  const [positionOverrides, setPositionOverrides] = useState({});
  const [excludedKeys, setExcludedKeys] = useState({});
  const [recipientSearch, setRecipientSearch] = useState('');
  const [recipientTypeFilter, setRecipientTypeFilter] = useState('all'); // 'all' | 'teams' | 'solo' | 'unsent'
  const [memberSortMode, setMemberSortMode] = useState('leader_first'); // 'leader_first' | 'name_az'
  const [expandedEventKeys, setExpandedEventKeys] = useState({});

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
  const [templateVersion, setTemplateVersion] = useState(1);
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

  // Generation, preview cache & Filename states
  const [fileNamePattern, setFileNamePattern] = useState('{ParticipantCode}_{Name}_Cert');
  const [isGenerating, setIsGenerating] = useState(false);
  const [renderProgress, setRenderProgress] = useState({ current: 0, total: 0, label: '' });
  const [statusMessage, setStatusMessage] = useState('');
  const [certsByRowKey, setCertsByRowKey] = useState({});
  const [lightboxState, setLightboxState] = useState(null); // { items: [{ row, cert }], index: number }
  const [emailPreviewModal, setEmailPreviewModal] = useState(null); // { teamGroup, to, subject, body, attachments, memberCount }

  // Email dispatch (defaults to the site's existing Gmail SMTP mailer on Vercel; optional Google OAuth override)
  const [sendTransport, setSendTransport] = useState('site_smtp'); // 'site_smtp' | 'google_oauth'
  const [showEmailPanel, setShowEmailPanel] = useState(true);
  const [emailSenderName, setEmailSenderName] = useState('SRISHTI 2.7 Organizing Team');
  const [emailSubject, setEmailSubject] = useState(DEFAULT_TEAM_EMAIL_SUBJECT);
  const [emailBody, setEmailBody] = useState(DEFAULT_TEAM_EMAIL_BODY);
  const [googleAccessToken, setGoogleAccessToken] = useState(null);
  const [googleUserEmail, setGoogleUserEmail] = useState('');
  const [emailStatus, setEmailStatus] = useState('');
  const [isSendingEmails, setIsSendingEmails] = useState(false);
  const [sendingBundleKey, setSendingBundleKey] = useState(null);
  const [sentBundles, setSentBundles] = useState(() => loadSentBundles());
  const tokenClientRef = useRef(null);

  const isMailerReady = sendTransport === 'site_smtp' || Boolean(googleAccessToken);

  useEffect(() => {
    try {
      localStorage.setItem(SENT_BUNDLES_STORAGE_KEY, JSON.stringify(sentBundles));
    } catch (_) {}
  }, [sentBundles]);

  useEffect(() => {
    if (!lightboxState && !emailPreviewModal) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightboxState(null);
        setEmailPreviewModal(null);
      } else if (lightboxState && lightboxState.items.length > 1) {
        if (e.key === 'ArrowRight') {
          setLightboxState((prev) =>
            prev ? { ...prev, index: (prev.index + 1) % prev.items.length } : null
          );
        } else if (e.key === 'ArrowLeft') {
          setLightboxState((prev) =>
            prev ? { ...prev, index: (prev.index - 1 + prev.items.length) % prev.items.length } : null
          );
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxState, emailPreviewModal]);

  // ---------------------------------------------------------------------------
  // 1. READ RECIPIENT & TEAMMATE DATA FROM EXISTING CONNECTED SUPABASE TABLES
  // ---------------------------------------------------------------------------
  const eventsByIdOrCode = useMemo(() => {
    const map = new Map();
    events.forEach((ev) => {
      if (ev.id) map.set(ev.id, ev);
      if (ev.event_code) map.set(ev.event_code, ev);
    });
    return map;
  }, [events]);

  const dbAllCandidateRows = useMemo(
    () =>
      expandDbCandidateRows({
        participants,
        registrations,
        eventAttendance,
        arrivalCheckins,
        events,
        eligibilityFilter,
        positionOverrides,
        winnersMap,
        defaultPosition
      }),
    [
      participants,
      registrations,
      eventAttendance,
      arrivalCheckins,
      events,
      eligibilityFilter,
      positionOverrides,
      winnersMap,
      defaultPosition
    ]
  );

  const normalizedCsvRows = useMemo(
    () =>
      normalizeCsvRows(csvData).map((row) => ({
        ...row,
        Position: positionOverrides[row._rowKey] ?? row.Position ?? defaultPosition
      })),
    [csvData, positionOverrides, defaultPosition]
  );

  const allSourceRows = dataSourceMode === 'csv' ? normalizedCsvRows : dbAllCandidateRows;

  const filteredCandidateRows = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    return allSourceRows.filter((row) => {
      if (dataSourceMode === 'database' && selectedEventId !== 'all') {
        const targetEv = eventsByIdOrCode.get(selectedEventId);
        const matchesEvent =
          row._eventId === selectedEventId ||
          (targetEv && (row.EventCode === targetEv.event_code || row.Event === targetEv.name));
        if (!matchesEvent) return false;
      }
      if (recipientTypeFilter === 'teams' && !row._isTeam) return false;
      if (recipientTypeFilter === 'solo' && row._isTeam) return false;
      if (recipientTypeFilter === 'unsent') {
        const sentKey = `${String(row._eventKey || row.EventCode || 'FEST').trim()}::${String(row._teamKey || 'TEAM').trim()}`;
        if (sentBundles[sentKey]) return false;
      }
      if (q) {
        const hay = `${row.Name} ${row.ParticipantCode} ${row.Email} ${row.College} ${row.Event} ${row.EventCode} ${row.CertificateID} ${row.TeamName} ${row.LeaderName || ''} ${row.LeaderEmail || ''} ${row._memberRoll || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allSourceRows, dataSourceMode, selectedEventId, eventsByIdOrCode, recipientTypeFilter, sentBundles, recipientSearch]);

  const activeRows = useMemo(
    () => filteredCandidateRows.filter((r) => !excludedKeys[r._rowKey]),
    [filteredCandidateRows, excludedKeys]
  );

  const groupedFilteredEvents = useMemo(
    () => groupRowsByEventAndTeam(filteredCandidateRows, { sortMembers: memberSortMode }),
    [filteredCandidateRows, memberSortMode]
  );

  const groupedActiveEvents = useMemo(
    () => groupRowsByEventAndTeam(activeRows, { sortMembers: memberSortMode }),
    [activeRows, memberSortMode]
  );

  const bundleStats = useMemo(() => {
    let totalTeams = 0;
    let totalSolo = 0;
    let totalBundles = 0;
    let sentCount = 0;
    let missingEmailBundles = 0;
    let renderedCount = 0;
    let staleCount = 0;

    groupedActiveEvents.forEach((ev) => {
      ev.teams.forEach((team) => {
        totalBundles++;
        if (team.isTeam) totalTeams++;
        else totalSolo++;
        if (sentBundles[team.sentKey]) sentCount++;
        if (!String(team.leaderEmail || '').trim()) missingEmailBundles++;
        team.members.forEach((m) => {
          const cert = certsByRowKey[m._rowKey];
          if (cert?.dataUrl) {
            renderedCount++;
            if (cert.position !== m.Position || cert.templateVersion !== templateVersion) {
              staleCount++;
            }
          }
        });
      });
    });

    return {
      eventCount: groupedActiveEvents.length,
      totalBundles,
      totalTeams,
      totalSolo,
      totalCertificates: activeRows.length,
      sentCount,
      pendingCount: Math.max(0, totalBundles - sentCount),
      missingEmailBundles,
      renderedCount,
      staleCount
    };
  }, [groupedActiveEvents, activeRows.length, sentBundles, certsByRowKey, templateVersion]);

  const isEventExpanded = useCallback(
    (eventKey) => {
      if (expandedEventKeys[eventKey] !== undefined) return Boolean(expandedEventKeys[eventKey]);
      return true;
    },
    [expandedEventKeys]
  );

  const toggleEventExpanded = useCallback((eventKey) => {
    setExpandedEventKeys((prev) => ({
      ...prev,
      [eventKey]: prev[eventKey] === undefined ? false : !prev[eventKey]
    }));
  }, []);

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
      'LeaderName',
      'LeaderEmail',
      'Role',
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
          teamEmailSubject: emailSubject,
          teamEmailBody: emailBody,
          emailSenderName
        })
      );
    } catch (_) {}
  }, [fileNamePattern, qrColumn, isQrEnabled, isGridEnabled, emailSubject, emailBody, emailSenderName]);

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
      setTemplateVersion((v) => v + 1);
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
          if (parsed.teamEmailSubject) setEmailSubject(parsed.teamEmailSubject);
          if (parsed.teamEmailBody) setEmailBody(parsed.teamEmailBody);
          if (parsed.emailSenderName) setEmailSenderName(parsed.emailSenderName);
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
        setTemplateVersion((v) => v + 1);
        loadTemplateFromDataUrl(dataUrl, null);
        showToast(`Loaded WINNER template "${file.name}". Place fields and click "Save & Publish for Everyone"!`, 'success');
      } else {
        setTemplateDataUrl(dataUrl);
        setTemplateFileName(file.name);
        setPartCanvasObjects([]);
        setTemplateVersion((v) => v + 1);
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
  // 6. CERTIFICATE RENDERING (OFFSCREEN), ZIP EXPORT & TEAM SELECTION HELPERS
  // ---------------------------------------------------------------------------
  const getActiveTemplateBundle = useCallback(() => {
    const liveObjects = serializeCanvasLayers();
    const partImage = templateDataUrl || '';
    const partObjs = templateSlot === 'participation' && hasTemplate ? liveObjects : partCanvasObjects;
    const winImage = winnerTemplateDataUrl || '';
    const winObjs = templateSlot === 'winner' && hasTemplate ? liveObjects : winnerCanvasObjects;
    return {
      templateImage: partImage || null,
      canvasObjects: Array.isArray(partObjs) ? partObjs : [],
      winnerTemplateImage: winImage || null,
      winnerCanvasObjects: Array.isArray(winObjs) ? winObjs : []
    };
  }, [templateDataUrl, winnerTemplateDataUrl, templateSlot, hasTemplate, partCanvasObjects, winnerCanvasObjects]);

  const setAwardForRows = useCallback((rowsList, nextPos) => {
    if (!Array.isArray(rowsList) || rowsList.length === 0) return;
    setPositionOverrides((prev) => {
      const next = { ...prev };
      rowsList.forEach((row) => {
        next[row._rowKey] = nextPos;
      });
      return next;
    });
    if (dataSourceMode === 'database') {
      setWinnersMap((prev) => {
        const next = { ...prev };
        rowsList.forEach((row) => {
          const wKey = makeWinnerLookupKey(row.ParticipantCode, row.EventCode);
          if (nextPos && nextPos.toLowerCase() !== 'participation') {
            next[wKey] = {
              participantCode: row.ParticipantCode,
              eventCode: row.EventCode,
              position: nextPos
            };
          } else {
            delete next[wKey];
          }
        });
        return next;
      });
    }
  }, [dataSourceMode]);

  const setIncludedForRows = useCallback((rowsList, shouldInclude) => {
    if (!Array.isArray(rowsList) || rowsList.length === 0) return;
    setExcludedKeys((prev) => {
      const next = { ...prev };
      rowsList.forEach((row) => {
        next[row._rowKey] = !shouldInclude;
      });
      return next;
    });
  }, []);

  const renderSingleRowDataUrl = async (row, tplBundle) => {
    const isWinner = Boolean(row.Position && String(row.Position).toLowerCase() !== 'participation');
    const chosenTpl =
      isWinner && tplBundle.winnerTemplateImage
        ? { templateImage: tplBundle.winnerTemplateImage, canvasObjects: tplBundle.winnerCanvasObjects }
        : tplBundle.templateImage
          ? { templateImage: tplBundle.templateImage, canvasObjects: tplBundle.canvasObjects }
          : null;

    if (chosenTpl?.templateImage) {
      const fieldMap = {
        ...row,
        Name: row.Name || 'Participant',
        ParticipantCode: row.ParticipantCode || 'DELEGATE',
        Email: row.Email || '',
        Phone: row.Phone || '',
        College: row.College || 'St Thomas College, Thrissur',
        Department: row.Department || '',
        Year: row.Year || '',
        Event: row.Event || 'SRISHTI 2.7',
        EventCode: row.EventCode || 'FEST',
        Category: row.Category || 'FEST',
        Venue: row.Venue || 'Campus Venue',
        Date: row.Date || '2026-12-10',
        TeamName: row.TeamName || 'Individual',
        LeaderName: row.LeaderName || row.Name || 'Participant',
        LeaderEmail: row.LeaderEmail || '',
        Role: row.Role || 'Individual',
        Position: row.Position || 'Participation',
        CertificateID: row.CertificateID || ''
      };
      const rendered = await renderFromAdminTemplate(chosenTpl, fieldMap);
      if (rendered) return rendered;
    }

    return await generateEventCertificatePng({
      participantName: row.Name || 'Participant',
      participantCode: row.ParticipantCode || 'DELEGATE',
      participantEmail: row.Email || '',
      participantPhone: row.Phone || '',
      college: row.College || 'St Thomas College, Thrissur',
      department: row.Department || '',
      year: row.Year || '',
      eventName: row.Event || 'SRISHTI 2.7 Event',
      eventCode: row.EventCode || 'FEST',
      eventCategory: row.Category || 'TECHNO-CULTURAL',
      venue: row.Venue || 'St Thomas College, Thrissur',
      eventDate: row.Date || '10–11 Dec 2026',
      teamName: row.TeamName || 'Individual',
      position: row.Position || 'Participation',
      isWinner,
      isAttended: Boolean(row._eventAttended),
      globalTemplate: null
    });
  };

  const renderCertificatesForRows = async (
    rowsToRender,
    { downloadZip = false, zipLabel = 'srishti_certificates', switchToReview = false, onlyMissingOrStale = false } = {}
  ) => {
    const targetList = Array.isArray(rowsToRender) ? rowsToRender : [];
    if (targetList.length === 0) {
      showToast('No recipients selected.', 'warning');
      return certsByRowKey;
    }

    const tplBundle = getActiveTemplateBundle();
    const pattern = fileNamePattern.trim() || '{ParticipantCode}_{Name}_Cert';
    const workingMap = { ...certsByRowKey };

    const queue = onlyMissingOrStale
      ? targetList.filter((row) => {
          const existing = workingMap[row._rowKey];
          return !existing?.dataUrl || existing.position !== row.Position || existing.templateVersion !== templateVersion;
        })
      : targetList;

    if (queue.length > 0) {
      setIsGenerating(true);
      setRenderProgress({ current: 0, total: queue.length, label: 'Preparing renderer...' });
      setStatusMessage(`Rendering ${queue.length} certificate${queue.length === 1 ? '' : 's'}...`);

      try {
        for (let i = 0; i < queue.length; i++) {
          const row = queue[i];
          setRenderProgress({
            current: i + 1,
            total: queue.length,
            label: `${row.Event} • ${row.Name}`
          });
          setStatusMessage(`Rendering (${i + 1}/${queue.length}): ${row.Name} (${row.Event})...`);
          await new Promise((r) => setTimeout(r, 0));

          const dataUrl = await renderSingleRowDataUrl(row, tplBundle);
          if (!dataUrl) continue;
          const rawFname = applyTemplateTokens(pattern, row, availableHeaders) || `${row.ParticipantCode}_${row.Name}_Cert`;
          const sanitized = sanitizeFilePart(rawFname, `Certificate_${i + 1}`);
          workingMap[row._rowKey] = {
            row,
            fileName: sanitized,
            dataUrl,
            position: row.Position,
            templateVersion
          };
        }

        setCertsByRowKey(workingMap);
        if (!tplBundle.templateImage && !tplBundle.winnerTemplateImage) {
          showToast(`Rendered ${queue.length} preview(s) using the built-in SRISHTI 2.7 template.`, 'info');
        } else {
          showToast(`Rendered ${queue.length} certificate preview(s)!`, 'success');
        }
        setStatusMessage(`Ready! ${queue.length} certificate${queue.length === 1 ? '' : 's'} rendered.`);
      } catch (err) {
        console.error('Certificate batch error:', err);
        setStatusMessage(`Error: ${err.message || 'Generation failed'}`);
        showToast(`Generation failed: ${err.message}`, 'error');
        setIsGenerating(false);
        setRenderProgress({ current: 0, total: 0, label: '' });
        return workingMap;
      } finally {
        setIsGenerating(false);
        setRenderProgress({ current: 0, total: 0, label: '' });
      }
    }

    if (downloadZip) {
      setStatusMessage('Packaging Event/Team ZIP archive...');
      const zip = new JSZip();
      const grouped = groupRowsByEventAndTeam(targetList, { sortMembers: memberSortMode });
      let zippedCount = 0;

      grouped.forEach((ev) => {
        const evFolder = sanitizeFilePart(`${ev.eventName}_${ev.eventCode}`, 'Event');
        ev.teams.forEach((team) => {
          const teamFolder = team.isTeam
            ? `Team_${sanitizeFilePart(team.teamName, team.leaderName)}`
            : 'Solo';
          const used = new Set();
          team.members.forEach((m, idx) => {
            const cert = workingMap[m._rowKey];
            if (!cert?.dataUrl) return;
            const b64 = String(cert.dataUrl).split(',')[1];
            if (!b64) return;
            let fileBase = sanitizeFilePart(cert.fileName, `Certificate_${idx + 1}`);
            let finalFile = `${fileBase}.png`;
            let n = 2;
            while (used.has(finalFile.toLowerCase())) {
              finalFile = `${fileBase}_${n}.png`;
              n++;
            }
            used.add(finalFile.toLowerCase());
            zip.file(`${evFolder}/${teamFolder}/${finalFile}`, b64, { base64: true });
            zippedCount++;
          });
        });
      });

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      saveAs(zipBlob, `${sanitizeFilePart(zipLabel, 'srishti_certificates')}_${new Date().toISOString().slice(0, 10)}.zip`);
      setStatusMessage(`Done! ${zippedCount} certificates downloaded in Event/Team folders.`);
      showToast(`Downloaded ZIP with ${zippedCount} certificates organized by Event & Team!`, 'success');
    }

    if (switchToReview) {
      setSubView('review');
    }

    return workingMap;
  };

  const handleBatchGenerate = async () => {
    await renderCertificatesForRows(activeRows, {
      downloadZip: true,
      zipLabel: 'srishti_certificates',
      switchToReview: true
    });
  };

  const handleDownloadSingleCert = (row, cert) => {
    if (!cert?.dataUrl) return;
    const fname = `${sanitizeFilePart(cert.fileName || `${row.ParticipantCode}_${row.Name}_Cert`, 'certificate')}.png`;
    saveAs(cert.dataUrl, fname);
  };

  const handleDownloadTeamZip = async (teamGroup) => {
    const included = teamGroup.members.filter((m) => !excludedKeys[m._rowKey]);
    if (included.length === 0) return;
    await renderCertificatesForRows(included, {
      downloadZip: true,
      zipLabel: `${teamGroup.eventCode}_${teamGroup.isTeam ? teamGroup.teamName : teamGroup.leaderName}`,
      onlyMissingOrStale: true
    });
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
    setCertsByRowKey({});
    setStatusMessage('');
    showToast('Certificate workspace reset.', 'info');
  };

  // ---------------------------------------------------------------------------
  // 7. GOOGLE OAUTH GMAIL DISPATCH (TEAM-BUNDLED PER EVENT TO TEAM LEADER)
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

  const handleOpenEmailPreview = async (teamGroup) => {
    const included = teamGroup.members.filter((m) => !excludedKeys[m._rowKey]);
    if (included.length === 0) {
      showToast('Select at least one member in this team to preview the email.', 'warning');
      return;
    }
    const latestMap = await renderCertificatesForRows(included, { onlyMissingOrStale: true });
    const payload = buildTeamEmailContent({
      teamGroup,
      includedMembers: included,
      certsByRowKey: latestMap,
      subjectTemplate: emailSubject,
      bodyTemplate: emailBody,
      availableHeaders
    });
    setEmailPreviewModal({
      teamGroup,
      ...payload,
      memberCount: included.length
    });
  };

  const sendMimeViaGmail = async (mime) => {
    // Use raw RFC 822 upload endpoint for larger multi-attachment team bundles
    if (mime.length > 3_500_000) {
      return await fetch('https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${googleAccessToken}`,
          'Content-Type': 'message/rfc822'
        },
        body: new Blob([mime], { type: 'message/rfc822' })
      });
    }
    const raw = utf8ToBase64Url(mime);
    return await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${googleAccessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ raw })
    });
  };

  const handleSendTeamBundles = async (teamGroupsToSend, { skipAlreadySent = true, confirmLabel = '' } = {}) => {
    let adminAccessToken = '';
    if (sendTransport === 'site_smtp') {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        adminAccessToken = session?.access_token || '';
      } catch (_) {}
      if (!adminAccessToken) {
        showToast('Your admin session expired. Please sign in to /admin again.', 'error');
        return;
      }
    } else if (!googleAccessToken) {
      showToast('Connect your Google account first or switch back to Site Mailer.', 'warning');
      setSubView('review');
      return;
    }

    const targets = (teamGroupsToSend || [])
      .map((teamGroup) => ({
        teamGroup,
        includedMembers: teamGroup.members.filter((m) => !excludedKeys[m._rowKey])
      }))
      .filter(({ teamGroup, includedMembers }) => {
        if (includedMembers.length === 0) return false;
        if (skipAlreadySent && sentBundles[teamGroup.sentKey]) return false;
        return true;
      });

    if (targets.length === 0) {
      showToast('No pending team/solo email bundles to send.', 'info');
      return;
    }

    const totalCertsCount = targets.reduce((sum, t) => sum + t.includedMembers.length, 0);
    if (targets.length > 1) {
      const ok = window.confirm(
        `Send ${targets.length} email bundle(s) containing ${totalCertsCount} total certificate(s)${confirmLabel ? ` for ${confirmLabel}` : ''}?\n\nEach team gets ONE email sent to its Team Leader with all included teammates' certificates attached.`
      );
      if (!ok) return;
    }

    setIsSendingEmails(true);
    let sent = 0;
    let failed = 0;
    const errors = [];

    // Ensure every needed certificate is freshly rendered (no stale previews sent)
    const allNeededRows = targets.flatMap((t) => t.includedMembers);
    const readyMap = await renderCertificatesForRows(allNeededRows, { onlyMissingOrStale: true });
    const siteEndpoint = getSiteCertEndpoint();

    for (let i = 0; i < targets.length; i++) {
      const { teamGroup, includedMembers } = targets[i];
      setSendingBundleKey(teamGroup.sentKey);
      const leaderEmail = String(teamGroup.leaderEmail || '').trim();

      if (!leaderEmail) {
        failed++;
        errors.push(`${teamGroup.eventName} / ${teamGroup.teamName}: Missing Team Leader email`);
        continue;
      }

      setEmailStatus(
        `Sending (${i + 1}/${targets.length}) ${teamGroup.eventName} — ${teamGroup.isTeam ? teamGroup.teamName : teamGroup.leaderName} (${includedMembers.length} cert${includedMembers.length === 1 ? '' : 's'}) → ${leaderEmail}`
      );

      const content = buildTeamEmailContent({
        teamGroup,
        includedMembers,
        certsByRowKey: readyMap,
        subjectTemplate: emailSubject,
        bodyTemplate: emailBody,
        availableHeaders
      });

      if (content.attachments.length === 0) {
        failed++;
        errors.push(`${teamGroup.eventName} / ${teamGroup.teamName}: No rendered certificate attachments`);
        continue;
      }

      try {
        let res;
        let sentFileNames = content.attachments.map((a) => a.fileName);

        if (sendTransport === 'site_smtp') {
          const packedAttachments = await prepareAttachmentsForSiteMailer(content.attachments);
          sentFileNames = packedAttachments.map((a) => a.filename);
          res = await fetch(siteEndpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${adminAccessToken}`
            },
            body: JSON.stringify({
              to: content.to,
              subject: content.subject,
              body: content.body,
              senderName: emailSenderName,
              attachments: packedAttachments
            })
          });
        } else {
          const mime = buildMultipartEmailMime({
            senderEmail: googleUserEmail,
            senderName: emailSenderName,
            to: content.to,
            subject: content.subject,
            body: content.body,
            attachments: content.attachments
          });
          res = await sendMimeViaGmail(mime);
        }

        if (res.ok) {
          sent++;
          setSentBundles((prev) => ({
            ...prev,
            [teamGroup.sentKey]: {
              to: content.to,
              sentAt: new Date().toISOString(),
              count: sentFileNames.length,
              eventName: teamGroup.eventName,
              teamName: teamGroup.isTeam ? teamGroup.teamName : teamGroup.leaderName,
              fileNames: sentFileNames
            }
          }));
        } else {
          failed++;
          let errText = `HTTP ${res.status}`;
          if (res.status === 404 && sendTransport === 'site_smtp') {
            errText = 'Endpoint /api/send_certificates not found on this host (use deployed site or switch to Google OAuth).';
          } else {
            try {
              const j = await res.json();
              if (j?.error?.message) errText = j.error.message;
              else if (typeof j?.error === 'string') errText = j.error;
            } catch (_) {}
          }
          errors.push(`${teamGroup.teamName} (${content.to}): ${errText}`);
        }
      } catch (err) {
        failed++;
        errors.push(`${teamGroup.teamName} (${content.to}): ${err.message || 'Network error'}`);
      }

      if (i < targets.length - 1) {
        await new Promise((r) => setTimeout(r, 750));
      }
    }

    setSendingBundleKey(null);
    setIsSendingEmails(false);
    const summary = `Completed! Sent: ${sent} email bundle(s), Failed/Skipped: ${failed}${errors.length > 0 ? ` — ${errors[0]}` : ''}`;
    setEmailStatus(summary);
    showToast(
      `Sent ${sent} bundle${sent === 1 ? '' : 's'}${failed > 0 ? `, ${failed} failed` : ''}${errors.length > 0 ? `: ${errors[0]}` : ''}`,
      sent > 0 && failed === 0 ? 'success' : failed > 0 ? 'warning' : 'info'
    );
  };

  const handleSendBulkEmails = async () => {
    const allTeams = groupedActiveEvents.flatMap((ev) => ev.teams);
    await handleSendTeamBundles(allTeams, {
      skipAlreadySent: true,
      confirmLabel: 'all filtered events'
    });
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
            Expands full team rosters per event, previews every certificate categorized by Event → Team → Member Names, and sends each team&apos;s full bundle to the Team Leader.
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
              <FiUsers /> Teams &amp; Names ({activeRows.length})
            </button>
            <button
              type="button"
              className={`cert-mode-pill ${subView === 'review' ? 'active' : ''}`}
              onClick={() => setSubView('review')}
            >
              <FiMail /> Preview &amp; Send ({bundleStats.totalBundles})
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
                className="cert-btn cert-btn-primary"
                disabled={isGenerating || activeRows.length === 0}
                onClick={() => renderCertificatesForRows(activeRows, { switchToReview: true })}
              >
                <FiEye />
                {isGenerating
                  ? `Rendering ${renderProgress.current}/${renderProgress.total}...`
                  : `Preview All (${activeRows.length}) by Event & Team`}
              </button>

              <button
                type="button"
                className="cert-btn cert-btn-success"
                disabled={isGenerating || activeRows.length === 0}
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

              <button
                type="button"
                className="cert-btn cert-btn-ghost"
                onClick={() => setSubView('review')}
              >
                <FiMail /> Open Preview &amp; Send ({bundleStats.totalBundles} email{bundleStats.totalBundles === 1 ? '' : 's'})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: TEAMS & NAMES ROSTER (EVENT -> TEAM -> MEMBER NAMES) */}
      {/* ===================================================================== */}
      {subView === 'recipients' && (
        <div className="cert-panel-card">
          <div className="cert-section-header-row">
            <div>
              <h3 style={{ margin: 0, fontSize: '1.02rem', color: '#ffffff' }}>
                Teams &amp; Names — Categorized by Event &amp; Team ({activeRows.length} certificates → {bundleStats.totalBundles} email bundle{bundleStats.totalBundles === 1 ? '' : 's'})
              </h3>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#a1a1aa' }}>
                Teammates from <code>team_members</code> are expanded automatically under their Team Leader for each event. All included certificates in a team are sent together to the Team Leader.
              </p>
            </div>

            <div className="cert-toolbar-actions">
              <button
                type="button"
                className="cert-btn cert-btn-primary"
                disabled={isGenerating || activeRows.length === 0}
                onClick={() => renderCertificatesForRows(activeRows, { switchToReview: true })}
              >
                <FiEye />
                {isGenerating ? `Rendering ${renderProgress.current}/${renderProgress.total}...` : 'Preview All Certificates'}
              </button>
              <button
                type="button"
                className="cert-btn cert-btn-ghost"
                onClick={() => setIncludedForRows(filteredCandidateRows, true)}
              >
                Select All
              </button>
              <button
                type="button"
                className="cert-btn cert-btn-ghost"
                onClick={() => setIncludedForRows(filteredCandidateRows, false)}
              >
                Deselect All
              </button>
            </div>
          </div>

          <div className="cert-filter-strip">
            <div className="cert-search-wrap">
              <FiSearch className="cert-search-icon" />
              <input
                className="cert-input"
                style={{ paddingLeft: '2rem' }}
                placeholder="Search by name, team, leader email, code, roll, or event..."
                value={recipientSearch}
                onChange={(e) => setRecipientSearch(e.target.value)}
              />
            </div>

            <select
              className="cert-select cert-compact-select"
              value={recipientTypeFilter}
              onChange={(e) => setRecipientTypeFilter(e.target.value)}
            >
              <option value="all">All Entries (Teams + Solo)</option>
              <option value="teams">Teams Only (2+ members)</option>
              <option value="solo">Solo Only</option>
              <option value="unsent">Unsent Bundles Only</option>
            </select>

            <select
              className="cert-select cert-compact-select"
              value={memberSortMode}
              onChange={(e) => setMemberSortMode(e.target.value)}
            >
              <option value="leader_first">Sort Members: Leader First</option>
              <option value="name_az">Sort Members: Name A–Z</option>
            </select>

            <button
              type="button"
              className="cert-btn cert-btn-ghost"
              onClick={() => {
                const next = {};
                groupedFilteredEvents.forEach((ev) => { next[ev.eventKey] = true; });
                setExpandedEventKeys(next);
              }}
            >
              Expand All
            </button>
            <button
              type="button"
              className="cert-btn cert-btn-ghost"
              onClick={() => {
                const next = {};
                groupedFilteredEvents.forEach((ev) => { next[ev.eventKey] = false; });
                setExpandedEventKeys(next);
              }}
            >
              Collapse All
            </button>
          </div>

          {groupedFilteredEvents.length === 0 ? (
            <div className="cert-empty-state">
              No recipients or teams match your current filter. Try changing the Event Scope, Filter, or Search above.
            </div>
          ) : (
            <div className="cert-events-accordion">
              {groupedFilteredEvents.map((ev) => {
                const expanded = isEventExpanded(ev.eventKey);
                const evRows = ev.teams.flatMap((t) => t.members);
                const evIncludedCount = evRows.filter((r) => !excludedKeys[r._rowKey]).length;

                return (
                  <div key={ev.eventKey} className="cert-event-group">
                    <div
                      className="cert-event-header"
                      onClick={() => toggleEventExpanded(ev.eventKey)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleEventExpanded(ev.eventKey);
                        }
                      }}
                    >
                      <div className="cert-event-header-left">
                        {expanded ? <FiChevronUp /> : <FiChevronDown />}
                        <div>
                          <div className="cert-event-title">
                            <span>{ev.eventName}</span>
                            <span className="cert-code-pill">{ev.eventCode}</span>
                          </div>
                          <div className="cert-event-meta">
                            {ev.teamCount} team{ev.teamCount === 1 ? '' : 's'} • {ev.soloCount} solo • {evIncludedCount}/{ev.totalMembers} names selected
                          </div>
                        </div>
                      </div>

                      <div className="cert-event-header-actions" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="cert-btn cert-btn-ghost cert-btn-sm"
                          onClick={() => setIncludedForRows(evRows, evIncludedCount < evRows.length)}
                        >
                          {evIncludedCount < evRows.length ? 'Select Event' : 'Clear Event'}
                        </button>
                        <button
                          type="button"
                          className="cert-btn cert-btn-sky cert-btn-sm"
                          disabled={isGenerating || evIncludedCount === 0}
                          onClick={() => {
                            const inc = evRows.filter((r) => !excludedKeys[r._rowKey]);
                            renderCertificatesForRows(inc, { switchToReview: true });
                          }}
                        >
                          <FiEye /> Preview Event
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="cert-event-body">
                        {ev.teams.map((team) => {
                          const teamIncluded = team.members.filter((m) => !excludedKeys[m._rowKey]);
                          const allChecked = teamIncluded.length === team.members.length;
                          const commonPosition = team.members[0]?.Position || 'Participation';
                          const hasMixedPositions = team.members.some((m) => m.Position !== commonPosition);

                          return (
                            <div key={team.teamKey} className={`cert-team-card ${team.isTeam ? 'is-team' : 'is-solo'}`}>
                              <div className="cert-team-header">
                                <div className="cert-team-header-left">
                                  <input
                                    type="checkbox"
                                    checked={allChecked}
                                    onChange={(e) => setIncludedForRows(team.members, e.target.checked)}
                                    title="Include or exclude entire team"
                                  />
                                  <div>
                                    <div className="cert-team-title-line">
                                      <span className={`cert-badge ${team.isTeam ? 'info' : 'neutral'}`}>
                                        {team.isTeam ? `TEAM OF ${team.members.length}` : 'SOLO'}
                                      </span>
                                      <strong className="cert-team-name">
                                        {team.isTeam ? team.teamName : team.leaderName}
                                      </strong>
                                      {sentBundles[team.sentKey] && (
                                        <span className="cert-badge ok">Sent</span>
                                      )}
                                    </div>
                                    <div className="cert-team-leader-line">
                                      <span>Send {teamIncluded.length} cert{teamIncluded.length === 1 ? '' : 's'} → Team Leader:</span>{' '}
                                      {team.leaderEmail ? (
                                        <strong style={{ color: '#e4e4e7' }}>{team.leaderEmail}</strong>
                                      ) : (
                                        <span className="cert-badge danger">Missing Leader Email</span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="cert-team-header-actions">
                                  {team.isTeam && (
                                    <select
                                      className="cert-select cert-compact-select"
                                      style={{ minWidth: '150px' }}
                                      value={hasMixedPositions ? '' : commonPosition}
                                      onChange={(e) => {
                                        if (e.target.value) setAwardForRows(team.members, e.target.value);
                                      }}
                                      title="Set award/position for all members in this team"
                                    >
                                      <option value="" disabled>Team Award (Mixed)</option>
                                      {POSITION_PRESETS.map((pos) => (
                                        <option key={pos} value={pos}>Team: {pos}</option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                              </div>

                              <div className="cert-table-wrap">
                                <table className="cert-table">
                                  <thead>
                                    <tr>
                                      <th style={{ width: '56px' }}>Inc</th>
                                      <th>Member Name</th>
                                      <th>Role</th>
                                      <th>Code / Certificate ID</th>
                                      <th>Verification</th>
                                      <th>Award / Position</th>
                                      <th>Canvas</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {team.members.map((row) => {
                                      const isIncluded = !excludedKeys[row._rowKey];
                                      return (
                                        <tr key={row._rowKey} style={{ opacity: isIncluded ? 1 : 0.45 }}>
                                          <td>
                                            <input
                                              type="checkbox"
                                              checked={isIncluded}
                                              onChange={(e) =>
                                                setExcludedKeys((prev) => ({
                                                  ...prev,
                                                  [row._rowKey]: !e.target.checked
                                                }))
                                              }
                                            />
                                          </td>
                                          <td>
                                            <div style={{ fontWeight: 700, color: '#ffffff' }}>{row.Name}</div>
                                            {row.College && (
                                              <div style={{ fontSize: '0.72rem', color: '#a1a1aa' }}>{row.College}</div>
                                            )}
                                            <div style={{ fontSize: '0.72rem', color: '#71717a' }}>
                                              {row.Email || (row._isLeader ? 'No email' : 'Uses leader email for delivery')}
                                              {row._memberRoll ? ` • Roll: ${row._memberRoll}` : ''}
                                            </div>
                                          </td>
                                          <td>
                                            <span className={`cert-badge ${row._isLeader ? (row._isTeam ? 'info' : 'neutral') : 'purple'}`}>
                                              {row._isTeam ? (row._isLeader ? 'Leader' : `Member ${row._memberIndex}`) : 'Solo'}
                                            </span>
                                          </td>
                                          <td>
                                            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', color: '#38bdf8' }}>
                                              {row.ParticipantCode || '—'}
                                            </div>
                                            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: '#71717a' }}>
                                              {row.CertificateID || ''}
                                            </div>
                                          </td>
                                          <td>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                                              <span className={`cert-badge ${row._eventAttended ? 'ok' : 'warn'}`}>
                                                {row._eventAttended ? (row._inheritedAttendance ? 'Via Leader' : 'Attended') : 'No Scan'}
                                              </span>
                                              <span className={`cert-badge ${row._gateCheckedIn ? 'ok' : 'warn'}`}>
                                                {row._gateCheckedIn ? 'Gate In' : 'No Gate'}
                                              </span>
                                            </div>
                                          </td>
                                          <td>
                                            <select
                                              className="cert-select"
                                              style={{ minWidth: '148px', padding: '0.35rem 0.55rem', fontSize: '0.76rem' }}
                                              value={row.Position}
                                              onChange={(e) => setAwardForRows([row], e.target.value)}
                                            >
                                              {POSITION_PRESETS.map((pos) => (
                                                <option key={pos} value={pos}>{pos}</option>
                                              ))}
                                            </select>
                                          </td>
                                          <td>
                                            <button
                                              type="button"
                                              className="cert-btn cert-btn-sky cert-btn-sm"
                                              onClick={async () => {
                                                setSubView('studio');
                                                const activeIdx = activeRows.findIndex((r) => r._rowKey === row._rowKey);
                                                if (activeIdx >= 0) await handlePreviewRow(activeIdx);
                                              }}
                                            >
                                              <FiEye /> Studio
                                            </button>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 3: PREVIEW & SEND (EVENT -> TEAM -> MEMBER CERTIFICATE GALLERY) */}
      {/* ===================================================================== */}
      {subView === 'review' && (
        <div className="cert-review-stack">
          {/* Summary Stats Strip */}
          <div className="cert-stats-grid">
            <div className="cert-stat-card">
              <span className="cert-stat-label">Events</span>
              <strong className="cert-stat-value">{bundleStats.eventCount}</strong>
            </div>
            <div className="cert-stat-card">
              <span className="cert-stat-label">Team / Solo Emails</span>
              <strong className="cert-stat-value">
                {bundleStats.totalBundles}
                <span className="cert-stat-sub">{bundleStats.totalTeams} team • {bundleStats.totalSolo} solo</span>
              </strong>
            </div>
            <div className="cert-stat-card">
              <span className="cert-stat-label">Certificates</span>
              <strong className="cert-stat-value">
                {bundleStats.totalCertificates}
                <span className="cert-stat-sub">
                  {bundleStats.renderedCount} rendered{bundleStats.staleCount > 0 ? ` • ${bundleStats.staleCount} outdated` : ''}
                </span>
              </strong>
            </div>
            <div className="cert-stat-card">
              <span className="cert-stat-label">Dispatch Status</span>
              <strong className="cert-stat-value" style={{ color: bundleStats.pendingCount === 0 && bundleStats.totalBundles > 0 ? '#34d399' : '#38bdf8' }}>
                {bundleStats.sentCount} / {bundleStats.totalBundles}
                <span className="cert-stat-sub">
                  {bundleStats.pendingCount} pending{bundleStats.missingEmailBundles > 0 ? ` • ${bundleStats.missingEmailBundles} no email` : ''}
                </span>
              </strong>
            </div>
          </div>

          {!templateDataUrl && !winnerTemplateDataUrl && (
            <div className="cert-db-banner warn">
              <span>
                No custom certificate image is uploaded yet — previews currently use the built-in SRISHTI 2.7 design. Upload a custom PNG/JPG in <strong>Studio</strong> anytime.
              </span>
              <button type="button" className="cert-btn cert-btn-ghost cert-btn-sm" onClick={() => setSubView('studio')}>
                Open Studio
              </button>
            </div>
          )}

          {bundleStats.staleCount > 0 && (
            <div className="cert-db-banner warn">
              <span>
                <FiAlertTriangle style={{ verticalAlign: 'middle', marginRight: '0.35rem' }} />
                {bundleStats.staleCount} rendered certificate(s) are outdated after a template or award change. Refresh before sending (sending also auto-refreshes stale ones).
              </span>
              <button
                type="button"
                className="cert-btn cert-btn-sky cert-btn-sm"
                disabled={isGenerating}
                onClick={() => renderCertificatesForRows(activeRows, { onlyMissingOrStale: true })}
              >
                <FiRefreshCw /> Refresh Outdated
              </button>
            </div>
          )}

          {/* Gmail Bundled Sender Card */}
          <div className="cert-panel-card">
            <div className="cert-section-header-row">
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', color: '#ffffff', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <FiMail style={{ color: '#34d399' }} />
                  Team Leader Bundled Gmail Dispatch
                </h3>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#a1a1aa' }}>
                  Sends <strong>one email per Team per Event</strong> directly to the Team Leader with every included teammate&apos;s PNG certificate attached. Review every card below before sending.
                </p>
              </div>
              <div className="cert-toolbar-actions">
                <button
                  type="button"
                  className="cert-btn cert-btn-ghost cert-btn-sm"
                  onClick={() => setShowEmailPanel((v) => !v)}
                >
                  {showEmailPanel ? 'Hide Email Template' : 'Edit Email Template'}
                </button>
                {Object.keys(sentBundles).length > 0 && (
                  <button
                    type="button"
                    className="cert-btn cert-btn-danger cert-btn-sm"
                    onClick={() => {
                      if (window.confirm('Clear the local sent-bundle history? This lets you bulk-send previously sent teams again.')) {
                        setSentBundles({});
                      }
                    }}
                  >
                    Clear Sent Log ({Object.keys(sentBundles).length})
                  </button>
                )}
              </div>
            </div>

            {showEmailPanel && (
              <div className="cert-email-composer-grid">
                <div className="cert-email-auth-col">
                  <div className="cert-field-group">
                    <span className="cert-field-label">Sender Account</span>
                    <div className="cert-mode-pills" style={{ width: '100%' }}>
                      <button
                        type="button"
                        className={`cert-mode-pill ${sendTransport === 'site_smtp' ? 'active' : ''}`}
                        style={{ flex: 1, justifyContent: 'center' }}
                        onClick={() => setSendTransport('site_smtp')}
                      >
                        Site Mailer
                      </button>
                      <button
                        type="button"
                        className={`cert-mode-pill ${sendTransport === 'google_oauth' ? 'active' : ''}`}
                        style={{ flex: 1, justifyContent: 'center' }}
                        onClick={() => setSendTransport('google_oauth')}
                      >
                        Custom Gmail
                      </button>
                    </div>
                  </div>

                  {sendTransport === 'site_smtp' ? (
                    <div className="cert-connected-pill">
                      <span>Ready: <strong>srishti2.7stc@gmail.com</strong> (site mailer)</span>
                    </div>
                  ) : !googleAccessToken ? (
                    <button type="button" className="cert-btn cert-btn-primary" onClick={handleConnectGoogle}>
                      <FiMail /> Connect Google Account
                    </button>
                  ) : (
                    <div className="cert-connected-pill">
                      <span>Connected: <strong>{googleUserEmail}</strong></span>
                      <button
                        type="button"
                        className="cert-btn cert-btn-ghost cert-btn-sm"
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
                    <span className="cert-field-label">Sender Name</span>
                    <input className="cert-input" value={emailSenderName} onChange={(e) => setEmailSenderName(e.target.value)} />
                  </div>

                  <div className="cert-field-group">
                    <span className="cert-field-label">Delivery Recipient Rule</span>
                    <div className="cert-delivery-note">
                      Always sends to <strong>Team Leader Email</strong> for each specific event, bundling all checked teammates&apos; PNG certificates as attachments.
                    </div>
                  </div>
                </div>

                <div className="cert-email-fields-col">
                  <div className="cert-field-group">
                    <span className="cert-field-label">Subject Template (tokens: {'{Event}'}, {'{TeamName}'}, {'{LeaderName}'}, {'{MemberCount}'})</span>
                    <input className="cert-input" value={emailSubject} onChange={(e) => setEmailSubject(e.target.value)} />
                  </div>

                  <div className="cert-field-group">
                    <span className="cert-field-label">Body Template (tokens: {'{LeaderName}'}, {'{TeamName}'}, {'{Event}'}, {'{MemberCount}'}, {'{MemberList}'}, {'{MemberNames}'})</span>
                    <textarea className="cert-textarea" rows={5} value={emailBody} onChange={(e) => setEmailBody(e.target.value)} />
                  </div>
                </div>
              </div>
            )}

            <div className="cert-review-actions-bar">
              <div className="cert-toolbar-actions">
                <button
                  type="button"
                  className="cert-btn cert-btn-sky"
                  disabled={isGenerating || activeRows.length === 0}
                  onClick={() => renderCertificatesForRows(activeRows, { onlyMissingOrStale: false })}
                >
                  <FiRefreshCw className={isGenerating ? 'spin' : ''} />
                  {isGenerating
                    ? `Rendering ${renderProgress.current}/${renderProgress.total}...`
                    : bundleStats.renderedCount === 0
                      ? `Render All ${activeRows.length} Previews`
                      : `Re-render All (${activeRows.length})`}
                </button>
                <button
                  type="button"
                  className="cert-btn cert-btn-ghost"
                  disabled={isGenerating || activeRows.length === 0}
                  onClick={() => renderCertificatesForRows(activeRows, { downloadZip: true, zipLabel: 'srishti_certificates_by_event_team', onlyMissingOrStale: true })}
                >
                  <FiFolder /> Download Event/Team ZIP
                </button>
              </div>

              <button
                type="button"
                className="cert-btn cert-btn-success"
                disabled={!isMailerReady || isSendingEmails || isGenerating || bundleStats.pendingCount === 0}
                onClick={handleSendBulkEmails}
              >
                <FiSend />
                {isSendingEmails
                  ? 'Sending Bundles...'
                  : `Send ${bundleStats.pendingCount} Pending Bundle${bundleStats.pendingCount === 1 ? '' : 's'} to Team Leaders`}
              </button>
            </div>

            {isGenerating && renderProgress.total > 0 && (
              <div className="cert-progress-wrap">
                <div className="cert-progress-bar">
                  <div
                    className="cert-progress-fill"
                    style={{ width: `${Math.min(100, Math.round((renderProgress.current / renderProgress.total) * 100))}%` }}
                  />
                </div>
                <div className="cert-progress-text">
                  Rendering {renderProgress.current} / {renderProgress.total} — {renderProgress.label}
                </div>
              </div>
            )}

            {emailStatus && (
              <div className="cert-email-status-bar">{emailStatus}</div>
            )}
          </div>

          {/* Search, Filter & Sort Toolbar for Pre-send Verification */}
          <div className="cert-panel-card">
            <div className="cert-filter-strip">
              <div className="cert-search-wrap">
                <FiSearch className="cert-search-icon" />
                <input
                  className="cert-input"
                  style={{ paddingLeft: '2rem' }}
                  placeholder="Search by event, team, member name, leader email, or certificate ID..."
                  value={recipientSearch}
                  onChange={(e) => setRecipientSearch(e.target.value)}
                />
              </div>

              <select
                className="cert-select cert-compact-select"
                value={recipientTypeFilter}
                onChange={(e) => setRecipientTypeFilter(e.target.value)}
              >
                <option value="all">All (Teams + Solo)</option>
                <option value="teams">Teams Only</option>
                <option value="solo">Solo Only</option>
                <option value="unsent">Unsent Only</option>
              </select>

              <select
                className="cert-select cert-compact-select"
                value={memberSortMode}
                onChange={(e) => setMemberSortMode(e.target.value)}
              >
                <option value="leader_first">Sort Names: Leader First</option>
                <option value="name_az">Sort Names: A–Z</option>
              </select>

              <button
                type="button"
                className="cert-btn cert-btn-ghost"
                onClick={() => {
                  const next = {};
                  groupedFilteredEvents.forEach((ev) => { next[ev.eventKey] = true; });
                  setExpandedEventKeys(next);
                }}
              >
                Expand All
              </button>
              <button
                type="button"
                className="cert-btn cert-btn-ghost"
                onClick={() => {
                  const next = {};
                  groupedFilteredEvents.forEach((ev) => { next[ev.eventKey] = false; });
                  setExpandedEventKeys(next);
                }}
              >
                Collapse All
              </button>
            </div>

            {groupedFilteredEvents.length === 0 ? (
              <div className="cert-empty-state">
                No certificates match the current Event Scope / Filter / Search.
              </div>
            ) : (
              <div className="cert-events-accordion">
                {groupedFilteredEvents.map((ev) => {
                  const expanded = isEventExpanded(ev.eventKey);
                  const evRows = ev.teams.flatMap((t) => t.members);
                  const evIncludedRows = evRows.filter((r) => !excludedKeys[r._rowKey]);
                  const evPendingTeams = ev.teams.filter(
                    (t) => t.members.some((m) => !excludedKeys[m._rowKey]) && !sentBundles[t.sentKey]
                  );
                  const evSentCount = ev.teams.filter((t) => sentBundles[t.sentKey]).length;
                  const evRenderedCount = evRows.filter((r) => certsByRowKey[r._rowKey]?.dataUrl).length;

                  return (
                    <div key={ev.eventKey} className="cert-event-group">
                      <div
                        className="cert-event-header"
                        onClick={() => toggleEventExpanded(ev.eventKey)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleEventExpanded(ev.eventKey);
                          }
                        }}
                      >
                        <div className="cert-event-header-left">
                          {expanded ? <FiChevronUp /> : <FiChevronDown />}
                          <div>
                            <div className="cert-event-title">
                              <span>{ev.eventName}</span>
                              <span className="cert-code-pill">{ev.eventCode}</span>
                            </div>
                            <div className="cert-event-meta">
                              {ev.teamCount} team{ev.teamCount === 1 ? '' : 's'} • {ev.soloCount} solo • {evRenderedCount}/{ev.totalMembers} previews ready • {evSentCount}/{ev.teams.length} emails sent
                            </div>
                          </div>
                        </div>

                        <div className="cert-event-header-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="cert-btn cert-btn-sky cert-btn-sm"
                            disabled={isGenerating || evIncludedRows.length === 0}
                            onClick={() => renderCertificatesForRows(evIncludedRows, { onlyMissingOrStale: false })}
                          >
                            <FiRefreshCw /> Render Event
                          </button>
                          <button
                            type="button"
                            className="cert-btn cert-btn-success cert-btn-sm"
                            disabled={!isMailerReady || isSendingEmails || evPendingTeams.length === 0}
                            onClick={() =>
                              handleSendTeamBundles(ev.teams, {
                                skipAlreadySent: true,
                                confirmLabel: ev.eventName
                              })
                            }
                          >
                            <FiSend /> Send Event ({evPendingTeams.length})
                          </button>
                        </div>
                      </div>

                      {expanded && (
                        <div className="cert-event-body">
                          {ev.teams.map((team) => {
                            const teamIncluded = team.members.filter((m) => !excludedKeys[m._rowKey]);
                            const allChecked = teamIncluded.length === team.members.length;
                            const sentInfo = sentBundles[team.sentKey];
                            const isThisSending = sendingBundleKey === team.sentKey;
                            const commonPosition = team.members[0]?.Position || 'Participation';
                            const hasMixedPositions = team.members.some((m) => m.Position !== commonPosition);

                            const lightboxItems = team.members
                              .filter((m) => certsByRowKey[m._rowKey]?.dataUrl)
                              .map((m) => ({ row: m, cert: certsByRowKey[m._rowKey] }));

                            return (
                              <div key={team.teamKey} className={`cert-team-card ${team.isTeam ? 'is-team' : 'is-solo'} ${sentInfo ? 'is-sent' : ''}`}>
                                <div className="cert-team-header">
                                  <div className="cert-team-header-left">
                                    <input
                                      type="checkbox"
                                      checked={allChecked}
                                      onChange={(e) => setIncludedForRows(team.members, e.target.checked)}
                                      title="Include or exclude all certificates in this team"
                                    />
                                    <div>
                                      <div className="cert-team-title-line">
                                        <span className={`cert-badge ${team.isTeam ? 'info' : 'neutral'}`}>
                                          {team.isTeam ? `TEAM OF ${team.members.length}` : 'SOLO'}
                                        </span>
                                        <strong className="cert-team-name">
                                          {team.isTeam ? team.teamName : team.leaderName}
                                        </strong>
                                        {sentInfo && (
                                          <span className="cert-badge ok">
                                            Sent {sentInfo.count} cert{sentInfo.count === 1 ? '' : 's'} • {formatSentTime(sentInfo.sentAt)}
                                          </span>
                                        )}
                                      </div>
                                      <div className="cert-team-leader-line">
                                        <span>{teamIncluded.length} attachment{teamIncluded.length === 1 ? '' : 's'} → Team Leader:</span>{' '}
                                        {team.leaderEmail ? (
                                          <strong style={{ color: '#e4e4e7' }}>{team.leaderEmail}</strong>
                                        ) : (
                                          <span className="cert-badge danger">Missing Leader Email</span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="cert-team-header-actions">
                                    {team.isTeam && (
                                      <select
                                        className="cert-select cert-compact-select"
                                        style={{ minWidth: '140px' }}
                                        value={hasMixedPositions ? '' : commonPosition}
                                        onChange={(e) => {
                                          if (e.target.value) setAwardForRows(team.members, e.target.value);
                                        }}
                                      >
                                        <option value="" disabled>Award (Mixed)</option>
                                        {POSITION_PRESETS.map((pos) => (
                                          <option key={pos} value={pos}>Team: {pos}</option>
                                        ))}
                                      </select>
                                    )}
                                    <button
                                      type="button"
                                      className="cert-btn cert-btn-ghost cert-btn-sm"
                                      disabled={teamIncluded.length === 0 || isGenerating}
                                      onClick={() => handleOpenEmailPreview(team)}
                                      title="Preview exact email subject, body, recipient, and attachments"
                                    >
                                      <FiEye /> Preview Email
                                    </button>
                                    <button
                                      type="button"
                                      className="cert-btn cert-btn-ghost cert-btn-sm"
                                      disabled={teamIncluded.length === 0 || isGenerating}
                                      onClick={() => handleDownloadTeamZip(team)}
                                      title="Download ZIP of this team's certificates"
                                    >
                                      <FiDownload /> ZIP
                                    </button>
                                    <button
                                      type="button"
                                      className={`cert-btn cert-btn-sm ${sentInfo ? 'cert-btn-sky' : 'cert-btn-success'}`}
                                      disabled={!isMailerReady || isSendingEmails || isGenerating || teamIncluded.length === 0 || !team.leaderEmail}
                                      onClick={() => handleSendTeamBundles([team], { skipAlreadySent: false })}
                                    >
                                      <FiSend />
                                      {isThisSending
                                        ? 'Sending...'
                                        : sentInfo
                                          ? 'Resend'
                                          : team.isTeam
                                            ? 'Send to Leader'
                                            : 'Send Email'}
                                    </button>
                                  </div>
                                </div>

                                <div className="cert-member-grid">
                                  {team.members.map((row) => {
                                    const isIncluded = !excludedKeys[row._rowKey];
                                    const cert = certsByRowKey[row._rowKey];
                                    const isStale = Boolean(
                                      cert?.dataUrl && (cert.position !== row.Position || cert.templateVersion !== templateVersion)
                                    );
                                    const isWinner = Boolean(row.Position && row.Position.toLowerCase() !== 'participation');

                                    return (
                                      <div
                                        key={row._rowKey}
                                        className={`cert-member-card ${!isIncluded ? 'excluded' : ''} ${isWinner ? 'is-winner' : ''}`}
                                      >
                                        <div
                                          className="cert-thumb-box"
                                          onClick={() => {
                                            if (!cert?.dataUrl) {
                                              renderCertificatesForRows([row]);
                                              return;
                                            }
                                            const idx = lightboxItems.findIndex((it) => it.row._rowKey === row._rowKey);
                                            setLightboxState({
                                              items: lightboxItems,
                                              index: Math.max(0, idx)
                                            });
                                          }}
                                          title={cert?.dataUrl ? 'Click to inspect full-size certificate' : 'Click to render preview'}
                                        >
                                          {cert?.dataUrl ? (
                                            <>
                                              <img src={cert.dataUrl} alt={`Certificate for ${row.Name}`} className="cert-thumb-img" />
                                              {isStale && <span className="cert-thumb-flag warn">Outdated</span>}
                                              <span className="cert-thumb-zoom">
                                                <FiEye /> Inspect
                                              </span>
                                            </>
                                          ) : (
                                            <div className="cert-thumb-placeholder">
                                              <FiAward size={24} style={{ color: '#38bdf8' }} />
                                              <span>Click to Render Preview</span>
                                            </div>
                                          )}
                                        </div>

                                        <div className="cert-member-info">
                                          <div className="cert-member-top-row">
                                            <label className="cert-member-check">
                                              <input
                                                type="checkbox"
                                                checked={isIncluded}
                                                onChange={(e) =>
                                                  setExcludedKeys((prev) => ({
                                                    ...prev,
                                                    [row._rowKey]: !e.target.checked
                                                  }))
                                                }
                                              />
                                              <span className="cert-member-name">{row.Name}</span>
                                            </label>
                                            <span className={`cert-badge ${row._isLeader ? (row._isTeam ? 'info' : 'neutral') : 'purple'}`}>
                                              {row._isTeam ? (row._isLeader ? 'Leader' : `M${row._memberIndex}`) : 'Solo'}
                                            </span>
                                          </div>

                                          <div className="cert-member-meta">
                                            <span>{row.ParticipantCode}</span>
                                            <span>•</span>
                                            <span>{row.CertificateID}</span>
                                          </div>

                                          {(row.College || row.Email || row._memberRoll) && (
                                            <div className="cert-member-sub">
                                              {[row.College, row.Email, row._memberRoll ? `Roll: ${row._memberRoll}` : ''].filter(Boolean).join(' • ')}
                                            </div>
                                          )}

                                          <div className="cert-member-footer">
                                            <select
                                              className="cert-select cert-compact-select"
                                              style={{ flex: 1, minWidth: '120px' }}
                                              value={row.Position}
                                              onChange={(e) => setAwardForRows([row], e.target.value)}
                                            >
                                              {POSITION_PRESETS.map((pos) => (
                                                <option key={pos} value={pos}>{pos}</option>
                                              ))}
                                            </select>

                                            <button
                                              type="button"
                                              className="cert-btn cert-btn-ghost cert-btn-sm"
                                              onClick={() => renderCertificatesForRows([row])}
                                              disabled={isGenerating}
                                              title="Re-render this certificate"
                                            >
                                              <FiRefreshCw />
                                            </button>
                                            <button
                                              type="button"
                                              className="cert-btn cert-btn-ghost cert-btn-sm"
                                              disabled={!cert?.dataUrl}
                                              onClick={() => handleDownloadSingleCert(row, cert)}
                                              title="Download this PNG certificate"
                                            >
                                              <FiDownload />
                                            </button>
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: FULL-RESOLUTION CERTIFICATE LIGHTBOX */}
      {/* ===================================================================== */}
      {lightboxState && lightboxState.items[lightboxState.index] && (() => {
        const current = lightboxState.items[lightboxState.index];
        const total = lightboxState.items.length;
        return (
          <div className="cert-modal-backdrop" onClick={() => setLightboxState(null)}>
            <div className="cert-modal-card cert-lightbox-card" onClick={(e) => e.stopPropagation()}>
              <div className="cert-modal-header">
                <div>
                  <div className="cert-modal-title">{current.row.Name}</div>
                  <div className="cert-modal-sub">
                    {current.row.Event} • {current.row.TeamName} • {current.row.Role} • {current.row.Position} • {current.row.CertificateID}
                  </div>
                </div>
                <button type="button" className="cert-btn cert-btn-ghost cert-btn-sm" onClick={() => setLightboxState(null)}>
                  <FiX /> Close
                </button>
              </div>

              <div className="cert-lightbox-stage">
                <img src={current.cert.dataUrl} alt={`Full certificate preview for ${current.row.Name}`} className="cert-lightbox-img" />
              </div>

              <div className="cert-modal-footer">
                <div className="cert-toolbar-actions">
                  <button
                    type="button"
                    className="cert-btn cert-btn-ghost cert-btn-sm"
                    disabled={total <= 1}
                    onClick={() =>
                      setLightboxState((prev) => ({
                        ...prev,
                        index: (prev.index - 1 + prev.items.length) % prev.items.length
                      }))
                    }
                  >
                    <FiChevronLeft /> Prev
                  </button>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: '#a1a1aa' }}>
                    {lightboxState.index + 1} / {total}
                  </span>
                  <button
                    type="button"
                    className="cert-btn cert-btn-ghost cert-btn-sm"
                    disabled={total <= 1}
                    onClick={() =>
                      setLightboxState((prev) => ({
                        ...prev,
                        index: (prev.index + 1) % prev.items.length
                      }))
                    }
                  >
                    Next <FiChevronRight />
                  </button>
                </div>

                <button
                  type="button"
                  className="cert-btn cert-btn-success cert-btn-sm"
                  onClick={() => handleDownloadSingleCert(current.row, current.cert)}
                >
                  <FiDownload /> Download PNG
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ===================================================================== */}
      {/* MODAL: EMAIL BUNDLE PREVIEW (BEFORE SENDING TO TEAM LEADER) */}
      {/* ===================================================================== */}
      {emailPreviewModal && (
        <div className="cert-modal-backdrop" onClick={() => setEmailPreviewModal(null)}>
          <div className="cert-modal-card" style={{ maxWidth: '680px' }} onClick={(e) => e.stopPropagation()}>
            <div className="cert-modal-header">
              <div>
                <div className="cert-modal-title">Email Bundle Preview</div>
                <div className="cert-modal-sub">
                  {emailPreviewModal.teamGroup.eventName} • {emailPreviewModal.teamGroup.isTeam ? emailPreviewModal.teamGroup.teamName : emailPreviewModal.teamGroup.leaderName}
                </div>
              </div>
              <button type="button" className="cert-btn cert-btn-ghost cert-btn-sm" onClick={() => setEmailPreviewModal(null)}>
                <FiX /> Close
              </button>
            </div>

            <div className="cert-email-preview-fields">
              <div><span className="cert-field-label">To (Team Leader)</span><div className="cert-preview-box">{emailPreviewModal.to || 'Missing Team Leader email!'}</div></div>
              <div><span className="cert-field-label">Subject</span><div className="cert-preview-box">{emailPreviewModal.subject}</div></div>
              <div><span className="cert-field-label">Message Body</span><pre className="cert-preview-pre">{emailPreviewModal.body}</pre></div>
              <div>
                <span className="cert-field-label">Attachments ({emailPreviewModal.attachments.length} PNG file{emailPreviewModal.attachments.length === 1 ? '' : 's'})</span>
                <div className="cert-attachments-list">
                  {emailPreviewModal.attachments.map((att) => (
                    <div key={att.rowKey} className="cert-attachment-chip">
                      <FiAward style={{ color: '#38bdf8' }} />
                      <span>{att.fileName}</span>
                      <span style={{ color: '#71717a' }}>({att.memberName})</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="cert-modal-footer">
              <button type="button" className="cert-btn cert-btn-ghost" onClick={() => setEmailPreviewModal(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="cert-btn cert-btn-success"
                disabled={!isMailerReady || isSendingEmails || !emailPreviewModal.to || emailPreviewModal.attachments.length === 0}
                onClick={async () => {
                  const target = emailPreviewModal.teamGroup;
                  setEmailPreviewModal(null);
                  await handleSendTeamBundles([target], { skipAlreadySent: false });
                }}
              >
                <FiSend />
                {isMailerReady ? `Send ${emailPreviewModal.attachments.length} Certs to Leader` : 'Connect Gmail First'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
