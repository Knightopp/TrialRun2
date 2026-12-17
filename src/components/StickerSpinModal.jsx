import React, { useEffect, useState, useRef } from 'react';
import { FiX, FiRotateCw, FiArrowRight, FiCheckCircle } from 'react-icons/fi';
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
  const [reelIndex, setReelIndex] = useState(0);
  const [result, setResult] = useState(null);
  const [unlockedCount, setUnlockedCount] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      if (timerRef.current) clearTimeout(timerRef.current);
      setPhase('ready');
      setResult(null);
      return;
    }
    const { unlockedIds } = getBonusStickerState(participantCode, email);
    setUnlockedCount(SPIN_STICKERS.filter((s) => unlockedIds.includes(s.id)).length);
    setPhase('ready');
    setResult(null);
    setReelIndex(0);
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
    const totalSteps = 18 + targetIdx; // Cycle multiple full passes before landing cleanly
    let step = 0;

    const advance = () => {
      step += 1;
      setReelIndex(step % SPIN_STICKERS.length);

      if (step >= totalSteps) {
        recordSpinStickerUnlock(drop.sticker.id, { participantCode, email }).then(() => {
          const updated = getBonusStickerState(participantCode, email);
          setUnlockedCount(SPIN_STICKERS.filter((s) => updated.unlockedIds.includes(s.id)).length);
        });
        setResult(drop);
        setPhase('revealed');
        return;
      }

      const progress = step / totalSteps;
      const delay = 55 + Math.round(Math.pow(progress, 2.3) * 230);
      timerRef.current = setTimeout(advance, delay);
    };

    timerRef.current = setTimeout(advance, 55);
  };

  const activeSticker = phase === 'revealed' && result?.sticker
    ? result.sticker
    : SPIN_STICKERS[reelIndex];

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
        background: 'rgba(5, 5, 7, 0.82)',
        backdropFilter: 'blur(14px)'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && phase !== 'spinning') onClose?.();
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '420px',
          background: '#09090b',
          border: '1px solid rgba(255,255,255,0.14)',
          borderRadius: '20px',
          padding: '1.5rem',
          color: '#fafafa',
          position: 'relative',
          boxShadow: '0 24px 64px rgba(0,0,0,0.75)'
        }}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={phase === 'spinning'}
          aria-label="Close sticker spin modal"
          style={{
            position: 'absolute',
            top: '1rem',
            right: '1rem',
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            border: '1px solid rgba(255,255,255,0.14)',
            background: 'rgba(255,255,255,0.04)',
            color: '#a1a1aa',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: phase === 'spinning' ? 'not-allowed' : 'pointer'
          }}
        >
          <FiX size={16} />
        </button>

        <div style={{ fontSize: '0.68rem', letterSpacing: '0.16em', textTransform: 'uppercase', color: '#a1a1aa', fontWeight: 700, marginBottom: '0.35rem' }}>
          CATCH REWARD · STICKER DROP
        </div>
        <h3 style={{ margin: '0 0 0.35rem', fontSize: '1.25rem', fontWeight: 700, color: '#ffffff' }}>
          {phase === 'revealed'
            ? result?.isDuplicate
              ? 'Vault Sticker Drawn'
              : 'Sticker Unlocked!'
            : 'Nice Catch! Spin for a Sticker'}
        </h3>
        <p style={{ margin: '0 0 1.25rem', fontSize: '0.82rem', color: '#a1a1aa', lineHeight: 1.5 }}>
          {phase === 'revealed'
            ? `${activeSticker.title} is now in your Profile Sticker Vault (${unlockedCount}/${SPIN_STICKERS.length} spin drops collected).`
            : 'You pinned down the fleeing button. Spin the reel to unlock a monochrome SRISHTI sticker for your profile.'}
        </p>

        {/* Sticker Reel Stage */}
        <div
          style={{
            height: '200px',
            borderRadius: '16px',
            background: 'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.09), rgba(255,255,255,0.02) 65%, transparent 100%)',
            border: phase === 'revealed'
              ? '1px solid rgba(255,255,255,0.35)'
              : '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.75rem',
            marginBottom: '1rem',
            position: 'relative',
            overflow: 'hidden',
            transition: 'border-color 0.25s ease'
          }}
        >
          <img
            src={activeSticker.image}
            alt={activeSticker.title}
            style={{
              width: '124px',
              height: '124px',
              objectFit: 'contain',
              transform: phase === 'spinning'
                ? 'scale(0.92)'
                : phase === 'revealed'
                  ? 'scale(1.06) rotate(-3deg)'
                  : 'scale(0.98)',
              filter: phase === 'ready' ? 'brightness(0.85)' : 'drop-shadow(0 12px 24px rgba(255,255,255,0.12))',
              transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), filter 0.2s ease'
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#fafafa' }}>
            {phase === 'revealed' && <FiCheckCircle size={14} color="#ffffff" />}
            <span>{phase === 'ready' ? 'Tap Spin Below' : activeSticker.title}</span>
          </div>
        </div>

        {/* Mini indicator pills for all 4 spin stickers */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.45rem', marginBottom: '1.25rem' }}>
          {SPIN_STICKERS.map((st, idx) => {
            const isActive = (phase === 'spinning' && reelIndex === idx) || (phase === 'revealed' && activeSticker.id === st.id);
            return (
              <div
                key={st.id}
                style={{
                  padding: '0.4rem',
                  borderRadius: '10px',
                  border: isActive ? '1px solid #ffffff' : '1px solid rgba(255,255,255,0.08)',
                  background: isActive ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.02)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '48px'
                }}
              >
                <img
                  src={st.image}
                  alt={st.title}
                  style={{ width: '32px', height: '32px', objectFit: 'contain', opacity: isActive ? 1 : 0.45 }}
                />
              </div>
            );
          })}
        </div>

        {phase !== 'revealed' ? (
          <button
            type="button"
            onClick={handleSpin}
            disabled={phase === 'spinning'}
            style={{
              width: '100%',
              padding: '0.85rem 1.2rem',
              borderRadius: '999px',
              border: 'none',
              background: '#ffffff',
              color: '#09090b',
              fontWeight: 800,
              fontSize: '0.86rem',
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              cursor: phase === 'spinning' ? 'wait' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem'
            }}
          >
            <FiRotateCw size={15} style={phase === 'spinning' ? { animation: 'spin 0.8s linear infinite' } : undefined} />
            <span>{phase === 'spinning' ? 'Spinning Vault...' : 'Spin Sticker Reel'}</span>
          </button>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '0.8rem 1rem',
                borderRadius: '999px',
                border: '1px solid rgba(255,255,255,0.18)',
                background: 'transparent',
                color: '#e4e4e7',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer'
              }}
            >
              Keep Exploring
            </button>
            <button
              type="button"
              onClick={() => {
                onClose?.();
                onOpenProfile?.();
              }}
              style={{
                padding: '0.8rem 1rem',
                borderRadius: '999px',
                border: 'none',
                background: '#ffffff',
                color: '#09090b',
                fontWeight: 800,
                fontSize: '0.82rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem'
              }}
            >
              <span>View Vault</span>
              <FiArrowRight size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
