import React, { useEffect, useRef, useState } from 'react';
import { FiX, FiArrowRight } from 'react-icons/fi';
import {
  SPIN_STICKERS,
  pickSpinRewardSticker,
  recordSpinStickerUnlock,
  getBonusStickerState
} from '../utils/stickerStore';

export default function StickerSpinModal({
  isOpen,
  onClose,
  onOpenProfile,
  participantCode = '',
  email = ''
}) {
  const [phase, setPhase] = useState('ready'); // ready | spinning | revealed
  const [wheelDeg, setWheelDeg] = useState(0);
  const [result, setResult] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      if (timerRef.current) clearTimeout(timerRef.current);
      setPhase('ready');
      setResult(null);
      setWheelDeg(0);
      setActiveIndex(0);
      return;
    }
    setPhase('ready');
    setResult(null);
    setWheelDeg(0);
    setActiveIndex(0);
    // Prime local read on open
    getBonusStickerState(participantCode, email);
  }, [isOpen, participantCode, email]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const handleSpin = () => {
    if (phase === 'spinning') return;
    setPhase('spinning');
    setResult(null);

    const drop = pickSpinRewardSticker(participantCode, email);
    const targetIdx = Math.max(0, SPIN_STICKERS.findIndex((s) => s.id === drop.sticker.id));
    setActiveIndex(targetIdx);

    // 4 slots arranged at 0, 90, 180, 270 deg; rotate wheel smoothly so targetIdx lands at top (0 deg)
    const spins = 5 * 360;
    const currentMod = ((wheelDeg % 360) + 360) % 360;
    const targetAngle = (360 - targetIdx * 90) % 360;
    const delta = ((targetAngle - currentMod) + 360) % 360;
    const nextDeg = wheelDeg + spins + delta;

    requestAnimationFrame(() => {
      setWheelDeg(nextDeg);
    });

    timerRef.current = setTimeout(() => {
      recordSpinStickerUnlock(drop.sticker.id, { participantCode, email });
      setResult(drop);
      setPhase('revealed');
    }, 2650);
  };

  const wonSticker = result?.sticker || SPIN_STICKERS[activeIndex];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
        background: 'rgba(4, 4, 6, 0.86)',
        backdropFilter: 'blur(16px)'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && phase !== 'spinning') onClose?.();
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '360px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          position: 'relative',
          padding: '1.5rem 1rem'
        }}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={phase === 'spinning'}
          aria-label="Close"
          style={{
            position: 'absolute',
            top: '0.25rem',
            right: '0.25rem',
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            border: '1px solid rgba(255,255,255,0.16)',
            background: 'rgba(9,9,11,0.8)',
            color: '#a1a1aa',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: phase === 'spinning' ? 'not-allowed' : 'pointer'
          }}
        >
          <FiX size={16} />
        </button>

        {/* Orbital Turntable Dial */}
        <div
          style={{
            width: '280px',
            height: '280px',
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '1.5rem'
          }}
        >
          {/* Top Lock Reticle */}
          <div
            style={{
              position: 'absolute',
              top: '-6px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              background: '#ffffff',
              boxShadow: '0 0 14px rgba(255,255,255,0.9)',
              zIndex: 5
            }}
          />

          {/* Ambient Disc Glow */}
          <div
            style={{
              position: 'absolute',
              inset: '12px',
              borderRadius: '50%',
              background: phase === 'revealed'
                ? 'radial-gradient(circle, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.03) 58%, transparent 74%)'
                : 'radial-gradient(circle, rgba(255,255,255,0.07) 0%, transparent 70%)',
              border: phase === 'revealed'
                ? '1px solid rgba(255,255,255,0.34)'
                : '1px solid rgba(255,255,255,0.12)',
              transition: 'all 0.4s ease'
            }}
          />

          {/* Rotating 4-Slot Orbital Ring */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: '50%',
              border: '1px dashed rgba(255,255,255,0.14)',
              transform: `rotate(${wheelDeg}deg)`,
              transition: phase === 'spinning'
                ? 'transform 2.6s cubic-bezier(0.12, 0.9, 0.2, 1)'
                : 'none',
              opacity: phase === 'revealed' ? 0.22 : 1
            }}
          >
            {SPIN_STICKERS.map((st, idx) => {
              const angleRad = ((idx * 90 - 90) * Math.PI) / 180;
              const radiusPx = 104;
              const cx = 140 + radiusPx * Math.cos(angleRad);
              const cy = 140 + radiusPx * Math.sin(angleRad);

              return (
                <div
                  key={st.id}
                  style={{
                    position: 'absolute',
                    left: `${cx}px`,
                    top: `${cy}px`,
                    width: '62px',
                    height: '62px',
                    marginLeft: '-31px',
                    marginTop: '-31px',
                    borderRadius: '50%',
                    background: '#09090b',
                    border: '1px solid rgba(255,255,255,0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transform: `rotate(${-wheelDeg}deg)`,
                    transition: phase === 'spinning'
                      ? 'transform 2.6s cubic-bezier(0.12, 0.9, 0.2, 1)'
                      : 'none',
                    boxShadow: '0 8px 20px rgba(0,0,0,0.65)'
                  }}
                >
                  <img
                    src={st.image}
                    alt={st.title}
                    style={{ width: '44px', height: '44px', objectFit: 'contain' }}
                  />
                </div>
              );
            })}
          </div>

          {/* Center Core: Reveals Won Sticker cleanly inside the Dial */}
          <div
            style={{
              width: phase === 'revealed' ? '152px' : '92px',
              height: phase === 'revealed' ? '152px' : '92px',
              borderRadius: '50%',
              background: '#09090b',
              border: phase === 'revealed'
                ? '1px solid rgba(255,255,255,0.42)'
                : '1px solid rgba(255,255,255,0.16)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 4,
              transition: 'all 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
              boxShadow: phase === 'revealed'
                ? '0 0 42px rgba(255,255,255,0.18)'
                : '0 10px 28px rgba(0,0,0,0.75)'
            }}
          >
            {phase === 'revealed' ? (
              <img
                src={wonSticker.image}
                alt={wonSticker.title}
                style={{
                  width: '108px',
                  height: '108px',
                  objectFit: 'contain',
                  transform: 'rotate(-4deg)',
                  filter: 'drop-shadow(0 12px 24px rgba(255,255,255,0.18))'
                }}
              />
            ) : (
              <div
                style={{
                  width: '16px',
                  height: '16px',
                  borderRadius: '50%',
                  background: phase === 'spinning' ? '#ffffff' : 'rgba(255,255,255,0.3)',
                  boxShadow: phase === 'spinning' ? '0 0 18px #ffffff' : 'none',
                  transition: 'all 0.2s ease'
                }}
              />
            )}
          </div>
        </div>

        {/* Single Minimal Sticker Label on Reveal */}
        {phase === 'revealed' && (
          <div
            style={{
              marginBottom: '1rem',
              fontFamily: 'var(--font-mono, monospace)',
              fontSize: '0.82rem',
              fontWeight: 700,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: '#ffffff'
            }}
          >
            {wonSticker.title}
          </div>
        )}

        {/* Single Simple Spin / Vault Button */}
        {phase !== 'revealed' ? (
          <button
            type="button"
            onClick={handleSpin}
            disabled={phase === 'spinning'}
            style={{
              minWidth: '170px',
              padding: '0.85rem 2rem',
              borderRadius: '999px',
              border: 'none',
              background: '#ffffff',
              color: '#09090b',
              fontWeight: 800,
              fontSize: '0.88rem',
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              cursor: phase === 'spinning' ? 'wait' : 'pointer',
              opacity: phase === 'spinning' ? 0.7 : 1,
              boxShadow: '0 10px 30px rgba(255,255,255,0.14)',
              transition: 'transform 0.15s ease, opacity 0.2s ease'
            }}
          >
            {phase === 'spinning' ? 'SPINNING' : 'SPIN'}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              onClose?.();
              onOpenProfile?.();
            }}
            style={{
              minWidth: '185px',
              padding: '0.85rem 1.75rem',
              borderRadius: '999px',
              border: 'none',
              background: '#ffffff',
              color: '#09090b',
              fontWeight: 800,
              fontSize: '0.84rem',
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.45rem',
              boxShadow: '0 10px 30px rgba(255,255,255,0.16)'
            }}
          >
            <span>VIEW VAULT</span>
            <FiArrowRight size={15} />
          </button>
        )}
      </div>
    </div>
  );
}
