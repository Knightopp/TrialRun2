import React, { createContext, memo, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import GradientASCII from './GradientASCII';
import SafeVisual from './SafeVisual';
import { getExternalHostUrl } from '../utils/appHosts';

const TransitionContext = createContext(null);

const CURTAIN_THEMES = {
  mono: {
    bgColor: '#050507',
    glowColor: 'rgba(255, 255, 255, 0.045)',
    dotColor: 'rgba(255, 255, 255, 0.065)',
    asciiColors: ['#18181b', '#71717a', '#d4d4d8', '#ffffff']
  },
  blue: {
    bgColor: '#030712',
    glowColor: 'rgba(56, 189, 248, 0.09)',
    dotColor: 'rgba(165, 216, 255, 0.075)',
    asciiColors: ['#1e3fd8', '#f6f8ff', '#a5d8ff', '#38bdf8']
  }
};

/**
 * Shared 140vh feathered-top ASCII curtain stage.
 * Glides smoothly from the bottom quarter (86vh) up to -40vh above underlying content
 * while GradientASCII decodes its glyphs progressively.
 */
export const AsciiCurtainStage = memo(function AsciiCurtainStage({
  asciiMounted = true,
  curtainRising = false,
  opacity = 1,
  asciiOpacity = 0.94,
  durationSec = 1.35,
  zIndex = 99999999,
  variant = 'mono',
  paused = false,
  onRiseComplete,
  disableOpacityTransition = false
}) {
  const theme = CURTAIN_THEMES[variant] || CURTAIN_THEMES.mono;

  const stageRef = useRef(null);

  return (
    <div
      ref={stageRef}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && e.propertyName === 'transform' && curtainRising) {
          onRiseComplete?.();
        }
      }}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: '140vh',
        pointerEvents: 'none',
        zIndex,
        overflow: 'hidden',
        backgroundColor: theme.bgColor,
        backgroundImage: `
          radial-gradient(circle at 12% 35%, ${theme.glowColor}, transparent 46%),
          radial-gradient(${theme.dotColor} 1px, transparent 1px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
        WebkitMaskImage:
          'linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.22) 10%, rgba(0, 0, 0, 0.75) 20%, #000000 28.5%, #000000 100%)',
        maskImage:
          'linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.22) 10%, rgba(0, 0, 0, 0.75) 20%, #000000 28.5%, #000000 100%)',
        opacity,
        transform: curtainRising ? 'translate3d(0, -40vh, 0)' : 'translate3d(0, 86vh, 0)',
        willChange: 'transform, opacity',
        backfaceVisibility: 'hidden',
        WebkitBackfaceVisibility: 'hidden',
        transition: disableOpacityTransition
          ? `transform ${durationSec}s cubic-bezier(0.32, 0.08, 0.24, 1)`
          : `transform ${durationSec}s cubic-bezier(0.32, 0.08, 0.24, 1), opacity 0.52s cubic-bezier(0.22, 1, 0.36, 1)`
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          opacity: asciiOpacity,
          transition: 'opacity 0.9s cubic-bezier(0.22, 1, 0.36, 1)'
        }}
      >
        {asciiMounted && (
          <SafeVisual>
            <GradientASCII
              colors={theme.asciiColors}
              shape="horizon"
              characters=" =+xX0S8#@"
              cellSize={18}
              density={0.8}
              glyphOpacity={0.88}
              gradientOpacity={0.78}
              glow={0.22}
              grain={0.07}
              intro={true}
              speed={0.8}
              paused={paused}
              mouseInteraction={true}
              clickEffect="wave"
            />
          </SafeVisual>
        )}
      </div>
    </div>
  );
});

/**
 * Provides ASCII curtain transitions ONLY when navigating into Profile (/profile) or Events (/register).
 * Other route switches (Main Page, Admin, event modals) navigate immediately without the curtain.
 */
export function AsciiTransitionProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [phase, setPhase] = useState('idle'); // 'idle' | 'prewarm' | 'rising' | 'holding' | 'revealing'
  const [curtainVariant, setCurtainVariant] = useState('mono');
  const phaseRef = useRef('idle');
  const pendingRef = useRef(null);
  const timersRef = useRef([]);
  const rafsRef = useRef([]);
  const switchedRef = useRef(false);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
    rafsRef.current.forEach((id) => cancelAnimationFrame(id));
    rafsRef.current = [];
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // Reset cleanly if browser back/forward switches route outside transitionNavigate
  useEffect(() => {
    if (phaseRef.current === 'rising' || phaseRef.current === 'prewarm') {
      clearTimers();
      phaseRef.current = 'idle';
      pendingRef.current = null;
      switchedRef.current = false;
      setPhase('idle');
    }
  }, [location.pathname, clearTimers]);

  const scheduleRise = useCallback((completeFn) => {
    const r1 = requestAnimationFrame(() => {
      const r2 = requestAnimationFrame(() => {
        if (phaseRef.current !== 'prewarm') return;
        phaseRef.current = 'rising';
        setPhase('rising');
        const safetyId = setTimeout(() => {
          completeFn();
        }, 1450);
        timersRef.current.push(safetyId);
      });
      rafsRef.current.push(r2);
    });
    rafsRef.current.push(r1);
  }, []);

  const completeCoverAndSwitch = useCallback(() => {
    if (switchedRef.current || phaseRef.current !== 'rising') return;
    switchedRef.current = true;
    const req = pendingRef.current;
    if (req?.externalUrl) {
      phaseRef.current = 'holding';
      setPhase('holding');
      window.location.assign(req.externalUrl);
      return;
    }
    if (req) {
      const { to, options } = req;
      const navOpts = {
        ...options,
        state: { ...(options?.state || {}), fromPageTransition: true }
      };
      delete navOpts.onSwitched;
      delete navOpts.preserveScroll;
      navigate(to, navOpts);
      if (!options?.preserveScroll) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      if (typeof options?.onSwitched === 'function') {
        setTimeout(() => options.onSwitched(), 60);
      }
    }
    // Hold briefly so destination route paints cleanly before curtain fades out
    phaseRef.current = 'holding';
    setPhase('holding');
    const revealId = setTimeout(() => {
      phaseRef.current = 'revealing';
      setPhase('revealing');
      const doneId = setTimeout(() => {
        phaseRef.current = 'idle';
        pendingRef.current = null;
        switchedRef.current = false;
        setPhase('idle');
      }, 540);
      timersRef.current.push(doneId);
    }, 260);
    timersRef.current.push(revealId);
  }, [navigate]);

  const transitionNavigate = useCallback(
    (to, options = {}) => {
      const targetStr =
        typeof to === 'string'
          ? to
          : `${to?.pathname || '/'}${to?.search || ''}${to?.hash || ''}`;
      const targetPath = targetStr.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
      const currentPath = (location.pathname || '/').replace(/\/+$/, '') || '/';
      const isOnRegisterBranch = currentPath === '/register' || currentPath.startsWith('/register/');
      const isProfileTarget = targetPath === '/profile';
      const isEventsRootTarget = targetPath === '/register' || targetPath === '/events';
      const shouldCurtainEvents = isEventsRootTarget && !isOnRegisterBranch;
      const shouldCurtainProfile = isProfileTarget && currentPath !== '/profile';
      const externalUrl = getExternalHostUrl(targetStr);

      if (externalUrl) {
        const reduceMotion =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        if (reduceMotion || (!shouldCurtainProfile && !shouldCurtainEvents)) {
          window.location.assign(externalUrl);
          return;
        }
        if (phaseRef.current !== 'idle') return;
        clearTimers();
        switchedRef.current = false;
        pendingRef.current = { to: targetStr, externalUrl, options };
        setCurtainVariant(shouldCurtainEvents ? 'blue' : 'mono');
        phaseRef.current = 'prewarm';
        setPhase('prewarm');
        scheduleRise(completeCoverAndSwitch);
        return;
      }

      // Only run the ASCII curtain when entering /profile or /register from outside that section
      if (targetPath === currentPath || (!shouldCurtainProfile && !shouldCurtainEvents)) {
        const navOpts = { ...options };
        delete navOpts.onSwitched;
        delete navOpts.preserveScroll;
        navigate(to, navOpts);
        if (!options?.preserveScroll && targetPath !== currentPath) {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
        options.onSwitched?.();
        return;
      }

      const reduceMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      if (reduceMotion) {
        const navOpts = {
          ...options,
          state: { ...(options?.state || {}), fromPageTransition: true }
        };
        delete navOpts.onSwitched;
        delete navOpts.preserveScroll;
        navigate(to, navOpts);
        options.onSwitched?.();
        return;
      }

      if (phaseRef.current !== 'idle') return;

      // Preload lazy destination chunk while curtain rises so it renders immediately
      if (shouldCurtainProfile) {
        import('./ProfilePage').catch(() => {});
      }

      clearTimers();
      switchedRef.current = false;
      pendingRef.current = { to, options };
      setCurtainVariant(shouldCurtainEvents ? 'blue' : 'mono');
      phaseRef.current = 'prewarm';
      setPhase('prewarm');
      scheduleRise(completeCoverAndSwitch);
    },
    [clearTimers, completeCoverAndSwitch, location.pathname, navigate, scheduleRise]
  );

  return (
    <TransitionContext.Provider value={{ transitionNavigate, isPageTransitioning: phase !== 'idle' }}>
      {children}
      {phase !== 'idle' && (
        <AsciiCurtainStage
          asciiMounted={true}
          curtainRising={phase === 'rising' || phase === 'holding' || phase === 'revealing'}
          opacity={phase === 'revealing' ? 0 : 1}
          asciiOpacity={0.94}
          durationSec={1.25}
          zIndex={99999999}
          variant={curtainVariant}
          paused={phase === 'holding' || phase === 'revealing'}
          onRiseComplete={completeCoverAndSwitch}
        />
      )}
    </TransitionContext.Provider>
  );
}

/**
 * Hook returning `transitionNavigate` (falls back to react-router `useNavigate` outside provider).
 */
export function useTransitionNavigate() {
  const ctx = useContext(TransitionContext);
  const rawNavigate = useNavigate();
  if (ctx) return ctx;
  return {
    transitionNavigate: (to, options) => rawNavigate(to, options),
    isPageTransitioning: false
  };
}
