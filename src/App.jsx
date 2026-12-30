import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { supabase } from './supabaseClient';
import QRCode from 'qrcode';
import { QRCodeSVG } from 'qrcode.react';
import { createPortal } from 'react-dom';
import TechText from './TechText';
const FlowingMenu = lazy(() => import('./components/FlowingMenu'));
import TearTicket from './components/TearTicket';
import LatticeLoader from './components/LatticeLoader';
const CursorGrid = lazy(() => import('./components/CursorGrid'));
import Dock from './components/Dock';
const StaggeredMenu = lazy(() => import('./components/StaggeredMenu'));
const MorphSlider = lazy(() => import('./components/MorphSlider'));
import Stepper, { Step } from './components/Stepper';
const DodgeField = lazy(() => import('./components/DodgeField'));
const Masonry = lazy(() => import('./components/Masonry'));
const BorderGlow = lazy(() => import('./components/BorderGlow'));
const SplitText = lazy(() => import('./components/SplitText'));
const Silk = lazy(() => import('./components/Silk'));
const PatternWaves = lazy(() => import('./components/PatternWaves'));
import SafeVisual from './components/SafeVisual';
import { FiHome, FiCalendar, FiActivity, FiUserPlus, FiBookmark, FiCheckCircle, FiAlertCircle, FiLock, FiImage } from 'react-icons/fi';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { useTransitionNavigate } from './components/AsciiPageTransition';
import GradientASCII from './components/GradientASCII';
import GlareHover from './components/GlareHover';
const ProfilePage = lazy(() => import('./components/ProfilePage'));
const AdminDashboard = lazy(() => import('./components/AdminDashboard'));
const CopperDashboard = lazy(() => import('./components/CopperDashboard'));
const CopperPrankEngine = lazy(() => import('./components/CopperPrankEngine'));
const LaunchPage = lazy(() => import('./components/LaunchPage'));
import { generateEntryPassEmailHtml } from './utils/entryPassEmail';
import { notifyAdmin } from './utils/adminNotify';
import { generateCardImagePng } from './utils/cardImageGenerator';
const SpotlightTour = lazy(() => import('./components/SpotlightTour'));
import {
  COORDINATORS_CONFIG_EVENT_CODE,
  fetchGlobalCoordinatorsMap,
  getEventCoordinators
} from './utils/eventCoordinators';
const SponsorMarquee = lazy(() => import('./components/SponsorMarquee'));
const FAQSection = lazy(() => import('./components/FAQSection'));
const SrishtiFooter = lazy(() => import('./components/SrishtiFooter'));
const LegalModal = lazy(() => import('./components/LegalModal'));
const InfoPages = lazy(() => import('./components/InfoPages'));
const TraceBotRulebook = lazy(() => import('./components/TraceBotRulebook'));
import SrishtiNoticeModal from './components/SrishtiNoticeModal';
import StickerSpinModal from './components/StickerSpinModal';
import {
  captureInboundReferralFromUrl,
  completeInboundReferralConversion,
  consumeClaimStickersFromUrl
} from './utils/stickerStore';
import {
  UPI_CONFIG_EVENT_CODE,
  DEFAULT_UPI_ACCOUNTS,
  fetchUpiAccountsConfig,
  selectActiveUpiAccount,
  generateUniqueUpiCode,
  buildUpiPaymentUri
} from './utils/upiConfig';
import { SPONSORS_CONFIG_EVENT_CODE } from './utils/sponsorsConfig';
import { DEFAULT_GALLERY_ITEMS, fetchGalleryItems } from './utils/mediaStore';
import {
  IS_MAIN_HOST_ONLY,
  IS_REGISTER_HOST_ONLY,
  MAIN_BASE_URL,
  REGISTER_BASE_URL,
  buildExternalUrl,
  getPublicProfileUrl
} from './utils/appHosts';
import './App.css';

async function extractEdgeErrorMessage(edgeError, edgeData, fallbackMsg) {
  if (edgeData?.error) return edgeData.error;
  try {
    if (edgeError?.context && typeof edgeError.context.json === 'function') {
      const parsed = await edgeError.context.json();
      if (parsed?.error) return parsed.error;
    }
  } catch (_) { }
  return edgeError?.message || fallbackMsg;
}

const DEFAULT_RULES_IMAGE = 'https://images.unsplash.com/photo-1516222338250-863216ce01ea?q=80&w=1600&auto=format&fit=crop';

function parsePrizeAmount(rawPrize) {
  const str = String(rawPrize || '').trim();
  if (!str || /updating|soon|tba|tbd/i.test(str)) return 0;
  const cleaned = str.replace(/^prize\s*pool\s*[:\-–—/]?\s*/i, '').trim();
  const kMatch = cleaned.match(/([\d,]+(?:\.\d+)?)\s*k\b/i);
  if (kMatch) {
    const val = parseFloat(kMatch[1].replace(/,/g, ''));
    return Number.isFinite(val) ? Math.round(val * 1000) : 0;
  }
  const numMatch = cleaned.match(/[\d,]+(?:\.\d+)?/);
  if (!numMatch) return 0;
  const val = parseFloat(numMatch[0].replace(/,/g, ''));
  return Number.isFinite(val) ? Math.round(val) : 0;
}

function formatPrizeLabel(rawPrize) {
  const str = String(rawPrize || '').trim();
  if (!str) return 'Prize Pool Updating';
  const stripped = str.replace(/^prize\s*pool\s*[:\-–—/]?\s*/i, '').trim();
  if (/^\d[\d,]*$/.test(stripped)) {
    const amount = parseInt(stripped.replace(/,/g, ''), 10);
    if (Number.isFinite(amount) && amount > 0) {
      return `₹${amount.toLocaleString('en-IN')}`;
    }
  }
  return str;
}

// Official SRISHTI 2.7 Database Events Catalog (Single-day fest: January 8, 2027, sorted by name)
let FEST_EVENTS = [
  {
    id: 'SRI27-CODE',
    event_code: 'SRI27-CODE',
    label: 'CODERUSH',
    category: 'Coding & Debugging',
    group: 'Team Events',
    type: 'team',
    minTeamSize: 2,
    maxTeamSize: 2,
    image: '/assets/posters/coderush.jpg',
    rulesImage: '/assets/posters/coderush-rules.jpg',
    rulesText:
      '• A team consists of 2 members.\n• Valid college ID is necessary.\n• Participants must reach the venue 15 mins before the starting time of the event.\n• Spot registration is available.\n• Round 1: All participants must have a smartphone with network connection. Top 10 teams with the highest score advance to Round 2 (ties broken by time).\n• Round 2: No mobile phones are allowed. Output format will be given and the code should align with the given output format. Top 5 teams advance to Round 3 (ties broken by time).\n• Round 3: No mobile phones are allowed. Each team will be given Python code with errors. Debugging should be done according to the given logic. Top 2 teams with the highest marks will be awarded (ties broken by time).',
    details: 'Algorithmic coding and debugging challenge against the clock (Team of 2).',
    venue: 'Computer Lab',
    date: 'Jan 8, 2027',
    time: '9:30 AM - 12:30 PM',
    fee: 150,
    prizePool: '₹5,000'
  },
  {
    id: 'SRI27-HUNT',
    event_code: 'SRI27-HUNT',
    label: 'HEIST & SEEK',
    category: 'Treasure Hunt',
    group: 'Team Events',
    type: 'team',
    minTeamSize: 4,
    maxTeamSize: 5,
    image: '/assets/posters/heist-and-seek.jpg',
    rulesImage: '/assets/posters/heist-and-seek-rules.jpg',
    rulesText:
      '• Open to all UG and PG students from all colleges.\n• Multiple teams from the same college are permitted.\n• Each team must consist of 4–5 members.\n• All participants must report to the venue at 9:00 AM.\n• Valid student ID is mandatory for all participants.\n• The competition consists of three rounds, with the top five teams qualifying for the final round.\n• Online registration is available; one team member may register on behalf of the team.\n• Spot registration is available.\n• Any form of misconduct will result in disqualification.\n• The decision of the jury panel will be final and binding.',
    details: 'Unravel cryptic campus riddles and hidden technical clues (Team of 4 or 5).',
    venue: 'College Campus',
    date: 'Jan 8, 2027',
    time: '9:30 AM - 1:30 PM',
    fee: 250,
    prizePool: '₹7,000'
  },
  {
    id: 'SRI27-QUIZ',
    event_code: 'SRI27-QUIZ',
    label: 'INQUIZITIVE',
    category: 'Quiz Competition',
    group: 'Team Events',
    type: 'team',
    minTeamSize: 2,
    maxTeamSize: 2,
    image: '/assets/posters/inquizitive.jpg',
    rulesImage: '/assets/posters/inquizitive-rules.jpg',
    rulesText:
      '• All participants must report at the venue on or before 9:45 AM.\n• Reporting time for the Second (Final) Round is 12:45 PM.\n• College and HSS students are eligible to participate.\n• Both participants of a team must belong to the same category, either College or HSS.\n• Each team shall consist of two members.\n• More than one team from the same institution is allowed.\n• College/School ID card is mandatory for all participants.\n• The Preliminary Round will be conducted via MOODLE Login.\n• For the Preliminary Round, one mobile phone with active internet connection per team is mandatory.\n• Use of electronic devices other than the permitted mobile phone is strictly prohibited during the event.\n• Use of mobile phones, smart watches, or any other electronic devices is strictly prohibited during the Final Round.\n• The quiz will consist of 75% questions from Computer Science & IT and 25% from General Knowledge.\n• Three teams each from College and HSS categories will be selected for the Final Round.\n• Replacement of any participant is not permitted after registration.\n• The decision of the Quiz Master will be final and binding.\n• Lunch will not be provided to participants.',
    details: 'Premier IT & General Tech Quiz battle of sharpest minds (Team of 2).',
    venue: 'Seminar Hall',
    date: 'Jan 8, 2027',
    time: '9:30 AM - 3:00 PM',
    fee: 100,
    prizePool: '₹5,000'
  },
  {
    id: 'SRI27-RELAY',
    event_code: 'SRI27-RELAY',
    label: 'CODEX',
    category: 'Relay Coding',
    group: 'Team Events',
    type: 'team',
    minTeamSize: 2,
    maxTeamSize: 2,
    image: '/assets/posters/relay-coding.jpg',
    rulesImage: '/assets/posters/codex-rules.jpg',
    rulesText:
      '• Each team must consist of exactly 2 participants.\n• Participants must use only the programming language and coding environment specified by the organisers.\n• The use of AI tools, online resources, mobile phones or external storage devices is strictly prohibited.\n• Communication with teammates or other participants outside the permitted discussion period is not allowed.\n• Participants must complete their assigned sections independently, without external assistance.\n• Participants are allowed to compile, execute and debug their code within their allotted time.\n• Only code saved and submitted before the timer expires will be considered for evaluation.\n• Marks will be awarded based on automated test-case results and time.\n• Additional marks may be awarded for early completion, subject to successful completion of the assigned task.\n• The top 1/4th of teams from Round 1 will qualify for Round 2.\n• Any violation of the rules may result in disqualification.\n• The decision of the judges and event coordinators will be final and binding.',
    details: 'Fast-paced tag-team programming relay challenge (Team of 2).',
    venue: 'Computer Lab',
    date: 'Jan 8, 2027',
    time: '1:00 PM - 3:30 PM',
    fee: 150,
    prizePool: '₹5,000'
  },
  {
    id: 'SRI17-TRACE',
    event_code: 'SRI17-TRACE',
    label: 'TRACEBOT',
    category: 'Robotics',
    group: 'Team Events',
    type: 'both',
    minTeamSize: 1,
    maxTeamSize: 4,
    image: '/assets/posters/tracebot.jpg',
    rulesImage: '/assets/posters/tracebot-rules.jpg',
    rulesText:
      '• Objective: Build an autonomous robot to follow a black line on a white flex banner (and vice-versa with color inversions) in the shortest time.\n• Dimensions & Weight: Strictly within 22 × 22 × 22 cm at start; max 1 kg (incl. batteries).\n• Power & Batteries: Max 12V DC anywhere in the bot; batteries must be sealed & immobilized (Li-Ion, Li-Po, NiCd, etc.).\n• Autonomy & Construction: No Bluetooth/Wi-Fi/wireless control once run starts. No Lego or ready-made kits.\n• Track Features: Acute angles (<90°), crossovers, gaps, curves, color inversions, and white checkpoint markers. Separate Test Track always open; Main Track confidential until Track Reveal.\n• Two-Block System (4 hrs): Block 1 (first 2 hrs) = Run 1 exclusive (FCFS, missed = Void/DNF). Halftime reset & cleaning. Block 2 (last 2 hrs) = Run 2 exclusive.\n• Gameplay: Max 3 min/run. 1 pre-run Sensor Check (Start → CP1, hardware tuning only). Max 5 repositions/run (placed at last traversed checkpoint, timer does NOT stop). No calibration on Main Track.\n• Scoring: Best time of 2 runs (Tier 1: full completion; Tier 2: farthest checkpoint in shortest time; Tie-breaker: average time).\n• Arena Damage: High-traction tires allowed, but leaving residue or tearing the flex leads to disqualification.\n• Team Size: 2–4 members. Judge\'s verdict is final.',
    details: 'Autonomous line-following robotics race on intricate tracks.',
    venue: 'CS Lab',
    date: 'Jan 8, 2027',
    time: '10:00 AM - 12:00 PM',
    fee: 250,
    prizePool: '₹15,000'
  }
];

const SPIRAL_MOMENTS = [
  'https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=500&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?q=80&w=500&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?q=80&w=500&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1511512578047-dfb367046420?q=80&w=500&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?q=80&w=500&auto=format&fit=crop',
  'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?q=80&w=500&auto=format&fit=crop'
];

