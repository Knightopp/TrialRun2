import React, { useEffect, useMemo, useState } from 'react';
import { FiLock, FiCheck, FiCopy, FiArrowUpRight, FiUsers, FiCrosshair, FiAward } from 'react-icons/fi';
import {
  EVENT_STICKERS,
  BONUS_STICKERS,
  SPIN_STICKERS,
  MILESTONE_REFER_STICKER,
  STICKER_UPDATE_EVENT,
  getUnlockedEventStickerIds,
  getBonusStickerState,
  consumeClaimStickersFromUrl,
  syncStickerStateFromCloud
} from '../utils/stickerStore';
import { MAIN_BASE_URL } from '../utils/appHosts';

export default function StickerVaultPanel({
  registrations = [],
  participantData = null,
  session = null,
  onGoCatchChallenge,
  onGoRegisterEvent
}) {
  const participantCode = participantData?.participant_code || registrations[0]?.participant_code || '';
  const email = participantData?.email || session?.user?.email || '';

  const [bonusState, setBonusState] = useState(() => getBonusStickerState(participantCode, email));
  const [copiedRef, setCopiedRef] = useState(false);
  const [hoveredId, setHoveredId] = useState(null);

  useEffect(() => {
    consumeClaimStickersFromUrl(participantCode, email);
    setBonusState(getBonusStickerState(participantCode, email));
    if (participantCode || email) {
      syncStickerStateFromCloud(participantCode, email).then(() => {
        setBonusState(getBonusStickerState(participantCode, email));
      });
    }
    const handleUpdate = () => {
      setBonusState(getBonusStickerState(participantCode, email));
    };
    window.addEventListener(STICKER_UPDATE_EVENT, handleUpdate);
    return () => window.removeEventListener(STICKER_UPDATE_EVENT, handleUpdate);
  }, [participantCode, email]);

  const unlockedEventIds = useMemo(
    () => getUnlockedEventStickerIds(registrations),
    [registrations]
  );

  const unlockedBonusSet = useMemo(
    () => new Set(bonusState.unlockedIds || []),
    [bonusState]
  );

  const unlockedEventCount = unlockedEventIds.length;
  const unlockedBonusCount = BONUS_STICKERS.filter((s) => unlockedBonusSet.has(s.id)).length;
  const totalCount = EVENT_STICKERS.length + BONUS_STICKERS.length;
  const totalUnlocked = unlockedEventCount + unlockedBonusCount;
  const progressPct = Math.round((totalUnlocked / totalCount) * 100);

  const referralUrl = useMemo(() => {
    const base = MAIN_BASE_URL || window.location.origin;
    if (!participantCode) return base;
    return `${base.replace(/\/$/, '')}/?ref=${encodeURIComponent(participantCode)}`;
  }, [participantCode]);

  const handleCopyReferral = () => {
    if (!participantCode) return;
    navigator.clipboard?.writeText(referralUrl).catch(() => {});
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  const renderStickerPedestal = (sticker, isUnlocked, lockedCue, onLockedClick, index) => {
    const isHovered = hoveredId === sticker.id;
    const tiltDeg = index % 2 === 0 ? -2.5 : 2.5;

    return (
      <div
        key={sticker.id}
        onMouseEnter={() => setHoveredId(sticker.id)}
        onMouseLeave={() => setHoveredId(null)}
        onClick={!isUnlocked && onLockedClick ? onLockedClick : undefined}
        role={!isUnlocked && onLockedClick ? 'button' : undefined}
        tabIndex={!isUnlocked && onLockedClick ? 0 : undefined}
        onKeyDown={!isUnlocked && onLockedClick ? (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onLockedClick();
          }
        } : undefined}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          padding: '0.65rem 0.4rem',
          cursor: !isUnlocked && onLockedClick ? 'pointer' : 'default',
          position: 'relative',
          userSelect: 'none'
        }}
      >
        {/* Open Circular Spotlight Halo — zero rectangular card borders */}
        <div
          style={{
            width: '108px',
            height: '108px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
            background: isUnlocked
              ? 'radial-gradient(circle, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.03) 56%, transparent 72%)'
              : isHovered
                ? 'radial-gradient(circle, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.02) 56%, transparent 72%)'
                : 'radial-gradient(circle, rgba(255,255,255,0.035) 0%, transparent 70%)',
            border: isUnlocked
              ? '1px solid rgba(255,255,255,0.16)'
              : `1px dashed ${isHovered ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.1)'}`,
            transition: 'border-color 0.25s ease, background 0.25s ease, transform 0.25s ease',
            transform: isHovered ? 'translateY(-4px)' : 'translateY(0)'
          }}
        >
          <img
            src={sticker.image}
            alt={isUnlocked ? sticker.title : `${sticker.title} (Locked)`}
            loading="lazy"
            style={{
              width: '82px',
              height: '82px',
              objectFit: 'contain',
              pointerEvents: 'none',
              transform: isUnlocked
                ? `rotate(${isHovered ? 0 : tiltDeg}deg) scale(${isHovered ? 1.09 : 1})`
                : `scale(${isHovered ? 1.04 : 0.96})`,
              // Charcoal-zinc silhouette on dark bg so locked sticker shape reads clearly
              filter: isUnlocked
                ? 'drop-shadow(0 12px 20px rgba(0,0,0,0.75))'
                : 'brightness(0) invert(1) opacity(0.16) drop-shadow(0 0 1px rgba(255,255,255,0.28))',
              transition: 'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), filter 0.25s ease'
            }}
          />

          {!isUnlocked && (
            <span
              style={{
                position: 'absolute',
                bottom: '2px',
                right: '4px',
                width: '20px',
                height: '20px',
                borderRadius: '50%',
                background: '#09090b',
                border: '1px solid rgba(255,255,255,0.18)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: isHovered ? '#ffffff' : '#71717a',
                transition: 'color 0.2s ease'
              }}
            >
              <FiLock size={9} />
            </span>
          )}
        </div>

        {/* Clean Minimal Caption */}
        <div
          style={{
            marginTop: '0.6rem',
            fontSize: '0.78rem',
            fontWeight: 700,
            letterSpacing: '0.02em',
            color: isUnlocked ? '#ffffff' : isHovered ? '#e4e4e7' : '#a1a1aa',
            transition: 'color 0.2s ease'
          }}
        >
          {sticker.title}
        </div>
        <div
          style={{
            marginTop: '2px',
            fontSize: '0.64rem',
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: isUnlocked ? '#d4d4d8' : '#52525b',
            fontFamily: '"JetBrains Mono", ui-monospace, monospace'
          }}
        >
          {isUnlocked ? 'Collected' : lockedCue}
        </div>
      </div>
    );
  };

  const missingSpinCount = SPIN_STICKERS.filter((s) => !unlockedBonusSet.has(s.id)).length;

  return (
    <section
      style={{
        marginTop: '2.75rem',
        paddingTop: '2rem',
        borderTop: '1px solid rgba(255, 255, 255, 0.1)'
      }}
    >
      {/* Editorial Header & Progress Bar — no outer card box */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '1rem',
          marginBottom: '1rem'
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.68rem',
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: '#71717a',
              fontFamily: '"JetBrains Mono", ui-monospace, monospace',
              fontWeight: 600
            }}
          >
            STICKER VAULT // COLLECTIBLES
          </div>
          <h3
            style={{
              margin: '0.35rem 0 0',
              fontSize: '1.35rem',
              fontWeight: 700,
              color: '#ffffff',
              letterSpacing: '-0.02em',
              fontFamily: '"Space Grotesk", "Inter", sans-serif'
            }}
          >
            Die-Cut Collection
          </h3>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span
            style={{
              fontSize: '0.74rem',
              fontFamily: '"JetBrains Mono", ui-monospace, monospace',
              letterSpacing: '0.08em',
              color: '#d4d4d8',
              fontWeight: 600
            }}
          >
            {totalUnlocked} / {totalCount} UNLOCKED
          </span>
        </div>
      </div>

      {/* Slim Monochrome Completion Hairline */}
      <div
        style={{
          width: '100%',
          height: '2px',
          background: 'rgba(255,255,255,0.08)',
          borderRadius: '2px',
          overflow: 'hidden',
          marginBottom: '2rem'
        }}
      >
        <div
          style={{
            width: `${progressPct}%`,
            height: '100%',
            background: '#ffffff',
            transition: 'width 0.45s cubic-bezier(0.22, 1, 0.36, 1)'
          }}
        />
      </div>

      {/* SECTION 1: EVENT STICKERS (Only via Event Registrations) */}
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            marginBottom: '1rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FiAward size={14} color="#ffffff" />
            <span
              style={{
                fontSize: '0.76rem',
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: '#ffffff',
                fontFamily: '"JetBrains Mono", ui-monospace, monospace'
              }}
            >
              Event Stickers
            </span>
          </div>
          <span style={{ fontSize: '0.72rem', color: '#71717a' }}>
            Unlocked exclusively via event registration · {unlockedEventCount}/{EVENT_STICKERS.length}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(126px, 1fr))',
            gap: '0.9rem 0.5rem'
          }}
        >
          {EVENT_STICKERS.map((sticker, idx) => {
            const unlocked = unlockedEventIds.includes(sticker.id);
            return renderStickerPedestal(
              sticker,
              unlocked,
              'Register →',
              () => onGoRegisterEvent?.(sticker.eventSlug),
              idx
            );
          })}
        </div>
      </div>

      {/* SECTION 2: SPIN & MILESTONE STICKERS */}
      <div
        style={{
          marginTop: '2.25rem',
          paddingTop: '1.75rem',
          borderTop: '1px solid rgba(255,255,255,0.07)'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            marginBottom: '1rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FiCrosshair size={14} color="#ffffff" />
            <span
              style={{
                fontSize: '0.76rem',
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: '#ffffff',
                fontFamily: '"JetBrains Mono", ui-monospace, monospace'
              }}
            >
              Catch Spin &amp; Milestone
            </span>
          </div>
          <span style={{ fontSize: '0.72rem', color: '#71717a' }}>
            Catch button spin drops &amp; refer a friend · {unlockedBonusCount}/{BONUS_STICKERS.length}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(126px, 1fr))',
            gap: '0.9rem 0.5rem'
          }}
        >
          {BONUS_STICKERS.map((sticker, idx) => {
            const unlocked = unlockedBonusSet.has(sticker.id);
            const isMilestone = sticker.id === MILESTONE_REFER_STICKER.id;
            return renderStickerPedestal(
              sticker,
              unlocked,
              isMilestone ? 'Refer 1 Friend' : 'Spin Drop →',
              !isMilestone ? onGoCatchChallenge : handleCopyReferral,
              idx
            );
          })}
        </div>

        {/* Minimal Borderless Footer Action Bar (hairline top divider only) */}
        <div
          style={{
            marginTop: '1.75rem',
            paddingTop: '1rem',
            borderTop: '1px dashed rgba(255,255,255,0.1)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.85rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: '210px', flex: '1 1 260px' }}>
            <FiUsers size={15} color="#a1a1aa" />
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#fafafa' }}>
                Refer a Friend to Unlock Ally +1
              </div>
              <div
                style={{
                  fontSize: '0.69rem',
                  color: '#71717a',
                  fontFamily: '"JetBrains Mono", ui-monospace, monospace',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {participantCode ? referralUrl : 'Complete pass setup to generate invite link'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            {participantCode && (
              <button
                type="button"
                onClick={handleCopyReferral}
                style={{
                  padding: '0.52rem 0.95rem',
                  borderRadius: '999px',
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: copiedRef ? '#ffffff' : 'transparent',
                  color: copiedRef ? '#09090b' : '#fafafa',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  transition: 'all 0.2s ease'
                }}
              >
                {copiedRef ? <FiCheck size={13} /> : <FiCopy size={13} />}
                <span>{copiedRef ? 'Invite Copied' : 'Copy Invite Link'}</span>
              </button>
            )}

            {missingSpinCount > 0 && onGoCatchChallenge && (
              <button
                type="button"
                onClick={onGoCatchChallenge}
                style={{
                  padding: '0.52rem 1rem',
                  borderRadius: '999px',
                  border: 'none',
                  background: '#ffffff',
                  color: '#09090b',
                  fontSize: '0.73rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem'
                }}
              >
                <span>Catch &amp; Spin</span>
                <FiArrowUpRight size={13} />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
