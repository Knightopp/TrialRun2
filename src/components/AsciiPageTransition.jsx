import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import GradientASCII from './GradientASCII';
import SafeVisual from './SafeVisual';

const TransitionContext = createContext(null);

/**
 * Shared 140vh feathered-top monochrome ASCII curtain stage.
 * Glides smoothly from the bottom quarter (86vh) up to -40vh above underlying content
 * while GradientASCII decodes its glyphs progressively.
 */
export function AsciiCurtainStage({
  asciiMounted = true,
  curtainRising = false,
  opacity = 1,
  asciiOpacity = 0.94,
  durationSec = 1.35,
  zIndex = 99999999,
  onRiseComplete,
  disableOpacityTransition = false
}) {
  return (
    <div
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
        backgroundColor: '#050507',
        backgroundImage: `
          radial-gradient(circle at 12% 35%, rgba(255, 255, 255, 0.045), transparent 46%),
          radial-gradient(rgba(255, 255, 255, 0.065) 1px, transparent 1px)
        `,
        backgroundSize: '100% 100%, 24px 24px',
        WebkitMaskImage:
          'linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.22) 10%, rgba(0, 0, 0, 0.75) 20%, #000000 28.5%, #000000 100%)',
        maskImage:
          'linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.22) 10%, rgba(0, 0, 0, 0.75) 20%, #000000 28.5%, #000000 100%)',
        opacity,
        transform: curtainRising ? 'translate3d(0, -40vh, 0)' : 'translate3d(0, 86vh, 0)',
        transition: disableOpacityTransition
          ? `transform ${durationSec}s cubic-bezier(0.32, 0.08, 0.24, 1)`
          : `transform ${durationSec}s cubic-bezier(0.32, 0.08, 0.24, 1), opacity 0.58s cubic-bezier(0.22, 1, 0.36, 1)`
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
              colors={['#18181b', '#71717a', '#d4d4d8', '#ffffff']}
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
              mouseInteraction={true}
              clickEffect="wave"
            />
          </SafeVisual>
        )}
      </div>
    </div>
  );
}

/**
 * Provides app-wide page transition navigation using the bottom-to-top ASCII curtain.
 */
export function AsciiTransitionProvider({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [phase, setPhase] = useState('idle'); // 'idle' | 'prewarm' | 'rising' | 'revealing'
  const phaseRef = useRef('idle');
  const pendingRef = useRef(null);
  const timersRef = useRef([]);
  const switchedRef = useRef(false);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const completeCoverAndSwitch = useCallback(() => {
    if (switchedRef.current || phaseRef.current !== 'rising') return;
    switchedRef.current = true;
    const req = pendingRef.current;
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
    phaseRef.current = 'revealing';
    setPhase('revealing');
    const doneId = setTimeout(() => {
      phaseRef.current = 'idle';
      pendingRef.current = null;
      switchedRef.current = false;
      setPhase('idle');
    }, 600);
    timersRef.current.push(doneId);
  }, [navigate]);

  const transitionNavigate = useCallback(
    (to, options = {}) => {
      const targetStr = typeof to === 'string' ? to : to?.pathname || '/';
      const targetPath = targetStr.split('?')[0].split('#')[0] || '/';
      const currentPath = location.pathname || '/';

      // Same-route scroll/query change does not need a full-page ASCII curtain wipe
      if (targetPath === currentPath && !options.force) {
        navigate(to, options);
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

      clearTimers();
      switchedRef.current = false;
      pendingRef.current = { to, options };
      phaseRef.current = 'prewarm';
      setPhase('prewarm');

      const riseId = setTimeout(() => {
        phaseRef.current = 'rising';
        setPhase('rising');
        const safetyId = setTimeout(() => {
          completeCoverAndSwitch();
        }, 1600);
        timersRef.current.push(safetyId);
      }, 100);
      timersRef.current.push(riseId);
    },
    [clearTimers, completeCoverAndSwitch, location.pathname, navigate]
  );

  return (
    <TransitionContext.Provider value={{ transitionNavigate, isPageTransitioning: phase !== 'idle' }}>
      {children}
      {phase !== 'idle' && (
        <AsciiCurtainStage
          asciiMounted={true}
          curtainRising={phase === 'rising' || phase === 'revealing'}
          opacity={phase === 'revealing' ? 0 : 1}
          asciiOpacity={0.94}
          durationSec={1.35}
          zIndex={99999999}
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