const GALLERY_ITEMS = [
  { id: 1, img: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?q=80&w=600&auto=format&fit=crop', height: 400 },
  { id: 2, img: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?q=80&w=600&auto=format&fit=crop', height: 250 },
  { id: 3, img: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?q=80&w=600&auto=format&fit=crop', height: 600 },
  { id: 4, img: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?q=80&w=600&auto=format&fit=crop', height: 350 },
  { id: 5, img: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?q=80&w=600&auto=format&fit=crop', height: 450 },
  { id: 6, img: 'https://images.unsplash.com/photo-1518770660439-4636190af475?q=80&w=600&auto=format&fit=crop', height: 300 },
  { id: 7, img: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=600&auto=format&fit=crop', height: 500 },
  { id: 8, img: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?q=80&w=600&auto=format&fit=crop', height: 350 },
  { id: 9, img: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?q=80&w=600&auto=format&fit=crop', height: 550 },
  { id: 10, img: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?q=80&w=600&auto=format&fit=crop', height: 400 },
];


const EVENTS_ASCII_COLORS = ['#1e3fd8', '#f6f8ff', '#a5d8ff', '#38bdf8'];

export default function App() {
  const { transitionNavigate: navigate, isPageTransitioning } = useTransitionNavigate();
  const location = useLocation();

  const isRegisterPage =
    location.pathname.startsWith('/register') ||
    (IS_REGISTER_HOST_ONLY && location.pathname === '/');
  const isProfilePage = location.pathname.startsWith('/profile');
  const isAdminPage = location.pathname.startsWith('/admin');
  const isCopperPage = location.pathname.startsWith('/copper');
  const isLaunchPage = location.pathname.startsWith('/launch');

  const crossHostRedirectUrl = React.useMemo(() => {
    if (IS_MAIN_HOST_ONLY && REGISTER_BASE_URL && (isRegisterPage || isProfilePage)) {
      return buildExternalUrl(REGISTER_BASE_URL, `${location.pathname}${location.search}${location.hash}`);
    }
    if (IS_REGISTER_HOST_ONLY && MAIN_BASE_URL && (isAdminPage || isCopperPage)) {
      return buildExternalUrl(MAIN_BASE_URL, `${location.pathname}${location.search}${location.hash}`);
    }
    return null;
  }, [isRegisterPage, isProfilePage, isAdminPage, isCopperPage, location.pathname, location.search, location.hash]);

  useEffect(() => {
    if (crossHostRedirectUrl) {
      window.location.replace(crossHostRedirectUrl);
    }
  }, [crossHostRedirectUrl]);

  const previewPanelRef = useRef(null);
  const [coordinatorsRev, setCoordinatorsRev] = useState(0);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalModalType, setLegalModalType] = useState('privacy'); // 'privacy' | 'terms' | 'conduct'

  const handleOpenLegal = (type = 'privacy') => {
    setLegalModalType(type);
    setLegalModalOpen(true);
  };

  // Modern In-App Srishti Notice/Alert Dialog System (Replaces native browser alerts)
  const [appNotice, setAppNotice] = useState(null);

  const showNotice = useCallback(({ title, message, type = 'info', actionText, onAction, dismissText = 'Got It' }) => {
    setAppNotice({
      title,
      message,
      type,
      actionText,
      onAction,
      dismissText
    });
  }, []);

  const closeNotice = useCallback(() => {
    setAppNotice(null);
  }, []);

  // Globally intercept window.alert so even legacy or external handlers trigger the custom website dialog
  useEffect(() => {
    const originalAlert = window.alert;
    window.alert = (msg) => {
      const s = String(msg ?? '');
      const sLower = s.toLowerCase();
      let title = 'Fest Notice';
      let type = 'info';
      let actionText = null;
      let onAction = null;

      if (sLower.includes('already registered')) {
        title = 'Already Registered';
        type = 'info';
        actionText = 'View My Pass';
        onAction = () => navigate('/profile');
      } else if (sLower.includes('closed')) {
        title = 'Registrations Closed';
        type = 'warning';
        actionText = 'Check Profile';
        onAction = () => navigate('/profile');
      } else if (sLower.includes('error') || sLower.includes('failed') || sLower.includes('invalid')) {
        title = 'Attention Required';
        type = 'error';
      } else if (sLower.includes('verify') || sLower.includes('required') || sLower.includes('pending')) {
        title = 'Action Required';
        type = 'warning';
      } else if (sLower.includes('success') || sLower.includes('confirmed') || sLower.includes('approved')) {
        title = 'Success';
        type = 'success';
      }

      showNotice({
        title,
        message: s,
        type,
        actionText,
        onAction,
        dismissText: actionText ? 'Dismiss' : 'Got It'
      });
    };

    return () => {
      window.alert = originalAlert;
    };
  }, [navigate, showNotice]);

  // Dynamic event loading directly from Supabase events table
  const [liveEvents, setLiveEvents] = useState([]);
  const [liveEventsSynced, setLiveEventsSynced] = useState(false);

  useEffect(() => {
    const fetchLiveEvents = async () => {
      try {
        fetchGlobalCoordinatorsMap().then(() => setCoordinatorsRev(r => r + 1)).catch(() => {});
        const { data: dbEvents, error } = await supabase
          .from('events')
          .select('*')
          .order('name', { ascending: true });

        if (error) throw error;

        if (Array.isArray(dbEvents)) {
          const isStockPlaceholderUrl = (u) => !u || String(u).includes('images.unsplash.com');
          const visibleDbEvents = dbEvents.filter(
            (ev) =>
              ev.category !== 'SYSTEM' &&
              String(ev.category || '').trim().toUpperCase() !== 'MERCH' &&
              ev.event_code !== 'SRI27-TEE' &&
              ev.event_code !== 'SRI27-PLUSH' &&
              ev.event_code !== 'SRI27-WALTZ' &&
              ev.event_code !== 'COPPER_SYS_CONFIG' &&
              ev.event_code !== 'CERT_TEMPLATE_CONFIG' &&
              ev.event_code !== COORDINATORS_CONFIG_EVENT_CODE &&
              ev.event_code !== UPI_CONFIG_EVENT_CODE &&
              ev.event_code !== SPONSORS_CONFIG_EVENT_CODE &&
              String(ev.status || '').toLowerCase() !== 'cancelled'
          );
          const merged = visibleDbEvents.map(ev => {
            const fallback = FEST_EVENTS.find(d =>
              d.id.toLowerCase() === ev.event_code?.toLowerCase() ||
              `sri27-${d.id.toLowerCase()}` === ev.event_code?.toLowerCase() ||
              d.id === ev.id ||
              d.event_code?.toLowerCase() === ev.event_code?.toLowerCase()
            );
            const rawType = fallback?.type || String(ev.registration_type || '').trim().toLowerCase();
            const isBoth = rawType === 'both';
            const isTeam = !isBoth && (
              rawType === 'team' ||
              (!rawType && (
                (ev.max_team_size && Number(ev.max_team_size) > 1) ||
                fallback?.type === 'team' ||
                fallback?.group === 'Team Events'
              ))
            );
            const resolvedType = isBoth ? 'both' : isTeam ? 'team' : 'individual';
            const resolvedGroup = isBoth ? 'Solo & Team Events' : isTeam ? 'Team Events' : 'Solo Events';
            const resolvedMinSize = fallback?.minTeamSize || (resolvedType === 'team' ? 2 : 1);
            const resolvedMaxSize = fallback?.maxTeamSize || ((isBoth || isTeam)
              ? Math.max(2, Number(ev.max_team_size) || 4)
              : 1);

            const rawName = String(ev.name || '').trim();
            const upperName = rawName.toUpperCase();
            const codeUpper = String(ev.event_code || '').trim().toUpperCase();
            const normalizedLabel =
              upperName === 'HIEST & SEEK'
                ? 'HEIST & SEEK'
                : (codeUpper === 'SRI27-CODE' && upperName === 'CODING & DEBUGGING')
                  ? 'CODERUSH'
                  : (upperName || fallback?.label || codeUpper);

            const dbPrize = String(ev.prize_pool || '').trim();
            const resolvedPrizeRaw =
              dbPrize && !/updating/i.test(dbPrize) ? dbPrize : (fallback?.prizePool || 'Prize Pool Updating');
            const resolvedFee =
              Number(ev.registration_fee) > 0 ? Number(ev.registration_fee) : (fallback?.fee ?? 0);

            const dbTime = ev.start_time
              ? (ev.end_time ? `${ev.start_time.substring(0, 5)} - ${ev.end_time.substring(0, 5)}` : ev.start_time.substring(0, 5))
              : '';
            const isStaleDefaultTime = !dbTime || dbTime === '10:00 - 12:00' || dbTime === '10:00';

            return {
              id: ev.event_code || ev.id,
              dbId: ev.id,
              event_code: ev.event_code,
              label: normalizedLabel,
              category: fallback?.category || ev.category || 'TECHNICAL',
              group: resolvedGroup,
              image: !isStockPlaceholderUrl(ev.banner_url) ? ev.banner_url : (fallback?.image || '/assets/posters/coderush.jpg'),
              rulesImage: !isStockPlaceholderUrl(ev.rules_image_url) ? ev.rules_image_url : (fallback?.rulesImage || DEFAULT_RULES_IMAGE),
              rulesText: ev.rules_text || fallback?.rulesText || '',
              prizePool: formatPrizeLabel(resolvedPrizeRaw),
              details: fallback?.details || (ev.venue ? `Venue: ${ev.venue}. Fee: ₹${resolvedFee}` : 'Fest event'),
              date: ev.date || fallback?.date || '2027-01-08',
              time: isStaleDefaultTime ? (fallback?.time || dbTime || '10:00 AM') : dbTime,
              fee: resolvedFee,
              type: resolvedType,
              minTeamSize: resolvedMinSize,
              maxTeamSize: resolvedMaxSize,
              coordinators: ev.coordinators || fallback?.coordinators || null
            };
          }).sort((a, b) => (a.label || '').localeCompare(b.label || '', undefined, { sensitivity: 'base' }));
          setLiveEvents(merged);
        }
      } catch (err) {
        console.warn('Could not sync dynamic events from Supabase:', err);
        setLiveEvents(FEST_EVENTS);
      } finally {
        setLiveEventsSynced(true);
      }
    };
    fetchLiveEvents();

    const handleCoordinatorsUpdate = (e) => {
      setCoordinatorsRev(r => r + 1);
      const updatedCode = e.detail?.eventCode;
      if (updatedCode && e.detail?.coordinators) {
        setLiveEvents(prev => prev.map(ev => {
          const match = (ev.event_code || ev.id || '').toUpperCase() === updatedCode;
          if (match) {
            return { ...ev, coordinators: e.detail.coordinators };
          }
          return ev;
        }));
        setSelectedEventDetails(prev => {
          if (prev && (prev.event_code || prev.id || '').toUpperCase() === updatedCode) {
            return { ...prev, coordinators: e.detail.coordinators };
          }
          return prev;
        });
      }
    };
    window.addEventListener('srishti_coordinators_updated', handleCoordinatorsUpdate);
    return () => window.removeEventListener('srishti_coordinators_updated', handleCoordinatorsUpdate);
  }, []);

  const matchEventRoute = location.pathname.match(/^\/register\/([a-zA-Z0-9-_]+)$/);
  const routeParam = matchEventRoute ? matchEventRoute[1].toLowerCase() : '';
  const activeEventData = matchEventRoute ? liveEvents.find(e => {
    const eId = (e.id || '').toLowerCase();
    const eCode = (e.event_code || '').toLowerCase();
    const eLabel = (e.label || '').toLowerCase();
    return eId === routeParam ||
      eCode === routeParam ||
      `sri27-${routeParam}` === eCode ||
      `sri27-${routeParam}` === eId ||
      eId.includes(routeParam) ||
      routeParam.includes(eId.replace('sri27-', '')) ||
      eLabel.includes(routeParam);
  }) : null;
  const eventRegistrationFee = Math.max(0, Number(activeEventData?.fee) || 0);
  const requiresPayment = eventRegistrationFee > 0;

  const sliderItems = React.useMemo(() => {
    if (!activeEventData) return [];
    return [
      { image: activeEventData.image, caption: 'Poster' },
      { image: activeEventData.rulesImage || DEFAULT_RULES_IMAGE, caption: 'Rules' }
    ];
  }, [activeEventData]);

  const competitionEvents = liveEvents;

  const totalPrizePool = React.useMemo(
    () => competitionEvents.reduce((sum, ev) => sum + parsePrizeAmount(ev.prizePool), 0),
    [competitionEvents]
  );

  const [liveGalleryItems, setLiveGalleryItems] = useState(DEFAULT_GALLERY_ITEMS);

  useEffect(() => {
    if (IS_REGISTER_HOST_ONLY) return;
    fetchGalleryItems()
      .then((rows) => {
        if (Array.isArray(rows) && rows.length > 0) {
          const replacements = DEFAULT_GALLERY_ITEMS.slice(0, 3);
          setLiveGalleryItems(
            rows.map((r, idx) => {
              const isUnsplash = String(r?.img || '').includes('images.unsplash.com');
              if (idx < 3 && isUnsplash && replacements[idx]) {
                return {
                  id: r.id,
                  img: replacements[idx].img,
                  height: replacements[idx].height,
                  title: replacements[idx].title
                };
              }
              return { id: r.id, img: r.img, height: r.height || 380, title: r.title || '' };
            })
          );
        }
      })
      .catch(() => { });
  }, []);

  const [activeSection, setActiveSection] = useState('home');
  const [selectedEventTrack, setSelectedEventTrack] = useState('');
  const [selectedEventDetails, setSelectedEventDetails] = useState(null);
  const [showTraceBotRulebook, setShowTraceBotRulebook] = useState(false);

  // Initial loader states (dedicated sub-routes and separate register host skip home splash slide)
  const [isAppLoading, setIsAppLoading] = useState(
    () =>
      !IS_REGISTER_HOST_ONLY &&
      !(
        location.pathname.startsWith('/register') ||
        location.pathname.startsWith('/profile') ||
        location.pathname.startsWith('/admin') ||
        location.pathname.startsWith('/copper') ||
        location.pathname.startsWith('/rulebook') ||
        location.pathname.startsWith('/about') ||
        location.pathname.startsWith('/contact') ||
        location.pathname.startsWith('/refund-policy') ||
        location.pathname.startsWith('/cancellation-policy') ||
        location.pathname.startsWith('/terms') ||
        location.pathname.startsWith('/privacy-policy')
      )
  );
  const [eventsLoaded, setEventsLoaded] = useState(false);

  // Registration form states with robust instant localStorage initializers
  const getInitialEmail = () => {
    try {
      return (localStorage.getItem('srishti_session') || '').replace(/['"]+/g, '').trim();
    } catch (_) { return ''; }
  };

  const getInitialProfileField = (field, fallbackKey) => {
    try {
      const email = (localStorage.getItem('srishti_session') || '').replace(/['"]+/g, '').trim().toLowerCase();
      if (email) {
        const cachedRaw = localStorage.getItem(`srishti_profile_${email}`);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (parsed && parsed[field]) return parsed[field];
        }
      }
      if (fallbackKey) {
        const fb = localStorage.getItem(fallbackKey);
        if (fb) return fb;
      }
      return '';
    } catch (_) { return ''; }
  };

  const [formEmail, setFormEmail] = useState(getInitialEmail);
  const [formName, setFormName] = useState(() => getInitialProfileField('name', 'srishti_user_name'));
  const [formCollege, setFormCollege] = useState(() => getInitialProfileField('college', 'srishti_user_college'));
  const [formPhone, setFormPhone] = useState(() => getInitialProfileField('phone', 'srishti_user_phone'));
  const [formRoll, setFormRoll] = useState(() => getInitialProfileField('department', 'srishti_user_roll'));
  const [formTeamSize, setFormTeamSize] = useState(1);
  const [formStatus, setFormStatus] = useState('idle');
  const [isRegistered, setIsRegistered] = useState(false);
  const [isFormMenuOpen, setIsFormMenuOpen] = useState(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
  const [participantCode, setParticipantCode] = useState('');
  const [regPortalStatus, setRegPortalStatus] = useState(() => {
    try {
      return localStorage.getItem('srishti_reg_portal_status') || 'open';
    } catch (_) {
      return 'open';
    }
  });

  useEffect(() => {
    const handlePortalStatusSync = () => {
      try {
        const current = localStorage.getItem('srishti_reg_portal_status') || 'open';
        setRegPortalStatus(current);
      } catch (_) { }
    };
    window.addEventListener('storage', handlePortalStatusSync);
    window.addEventListener('srishti_reg_portal_update', handlePortalStatusSync);
    return () => {
      window.removeEventListener('storage', handlePortalStatusSync);
      window.removeEventListener('srishti_reg_portal_update', handlePortalStatusSync);
    };
  }, []);

  const isPortalClosed = regPortalStatus === 'closed';

  // Global auth state check
  const [currentUserSession, setCurrentUserSession] = useState(() => {
    return localStorage.getItem('srishti_session') || null;
  });
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [activeTourStep, setActiveTourStep] = useState(null);

  const hasParticipantProfile = Boolean(
    currentUserSession && (
      localStorage.getItem(`srishti_profile_${currentUserSession.toLowerCase().trim()}`) ||
      localStorage.getItem('srishti_user_name')
    )
  );

  useEffect(() => {
    let isMounted = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!isMounted) return;
      if (session?.user?.email) {
        setCurrentUserSession(session.user.email);
        localStorage.setItem('srishti_session', session.user.email.toLowerCase().trim());
      } else if (!localStorage.getItem('srishti_session')) {
        setCurrentUserSession(null);
      }
      setIsAuthLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!isMounted) return;
      if (session?.user?.email) {
        setCurrentUserSession(session.user.email);
        localStorage.setItem('srishti_session', session.user.email.toLowerCase().trim());
      } else {
        const stored = localStorage.getItem('srishti_session');
        setCurrentUserSession(stored || null);
      }
    });

    return () => {
      isMounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  const [catchSpinModalOpen, setCatchSpinModalOpen] = useState(false);

  useEffect(() => {
    captureInboundReferralFromUrl();
    consumeClaimStickersFromUrl(participantCode, currentUserSession || formEmail || '');
  }, [location.search, participantCode, currentUserSession, formEmail]);

  // Track all events registered by the current user session
  const [userRegistrations, setUserRegistrations] = useState(() => {
    try {
      const email = (localStorage.getItem('srishti_session') || '').replace(/['"]+/g, '').trim().toLowerCase();
      if (email) {
        const cached = localStorage.getItem(`srishti_user_registrations_${email}`);
        if (cached) return JSON.parse(cached);
      }
    } catch (_) { }
    return [];
  });

  const fetchUserRegistrations = async (emailToFetch) => {
    const cleanEmail = (emailToFetch || formEmail || localStorage.getItem('srishti_session') || '').replace(/['"]+/g, '').trim().toLowerCase();
    if (!cleanEmail) {
      setUserRegistrations([]);
      return [];
    }

    // 1. If authenticated with Supabase, always reconcile against authoritative server registrations
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token && session.user?.email?.trim().toLowerCase() === cleanEmail) {
        const { data, error } = await supabase.functions.invoke('participant-profile', {
          body: { action: 'get' }
        });
        if (!error && data) {
          if (data.not_registered) {
            localStorage.removeItem(`srishti_user_registrations_${cleanEmail}`);
            setUserRegistrations([]);
            return [];
          }
          if (data.success && Array.isArray(data.registrations)) {
            const activeRegs = data.registrations.filter((r) => {
              const st = String(r?.status || '').toLowerCase();
              const ps = String(r?.payment_status || '').toLowerCase();
              return st !== 'cancelled' && ps !== 'rejected' && ps !== 'failed';
            });
            localStorage.setItem(`srishti_user_registrations_${cleanEmail}`, JSON.stringify(activeRegs));
            setUserRegistrations(activeRegs);
            return activeRegs;
          }
        }
      }
    } catch (_) {}

    // 2. Fallback to clean device cache only for non-cancelled/non-rejected records
    try {
      const cached = JSON.parse(localStorage.getItem(`srishti_user_registrations_${cleanEmail}`) || '[]');
      const regs = Array.isArray(cached)
        ? cached.filter((r) => {
            const st = String(r?.status || '').toLowerCase();
            const ps = String(r?.payment_status || '').toLowerCase();
            return st !== 'cancelled' && ps !== 'rejected' && ps !== 'failed';
          })
        : [];
      setUserRegistrations(regs);
      return regs;
    } catch (_) {
      setUserRegistrations([]);
      return [];
    }
  };
  const isEventAlreadyRegistered = (ev) => {
    if (!ev || !currentUserSession || !userRegistrations || userRegistrations.length === 0) return false;
    const isUuid = (val) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
    const evDbId = String(ev.dbId || '').trim().toLowerCase();
    const evId = String(ev.id || '').trim().toLowerCase();
    const evCode = String(ev.event_code || ev.code || '').trim().toLowerCase();
    const evName = String(ev.name || ev.label || '').trim().toLowerCase();

    return userRegistrations.some(r => {
      if (!r) return false;
      const st = String(r.status || '').toLowerCase();
      const ps = String(r.payment_status || '').toLowerCase();
      if (st === 'cancelled' || ps === 'rejected' || ps === 'failed') return false;

      const rId = String(r.event_id || r.events?.id || '').trim().toLowerCase();
      const rCode = String(r.event_code || r.events?.event_code || '').trim().toLowerCase();
      const rName = String(r.event_name || r.events?.name || '').trim().toLowerCase();

      if (evDbId && rId && isUuid(evDbId) && isUuid(rId)) return evDbId === rId;
      if (evCode && rCode) return evCode === rCode;
      if (evDbId && rId && evDbId === rId) return true;
      if (evId && (evId === rId || evId === rCode)) return true;
      if (evCode && rId && evCode === rId) return true;
      if (!rCode && !isUuid(rId) && evName && rName && evName === rName) return true;
      return false;
    });
  };

  // Helper to keep local profile cache in sync with user edits
  const updateCachedProfile = (field, value) => {
    try {
      const email = (formEmail || localStorage.getItem('srishti_session') || '').replace(/['"]+/g, '').trim().toLowerCase();
      if (email) {
        const pKey = `srishti_profile_${email}`;
        const existing = JSON.parse(localStorage.getItem(pKey) || '{}');
        localStorage.setItem(pKey, JSON.stringify({ ...existing, [field]: value }));
      }
    } catch (_) { }
  };

  const handleNameChange = (val) => {
    setFormName(val);
    localStorage.setItem('srishti_user_name', val);
    updateCachedProfile('name', val);
  };

  const handleCollegeChange = (val) => {
    setFormCollege(val);
    localStorage.setItem('srishti_user_college', val);
    updateCachedProfile('college', val);
  };

  const handlePhoneChange = (val) => {
    setFormPhone(val);
    localStorage.setItem('srishti_user_phone', val);
    updateCachedProfile('phone', val);
  };

  const handleRollChange = (val) => {
    setFormRoll(val);
    localStorage.setItem('srishti_user_roll', val);
    updateCachedProfile('department', val);
  };

  const handleEmailChange = async (val) => {
    setFormEmail(val);
    setOtpVerified(false);
    setOtpSent(false);
    setOtpCode('');
    setOtpError(null);
    setOtpMessage(null);
    const cleanEmail = val.replace(/['"]+/g, '').trim().toLowerCase();
    if (!cleanEmail) return;

    try {
      const cachedRaw = localStorage.getItem(`srishti_profile_${cleanEmail}`);
      if (cachedRaw) {
        const profile = JSON.parse(cachedRaw);
        if (profile.name && !formName) setFormName(profile.name);
        if (profile.college && !formCollege) setFormCollege(profile.college);
        if (profile.phone && !formPhone) setFormPhone(profile.phone);
        if (profile.department && profile.department !== 'N/A' && !formRoll) setFormRoll(profile.department);
      }
    } catch (_) { }

    if (cleanEmail.includes('@') && cleanEmail.includes('.')) {
      await fetchUserRegistrations(cleanEmail);
    }
  };
  // Auto-fill form whenever route or active event opens
  useEffect(() => {
    const fetchSessionData = async () => {
      const email = (localStorage.getItem('srishti_session') || '').replace(/['"]+/g, '').trim();
      const cleanEmail = email.toLowerCase();
      if (!cleanEmail || isRegistered) return;

      setFormEmail(cleanEmail);

      // 1. Immediately read local profile cache for instant zero-latency fill
      let cachedProfile = null;
      try {
        const cachedRaw = localStorage.getItem(`srishti_profile_${cleanEmail}`);
        if (cachedRaw) cachedProfile = JSON.parse(cachedRaw);
      } catch (_) { }

      const localName = cachedProfile?.name || localStorage.getItem('srishti_user_name') || '';
      const localCollege = cachedProfile?.college || localStorage.getItem('srishti_user_college') || '';
      const localPhone = cachedProfile?.phone || localStorage.getItem('srishti_user_phone') || '';
      const localRoll = cachedProfile?.roll || cachedProfile?.department || localStorage.getItem('srishti_user_roll') || '';

      if (localName) setFormName(localName);
      if (localCollege) setFormCollege(localCollege);
      if (localPhone) setFormPhone(localPhone);
      if (localRoll && localRoll !== 'N/A' && localRoll !== 'General') setFormRoll(localRoll);

      await fetchUserRegistrations(cleanEmail);
    };

    fetchSessionData();
  }, [location.pathname, activeEventData, isRegistered, currentUserSession]);

  const [activeStep, setActiveStep] = useState(1);

  const [teamMembers, setTeamMembers] = useState({
    2: { name: '', college: '', email: '', phone: '', roll: '' },
    3: { name: '', college: '', email: '', phone: '', roll: '' },
    4: { name: '', college: '', email: '', phone: '', roll: '' },
    5: { name: '', college: '', email: '', phone: '', roll: '' },
  });

  const updateTeamMember = (id, field, value) => {
    setTeamMembers(prev => ({
      ...prev,
      [id]: { name: '', email: '', phone: '', roll: '', ...(prev[id] || {}), [field]: value }
    }));
  };

  // Multi-account Dynamic UPI Payment state
  const [upiAccounts, setUpiAccounts] = useState(DEFAULT_UPI_ACCOUNTS);
  const [upiUniqueCode, setUpiUniqueCode] = useState('');
  const [upiUtrInput, setUpiUtrInput] = useState('');
  const [paymentScreenshot, setPaymentScreenshot] = useState('');
  const [isCompressingScreenshot, setIsCompressingScreenshot] = useState(false);
  const [upiCopiedTag, setUpiCopiedTag] = useState('');
  const [submittedPaymentMeta, setSubmittedPaymentMeta] = useState(null);
  const [isPaymentPending, setIsPaymentPending] = useState(false);

  const handlePaymentScreenshotUpload = (file) => {
    if (!file) return;
    if (!String(file.type || '').startsWith('image/')) {
      showNotice({ title: 'Image Required', message: 'Please select a valid screenshot image.', type: 'warning' });
      return;
    }
    setIsCompressingScreenshot(true);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 760;
          const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * ratio));
          canvas.height = Math.max(1, Math.round(img.height * ratio));
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.62);
          setPaymentScreenshot(compressed);
        } catch (_) {
          setPaymentScreenshot(typeof reader.result === 'string' ? reader.result : '');
        } finally {
          setIsCompressingScreenshot(false);
        }
      };
      img.onerror = () => {
        setIsCompressingScreenshot(false);
        showNotice({ title: 'Invalid Image', message: 'Could not read that screenshot file.', type: 'warning' });
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => setIsCompressingScreenshot(false);
    reader.readAsDataURL(file);
  };

  const selectedUpiInfo = React.useMemo(
    () => selectActiveUpiAccount(upiAccounts),
    [upiAccounts]
  );
  const activeUpiAccount = selectedUpiInfo.account;

  useEffect(() => {
    fetchUpiAccountsConfig()
      .then((list) => setUpiAccounts(list))
      .catch(() => {});
  }, [activeEventData?.dbId]);

  // Participant OTP verification state
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [hasVerifiedSessionEmail, setHasVerifiedSessionEmail] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState(null);
  const [otpMessage, setOtpMessage] = useState(null);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const showOtpStep = !hasVerifiedSessionEmail;

  useEffect(() => {
    let timer;
    if (otpCooldown > 0) {
      timer = setTimeout(() => setOtpCooldown(prev => prev - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [otpCooldown]);

  // Check if caller already has a verified session matching formEmail
  useEffect(() => {
    const checkActiveSession = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const sessionEmail = session?.user?.email?.trim().toLowerCase();
        const currentEmail = formEmail.trim().toLowerCase();
        if (sessionEmail && currentEmail && sessionEmail === currentEmail) {
          setOtpVerified(true);
          setHasVerifiedSessionEmail(true);
        } else {
          setOtpVerified(false);
          setHasVerifiedSessionEmail(false);
          setOtpSent(false);
          setOtpCode('');
        }
      } catch (_) { }
    };
    if (formEmail) checkActiveSession();
  }, [formEmail]);

  useEffect(() => {
    setUpiUtrInput('');
    setPaymentScreenshot('');
    setUpiCopiedTag('');
    setSubmittedPaymentMeta(null);
    setUpiUniqueCode(activeEventData?.id ? generateUniqueUpiCode(activeEventData.id) : '');
    setIsPaymentPending(false);
    setTeamMembers({
      2: { name: '', college: '', email: '', phone: '', roll: '' },
      3: { name: '', college: '', email: '', phone: '', roll: '' },
      4: { name: '', college: '', email: '', phone: '', roll: '' },
      5: { name: '', college: '', email: '', phone: '', roll: '' },
    });
  }, [activeEventData?.dbId, activeEventData?.id]);

  useEffect(() => {
    setUpiUtrInput('');
    setPaymentScreenshot('');
  }, [formEmail]);

  useEffect(() => {
    if (activeEventData) {
      if (
        activeEventData.type === 'both' ||
        activeEventData.type === 'individual' ||
        activeEventData.group === 'Solo Events' ||
        activeEventData.maxTeamSize === 1
      ) {
        setFormTeamSize(activeEventData.minTeamSize || 1);
      } else if (activeEventData.id?.toLowerCase().includes('hackathon')) {
        setFormTeamSize(3);
      } else {
        setFormTeamSize(activeEventData.minTeamSize || Math.min(2, activeEventData.maxTeamSize || 2));
      }
    }
  }, [activeEventData]);

  // Refresh unique UPI code if entering payment step empty
  useEffect(() => {
    const paymentStepIndex = formTeamSize + (showOtpStep ? 3 : 2);
    if (requiresPayment && activeStep === paymentStepIndex && !upiUniqueCode && activeEventData?.id) {
      setUpiUniqueCode(generateUniqueUpiCode(activeEventData.id));
    }
  }, [activeStep, formTeamSize, showOtpStep, requiresPayment, upiUniqueCode, activeEventData?.id]);

  const handleSendOtp = useCallback(async () => {
    const cleanEmail = formEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setOtpError('Please enter a valid email address first.');
      return;
    }
    if (otpCooldown > 0 || isSendingOtp) return;

    setIsSendingOtp(true);
    setOtpError(null);
    setOtpMessage(null);

    try {
      const { data, error } = await supabase.functions.invoke('participant-profile', {
        body: {
          action: 'send-otp',
          email: cleanEmail,
          purpose: 'registration',
          name: formName.trim() || 'Participant'
        }
      });

      if (error || !data?.success) {
        if (data?.cooldown_remaining) {
          setOtpCooldown(data.cooldown_remaining);
        }
        setOtpError(data?.error || error?.message || 'Failed to send verification code. Please try again.');
      } else {
        setOtpSent(true);
        setOtpMessage(`Verification code sent to ${cleanEmail}`);
        setOtpCooldown(60);
      }
    } catch (err) {
      setOtpError(err.message || 'Network error while sending OTP.');
    } finally {
      setIsSendingOtp(false);
    }
  }, [formEmail, formName, otpCooldown, isSendingOtp]);

  const handleVerifyOtp = async (codeToVerify) => {
    const code = (codeToVerify || otpCode || '').trim();
    if (!code || (code.length !== 4 && code.length !== 6)) {
      setOtpError('Please enter the complete 4-digit verification code.');
      return;
    }
    const cleanEmail = formEmail.trim().toLowerCase();
    setIsVerifyingOtp(true);
    setOtpError(null);
    setOtpMessage(null);

    try {
      const { data, error } = await supabase.functions.invoke('participant-profile', {
        body: {
          action: 'verify-otp',
          email: cleanEmail,
          otp: code
        }
      });

      if (error || !data?.success) {
        setOtpError(data?.error || error?.message || 'Incorrect verification code. Please try again.');
      } else {
        if (data.token_hash) {
          try {
            await supabase.auth.verifyOtp({
              token_hash: data.token_hash,
              type: 'email'
            });
          } catch (_) { }
        }
        setOtpVerified(true);
        setOtpMessage('Email verified successfully! You can now continue.');
        localStorage.setItem('srishti_session', cleanEmail);
        notifyAdmin('signin', {
          email: cleanEmail,
          name: formName?.trim() || '',
          source: `Registration Form (${activeEventData?.label || 'Event'})`
        });
      }
    } catch (err) {
      setOtpError(err.message || 'Error verifying code. Please try again.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // Automatically trigger OTP dispatch when arriving at the OTP step
  useEffect(() => {
    if (!showOtpStep) return;
    const otpStepIndex = formTeamSize + 2;
    if (activeStep === otpStepIndex && !otpSent && !otpVerified && formEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (emailRegex.test(formEmail.trim())) {
        handleSendOtp();
      }
    }
  }, [showOtpStep, activeStep, formTeamSize, otpSent, otpVerified, formEmail, handleSendOtp]);

  const isStepValid = (step) => {
    if (activeEventData && isEventAlreadyRegistered(activeEventData)) return false;
    if (step === 1) return true;
    if (step === 2) {
      if (activeEventData && isEventAlreadyRegistered(activeEventData)) return false;
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      return formName.trim() !== '' && formCollege.trim() !== '' && emailRegex.test(formEmail.trim()) && formPhone.trim() !== '';
    }

    if (step > 2 && step <= formTeamSize + 1) {
      const memberIndex = step - 1;
      const member = teamMembers[memberIndex];
      if (!member) return false;
      return member.name.trim() !== '' && (member.college || '').trim() !== '' && member.email.trim() !== '' && member.phone.trim() !== '';
    }

    // OTP verification step (only shown when delegate email differs from signed-in session)
    if (showOtpStep && step === formTeamSize + 2) {
      return otpVerified;
    }

    // Payment step (paid events require compulsory payment screenshot; UTR is optional)
    const paymentStepIndex = formTeamSize + (showOtpStep ? 3 : 2);
    if (requiresPayment && step === paymentStepIndex) {
      return Boolean(paymentScreenshot) && !isCompressingScreenshot;
    }

    return true;
  };

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(
        typeof window !== 'undefined' &&
        (window.innerWidth <= 768 || window.matchMedia('(pointer: coarse)').matches)
      );
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const navigateTo = (page, targetSection) => {
    const isMob = typeof window !== 'undefined' && window.innerWidth <= 768;
    const scrollOpt = isMob ? { top: 0, behavior: 'auto' } : { top: 0, behavior: 'smooth' };
    const scrollIntoOpt = isMob ? { behavior: 'auto' } : { behavior: 'smooth' };

    const getTargetEl = (id) => {
      if (!id) return null;
      return document.getElementById(id) || (id === 'experience' ? document.getElementById('gallery') : null);
    };

    if (page === 'register') {
      if (!isRegisterPage) {
        navigate('/register');
      }
    } else {
      if (IS_REGISTER_HOST_ONLY) {
        if (MAIN_BASE_URL) {
          window.location.assign(buildExternalUrl(MAIN_BASE_URL, targetSection ? `/#${targetSection}` : '/'));
        } else {
          window.scrollTo(scrollOpt);
        }
        return;
      }
      if (isRegisterPage || isProfilePage) {
        navigate('/', {
          onSwitched: () => {
            if (targetSection) {
              const el = getTargetEl(targetSection);
              el?.scrollIntoView(scrollIntoOpt);
              setActiveSection(targetSection);
            } else {
              window.scrollTo(scrollOpt);
              setActiveSection('home');
            }
          }
        });
      } else {
        if (targetSection) {
          const el = getTargetEl(targetSection);
          el?.scrollIntoView(scrollIntoOpt);
          setActiveSection(targetSection);
        } else {
          window.scrollTo(scrollOpt);
          setActiveSection('home');
        }
      }
    }
  };

  const handleRegisterSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!formName.trim() || !formEmail.trim()) return;
    setFormStatus('working');

    // Prepare members array
    const members = [];
    for (let i = 2; i <= formTeamSize; i++) {
      if (teamMembers[i]) {
        members.push({
          member_index: i,
          name: teamMembers[i].name,
          college: (teamMembers[i].college || '').trim(),
          email: teamMembers[i].email,
          phone: teamMembers[i].phone,
          roll: teamMembers[i].roll
        });
      }
    }

    if (activeEventData && isEventAlreadyRegistered(activeEventData)) {
      setFormStatus('idle');
      showNotice({
        title: 'Already Registered',
        message: `You are already registered for ${activeEventData.label}! Duplicate registrations for the same event are not permitted.`,
        type: 'info',
        actionText: 'View My Pass',
        onAction: () => navigate('/profile'),
        dismissText: 'Close'
      });
      return;
    }

    const cleanUtr = upiUtrInput.replace(/[^A-Za-z0-9]/g, '').trim();
    const resolvedRefCode = upiUniqueCode || generateUniqueUpiCode(activeEventData?.id || 'EVT');
    if (requiresPayment && !paymentScreenshot) {
      showNotice({
        title: 'Screenshot Required',
        message: 'Please upload your UPI payment screenshot before completing.',
        type: 'warning'
      });
      setFormStatus('idle');
      return;
    }

    if (!otpVerified) {
      showNotice({
        title: 'Email OTP Required',
        message: 'Please verify your email with the 4-digit OTP before submitting registration.',
        type: 'warning'
      });
      setFormStatus('idle');
      return;
    }

    try {
      const cleanEmail = formEmail.trim().toLowerCase();
      let participantPassCode = '';
      let pData = null;

      // Public registration must go through the server-controlled function.
      // The browser must not read or write participant/registration tables.
      const edgePayload = {
        name: formName.trim(),
        email: cleanEmail,
        phone: formPhone.trim(),
        college: formCollege.trim(),
        department: formRoll.trim() || 'General',
        year: '2026',
        event_id: activeEventData?.dbId || undefined,
        event_code: activeEventData?.event_code || (activeEventData.id.startsWith('SRI')
          ? activeEventData.id
          : `SRI27-${activeEventData.id.toUpperCase()}`),
        team_members: members,
        payment_method: requiresPayment ? 'upi' : 'waived',
        upi_utr: requiresPayment && cleanUtr ? cleanUtr : undefined,
        upi_ref_code: requiresPayment ? resolvedRefCode : undefined,
        upi_vpa: requiresPayment ? activeUpiAccount.upiId : undefined,
        payment_screenshot: requiresPayment ? paymentScreenshot : undefined,
        otp: otpCode.trim() || undefined
      };

      const { data: edgeData, error: edgeError } = await supabase.functions.invoke('web-register', {
        body: edgePayload
      });

      if (edgeError || !edgeData?.success || !edgeData?.data?.participant) {
        const message = await extractEdgeErrorMessage(
          edgeError,
          edgeData,
          'Registration could not be completed.'
        );
        if (edgeData?.code === 'DUPLICATE_REGISTRATION' || message.toLowerCase().includes('already registered')) {
          showNotice({
            title: 'Already Registered',
            message: `You are already registered for ${activeEventData.label}! Duplicate registrations are not permitted.`,
            type: 'info',
            actionText: 'View My Pass',
            onAction: () => navigate('/profile'),
            dismissText: 'Close'
          });
          setFormStatus('idle');
          return;
        }
        throw new Error(message);
      }

      pData = {
        ...edgeData.data.participant
      };
      participantPassCode = pData.participant_code;
      const resolvedEventId = edgeData.data.event?.id || activeEventData?.dbId || null;
      const paymentStatus = edgeData.data.payment_status;
      const isVerified = paymentStatus === 'verified';
      const registrationStatus = isVerified ? 'VERIFIED' : 'PAYMENT PENDING';

      // Notify tsrknight@gmail.com via Vercel API (no Supabase Edge Function needed)
      const refStr = String(edgeData.data.payment_reference || '');
      const proofMatch = refStr.match(/PROOF:(https:\/\/[^\s|]+)/);
      notifyAdmin('registration', {
        name: pData?.name || formName.trim(),
        participant_code: participantPassCode,
        email: cleanEmail,
        phone: pData?.phone || formPhone.trim(),
        college: pData?.college || formCollege.trim(),
        department: pData?.department || formDepartment.trim(),
        year: pData?.year || formYear.trim(),
        event_name: edgeData.data.event?.name || activeEventData.label,
        event_code: edgeData.data.event?.event_code || activeEventData.event_code || activeEventData.id,
        amount: edgeData.data.payment_amount ?? eventRegistrationFee,
        payment_status: paymentStatus,
        payment_method: requiresPayment ? 'upi' : 'waived',
        payment_reference: refStr,
        proof_url: proofMatch ? proofMatch[1] : '',
        team_members: edgePayload.team_members || []
      });

      // Save user profile locally
      if (pData) {
        localStorage.setItem(`srishti_profile_${cleanEmail}`, JSON.stringify(pData));
        if (pData.name) localStorage.setItem('srishti_user_name', pData.name);
        if (pData.college) localStorage.setItem('srishti_user_college', pData.college);
        if (pData.phone) localStorage.setItem('srishti_user_phone', pData.phone);
        if (pData.department) localStorage.setItem('srishti_user_roll', pData.department);
        localStorage.setItem('srishti_session', cleanEmail);
      }

      // Keep this device's ticket cache in sync. Private registration rows are read by
      // authenticated users or admins, never by an anonymous email lookup.
      let userAllRegs = [];
      try {
        const cached = JSON.parse(localStorage.getItem(`srishti_user_registrations_${cleanEmail}`) || '[]');
        if (Array.isArray(cached)) userAllRegs = cached;
      } catch (_) { }

      const canonicalCode = activeEventData.event_code || activeEventData.id;
      const canonicalLabel = String(activeEventData.label || '').trim().toUpperCase();
      const addedReg = {
        event_id: resolvedEventId || canonicalCode,
        event_code: canonicalCode,
        event_name: canonicalLabel,
        status: 'registered',
        payment_status: paymentStatus,
        payment_reference: requiresPayment
          ? (edgeData.data.payment_reference || `UTR:${cleanUtr || 'OPTIONAL'} | CODE:${resolvedRefCode} | TO:${activeUpiAccount.upiId}`)
          : null,
        team_members: members,
        events: {
          id: resolvedEventId || undefined,
          name: canonicalLabel,
          event_code: canonicalCode,
          venue: activeEventData.venue || 'Campus Venue',
          date: activeEventData.date || '2027-01-08',
          start_time: activeEventData.time || '10:00 AM'
        }
      };
      userAllRegs = [...userAllRegs.filter(r => r.event_id !== resolvedEventId), addedReg];
      setUserRegistrations(userAllRegs);

      try {
        localStorage.setItem(`srishti_user_registrations_${cleanEmail}`, JSON.stringify(userAllRegs));
      } catch (_) { }

      setParticipantCode(participantPassCode);
      completeInboundReferralConversion({
        newParticipantCode: participantPassCode,
        newEmail: cleanEmail
      });

      // ONLY FOR VERIFIED / FREE EVENTS:
      // Generate confirmed entry pass, generate card PNG, send pass email
      if (isVerified) {
        let allEventsList = [activeEventData.label];
        const mapped = userAllRegs.map(r => r.events?.name || r.event_name).filter(Boolean);
        allEventsList = [...new Set([...mapped, ...allEventsList])];

        let qrCodeString = participantPassCode;
        try {
          const { generatePassPayload } = await import('./utils/cryptoSecurity');
          qrCodeString = generatePassPayload(participantPassCode, pData?.pass_token || '', formName.trim());
        } catch (_) { }

        const qrDataUrl = await QRCode.toDataURL(qrCodeString, {
          width: 320,
          margin: 2,
          errorCorrectionLevel: 'H',
          color: { dark: '#020617', light: '#ffffff' }
        });
        setQrCodeDataUrl(qrDataUrl);

        let cardPng = null;
        try {
          cardPng = await generateCardImagePng({
            attendeeName: formName,
            college: formCollege,
            passCode: participantPassCode,
            passToken: pData?.pass_token || '',
            events: allEventsList,
            isVerified: true,
            statusText: 'VERIFIED'
          });
        } catch (pngErr) {
          console.warn('PNG card generation notice:', pngErr);
        }

        const ticketHtml = generateEntryPassEmailHtml({
          attendeeName: formName,
          college: formCollege,
          passCode: participantPassCode,
          eventName: activeEventData.label,
          status: 'VERIFIED'
        });

        try {
          await supabase.functions.invoke('participant-profile', {
            body: {
              action: 'send-registration-pass',
              to: formEmail,
              subject: `Your Srishti 2.7 Digital Entry Pass — ${formName}`,
              html: ticketHtml,
              image: cardPng
            }
          });
        } catch (emailErr) {
          console.error('Failed to send registration pass email:', emailErr);
        }

        // Automatic 24/7 WhatsApp Pass Dispatch to Participant
        if (formPhone.trim()) {
          try {
            const defaultRegTemplate =
              `🎟️ *SRISHTI 2.7 | OFFICIAL DELEGATE PASS*

Hello *{name}*, your registration is confirmed!

🆔 *Delegate ID:* {participantCode}  
🏆 *Event:* {eventName}  
🏛️ *College:* {college}

📱 *Your Digital Pass & QR Code:*  
{passUrl}

Please present your QR code and college ID at the entrance.

See you at *SRISHTI 2.7*! 🚀`;

            const customMsg = localStorage.getItem('srishti_wa_custom_template') || defaultRegTemplate;
            fetch('https://trialrun2.onrender.com/send-pass', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                phone: formPhone.trim(),
                name: formName.trim(),
                participantCode: participantPassCode,
                eventName: activeEventData.label,
                college: formCollege.trim(),
                passUrl: getPublicProfileUrl(),
                imageBase64: cardPng,
                customMessage: customMsg
              })
            }).catch(waErr => console.warn('WhatsApp auto-dispatch notice:', waErr));
          } catch (_) { }
        }

        setIsPaymentPending(false);
      } else {
        // FOR PAID / PENDING EVENT:
        // Do NOT generate entry pass QR or card PNG.
        // Do NOT send verified entry pass email.
        setSubmittedPaymentMeta({
          utr: cleanUtr,
          code: resolvedRefCode,
          toUpi: activeUpiAccount.upiId
        });
        setQrCodeDataUrl('');
        setIsPaymentPending(true);
      }

      setFormStatus('done');
      setIsRegistered(true);
    } catch (error) {
      console.error('Error saving registration:', error);
      alert(error.message || 'There was an error saving your registration to the database. Please contact support.');
      setFormStatus('idle'); // Let them try again
    }
  };

  useEffect(() => {
    // Lock scroll to top initially and prevent browser scroll restoration
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo(0, 0);
    setEventsLoaded(true);

    if (IS_REGISTER_HOST_ONLY || isProfilePage || isAdminPage || isCopperPage || isRegisterPage || isLaunchPage) {
      document.body.style.overflow = 'auto';
      return undefined;
    }

    document.body.style.overflow = 'hidden';

    // Initial artificial loading sequence (Home showcase only)
    const loaderTimer = setTimeout(() => {
      setIsAppLoading(false);
      document.body.style.overflow = 'auto';

      // Force scroll to top again just in case browser tried to snap to a hash
      window.scrollTo(0, 0);

      // Refresh ScrollTrigger after the slide-up animation finishes (0.9s)
      setTimeout(() => {
        import('gsap/ScrollTrigger').then(({ ScrollTrigger }) => {
          ScrollTrigger.refresh();
          const hashTarget = window.location.hash?.replace(/^#/, '');
          if (hashTarget) {
            const el = document.getElementById(hashTarget);
            if (el) {
              el.scrollIntoView({ behavior: 'smooth' });
              return;
            }
          }
          window.scrollTo(0, 0);
        });
      }, 950);
    }, 2100);

    return () => {
      clearTimeout(loaderTimer);
      document.body.style.overflow = 'auto';
    };
  }, []);

  useEffect(() => {
    if (location.state?.fromPageTransition && isAppLoading) {
      setIsAppLoading(false);
      document.body.style.overflow = 'auto';
    }
  }, [location.state, isAppLoading]);

  // Main Single-Page Content
  const mainSinglePageContent = (
    <div style={{ width: '100%' }}>
      {/* 1. HERO SECTION (Pixel-matched to Reference Image) */}
      <section id="home" className="hero-viewport">
        {/* Background Kathakali artwork & flowing fabric */}
        <div className="hero-art-layer">
          <img
            src="/assets/kathakali-hero.jpg"
            alt="Kathakali Cultural Tech Hero"
            className="hero-art-img"
          />
        </div>

        {/* Top left corner brand lockup */}
        <div className="hero-brand-badge-top" onClick={() => navigateTo('main', 'home')}>
          <img
            src="/assets/logo.png"
            alt="Srishti Logo"
            className="brand-logo-img"
          />
          <span className="brand-logo-text">SRISHTI</span>
          <span className="brand-edition-pill">2.7</span>
        </div>

        {/* Top left corner CAD bracket */}
        <div className="hero-top-left-bracket"></div>
        <div className="hero-top-right-bracket"></div>

        {/* Top-left editorial eyebrow */}
        <div className="hero-meta-left">
          <span className="meta-sub-tag">
            NATIONAL LEVEL TECHNO-CULTURAL FEST
          </span>
        </div>

        {/* Center Main Title */}
        <div className="hero-center-typography">
          {/* TechText interactive canvas with Akira Expanded font & outline physics */}
          <div className="hero-techt-box">
            <TechText
              text="SRISHTI"
              fontFamily="'Akira Expanded', sans-serif"
              fontWeight={900}
              fontSize={145}
              letterSpacing={0.02}
              color="#ffffff"
              accentColor="#38bdf8"
              reveal="letter"
              dashLength={4}
              dashGap={2}
              specks={18}
              draggable={true}
              sweep={true}
              speed={0.8}
            />
          </div>

          <div className="hero-tagline-bar">
            <span>WHERE IDEAS MEET CULTURE</span>
          </div>

          {/* Date & Venue: JAN 8 | ST THOMAS COLLEGE, THRISSUR */}
          <div className="hero-date-venue">
            <div className="date-box">
              <span className="date-month">JAN</span>
              <span className="date-year">8</span>
            </div>
            <div className="date-venue-divider"></div>
            <div className="venue-box">
              <span className="venue-name">ST THOMAS COLLEGE</span>
              <span className="venue-city">THRISSUR</span>
            </div>
          </div>
        </div>

        {/* Bottom Stats HUD bar */}
        <div className="hero-stats-hud">
          <div className="stats-glass-frame">
            <div className="hud-corner tl"></div>
            <div className="hud-corner tr"></div>
            <div className="hud-corner bl"></div>
            <div className="hud-corner br"></div>

            {/* Stat 1: 1 DAY */}
            <div className="stat-item">
              <div className="stat-icon-box">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2a6 6 0 0 0-6 6c0 2.5 1.5 4.5 3 6v2h6v-2c1.5-1.5 3-3.5 3-6a6 6 0 0 0-6-6z" />
                  <path d="M9 18h6" />
                  <path d="M10 21h4" />
                </svg>
              </div>
              <div className="stat-info">
                <span className="stat-value">1 DAY</span>
                <span className="stat-desc">SINGLE-DAY FEST</span>
              </div>
            </div>

            {/* Stat 2: PRIZE POOL */}
            <div className="stat-item">
              <div className="stat-icon-box">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 9H3a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" />
                  <path d="M18 9h3a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-3" />
                  <path d="M6 3h12v7a6 6 0 0 1-12 0V3z" />
                  <path d="M12 16v5" />
                  <path d="M8 21h8" />
                </svg>
              </div>
              <div className="stat-info">
                <span className="stat-value stat-value-accent">
                  {totalPrizePool > 0 ? (
                    <>
                      <span style={{ fontFamily: 'var(--font-display, sans-serif)', fontWeight: 700, marginRight: '0.08em' }}>₹</span>
                      {totalPrizePool.toLocaleString('en-IN')}
                    </>
                  ) : (
                    'UPDATING'
                  )}
                </span>
                <span className="stat-desc">
                  {totalPrizePool > 0 ? 'TOTAL PRIZE POOL' : 'PRIZE POOL SOON'}
                </span>
              </div>
            </div>

            {/* Stat 3: Events count */}
            <div className="stat-item">
              <div className="stat-icon-box">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </div>
              <div className="stat-info">
                <span className="stat-value">{competitionEvents.length || 5}</span>
                <span className="stat-desc">COMPETITIONS</span>
              </div>
            </div>

            {/* Stat 4: 200+ */}
            <div className="stat-item">
              <div className="stat-icon-box">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
              </div>
              <div className="stat-info">
                <span className="stat-value">200+</span>
                <span className="stat-desc">PARTICIPANTS</span>
              </div>
            </div>
          </div>
        </div>

        {/* Scroll hint indicator matching reference */}
        <div className="scroll-indicator-wrap" onClick={() => navigateTo('main', 'events')}>
          <div className="mouse-pill">
            <div className="mouse-dot"></div>
          </div>
          <span className="scroll-label">SCROLL TO EXPLORE</span>
          <div className="scroll-trailing-line"></div>
        </div>
      </section>

      {/* 2. EVENTS SECTION — FlowingMenu */}
      <section id="events" className="events-flowing-section">
        <Suspense fallback={null}>
          <FlowingMenu
            items={competitionEvents.map(ev => ({
              link: '#',
              text: ev.label,
              image: ev.image,
              prizePool: ev.prizePool || 'Prize Pool Updating',
              tabId: ev.id
            }))}
            speed={12}
            textColor="#ffffff"
            bgColor="transparent"
            marqueeBgColor="#ffffff"
            marqueeTextColor="#0a0a0a"
            borderColor="rgba(255, 255, 255, 0.08)"
            onSelect={(tabId) => {
              const ev = competitionEvents.find(e => e.id === tabId);
              if (ev) setSelectedEventDetails(ev);
            }}
          />
        </Suspense>
      </section>

      {/* Fun DodgeField Sticker Challenge */}
      <section id="dodge-challenge" className="dodge-challenge-section" style={{ padding: '7rem 1.25rem 9rem', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#0a0a0a' }}>
        <span style={{ color: '#71717a', marginBottom: '0.5rem', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.2em', fontFamily: '"JetBrains Mono", monospace' }}>
          Sticker Drop Mini-Game
        </span>
        <h3 style={{ color: '#ffffff', margin: '0 0 0.5rem', fontSize: 'clamp(1.35rem, 3vw, 1.9rem)', fontWeight: 700, letterSpacing: '-0.02em', fontFamily: '"Space Grotesk", "Inter", sans-serif', textAlign: 'center' }}>
          Click to get stickers
        </h3>
        <p style={{ color: '#a1a1aa', margin: '0 0 2rem', fontSize: '0.88rem', textAlign: 'center', maxWidth: '420px', lineHeight: 1.5 }}>
          Catch the dodging button to spin the reel for exclusive collectible vinyl stickers.
        </p>

        {!isMobile ? (
          <Suspense fallback={null}>
            <BorderGlow
              className="dodge-glow-wrapper"
              edgeSensitivity={30}
              glowColor="40 80 80"
              backgroundColor="#120F17"
              borderRadius={28}
              glowRadius={40}
              glowIntensity={1.0}
              coneSpread={25}
              animated={true}
              colors={['#c084fc', '#f472b6', '#38bdf8']}
            >
              <div style={{ padding: '2em', width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
                <DodgeField
                  inkColor="#f5f5f5"
                  contrastColor="#18181b"
                  fieldHeight={220}
                  reach={96}
                  radius={145}
                  falloff={2.6}
                  fleeDuration={360}
                  returnDuration={540}
                  returnBounce={0.12}
                  axis="both"
                  wall="clamp"
                  patience={9999}
                  taunts={['Catch me', 'Too slow', 'Almost!', 'Gotcha!']}
                  onCatch={() => setCatchSpinModalOpen(true)}
                />
              </div>
            </BorderGlow>
          </Suspense>
        ) : (
          <div
            style={{
              width: '100%',
              maxWidth: '420px',
              padding: '1.75rem 1.25rem',
              borderRadius: '24px',
              background: '#120F17',
              border: '1px solid rgba(255,255,255,0.14)',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center'
            }}
          >
            <Suspense fallback={null}>
              <DodgeField
                inkColor="#f5f5f5"
                contrastColor="#18181b"
                fieldHeight={160}
                reach={70}
                radius={120}
                falloff={2}
                fleeDuration={240}
                returnDuration={550}
                returnBounce={0.1}
                axis="both"
                wall="clamp"
                patience={3}
                taunts={['Tap to spin!', 'Catch me', 'Tap to spin!']}
                onCatch={() => setCatchSpinModalOpen(true)}
              />
            </Suspense>
          </div>
        )}
      </section>

      {/* SPONSORS MOVING MARQUEE — On top of Gallery */}
      <Suspense fallback={null}>
        <SponsorMarquee />
      </Suspense>

      {/* 3. GALLERY SECTION — Moments of Srishti with PatternWaves Background */}
      <section
        id="gallery"
        className="moments-gallery-section"
        style={{
          padding: '6rem 0',
          background: '#0a0a0a',
          width: '100%',
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        {/* Animated fluid PatternWaves canvas background */}
        <div
          className="moments-waves-bg"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            zIndex: 0,
            pointerEvents: 'none',
            opacity: 0.75
          }}
        >
          <SafeVisual>
            <Suspense fallback={null}>
              <PatternWaves
                preset="silk"
                color="#38bdf8"
                backgroundColor="#0a0a0a"
                fade="edges"
                fadeSize={0.4}
                interactive={!isMobile}
                cursorSize={50}
                cursorStrength={0.5}
                opacity={0.85}
              />
            </Suspense>
          </SafeVisual>
        </div>

        <h2
          className="section-heading"
          style={{
            marginBottom: '4rem',
            color: '#fff',
            position: 'relative',
            zIndex: 2,
            textShadow: '0 4px 24px rgba(0,0,0,0.9)'
          }}
        >
          Moments of Srishti
        </h2>
        <div
          className="moments-masonry-wrapper"
          style={{
            width: '90%',
            maxWidth: '1400px',
            position: 'relative',
            zIndex: 2,
            minHeight: '600px'
          }}
        >
          <Suspense fallback={null}>
            <Masonry
              items={liveGalleryItems}
              ease="power3.out"
              duration={0.6}
              stagger={0.05}
              animateFrom="bottom"
              scaleOnHover={true}
              hoverScale={0.95}
              blurToFocus={true}
              colorShiftOnHover={true}
            />
          </Suspense>
        </div>
      </section>

      {/* FAQ SECTION — Below Gallery */}
      <Suspense fallback={null}>
        <FAQSection onRegisterClick={() => navigateTo('register', 'register')} />
      </Suspense>

      {/* Redesigned Srishti Footer */}
      <Suspense fallback={null}>
        <SrishtiFooter
          onNavigateHome={() => navigateTo('main', 'home')}
          onNavigateGallery={() => navigateTo('main', 'gallery')}
          onNavigateEvents={() => navigateTo('register', 'register')}
          onNavigateContact={() => navigate('/contact')}
          onNavigatePage={(path) => navigate(path)}
          onOpenLegal={handleOpenLegal}
        />
      </Suspense>

    </div>
  );

  // Dedicated Registration Page Content
  const separateRegisterPageContent = (
    <div className="register-page-container">
      <div className="section-head-bar">
        <div>
          <div className="section-eyebrow">OFFICIAL PORTAL // EDITION 2.7</div>
          <h2 className="section-heading">DELEGATE REGISTRATION</h2>
        </div>
        {(!IS_REGISTER_HOST_ONLY || Boolean(MAIN_BASE_URL)) && (
          <button
            type="button"
            className="register-nav-btn"
            onClick={() => navigateTo('main', 'home')}
          >
            ← BACK TO HOME
          </button>
        )}
      </div>

      {!isAuthLoading && (!currentUserSession || !hasParticipantProfile) && (
        <div style={{
          background: 'rgba(12, 14, 20, 0.85)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          borderRadius: '16px',
          padding: '1.75rem 1.6rem',
          marginBottom: '2rem',
          backdropFilter: 'blur(12px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1.5rem',
          flexWrap: 'wrap',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.6)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', maxWidth: '650px' }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              flexShrink: 0
            }}>
              <FiLock size={20} />
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', letterSpacing: '0.12em', color: '#94a3b8', textTransform: 'uppercase', marginBottom: '2px' }}>
                {!currentUserSession ? 'LOGIN REQUIRED // EDITION 2.7' : 'PROFILE REQUIRED // EDITION 2.7'}
              </div>
              <div style={{ fontFamily: 'var(--font-akira)', fontSize: '0.98rem', color: '#ffffff', marginBottom: '4px' }}>
                {!currentUserSession ? 'LOG IN OR CREATE PROFILE FIRST' : 'MANDATORY PROFILE CREATION NEEDED'}
              </div>
              <div style={{ color: '#cbd5e1', fontSize: '0.84rem', lineHeight: '1.45' }}>
                {!currentUserSession
                  ? <>Please log in or create your official <strong>Participant Profile</strong> before registering for events.</>
                  : <>You are logged in, but you must complete your <strong>Participant Profile</strong> before registering for events.</>
                }
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/profile?redirect=/register')}
            style={{
              padding: '0.75rem 1.5rem',
              background: '#ffffff',
              color: '#000000',
              fontFamily: 'var(--font-akira)',
              fontSize: '0.72rem',
              fontWeight: '900',
              letterSpacing: '0.04em',
              borderRadius: '10px',
              border: 'none',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 14px rgba(255, 255, 255, 0.25)',
              transition: 'transform 0.2s ease'
            }}
          >
            {!currentUserSession ? 'GO TO PROFILE →' : 'COMPLETE PROFILE →'}
          </button>
        </div>
      )}

      {isPortalClosed && (
        <div style={{
          background: 'rgba(239, 68, 68, 0.08)',
          border: '1px solid rgba(239, 68, 68, 0.35)',
          borderRadius: '16px',
          padding: '1.25rem 1.5rem',
          marginBottom: '2rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1.25rem',
          flexWrap: 'wrap',
          boxShadow: '0 8px 32px rgba(239, 68, 68, 0.1)',
          backdropFilter: 'blur(8px)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              background: 'rgba(239, 68, 68, 0.18)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#f87171',
              flexShrink: 0
            }}>
              <FiLock size={20} />
            </div>
            <div>
              <div style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
                letterSpacing: '0.12em',
                color: '#f87171',
                textTransform: 'uppercase',
                fontWeight: '700',
                marginBottom: '0.2rem'
              }}>
                PORTAL NOTICE • REGISTRATIONS CLOSED
              </div>
              <div style={{ color: '#e4e4e7', fontSize: '0.88rem', lineHeight: '1.4' }}>
                Online and spot registrations for all SRISHTI 2.7 events are officially closed. Registered participants can access their official Delegate Pass in Profile.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/profile')}
            style={{
              padding: '0.65rem 1.25rem',
              background: '#ffffff',
              color: '#000000',
              fontWeight: '700',
              fontSize: '0.85rem',
              borderRadius: '10px',
              border: 'none',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 14px rgba(255, 255, 255, 0.2)'
            }}
          >
            Go to My Profile →
          </button>
        </div>
      )}

      {['Solo Events', 'Team Events', 'Solo & Team Events'].map(groupName => {
        const filteredGroupEvents = liveEvents.filter(ev => ev.group === groupName);
        if (filteredGroupEvents.length === 0) return null;
        const badgeStyle =
          groupName === 'Solo Events'
            ? { background: 'rgba(168, 85, 247, 0.2)', color: '#c084fc', border: '1px solid rgba(168, 85, 247, 0.4)' }
            : groupName === 'Solo & Team Events'
              ? { background: 'rgba(16, 185, 129, 0.2)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.4)' }
              : { background: 'rgba(56, 189, 248, 0.2)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.4)' };
        return (
          <div key={groupName} style={{ marginBottom: '2.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
              <h3 style={{ fontFamily: 'var(--font-akira)', fontSize: '0.95rem', color: '#f8fafc', letterSpacing: '0.05em' }}>
                {groupName.toUpperCase()}
              </h3>
              <span style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
                padding: '0.15rem 0.5rem',
                borderRadius: '12px',
                ...badgeStyle
              }}>
                {filteredGroupEvents.length} {filteredGroupEvents.length === 1 ? 'EVENT' : 'EVENTS'}
              </span>
            </div>
            <div className="reg-events-carousel">
              {filteredGroupEvents.map((ev) => {
                const isAlreadyEnrolled = isEventAlreadyRegistered(ev);
                const feeAmount = Math.max(0, Number(ev.fee) || 0);
                const priceTagText = feeAmount > 0 ? `₹${feeAmount.toLocaleString('en-IN')}` : 'FREE';
                return (
                  <div
                    key={ev.id}
                    className={`reg-event-card ${selectedEventTrack === ev.label ? 'active' : ''} ${isAlreadyEnrolled ? 'already-registered' : ''}`}
                    onClick={() => {
                      if (!currentUserSession || !hasParticipantProfile) {
                        navigate(`/profile?redirect=/register/${ev.id}`);
                        return;
                      }
                      if (isAlreadyEnrolled) {
                        showNotice({
                          title: 'Already Registered',
                          message: `You are already registered for ${ev.label}! You cannot register for the same event again.`,
                          type: 'info',
                          actionText: 'View My Pass',
                          onAction: () => navigate('/profile'),
                          dismissText: 'Close'
                        });
                        return;
                      }
                      if (isPortalClosed) {
                        showNotice({
                          title: 'Registrations Closed',
                          message: `Registrations for ${ev.label} are currently closed by fest administration. Registered participants can access their Delegate Pass in Profile.`,
                          type: 'warning',
                          actionText: 'Go to Profile',
                          onAction: () => navigate('/profile'),
                          dismissText: 'Understood'
                        });
                        return;
                      }
                      setSelectedEventTrack(ev.label);
                      navigate(`/register/${ev.id}`);
                    }}
                    style={{ flexShrink: 0, position: 'relative' }}
                  >
                    <GlareHover
                      width="240px"
                      height="340px"
                      glareColor="#ffffff"
                      glareOpacity={0.2}
                      glareAngle={-30}
                      glareSize={200}
                      borderRadius="12px"
                      borderColor={isAlreadyEnrolled ? '#10b981' : (selectedEventTrack === ev.label ? '#38bdf8' : 'rgba(255, 255, 255, 0.1)')}
                    >
                      <div className="reg-event-card-inner">
                        <img src={ev.image} alt={ev.label} className="reg-event-card-bg" loading="lazy" decoding="async" />
                        <div className="reg-event-card-overlay"></div>

                        {/* Small diagonal corner cut price ribbon */}
                        <div className={`reg-price-corner ${feeAmount > 0 ? 'reg-price-corner--paid' : 'reg-price-corner--free'}`}>
                          {priceTagText}
                        </div>

                        {isAlreadyEnrolled ? (
                          <div style={{
                            position: 'absolute',
                            top: '12px',
                            right: '12px',
                            zIndex: 10,
                            background: 'rgba(16, 185, 129, 0.95)',
                            color: '#ffffff',
                            fontSize: '0.68rem',
                            fontWeight: '800',
                            padding: '0.25rem 0.6rem',
                            borderRadius: '20px',
                            boxShadow: '0 4px 14px rgba(0,0,0,0.6)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                            backdropFilter: 'blur(4px)'
                          }}>
                            <FiCheckCircle size={12} /> Already Registered
                          </div>
                        ) : isPortalClosed ? (
                          <div style={{
                            position: 'absolute',
                            top: '12px',
                            right: '12px',
                            zIndex: 10,
                            background: 'rgba(239, 68, 68, 0.9)',
                            color: '#ffffff',
                            fontSize: '0.68rem',
                            fontWeight: '800',
                            padding: '0.25rem 0.6rem',
                            borderRadius: '20px',
                            boxShadow: '0 4px 14px rgba(0,0,0,0.6)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            letterSpacing: '0.04em',
                            textTransform: 'uppercase',
                            backdropFilter: 'blur(4px)'
                          }}>
                            <FiLock size={11} /> Closed
                          </div>
                        ) : null}
                        <div className="reg-event-card-content">
                          <div className="reg-event-card-title">{ev.label}</div>
                          <div className="reg-event-card-category">
                            {ev.type === 'both' ? `${ev.category} • SOLO / TEAM` : ev.category}
                          </div>
                          <div className="reg-event-card-active-line"></div>
                        </div>
                      </div>
                    </GlareHover>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {liveEventsSynced && liveEvents.length === 0 && (
        <div style={{ textAlign: 'center', padding: '3rem 1.5rem', color: '#71717a', border: '1px dashed rgba(255,255,255,0.12)', borderRadius: '14px', marginBottom: '2rem' }}>
          No active events are published at the moment.
        </div>
      )}
    </div>
  );

  const routeFallback = <div style={{ minHeight: '100vh', background: '#0a0a0a' }} />;

  if (crossHostRedirectUrl) {
    return routeFallback;
  }

  if (isLaunchPage) {
    return (
      <Suspense fallback={<div style={{ minHeight: '100vh', background: '#000000' }} />}>
        <LaunchPage />
      </Suspense>
    );
  }

  if (isCopperPage) {
    return (
      <Suspense fallback={routeFallback}>
        <CopperDashboard />
      </Suspense>
    );
  }

  if (isProfilePage) {
    return (
      <>
        <Suspense fallback={routeFallback}>
          <CopperPrankEngine />
          <ProfilePage />
        </Suspense>
        <div
          className="dock-wrapper-fixed"
          style={{
            position: 'fixed',
            bottom: '1rem',
            left: '0',
            right: '0',
            zIndex: 40,
            pointerEvents: 'none'
          }}
        >
          <div style={{ pointerEvents: 'auto', display: 'flex', justifyContent: 'center', width: '100%' }}>
            <Dock
              items={[
                { icon: <FiHome size={20} />, label: 'Home', onClick: () => navigateTo('main', 'home') },
                { icon: <FiImage size={20} />, label: 'Gallery', onClick: () => navigateTo('main', 'gallery') },
                { icon: <FiCalendar size={20} />, label: 'Register', onClick: () => navigate('/register') },
                { icon: <FiUserPlus size={20} />, label: 'Profile', onClick: () => window.scrollTo({ top: 0, behavior: 'smooth' }) },
              ]}
              panelHeight={68}
              baseItemSize={50}
              magnification={95}
            />
          </div>
        </div>
      </>
    );
  }

  if (isAdminPage) {
    return (
      <Suspense fallback={routeFallback}>
        <CopperPrankEngine />
        <AdminDashboard />
      </Suspense>
    );
  }

  return (
    <>
      <Suspense fallback={null}>
        <CopperPrankEngine />
      </Suspense>
      {/* INITIAL LOAD OVERLAY (Main showcase only) */}
      {!IS_REGISTER_HOST_ONLY && (
        <div
          className="initial-loader"
          style={{
            position: 'fixed',
            inset: 0,
            background: '#0a0a0a',
            zIndex: 99999,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: isAppLoading ? 'auto' : 'none',
            transition: 'transform 0.9s cubic-bezier(0.77, 0, 0.175, 1)',
            transform: isAppLoading ? 'translateY(0)' : 'translateY(-100%)',
            willChange: 'transform',
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
        >
          <div className="loader-logo-wrap" style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'center' }}>
            <img
              src="/assets/logo.png"
              alt="Srishti Logo"
              style={{
                width: '80px',
                height: '80px',
                objectFit: 'contain',
                background: 'transparent'
              }}
            />
          </div>
          <Suspense fallback={null}>
            <SplitText
              text="SRISHTI"
              className="srishti-loader-title"
              delay={70}
              duration={0.65}
              ease="power3.out"
              splitType="chars"
              from={{ opacity: 0, y: 25 }}
              to={{ opacity: 1, y: 0 }}
              useScrollTrigger={false}
            />
          </Suspense>
        </div>
      )}

      {/* Main App Content that slides up */}
      <div
        style={{
          transition: isAppLoading ? 'transform 0.8s cubic-bezier(0.77, 0, 0.175, 1)' : 'none',
          transform: isAppLoading ? 'translateY(100vh)' : 'none',
          minHeight: '100vh',
          width: '100%',
        }}
      >
        {/* Main Single Page and Separate Registration Page routing */}
        <Routes>
          <Route path="/" element={
            IS_REGISTER_HOST_ONLY ? (
              <Navigate to="/register" replace />
            ) : (
              <>
                {/* Fixed full-screen CursorGrid background for Home Page */}
                <div
                  style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 0,
                    pointerEvents: 'none',
                  }}
                >
                  <div style={{ width: '100%', height: '100%', pointerEvents: 'auto' }}>
                    <Suspense fallback={null}>
                      <CursorGrid
                        cellSize={70}
                        color="#38bdf8"
                        radius={160}
                        falloff="smooth"
                        holdTime={350}
                        fadeDuration={900}
                        lineWidth={1}
                        maxOpacity={0.7}
                        fillOpacity={0.04}
                        gridOpacity={0.04}
                        cellRadius={0}
                        clickPulse
                        pulseSpeed={650}
                      />
                    </Suspense>
                  </div>
                </div>
                {mainSinglePageContent}
              </>
            )
          } />
          <Route path="/register" element={
            <>
              {/* Blue GradientASCII Background matching Profile architecture */}
              <div style={{
                position: 'fixed',
                inset: 0,
                zIndex: 0,
                pointerEvents: 'none',
                overflow: 'hidden',
                backgroundColor: '#030712',
                backgroundImage: `
                  radial-gradient(circle at 12% 12%, rgba(56, 189, 248, 0.09), transparent 46%),
                  radial-gradient(rgba(165, 216, 255, 0.075) 1px, transparent 1px)
                `,
                backgroundSize: '100% 100%, 24px 24px'
              }}>
                <div style={{ width: '100%', height: '100%', opacity: 0.65 }}>
                  <SafeVisual>
                    <GradientASCII
                      colors={EVENTS_ASCII_COLORS}
                      shape="horizon"
                      characters=" =+xX0S8#@"
                      cellSize={18}
                      density={0.8}
                      glyphOpacity={0.88}
                      gradientOpacity={0.78}
                      glow={0.22}
                      grain={0.07}
                      intro={!location.state?.fromPageTransition}
                      speed={0.8}
                      paused={isPageTransitioning}
                      mouseInteraction={true}
                      clickEffect="wave"
                    />
                  </SafeVisual>
                </div>
              </div>
              {separateRegisterPageContent}
            </>
          } />
          <Route path="/register/:eventId" element={
            activeEventData ? (() => {
              const isViewingRules = new URLSearchParams(location.search).get('view') === 'rules';
              const needsParticipantAuth = !isAuthLoading && (!currentUserSession || !hasParticipantProfile);
              const eventContent = (
                <div style={{ display: 'flex', flexDirection: isMobile ? 'column-reverse' : 'row', width: '100%', height: isMobile ? 'auto' : '100%', minHeight: '100%', padding: isMobile ? '4.5rem 1.25rem 2rem' : '4rem 6rem', gap: isMobile ? '2.5rem' : '4rem', boxSizing: 'border-box', overflowY: isMobile ? 'visible' : 'hidden', overflowX: 'hidden' }}>
                  <div style={{ flex: 1, display: 'flex', alignItems: isMobile ? 'flex-start' : 'center', justifyContent: 'center' }}>
                    <div className="form-inner-pad" style={{ width: '100%', maxWidth: '520px', background: 'rgba(0, 0, 0, 0.72)', backdropFilter: 'blur(12px)', borderRadius: '24px', padding: '2rem 1.25rem', border: '1px solid rgba(255, 255, 255, 0.1)', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', marginBottom: '1rem', padding: '0 1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', alignItems: 'flex-start' }}>
                            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', letterSpacing: '0.18em', color: '#a1a1aa' }}>
                              PRIZE POOL / <span style={{ color: '#ffffff', fontWeight: '700' }}>{formatPrizeLabel(activeEventData.prizePool)}</span>
                            </div>
                            {activeEventData.time && (
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.4rem',
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.64rem',
                                letterSpacing: '0.11em',
                                textTransform: 'uppercase',
                                color: '#cbd5e1',
                                background: 'rgba(255, 255, 255, 0.06)',
                                border: '1px solid rgba(255, 255, 255, 0.14)',
                                padding: '0.2rem 0.55rem',
                                borderRadius: '999px'
                              }}>
                                <span>TIME</span>
                                <span style={{ color: '#38bdf8', fontWeight: 700 }}>{activeEventData.time}</span>
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigate(isViewingRules ? `/register/${activeEventData.id}` : `/register/${activeEventData.id}?view=rules`, { replace: true });
                              if (isMobile) {
                                setTimeout(() => {
                                  previewPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                }, 80);
                              }
                            }}
                            style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.68rem',
                              letterSpacing: '0.12em',
                              textTransform: 'uppercase',
                              color: '#e4e4e7',
                              background: 'transparent',
                              border: '1px solid rgba(255, 255, 255, 0.22)',
                              padding: '0.28rem 0.65rem',
                              borderRadius: '6px',
                              cursor: 'pointer'
                            }}
                          >
                            {isViewingRules ? 'View Poster' : 'View Rules'}
                          </button>
                          {String(activeEventData.label || activeEventData.event_code || activeEventData.id || '').toUpperCase().includes('TRACE') && (
                            <button
                              type="button"
                              onClick={() => setShowTraceBotRulebook(true)}
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.68rem',
                                letterSpacing: '0.12em',
                                textTransform: 'uppercase',
                                color: '#7dd3fc',
                                background: 'rgba(56, 189, 248, 0.1)',
                                border: '1px solid rgba(56, 189, 248, 0.35)',
                                padding: '0.28rem 0.65rem',
                                borderRadius: '6px',
                                cursor: 'pointer'
                              }}
                            >
                              Rulebook ↗
                            </button>
                          )}
                        </div>
                        <h3 style={{ fontFamily: 'var(--font-akira)', fontSize: '1.25rem', color: '#ffffff', lineHeight: 1.2 }}>
                          {activeEventData.label}
                        </h3>
                        {isViewingRules && activeEventData.rulesText && (
                          <div style={{
                            marginTop: '0.35rem',
                            padding: '0.75rem 0.9rem',
                            background: 'rgba(255, 255, 255, 0.04)',
                            border: '1px solid rgba(255, 255, 255, 0.1)',
                            borderRadius: '10px',
                            color: '#d4d4d8',
                            fontSize: '0.8rem',
                            lineHeight: 1.55,
                            maxHeight: '140px',
                            overflowY: 'auto',
                            whiteSpace: 'pre-wrap'
                          }}>
                            {activeEventData.rulesText}
                          </div>
                        )}
                        {formStatus !== 'idle' && (
                          <div style={{ marginTop: '1rem' }}>
                            <LatticeLoader
                              status={formStatus === 'done' ? 'done' : 'working'}
                              label="VERIFYING"
                              doneLabel="CONFIRMED"
                              color="#ffffff"
                              doneColor="#ffffff"
                              shape="square"
                              grid={3}
                            />
                          </div>
                        )}
                      </div>

                      {needsParticipantAuth ? (
                        <div style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          textAlign: 'center',
                          padding: '2.25rem 1.25rem',
                          gap: '1.2rem'
                        }}>
                          <div style={{
                            width: '54px',
                            height: '54px',
                            borderRadius: '12px',
                            background: 'rgba(255, 255, 255, 0.06)',
                            border: '1px solid rgba(255, 255, 255, 0.18)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#ffffff'
                          }}>
                            <FiLock size={22} />
                          </div>
                          <div>
                            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', letterSpacing: '0.16em', color: '#a1a1aa', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                              {!currentUserSession ? 'DELEGATE SIGN-IN REQUIRED' : 'PROFILE REQUIRED'}
                            </div>
                            <h4 style={{ fontFamily: 'var(--font-akira)', fontSize: '1.05rem', color: '#ffffff', margin: 0, lineHeight: 1.3 }}>
                              COMPLETE PROFILE TO REGISTER
                            </h4>
                            <p style={{ color: '#a1a1aa', fontSize: '0.86rem', marginTop: '0.65rem', lineHeight: 1.5, maxWidth: '360px' }}>
                              {!currentUserSession
                                ? `Sign in or create your Srishti 2.7 Participant Profile to register for ${activeEventData.label}.`
                                : `Finish setting up your Participant Profile to register for ${activeEventData.label}.`}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => navigate(`/profile?redirect=${encodeURIComponent(`/register/${activeEventData.id}`)}`)}
                            style={{
                              width: '100%',
                              maxWidth: '320px',
                              padding: '0.95rem 1.35rem',
                              background: '#ffffff',
                              color: '#09090b',
                              fontFamily: 'var(--font-akira)',
                              fontSize: '0.78rem',
                              fontWeight: 900,
                              letterSpacing: '0.06em',
                              borderRadius: '10px',
                              border: 'none',
                              cursor: 'pointer'
                            }}
                          >
                            {!currentUserSession ? 'SIGN IN / CREATE PROFILE →' : 'COMPLETE PROFILE →'}
                          </button>
                        </div>
                      ) : formStatus === 'idle' ? (
                        isEventAlreadyRegistered(activeEventData) ? (
                          <div style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            textAlign: 'center',
                            padding: '2.5rem 1.5rem',
                            gap: '1.25rem'
                          }}>
                            <div style={{
                              width: '64px',
                              height: '64px',
                              borderRadius: '50%',
                              background: 'rgba(16, 185, 129, 0.15)',
                              border: '1px solid rgba(16, 185, 129, 0.4)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#10b981'
                            }}>
                              <FiCheckCircle size={32} />
                            </div>
                            <div>
                              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.15em', color: '#10b981', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                                CONFIRMED REGISTRATION
                              </div>
                              <h3 style={{ fontSize: '1.4rem', fontWeight: '800', color: '#ffffff', margin: 0 }}>
                                Already Registered
                              </h3>
                              <p style={{ color: '#a1a1aa', fontSize: '0.9rem', marginTop: '0.75rem', lineHeight: '1.5', maxWidth: '380px' }}>
                                You have already registered for <strong style={{ color: '#ffffff' }}>{activeEventData.label}</strong>. Each participant is allowed only one registration per competition.
                              </p>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%', maxWidth: '320px', marginTop: '0.5rem' }}>
                              <button
                                type="button"
                                onClick={() => navigate('/profile')}
                                style={{
                                  padding: '0.85rem 1.5rem',
                                  background: '#ffffff',
                                  color: '#000000',
                                  fontWeight: '700',
                                  fontSize: '0.9rem',
                                  borderRadius: '12px',
                                  border: 'none',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '0.5rem',
                                  boxShadow: '0 4px 14px rgba(255, 255, 255, 0.2)'
                                }}
                              >
                                <FiCheckCircle size={16} /> View in My Profile & Pass
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate('/register')}
                                style={{
                                  padding: '0.85rem 1.5rem',
                                  background: 'rgba(255, 255, 255, 0.06)',
                                  color: '#e4e4e7',
                                  fontWeight: '600',
                                  fontSize: '0.9rem',
                                  borderRadius: '12px',
                                  border: '1px solid rgba(255, 255, 255, 0.15)',
                                  cursor: 'pointer'
                                }}
                              >
                                Browse Other Events
                              </button>
                            </div>
                          </div>
                        ) : isPortalClosed ? (
                          <div style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            textAlign: 'center',
                            padding: '2.5rem 1.25rem',
                            gap: '1.25rem'
                          }}>
                            <div style={{
                              width: '64px',
                              height: '64px',
                              borderRadius: '50%',
                              background: 'rgba(239, 68, 68, 0.15)',
                              border: '1px solid rgba(239, 68, 68, 0.4)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: '#f87171'
                            }}>
                              <FiLock size={30} />
                            </div>
                            <div>
                              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.15em', color: '#f87171', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                                REGISTRATIONS CLOSED
                              </div>
                              <h3 style={{ fontSize: '1.4rem', fontWeight: '800', color: '#ffffff', margin: 0 }}>
                                Event Registration Closed
                              </h3>
                              <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginTop: '0.75rem', lineHeight: '1.5', maxWidth: '380px' }}>
                                Online and spot registrations for <strong style={{ color: '#ffffff' }}>{activeEventData.label}</strong> are officially closed. No new registrations are being accepted.
                              </p>
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%', maxWidth: '320px', marginTop: '0.5rem' }}>
                              <button
                                type="button"
                                onClick={() => navigate('/profile')}
                                style={{
                                  padding: '0.85rem 1.5rem',
                                  background: '#ffffff',
                                  color: '#000000',
                                  fontWeight: '700',
                                  fontSize: '0.9rem',
                                  borderRadius: '12px',
                                  border: 'none',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '0.5rem',
                                  boxShadow: '0 4px 14px rgba(255, 255, 255, 0.2)'
                                }}
                              >
                                Claim / Access Delegate Pass →
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate('/register')}
                                style={{
                                  padding: '0.85rem 1.5rem',
                                  background: 'rgba(255, 255, 255, 0.06)',
                                  color: '#e4e4e7',
                                  fontWeight: '600',
                                  fontSize: '0.9rem',
                                  borderRadius: '12px',
                                  border: '1px solid rgba(255, 255, 255, 0.15)',
                                  cursor: 'pointer'
                                }}
                              >
                                Browse All Events
                              </button>
                            </div>
                          </div>
                        ) : (
                          <Stepper
                            key={activeEventData?.dbId || activeEventData?.id}
                            initialStep={1}
                            onStepChange={setActiveStep}
                            onFinalStepCompleted={handleRegisterSubmit}
                            backButtonText="Previous"
                            nextButtonText="Continue"
                            nextButtonProps={{ disabled: !isStepValid(activeStep) }}
                            disableStepIndicators={true}
                          >
                            <Step>
                              <div className="form-group-item">
                                <label className="field-caption" style={{ color: '#cbd5e1' }}>Participation Type</label>
                                <select className="app-select" value={formTeamSize} onChange={(e) => setFormTeamSize(Number(e.target.value))}>
                                  {(() => {
                                    const isSoloOnly = activeEventData?.type === 'individual' || activeEventData?.group === 'Solo Events' || activeEventData?.maxTeamSize === 1;
                                    if (isSoloOnly) {
                                      return <option value={1}>Solo Delegate (1 Person)</option>;
                                    }
                                    const minS = activeEventData?.type === 'both' ? 1 : (activeEventData?.minTeamSize || 2);
                                    const maxS = Math.max(minS, activeEventData?.maxTeamSize || 4);
                                    const opts = [];
                                    for (let s = minS; s <= maxS; s++) {
                                      opts.push(
                                        <option key={s} value={s}>
                                          {s === 1 ? 'Solo Delegate (1 Person)' : `Team of ${s}`}
                                        </option>
                                      );
                                    }
                                    return opts;
                                  })()}
                                </select>
                              </div>
                            </Step>

                            <Step>
                              <div style={{ maxHeight: isMobile ? 'none' : '55vh', overflowY: 'auto', paddingRight: '0.5rem' }} className="reg-form-fields">
                                {(formEmail && (formName || formCollege || formPhone)) && (
                                  <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                    marginBottom: '1rem',
                                    padding: '0.6rem 0.85rem',
                                    background: 'rgba(56, 189, 248, 0.08)',
                                    border: '1px solid rgba(56, 189, 248, 0.25)',
                                    borderRadius: '8px',
                                    fontSize: '0.78rem',
                                    color: '#38bdf8'
                                  }}>
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12" /></svg>
                                    <span>Details autofilled from your profile. Modify below if needed.</span>
                                  </div>
                                )}
                                <div className="form-group-item">
                                  <label className="field-caption" style={{ color: '#cbd5e1' }}>
                                    {formTeamSize > 1 ? 'Primary Contact (Team Lead)' : 'Participant Full Name'}
                                  </label>
                                  <input type="text" required className="app-input" placeholder="e.g. Alex Morgan" value={formName} onChange={(e) => handleNameChange(e.target.value)} />
                                </div>
                                <div className="form-group-item" style={{ marginTop: '1.25rem' }}>
                                  <label className="field-caption" style={{ color: '#cbd5e1' }}>College / Institute</label>
                                  <input type="text" required className="app-input" placeholder="e.g. St Thomas College" value={formCollege} onChange={(e) => handleCollegeChange(e.target.value)} />
                                </div>
                                <div className="form-group-item" style={{ marginTop: '1.25rem' }}>
                                  <label className="field-caption" style={{ color: '#cbd5e1' }}>Email Address</label>
                                  <input type="email" required className="app-input" placeholder="alex@domain.edu" value={formEmail} onChange={(e) => handleEmailChange(e.target.value)} />
                                </div>
                                {isEventAlreadyRegistered(activeEventData) && (
                                  <div style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.5rem',
                                    marginTop: '0.85rem',
                                    padding: '0.75rem 1rem',
                                    background: 'rgba(239, 68, 68, 0.15)',
                                    border: '1px solid rgba(239, 68, 68, 0.35)',
                                    borderRadius: '8px',
                                    fontSize: '0.82rem',
                                    color: '#f87171'
                                  }}>
                                    <FiCheckCircle size={16} />
                                    <span>This email is already registered for this event. Duplicate registration is not permitted.</span>
                                  </div>
                                )}
                                <div className="form-group-item" style={{ marginTop: '1.25rem' }}>
                                  <label className="field-caption" style={{ color: '#cbd5e1' }}>Phone Number</label>
                                  <input type="tel" required className="app-input" placeholder="+1 (555) 000-0000" value={formPhone} onChange={(e) => handlePhoneChange(e.target.value)} />
                                </div>
                                <div className="form-group-item" style={{ marginTop: '1.25rem' }}>
                                  <label className="field-caption" style={{ color: '#cbd5e1' }}>Roll / Register ID (Optional)</label>
                                  <input type="text" className="app-input" placeholder="e.g. 2024CS1044" value={formRoll} onChange={(e) => handleRollChange(e.target.value)} />
                                </div>
                              </div>
                            </Step>

                            {Array.from({ length: Math.max(0, formTeamSize - 1) }, (_, index) => index + 2).map((memberIndex) => {
                              const member = teamMembers[memberIndex] || { name: '', college: '', email: '', phone: '', roll: '' };
                              return (
                                <Step key={memberIndex}>
                                  <div style={{ maxHeight: isMobile ? 'none' : '55vh', overflowY: 'auto', paddingRight: '0.5rem' }} className="reg-form-fields">
                                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: '#38bdf8', marginBottom: '1rem' }}>TEAM MEMBER {memberIndex}</div>
                                    <div className="form-group-item">
                                      <label className="field-caption" style={{ color: '#cbd5e1' }}>Full Name</label>
                                      <input type="text" required className="app-input" placeholder="Full Name" value={member.name} onChange={(e) => updateTeamMember(memberIndex, 'name', e.target.value)} />
                                    </div>
                                    <div className="form-group-item" style={{ marginTop: '1.25rem' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.35rem' }}>
                                        <label className="field-caption" style={{ color: '#cbd5e1', marginBottom: 0 }}>College / Institute</label>
                                        {formCollege.trim() && (
                                          <button
                                            type="button"
                                            onClick={() => updateTeamMember(memberIndex, 'college', formCollege.trim())}
                                            style={{
                                              background: 'rgba(56, 189, 248, 0.12)',
                                              border: '1px solid rgba(56, 189, 248, 0.35)',
                                              color: '#7dd3fc',
                                              borderRadius: '6px',
                                              padding: '0.18rem 0.5rem',
                                              fontSize: '0.7rem',
                                              fontFamily: 'var(--font-mono)',
                                              cursor: 'pointer'
                                            }}
                                          >
                                            Same as Lead
                                          </button>
                                        )}
                                      </div>
                                      <input type="text" required className="app-input" placeholder="e.g. St Thomas College" value={member.college || ''} onChange={(e) => updateTeamMember(memberIndex, 'college', e.target.value)} />
                                    </div>
                                    <div className="form-group-item" style={{ marginTop: '1.25rem' }}>
                                      <label className="field-caption" style={{ color: '#cbd5e1' }}>Email Address</label>
                                      <input type="email" required className="app-input" placeholder="Email Address" value={member.email} onChange={(e) => updateTeamMember(memberIndex, 'email', e.target.value)} />
                                    </div>
                                    <div className="form-group-item" style={{ marginTop: '1.25rem' }}>
                                      <label className="field-caption" style={{ color: '#cbd5e1' }}>Phone Number</label>
                                      <input type="tel" required className="app-input" placeholder="Phone Number" value={member.phone} onChange={(e) => updateTeamMember(memberIndex, 'phone', e.target.value)} />
                                    </div>
                                    <div className="form-group-item" style={{ marginTop: '1.25rem' }}>
                                      <label className="field-caption" style={{ color: '#cbd5e1' }}>Roll / Register ID</label>
                                      <input type="text" className="app-input" placeholder="Roll / Register ID" value={member.roll} onChange={(e) => updateTeamMember(memberIndex, 'roll', e.target.value)} />
                                    </div>
                                  </div>
                                </Step>
                              );
                            })}
                            {/* Step: OTP Verification (Skipped automatically if already signed in via matching profile email) */}
                            {showOtpStep && (
                              <Step>
                                <div style={{ textAlign: 'center', padding: '1rem 0' }}>
                                <h4 style={{ fontFamily: 'var(--font-akira)', color: '#fff', fontSize: '1.4rem', marginBottom: '0.75rem' }}>
                                  Email Verification
                                </h4>
                                <p style={{ color: '#94a3b8', fontSize: '0.9rem', marginBottom: '1.25rem' }}>
                                  To secure your registration, enter the 4-digit verification code sent to:
                                </p>
                                <div style={{
                                  display: 'inline-block',
                                  padding: '0.4rem 1rem',
                                  background: 'rgba(56, 189, 248, 0.1)',
                                  border: '1px solid rgba(56, 189, 248, 0.3)',
                                  borderRadius: '8px',
                                  color: '#38bdf8',
                                  fontFamily: 'var(--font-mono)',
                                  fontWeight: 'bold',
                                  fontSize: '0.95rem',
                                  marginBottom: '1.25rem'
                                }}>
                                  {formEmail || 'your email'}
                                </div>

                                {otpVerified ? (
                                  <div style={{
                                    color: '#10b981',
                                    padding: '1.25rem',
                                    border: '1px solid #10b981',
                                    borderRadius: '10px',
                                    background: 'rgba(16, 185, 129, 0.1)',
                                    maxWidth: '420px',
                                    margin: '0 auto'
                                  }}>
                                    <div style={{ fontSize: '1.1rem', fontWeight: 'bold', marginBottom: '0.35rem' }}>
                                      ✓ Email Verified Successfully!
                                    </div>
                                    <p style={{ margin: 0, fontSize: '0.85rem', color: '#94a3b8' }}>
                                      {requiresPayment ? 'Click Continue to proceed to the payment step.' : 'Click Complete to confirm your registration.'}
                                    </p>
                                  </div>
                                ) : (
                                  <div style={{ maxWidth: '420px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                                    {!otpSent ? (
                                      <button
                                        type="button"
                                        onClick={handleSendOtp}
                                        disabled={isSendingOtp}
                                        style={{
                                          background: '#38bdf8',
                                          color: '#0f172a',
                                          border: 'none',
                                          padding: '0.75rem 1.5rem',
                                          borderRadius: '8px',
                                          fontWeight: 'bold',
                                          cursor: isSendingOtp ? 'not-allowed' : 'pointer',
                                          fontFamily: 'var(--font-mono)'
                                        }}
                                      >
                                        {isSendingOtp ? 'SENDING CODE...' : 'SEND VERIFICATION CODE'}
                                      </button>
                                    ) : (
                                      <>
                                        <div className="form-group-item">
                                          <label className="field-caption" style={{ color: '#cbd5e1' }}>Enter 4-Digit OTP</label>
                                          <input
                                            type="text"
                                            maxLength={4}
                                            className="app-input"
                                            placeholder="1234"
                                            value={otpCode}
                                            onChange={(e) => {
                                              const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                                              setOtpCode(val);
                                              if (val.length === 4) {
                                                handleVerifyOtp(val);
                                              }
                                            }}
                                            style={{
                                              textAlign: 'center',
                                              fontFamily: 'var(--font-mono)',
                                              fontSize: '1.5rem',
                                              letterSpacing: '0.4em',
                                              fontWeight: 'bold'
                                            }}
                                          />
                                        </div>

                                        <button
                                          type="button"
                                          onClick={() => handleVerifyOtp()}
                                          disabled={isVerifyingOtp || otpCode.length !== 4}
                                          style={{
                                            background: otpCode.length === 4 ? '#10b981' : 'rgba(255, 255, 255, 0.1)',
                                            color: otpCode.length === 4 ? '#ffffff' : '#64748b',
                                            border: 'none',
                                            padding: '0.75rem 1.5rem',
                                            borderRadius: '8px',
                                            fontWeight: 'bold',
                                            cursor: (isVerifyingOtp || otpCode.length !== 4) ? 'not-allowed' : 'pointer',
                                            fontFamily: 'var(--font-mono)'
                                          }}
                                        >
                                          {isVerifyingOtp ? 'VERIFYING...' : 'VERIFY CODE'}
                                        </button>

                                        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
                                          <span style={{ color: '#64748b' }}>Didn't receive the code?</span>
                                          <button
                                            type="button"
                                            onClick={handleSendOtp}
                                            disabled={otpCooldown > 0 || isSendingOtp}
                                            style={{
                                              background: 'transparent',
                                              border: 'none',
                                              color: otpCooldown > 0 ? '#64748b' : '#38bdf8',
                                              cursor: otpCooldown > 0 ? 'not-allowed' : 'pointer',
                                              fontWeight: 'bold',
                                              fontFamily: 'var(--font-mono)',
                                              padding: 0
                                            }}
                                          >
                                            {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : 'Resend Code'}
                                          </button>
                                        </div>
                                      </>
                                    )}

                                    {otpMessage && (
                                      <p style={{ color: '#10b981', fontSize: '0.85rem', margin: '0.5rem 0 0 0' }}>{otpMessage}</p>
                                    )}
                                    {otpError && (
                                      <p style={{ color: '#ef4444', fontSize: '0.85rem', margin: '0.5rem 0 0 0' }}>{otpError}</p>
                                    )}
                                  </div>
                                )}
                              </div>
                              </Step>
                            )}

                            {/* Step: Dynamic Multi-Account UPI Payment & UTR Verification (Paid events/merch only) */}
                            {requiresPayment && (() => {
                              const currentRefCode = upiUniqueCode || generateUniqueUpiCode(activeEventData?.id || 'EVT');
                              const upiPayUri = buildUpiPaymentUri({
                                upiId: activeUpiAccount.upiId,
                                holderName: activeUpiAccount.holderName,
                                amount: eventRegistrationFee,
                                uniqueCode: currentRefCode,
                                eventLabel: activeEventData?.label
                              });
                              return (
                                  <Step>
                                    <div style={{
                                      display: 'flex',
                                      flexDirection: 'column',
                                      alignItems: 'center',
                                      width: '100%',
                                      maxHeight: isMobile ? 'none' : '58vh',
                                      overflowY: 'auto',
                                      paddingRight: '0.25rem',
                                      textAlign: 'center'
                                    }}>
                                      <h4 style={{ fontFamily: 'var(--font-akira)', color: '#fff', fontSize: '1.1rem', margin: '0 0 0.75rem' }}>
                                        PAY ₹{eventRegistrationFee.toFixed(0)}
                                      </h4>

                                      {/* Clean QR Card */}
                                      <div style={{
                                        background: '#ffffff',
                                        color: '#09090b',
                                        borderRadius: '14px',
                                        padding: '0.85rem',
                                        width: '100%',
                                        maxWidth: '236px',
                                        margin: '0 auto 0.75rem',
                                        boxShadow: '0 14px 32px rgba(0, 0, 0, 0.55)'
                                      }}>
                                        <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#3f3f46', marginBottom: '0.4rem', textTransform: 'uppercase' }}>
                                          {activeUpiAccount.holderName}
                                        </div>
                                        <div style={{ display: 'inline-block', padding: '0.35rem', background: '#ffffff', borderRadius: '10px', border: '1px solid #e4e4e7' }}>
                                          <QRCodeSVG
                                            value={upiPayUri}
                                            size={148}
                                            level="M"
                                            bgColor="#ffffff"
                                            fgColor="#09090b"
                                          />
                                        </div>
                                        <div style={{
                                          marginTop: '0.4rem',
                                          fontFamily: 'var(--font-mono)',
                                          fontSize: '0.72rem',
                                          fontWeight: 700,
                                          color: '#09090b',
                                          wordBreak: 'break-all'
                                        }}>
                                          {activeUpiAccount.upiId}
                                        </div>
                                        <div style={{
                                          marginTop: '0.25rem',
                                          display: 'inline-block',
                                          padding: '0.14rem 0.48rem',
                                          borderRadius: '6px',
                                          background: '#09090b',
                                          color: '#ffffff',
                                          fontFamily: 'var(--font-mono)',
                                          fontSize: '0.66rem',
                                          fontWeight: 700
                                        }}>
                                          {currentRefCode}
                                        </div>
                                      </div>

                                      {/* Small Open UPI App pill (Mobile only) */}
                                      {isMobile && (
                                        <a
                                          href={upiPayUri}
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            marginBottom: '0.85rem',
                                            background: '#ffffff',
                                            color: '#09090b',
                                            borderRadius: '999px',
                                            padding: '0.4rem 0.9rem',
                                            fontSize: '0.7rem',
                                            fontFamily: 'var(--font-mono)',
                                            fontWeight: 800,
                                            textDecoration: 'none',
                                            lineHeight: 1.2
                                          }}
                                        >
                                          Open UPI App →
                                        </a>
                                      )}

                                      {/* Compulsory Screenshot + Optional UTR */}
                                      <div style={{
                                        width: '100%',
                                        maxWidth: '340px',
                                        margin: '0 auto',
                                        textAlign: 'left',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '0.75rem'
                                      }}>
                                        <div style={{
                                          background: 'rgba(255,255,255,0.04)',
                                          border: paymentScreenshot ? '1px solid rgba(255,255,255,0.35)' : '1px dashed rgba(255,255,255,0.24)',
                                          borderRadius: '12px',
                                          padding: '0.8rem 0.95rem'
                                        }}>
                                          <label className="field-caption" style={{ color: '#ffffff', margin: '0 0 0.45rem', display: 'block' }}>
                                            PAYMENT SCREENSHOT *
                                          </label>
                                          {paymentScreenshot ? (
                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                                              <img
                                                src={paymentScreenshot}
                                                alt="Payment receipt"
                                                style={{ width: '54px', height: '54px', objectFit: 'cover', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)' }}
                                              />
                                              <div style={{ display: 'flex', gap: '0.45rem' }}>
                                                <label style={{
                                                  padding: '0.38rem 0.7rem',
                                                  borderRadius: '8px',
                                                  border: '1px solid rgba(255,255,255,0.2)',
                                                  color: '#fafafa',
                                                  fontSize: '0.72rem',
                                                  cursor: 'pointer'
                                                }}>
                                                  Change
                                                  <input
                                                    type="file"
                                                    accept="image/*"
                                                    style={{ display: 'none' }}
                                                    onChange={(e) => {
                                                      const f = e.target.files?.[0];
                                                      if (f) handlePaymentScreenshotUpload(f);
                                                    }}
                                                  />
                                                </label>
                                                <button
                                                  type="button"
                                                  onClick={() => setPaymentScreenshot('')}
                                                  style={{
                                                    padding: '0.38rem 0.7rem',
                                                    borderRadius: '8px',
                                                    border: '1px solid rgba(255,255,255,0.16)',
                                                    background: 'transparent',
                                                    color: '#a1a1aa',
                                                    fontSize: '0.72rem',
                                                    cursor: 'pointer'
                                                  }}
                                                >
                                                  Remove
                                                </button>
                                              </div>
                                            </div>
                                          ) : (
                                            <label style={{
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              padding: '0.75rem',
                                              borderRadius: '8px',
                                              background: 'rgba(255,255,255,0.05)',
                                              color: '#e4e4e7',
                                              fontSize: '0.78rem',
                                              fontWeight: 600,
                                              cursor: 'pointer'
                                            }}>
                                              {isCompressingScreenshot ? 'Processing...' : 'Upload Payment Screenshot'}
                                              <input
                                                type="file"
                                                accept="image/*"
                                                style={{ display: 'none' }}
                                                onChange={(e) => {
                                                  const f = e.target.files?.[0];
                                                  if (f) handlePaymentScreenshotUpload(f);
                                                }}
                                              />
                                            </label>
                                          )}
                                        </div>

                                        <div style={{
                                          background: 'rgba(255,255,255,0.03)',
                                          border: '1px solid rgba(255,255,255,0.12)',
                                          borderRadius: '12px',
                                          padding: '0.75rem 0.95rem'
                                        }}>
                                          <label className="field-caption" style={{ color: '#a1a1aa', margin: '0 0 0.35rem', display: 'block' }}>
                                            UTR NUMBER (OPTIONAL)
                                          </label>
                                          <input
                                            type="text"
                                            inputMode="text"
                                            maxLength={24}
                                            className="app-input"
                                            placeholder="Optional UTR / Ref ID"
                                            value={upiUtrInput}
                                            onChange={(e) => setUpiUtrInput(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 24))}
                                            style={{
                                              fontFamily: 'var(--font-mono)',
                                              letterSpacing: '0.08em',
                                              fontWeight: 600
                                            }}
                                          />
                                        </div>
                                      </div>
                                    </div>
                                  </Step>
                                );
                            })()}
                          </Stepper>
                        )
                      ) : (
                        <div style={{ textAlign: 'center', padding: '1rem 0', display: 'flex', justifyContent: 'center' }}>
                          {isRegistered && isPaymentPending ? (
                            <div style={{
                              width: '100%',
                              maxWidth: '560px',
                              background: '#0c0d14',
                              border: '1px solid rgba(245, 158, 11, 0.35)',
                              borderRadius: '16px',
                              padding: '2.5rem 1.75rem',
                              textAlign: 'center',
                              boxShadow: '0 20px 40px rgba(0,0,0,0.6)',
                              margin: '0 auto'
                            }}>
                              <div style={{
                                width: '56px',
                                height: '56px',
                                borderRadius: '50%',
                                background: 'rgba(245, 158, 11, 0.15)',
                                border: '2px solid #f59e0b',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                margin: '0 auto 1.25rem'
                              }}>
                                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <circle cx="12" cy="12" r="10"></circle>
                                  <polyline points="12 6 12 12 16 14"></polyline>
                                </svg>
                              </div>

                              <div style={{
                                display: 'inline-block',
                                padding: '0.35rem 0.85rem',
                                borderRadius: '20px',
                                background: 'rgba(255, 255, 255, 0.08)',
                                border: '1px solid rgba(255, 255, 255, 0.2)',
                                color: '#e4e4e7',
                                fontSize: '0.72rem',
                                fontWeight: 'bold',
                                fontFamily: 'var(--font-mono)',
                                letterSpacing: '0.1em',
                                marginBottom: '0.75rem'
                              }}>
                                WAITING FOR PAYMENT VERIFICATION
                              </div>

                              <h3 style={{
                                fontFamily: 'var(--font-akira)',
                                fontSize: '1.4rem',
                                color: '#ffffff',
                                margin: '0 0 0.5rem 0'
                              }}>
                                Registration Completed
                              </h3>

                              <p style={{ color: '#a1a1aa', fontSize: '0.88rem', marginBottom: '1.5rem', lineHeight: 1.5 }}>
                                Your registration is completed and waiting for payment verification.
                              </p>

                              <div style={{
                                background: 'rgba(255, 255, 255, 0.03)',
                                border: '1px solid rgba(255, 255, 255, 0.08)',
                                borderRadius: '12px',
                                padding: '1rem',
                                textAlign: 'left',
                                marginBottom: '1.5rem',
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.82rem'
                              }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                  <span style={{ color: '#64748b' }}>Event:</span>
                                  <span style={{ color: '#ffffff', fontWeight: 'bold' }}>{activeEventData?.label}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                  <span style={{ color: '#64748b' }}>Amount:</span>
                                  <span style={{ color: '#10b981', fontWeight: 'bold' }}>₹{eventRegistrationFee.toFixed(2)}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                  <span style={{ color: '#64748b' }}>Verify Note ID:</span>
                                  <span style={{ color: '#ffffff', fontWeight: 'bold' }}>{submittedPaymentMeta?.code || upiUniqueCode || '—'}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                  <span style={{ color: '#64748b' }}>UTR Reference:</span>
                                  <span style={{ color: '#38bdf8', fontWeight: 'bold' }}>{submittedPaymentMeta?.utr || upiUtrInput || 'Pending'}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                  <span style={{ color: '#64748b' }}>Paid To UPI:</span>
                                  <span style={{ color: '#e4e4e7' }}>{submittedPaymentMeta?.toUpi || activeUpiAccount.upiId}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: formTeamSize > 1 ? '0.65rem' : 0 }}>
                                  <span style={{ color: '#64748b' }}>Status:</span>
                                  <span style={{ color: '#fbbf24', fontWeight: 'bold' }}>Waiting for Payment Verification</span>
                                </div>
                                {formTeamSize > 1 && (
                                  <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '0.65rem', marginTop: '0.25rem' }}>
                                    <div style={{ color: '#7dd3fc', fontSize: '0.72rem', marginBottom: '0.4rem', textTransform: 'uppercase' }}>
                                      Team Roster ({formTeamSize} Members)
                                    </div>
                                    <div style={{ color: '#e4e4e7', fontSize: '0.76rem', marginBottom: '0.25rem' }}>
                                      1. {formName} (Lead)
                                    </div>
                                    {Array.from({ length: formTeamSize - 1 }, (_, idx) => teamMembers[idx + 2]).filter(Boolean).map((m, idx) => (
                                      <div key={idx} style={{ color: '#a1a1aa', fontSize: '0.74rem', marginTop: '0.2rem' }}>
                                        {idx + 2}. {m.name || 'Teammate'} {m.college ? `• ${m.college}` : ''} {m.phone ? `• ${m.phone}` : ''} {m.email ? `• ${m.email}` : ''}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <p style={{ color: '#64748b', fontSize: '0.8rem', marginBottom: '1.5rem', lineHeight: 1.5 }}>
                                Once your payment is verified, your official entry pass will be issued and viewable in your Participant Profile.
                              </p>

                              <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => navigate('/profile')}
                                  style={{
                                    background: '#38bdf8',
                                    color: '#0f172a',
                                    border: 'none',
                                    padding: '0.75rem 1.5rem',
                                    borderRadius: '8px',
                                    fontWeight: 'bold',
                                    cursor: 'pointer',
                                    fontFamily: 'var(--font-mono)'
                                  }}
                                >
                                  View Profile
                                </button>
                                <button
                                  type="button"
                                  onClick={() => navigate('/register')}
                                  style={{
                                    background: 'rgba(255, 255, 255, 0.08)',
                                    color: '#ffffff',
                                    border: '1px solid rgba(255, 255, 255, 0.15)',
                                    padding: '0.75rem 1.5rem',
                                    borderRadius: '8px',
                                    fontWeight: 'bold',
                                    cursor: 'pointer',
                                    fontFamily: 'var(--font-mono)'
                                  }}
                                >
                                  Browse Events
                                </button>
                              </div>
                            </div>
                          ) : isRegistered && qrCodeDataUrl ? (
                            <TearTicket
                              orientation="horizontal"
                              scrim={false}
                              width={650}
                              height={300}
                              stubSize={180}
                              radius={16}
                              holes={12}
                              holeSize={7}
                              notch={5}
                              tearAngle={25}
                              stretch={30}
                              resistance={0.5}
                              rotate={0}
                              tilt={false}
                              background="#070a13"
                              stubBackground="#ffffff"
                              color="#ffffff"
                              border={false}
                              borderColor="transparent"
                              borderWidth={0}
                              recenter={true}
                              stub={
                                <div style={{
                                  position: 'relative',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  height: '100%',
                                  padding: '1.25rem',
                                  backgroundImage: "url('/assets/ticket-stub-light.jpg')",
                                  backgroundPosition: 'center',
                                  backgroundSize: 'cover',
                                  backgroundRepeat: 'no-repeat',
                                  backgroundColor: '#ffffff',
                                  overflow: 'hidden'
                                }}>
                                  <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%' }}>
                                    <h4 style={{ fontFamily: 'var(--font-akira)', color: '#050714', fontSize: '1.1rem', marginBottom: '1.25rem', letterSpacing: '0.05em' }}>SCAN ME</h4>

                                    <div style={{ position: 'relative', padding: '12px' }}>
                                      <div style={{ position: 'absolute', top: 0, left: 0, width: '18px', height: '18px', borderTop: '4px solid #06b6d4', borderLeft: '4px solid #06b6d4', borderRadius: '4px 0 0 0' }}></div>
                                      <div style={{ position: 'absolute', top: 0, right: 0, width: '18px', height: '18px', borderTop: '4px solid #06b6d4', borderRight: '4px solid #06b6d4', borderRadius: '0 4px 0 0' }}></div>
                                      <div style={{ position: 'absolute', bottom: 0, left: 0, width: '18px', height: '18px', borderBottom: '4px solid #06b6d4', borderLeft: '4px solid #06b6d4', borderRadius: '0 0 0 4px' }}></div>
                                      <div style={{ position: 'absolute', bottom: 0, right: 0, width: '18px', height: '18px', borderBottom: '4px solid #06b6d4', borderRight: '4px solid #06b6d4', borderRadius: '0 0 4px 0' }}></div>

                                      <QRCodeSVG
                                        value={participantCode}
                                        size={120}
                                        bgColor="#ffffff"
                                        fgColor="#000000"
                                        level="H"
                                        imageSettings={{
                                          src: "/assets/logo.png",
                                          height: 28,
                                          width: 28,
                                          excavate: true,
                                        }}
                                      />
                                    </div>

                                    <span style={{ fontSize: '0.85rem', color: '#0f172a', marginTop: '1.25rem', fontFamily: 'var(--font-mono)', fontWeight: 'bold', background: 'rgba(255,255,255,0.7)', padding: '2px 8px', borderRadius: '6px' }}>{participantCode}</span>
                                  </div>
                                </div>
                              }
                            >
                              <div style={{
                                position: 'relative',
                                width: '100%',
                                height: '100%',
                                padding: '2.5rem',
                                overflow: 'hidden',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'space-between',
                                backgroundImage: "url('/assets/ticket-bg-dark.png')",
                                backgroundPosition: 'right center',
                                backgroundSize: 'cover',
                                backgroundRepeat: 'no-repeat',
                                backgroundColor: '#070a13'
                              }}>
                                <div style={{
                                  position: 'absolute',
                                  inset: 0,
                                  zIndex: 0,
                                  background: 'linear-gradient(90deg, rgba(3, 5, 12, 0.94) 0%, rgba(3, 5, 12, 0.72) 55%, rgba(3, 5, 12, 0.25) 100%)',
                                  pointerEvents: 'none'
                                }} />

                                <div style={{ position: 'relative', zIndex: 1 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
                                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: '#e2e8f0', letterSpacing: '0.2em', lineHeight: 1.4 }}>SRISHTI 2.7<br /><span style={{ color: '#38bdf8' }}>ENTRY PASS</span></div>
                                    <div style={{ height: '2px', width: '60px', background: 'linear-gradient(90deg, #38bdf8, transparent)' }}></div>
                                  </div>

                                  <h3 style={{ fontFamily: 'var(--font-akira)', fontSize: '2.5rem', color: '#fff', margin: '0 0 1.5rem 0', lineHeight: 1, textTransform: 'uppercase', textShadow: '0 0 20px rgba(56,189,248,0.7), 0 0 40px rgba(56,189,248,0.3)' }}>
                                    {activeEventData?.label || 'EVENT'}
                                  </h3>

                                  <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                                    <div style={{ width: '4px', height: '40px', background: '#38bdf8', borderRadius: '2px', boxShadow: '0 0 10px #38bdf8' }}></div>
                                    <div>
                                      <p style={{ color: '#fff', fontWeight: 'bold', fontSize: '1.3rem', margin: '0' }}>{formName}</p>
                                      <p style={{ color: '#94a3b8', fontSize: '0.9rem', margin: '0' }}>{formCollege}</p>
                                    </div>
                                  </div>
                                </div>

                                <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                                  <div style={{ background: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(10px)', padding: '0.75rem 1.25rem', borderRadius: '12px', border: '1px solid rgba(56,189,248,0.3)', display: 'inline-flex', flexDirection: 'column', gap: '0.25rem', boxShadow: '0 8px 32px rgba(0,0,0,0.2)' }}>
                                    <span style={{ fontSize: '0.65rem', color: '#94a3b8', letterSpacing: '0.1em' }}>STATUS</span>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                      <div style={{ width: '18px', height: '18px', background: '#10b981', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 10px #10b981' }}>
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                                      </div>
                                      <span style={{ color: '#10b981', fontWeight: 'bold', fontSize: '1.1rem', letterSpacing: '0.05em' }}>VERIFIED</span>
                                    </div>
                                  </div>

                                  <div style={{ textAlign: 'right' }}>
                                    <span style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', letterSpacing: '0.1em', marginBottom: '0.25rem' }}>TEAM</span>
                                    <span style={{ color: '#fff', fontWeight: 'bold', fontSize: '1.3rem' }}>{formTeamSize} Member(s)</span>
                                  </div>
                                </div>
                              </div>
                            </TearTicket>
                          ) : (
                            <div style={{ padding: '3rem 0' }}>
                              <h4 style={{ fontFamily: 'var(--font-akira)', color: '#38bdf8', fontSize: '1.5rem', marginBottom: '1rem' }}>PROCESSING...</h4>
                              <p style={{ color: '#94a3b8' }}>Hold on tight.</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    ref={previewPanelRef}
                    style={{
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '100%'
                    }}
                  >
                    {isMobile ? (
                      <div style={{ width: '100%', maxWidth: '420px', margin: '0 auto' }}>
                        {/* Mobile Poster / Rules Switcher Pills */}
                        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                          <button
                            type="button"
                            onClick={() => navigate(`/register/${activeEventData.id}`, { replace: true })}
                            style={{
                              padding: '0.4rem 0.95rem',
                              borderRadius: '999px',
                              border: !isViewingRules ? '1px solid #ffffff' : '1px solid rgba(255,255,255,0.2)',
                              background: !isViewingRules ? '#ffffff' : 'rgba(255,255,255,0.04)',
                              color: !isViewingRules ? '#09090b' : '#d4d4d8',
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            POSTER
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/register/${activeEventData.id}?view=rules`, { replace: true })}
                            style={{
                              padding: '0.4rem 0.95rem',
                              borderRadius: '999px',
                              border: isViewingRules ? '1px solid #ffffff' : '1px solid rgba(255,255,255,0.2)',
                              background: isViewingRules ? '#ffffff' : 'rgba(255,255,255,0.04)',
                              color: isViewingRules ? '#09090b' : '#d4d4d8',
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            RULES
                          </button>
                        </div>

                        <div
                          style={{
                            width: '100%',
                            aspectRatio: '4 / 5',
                            borderRadius: '18px',
                            overflow: 'hidden',
                            background: '#050814',
                            border: '1px solid rgba(255,255,255,0.16)',
                            boxShadow: '0 20px 44px rgba(0,0,0,0.65)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          {isViewingRules && (!activeEventData.rulesImage || activeEventData.rulesImage === DEFAULT_RULES_IMAGE) ? (
                            <div style={{ padding: '1.5rem', textAlign: 'left', color: '#e4e4e7', fontSize: '0.86rem', lineHeight: 1.65, overflowY: 'auto', maxHeight: '100%', whiteSpace: 'pre-wrap' }}>
                              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.16em', color: '#7dd3fc', marginBottom: '0.6rem', textTransform: 'uppercase' }}>
                                {activeEventData.label} — GUIDELINES
                              </div>
                              {activeEventData.rulesText || 'Official rules will be briefed by event coordinators at the venue on January 8, 2027.'}
                            </div>
                          ) : (
                            <img
                              src={isViewingRules ? (activeEventData.rulesImage || activeEventData.image) : activeEventData.image}
                              alt={`${activeEventData.label} ${isViewingRules ? 'Rules' : 'Poster'}`}
                              style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                            />
                          )}
                        </div>
                      </div>
                    ) : (
                      <div style={{ width: '100%', maxWidth: '750px', height: '82vh', maxHeight: '850px', position: 'relative' }}>
                        <SafeVisual>
                          <Suspense fallback={null}>
                            <MorphSlider
                              key={`${activeEventData.id}-${isViewingRules ? 'rules' : 'poster'}`}
                              items={sliderItems}
                              startIndex={isViewingRules ? 1 : 0}
                              transition="melt"
                              intensity={0.55}
                              aberration={0.35}
                              drift={0}
                              autoplay={false}
                            />
                          </Suspense>
                        </SafeVisual>
                      </div>
                    )}
                  </div>
                </div>
              );

              return (
                <div style={{ position: 'fixed', inset: 0, zIndex: 100000, background: '#0a0a0a', overflowY: isMobile ? 'auto' : 'hidden' }}>
                  <div style={{ position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none' }}>
                    <SafeVisual>
                      <Suspense fallback={null}>
                        <Silk
                          dpr={isMobile ? [1, 1] : [1, 2]}
                          speed={isMobile ? 3 : 5}
                          scale={1.2}
                          noiseIntensity={1.0}
                          color="#0a192f"
                        />
                      </Suspense>
                    </SafeVisual>
                  </div>
                  <button
                    onClick={() => navigate('/register')}
                    style={{ position: 'fixed', top: '1.25rem', right: '1.25rem', background: 'rgba(255,255,255,0.1)', color: '#fff', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '50%', width: '44px', height: '44px', fontSize: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200000, cursor: 'pointer', backdropFilter: 'blur(8px)' }}>
                    ✕
                  </button>
                  {eventContent}
                </div>
              );
            })() : (
              <div style={{
                position: 'fixed',
                inset: 0,
                zIndex: 100000,
                background: '#0a0a0a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1.5rem',
                textAlign: 'center'
              }}>
                <div style={{
                  maxWidth: '460px',
                  width: '100%',
                  background: 'rgba(15, 23, 42, 0.75)',
                  backdropFilter: 'blur(20px)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '24px',
                  padding: '2.5rem 1.75rem',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '1rem',
                  boxShadow: '0 20px 50px rgba(0,0,0,0.6)'
                }}>
                  <div style={{
                    width: '60px',
                    height: '60px',
                    borderRadius: '50%',
                    background: 'rgba(239, 68, 68, 0.15)',
                    border: '1px solid rgba(239, 68, 68, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#f87171'
                  }}>
                    <FiAlertCircle size={28} />
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.15em', color: '#f87171', textTransform: 'uppercase' }}>
                    404 // EVENT NOT FOUND
                  </div>
                  <h3 style={{ fontFamily: 'var(--font-akira)', fontSize: '1.2rem', color: '#ffffff', margin: 0, lineHeight: 1.25 }}>
                    EVENT NOT FOUND
                  </h3>
                  <p style={{ color: '#94a3b8', fontSize: '0.88rem', margin: 0, lineHeight: 1.5 }}>
                    The event you are looking for does not exist or may have been updated.
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%', marginTop: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={() => navigate('/register')}
                      style={{
                        padding: '0.85rem 1.5rem',
                        background: '#38bdf8',
                        color: '#000000',
                        fontWeight: '700',
                        fontSize: '0.88rem',
                        borderRadius: '12px',
                        border: 'none',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.5rem'
                      }}
                    >
                      ← Browse All Events
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/')}
                      style={{
                        padding: '0.85rem 1.5rem',
                        background: 'rgba(255, 255, 255, 0.06)',
                        color: '#e4e4e7',
                        fontWeight: '600',
                        fontSize: '0.88rem',
                        borderRadius: '12px',
                        border: '1px solid rgba(255, 255, 255, 0.15)',
                        cursor: 'pointer'
                      }}
                    >
                      Return to Homepage
                    </button>
                  </div>
                </div>
              </div>
            )
          } />
          <Route path="/rulebook/tracebot" element={
            <Suspense fallback={routeFallback}>
              <TraceBotRulebook
                isStandalone
                onRegister={() => navigate('/register/SRI17-TRACE')}
              />
            </Suspense>
          } />
          <Route path="/about" element={<Suspense fallback={routeFallback}><InfoPages page="about" events={liveEvents} /></Suspense>} />
          <Route path="/contact" element={<Suspense fallback={routeFallback}><InfoPages page="contact" events={liveEvents} /></Suspense>} />
          <Route path="/refund-policy" element={<Suspense fallback={routeFallback}><InfoPages page="refund" events={liveEvents} /></Suspense>} />
          <Route path="/cancellation-policy" element={<Suspense fallback={routeFallback}><InfoPages page="refund" events={liveEvents} /></Suspense>} />
          <Route path="/terms" element={<Suspense fallback={routeFallback}><InfoPages page="terms" events={liveEvents} /></Suspense>} />
          <Route path="/privacy-policy" element={<Suspense fallback={routeFallback}><InfoPages page="privacy" events={liveEvents} /></Suspense>} />
          <Route path="/copper" element={<Suspense fallback={routeFallback}><CopperDashboard /></Suspense>} />
          <Route path="/events" element={<Navigate to="/register" replace />} />
          <Route path="*" element={<Navigate to={IS_REGISTER_HOST_ONLY ? '/register' : '/'} replace />} />
        </Routes>
      </div>

      {/* Selected Event Details Modal - StaggeredMenu Side Panel */}
      <Suspense fallback={null}>
        <StaggeredMenu
          position="right"
          hideToggleButton={true}
          displayItemNumbering={false}
          isOpen={!!selectedEventDetails}
          onClose={() => setSelectedEventDetails(null)}
          refreshTrigger={selectedEventDetails?.id}
          items={selectedEventDetails ? [
            {
              isNonInteractive: true,
              label: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem', width: 'clamp(220px, 100%, 360px)' }}>
                  <img
                    src={selectedEventDetails.image}
                    alt={selectedEventDetails.label}
                    style={{ width: '100%', aspectRatio: '16/9', objectFit: 'cover', borderRadius: '10px', pointerEvents: 'none', border: '1px solid rgba(9, 9, 11, 0.1)' }}
                  />

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', textAlign: 'left' }}>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.35rem',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.64rem',
                      letterSpacing: '0.12em',
                      color: '#71717a',
                      textTransform: 'uppercase',
                      lineHeight: 1.3
                    }}>
                      <span>{selectedEventDetails.category || 'EVENT'}</span>
                      <span style={{ opacity: 0.45 }}>/</span>
                      <span style={{ whiteSpace: 'nowrap' }}>
                        {selectedEventDetails.type === 'both'
                          ? 'SOLO OR TEAM'
                          : selectedEventDetails.type === 'team'
                            ? (selectedEventDetails.minTeamSize && selectedEventDetails.minTeamSize === selectedEventDetails.maxTeamSize
                              ? `TEAM OF ${selectedEventDetails.maxTeamSize}`
                              : `TEAM UP TO ${selectedEventDetails.maxTeamSize || 4}`)
                            : 'SOLO ENTRY'}
                      </span>
                    </div>
                    <span style={{
                      fontSize: 'clamp(1.45rem, 3.6vw, 2rem)',
                      lineHeight: '1.08',
                      textTransform: 'uppercase',
                      display: 'block',
                      textAlign: 'left',
                      fontWeight: '900',
                      fontFamily: 'var(--font-akira), var(--font-display), sans-serif',
                      letterSpacing: '0.02em',
                      color: '#09090b'
                    }}>
                      {selectedEventDetails.label}
                    </span>
                  </div>

                  {/* Clean architectural metadata ledger (no pastel pills) */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 0.92fr) minmax(0, 1.36fr) minmax(0, 0.72fr)',
                    borderTop: '1px solid rgba(9, 9, 11, 0.14)',
                    borderBottom: '1px solid rgba(9, 9, 11, 0.14)',
                    marginTop: '0.2rem',
                    textAlign: 'left'
                  }}>
                    <div style={{ padding: '0.7rem 0.55rem 0.7rem 0', borderRight: '1px solid rgba(9, 9, 11, 0.1)' }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.58rem', letterSpacing: '0.16em', color: '#71717a', textTransform: 'uppercase', marginBottom: '0.22rem' }}>
                        DATE
                      </div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', fontWeight: 700, color: '#09090b', whiteSpace: 'nowrap' }}>
                        {selectedEventDetails.date || '2027-01-08'}
                      </div>
                    </div>
                    <div style={{ padding: '0.7rem 0.55rem', borderRight: '1px solid rgba(9, 9, 11, 0.1)' }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.58rem', letterSpacing: '0.16em', color: '#71717a', textTransform: 'uppercase', marginBottom: '0.22rem' }}>
                        TIME
                      </div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', fontWeight: 700, color: '#09090b', whiteSpace: 'nowrap' }}>
                        {selectedEventDetails.time || '10:00 AM'}
                      </div>
                    </div>
                    <div style={{ padding: '0.7rem 0 0.7rem 0.55rem' }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.58rem', letterSpacing: '0.16em', color: '#71717a', textTransform: 'uppercase', marginBottom: '0.22rem' }}>
                        PRIZE POOL
                      </div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', fontWeight: 700, color: '#09090b', whiteSpace: 'nowrap' }}>
                        {formatPrizeLabel(selectedEventDetails.prizePool).replace(/^prize\s*pool\s*[:\-–—/]?\s*/i, '') || 'Updating'}
                      </div>
                    </div>
                  </div>
                </div>
              )
            },
            {
              isButton: true,
              label: (
                <span style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  maxWidth: '360px',
                  padding: '0.98rem 1.25rem',
                  borderRadius: '10px',
                  background: isPortalClosed ? '#e4e4e7' : '#09090b',
                  color: isPortalClosed ? '#52525b' : '#ffffff',
                  fontFamily: 'var(--font-akira), var(--font-display), sans-serif',
                  fontSize: '0.82rem',
                  fontWeight: 800,
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                  boxShadow: isPortalClosed ? 'none' : '0 8px 20px rgba(9, 9, 11, 0.16)'
                }}>
                  <span>
                    {isEventAlreadyRegistered(selectedEventDetails)
                      ? 'View Pass in Profile'
                      : isPortalClosed
                        ? 'Registrations Closed'
                        : 'Register Now'}
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '1rem', lineHeight: 1 }}>→</span>
                </span>
              ),
              ariaLabel: isEventAlreadyRegistered(selectedEventDetails)
                ? 'View in Profile'
                : isPortalClosed
                  ? 'Registrations Closed'
                  : 'Register Now',
              onClick: (e) => {
                e.preventDefault();
                if (!currentUserSession || !hasParticipantProfile) {
                  const eventId = selectedEventDetails.id;
                  setSelectedEventDetails(null);
                  navigate(`/profile?redirect=/register/${eventId}`);
                  return;
                }
                if (isEventAlreadyRegistered(selectedEventDetails)) {
                  showNotice({
                    title: 'Already Registered',
                    message: `You are already registered for ${selectedEventDetails.label}! Check your Delegate Pass in your Profile.`,
                    type: 'info',
                    actionText: 'View My Pass',
                    onAction: () => {
                      setSelectedEventDetails(null);
                      navigate('/profile');
                    },
                    dismissText: 'Close'
                  });
                  return;
                }
                if (isPortalClosed) {
                  showNotice({
                    title: 'Registrations Closed',
                    message: `Registrations for ${selectedEventDetails.label} are officially closed.`,
                    type: 'warning'
                  });
                  return;
                }
                const eventId = selectedEventDetails.id;
                setSelectedEventTrack(selectedEventDetails.label);
                setSelectedEventDetails(null);
                navigate(`/register/${eventId}`);
              }
            },
            {
              isButton: true,
              label: (
                <span style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  maxWidth: '360px',
                  padding: '0.88rem 1.25rem',
                  borderRadius: '10px',
                  background: '#ffffff',
                  color: '#09090b',
                  border: '1px solid rgba(9, 9, 11, 0.24)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase'
                }}>
                  <span>View Poster &amp; Rules</span>
                  <span style={{ fontSize: '0.95rem', lineHeight: 1 }}>↗</span>
                </span>
              ),
              ariaLabel: 'View Poster and Rules',
              onClick: (e) => {
                e.preventDefault();
                const eventId = selectedEventDetails.id;
                setSelectedEventTrack(selectedEventDetails.label);
                setSelectedEventDetails(null);
                navigate(`/register/${eventId}?view=rules`);
              }
            },
            ...(String(selectedEventDetails.label || selectedEventDetails.event_code || selectedEventDetails.id || '').toUpperCase().includes('TRACE') ? [{
              label: (
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.58rem 1.05rem',
                  borderRadius: '999px',
                  background: '#0ea5e9',
                  color: '#ffffff',
                  border: '1px solid rgba(14, 165, 233, 0.45)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase'
                }}>
                  <span>Read Full Rulebook</span>
                  <span style={{ fontSize: '0.95rem', lineHeight: 1 }}>↗</span>
                </span>
              ),
              ariaLabel: 'Read Full TraceBot Rulebook',
              onClick: (e) => {
                e.preventDefault();
                setSelectedEventDetails(null);
                setShowTraceBotRulebook(true);
              }
            }] : [])
          ] : []}
          socialItems={selectedEventDetails ? (() => {
            void coordinatorsRev;
            return [
              {
                label: (
                  <span style={{
                    display: 'block',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.68rem',
                    letterSpacing: '0.18em',
                    color: '#71717a',
                    textTransform: 'uppercase',
                    marginBottom: '0.25rem'
                  }}>
                    EVENT COORDINATORS
                  </span>
                ),
                link: '#'
              },
              ...(getEventCoordinators(selectedEventDetails) || []).map(c => ({
                label: (
                  <span style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.86rem',
                    color: '#18181b',
                    letterSpacing: '0.03em'
                  }}>
                    <span style={{ fontWeight: 600 }}>{c.name}</span>
                    {c.phone && <span style={{ color: '#52525b' }}>{c.phone}</span>}
                  </span>
                ),
                link: c.phone ? `tel:${String(c.phone).replace(/[^0-9+]/g, '')}` : '#'
              }))
            ];
          })() : []}
          colors={['#18181b', '#27272a']}
          menuButtonColor="#fff"
          openMenuButtonColor="#000"
          accentColor="#09090b"
          logoUrl="/assets/logo.png"
          isFixed={true}
        />
      </Suspense>

      {/* Supreme Global Floating Nav (Dock) */}
      <div
        className={`dock-wrapper-fixed ${activeTourStep !== null && activeTourStep > 0 ? 'tour-dock-elevated' : ''}`}
        data-tour-step={activeTourStep}
        style={{
          position: 'fixed',
          bottom: '1rem',
          left: '0',
          right: '0',
          zIndex: activeTourStep !== null && activeTourStep > 0 ? 10000015 : 999999,
          pointerEvents: 'none',
          opacity: isAppLoading ? 0 : 1,
          transition: 'opacity 0.8s ease-in-out',
        }}
      >
        <div style={{ pointerEvents: 'auto', display: 'flex', justifyContent: 'center', width: '100%' }}>
          <Dock
            items={[
              { icon: <FiHome size={20} />, label: 'Home', onClick: () => { setActiveTourStep(null); navigateTo('main', 'home'); } },
              { icon: <FiImage size={20} />, label: 'Gallery', onClick: () => { setActiveTourStep(null); navigateTo('main', 'gallery'); } },
              { icon: <FiCalendar size={20} />, label: 'Register', onClick: () => { setActiveTourStep(null); navigate('/register'); } },
              { icon: <FiUserPlus size={20} />, label: 'Profile', onClick: () => { setActiveTourStep(null); navigate('/profile'); } },
            ]}
            panelHeight={68}
            baseItemSize={50}
            magnification={95}
          />
        </div>
      </div>

      {/* Guided First-Time User Spotlight Tour (Main showcase only) */}
      {!IS_REGISTER_HOST_ONLY && (
        <Suspense fallback={null}>
          <SpotlightTour
            onStepChange={setActiveTourStep}
            onNavigateToHome={() => { setActiveTourStep(null); navigateTo('main', 'home'); }}
            onNavigateToExperience={() => { setActiveTourStep(null); navigateTo('main', 'gallery'); }}
            onNavigateToEvents={() => { setActiveTourStep(null); navigate('/register'); }}
            onNavigateToProfile={() => { setActiveTourStep(null); navigate('/profile'); }}
          />
        </Suspense>
      )}

      {/* Legal & Policy Modal */}
      <Suspense fallback={null}>
        <LegalModal
          isOpen={legalModalOpen}
          onClose={() => setLegalModalOpen(false)}
          type={legalModalType}
        />
      </Suspense>

      {/* Collectible Sticker Spin Modal (triggered by Catch Challenge) */}
      <StickerSpinModal
        isOpen={catchSpinModalOpen}
        onClose={() => setCatchSpinModalOpen(false)}
        onOpenProfile={() => navigate('/profile')}
        participantCode={participantCode}
        email={currentUserSession || formEmail || ''}
      />

      {/* TraceBot Full Official Rulebook Modal */}
      {showTraceBotRulebook && (
        <Suspense fallback={null}>
          <TraceBotRulebook
            onClose={() => setShowTraceBotRulebook(false)}
            onRegister={() => {
              setShowTraceBotRulebook(false);
              navigate('/register/SRI17-TRACE');
            }}
          />
        </Suspense>
      )}

      {/* Modern In-App Srishti Notice & Alert Dialog */}
      <SrishtiNoticeModal
        isOpen={Boolean(appNotice)}
        onClose={closeNotice}
        title={appNotice?.title}
        message={appNotice?.message}
        type={appNotice?.type}
        actionText={appNotice?.actionText}
        onAction={appNotice?.onAction}
        dismissText={appNotice?.dismissText}
      />

    </>
  );
}
