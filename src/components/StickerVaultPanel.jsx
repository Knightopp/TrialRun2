import React, { useEffect, useMemo, useState } from 'react';
import { FiLock, FiCheck, FiCopy, FiArrowUpRight, FiUsers, FiCrosshair, FiAward } from 'react-icons/fi';
import {
  EVENT_STICKERS,
  BONUS_STICKERS,
  SPIN_STICKERS,
  MILESTONE_REFER_STICKER,
  getUnlockedEventStickerIds,
  getBonusStickerState,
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

  useEffect(() => {
    setBonusState(getBonusStickerState(participantCode, email));
    if (participantCode || email) {
      syncStickerStateFromCloud(participantCode, email).then(() => {
        setBonusState(getBonusStickerState(participantCode, email));
      });
    }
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

  const renderStickerCard = (sticker, isUnlocked, lockedHint, onLockedClick) => (
    <div
      key={sticker.id}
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
        background: isUnlocked
          ? 'linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.02) 100%)'
          : '#09090b',
        border: isUnlocked
          ? '1px solid rgba(255,255,255,0.22)'
          : '1px dashed rgba(255,255,255,0.1)',
        borderRadius: '14px',
        padding: '0.9rem 0.75rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.65rem',
        cursor: !isUnlocked && onLockedClick ? 'pointer' : 'default',
        transition: 'border-color 0.2s ease, transform 0.2s ease',
        position: 'relative'
      }}
    >
      <div
        style={{
          width: '100%',
          height: '96px',
          borderRadius: '10px',
          background: isUnlocked
            ? 'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.09), transparent 72%)'
            : 'rgba(255,255,255,0.015)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <img
          src={sticker.image}
          alt={isUnlocked ? sticker.title : `${sticker.title} (Locked)`}
          loading="lazy"
          style={{
            width: '80px',
            height: '80px',
            objectFit: 'contain',
            userSelect: 'none',
            pointerEvents: 'none',
            filter: isUnlocked
              ? 'drop-shadow(0 8px 16px rgba(0,0,0,0.65))'
              : 'brightness(0) contrast(1.6) opacity(0.24)',
            transition: 'filter 0.25s ease, transform 0.25s ease'
          }}
        />

        {!isUnlocked && (
          <div
            style={{
              position: 'absolute',
              top: '6px',
              right: '6px',
              width: '20px',
              height: '20px',
              borderRadius: '50%',
              background: '#09090b',
              border: '1px solid rgba(255,255,255,0.16)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#71717a'
            }}
          >
            <FiLock size={10} />
          </div>
        )}
      </div>

      <div style={{ width: '100%', textAlign: 'center' }}>
        <div
          style={{
            fontSize: '0.78rem',
            fontWeight: 700,
            color: isUnlocked ? '#ffffff' : '#71717a',
            letterSpacing: '0.02em',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}
        >
          {isUnlocked ? sticker.title : 'Locked Silhouette'}
        </div>
        <div
          style={{
            fontSize: '0.66rem',
            color: isUnlocked ? '#a1a1aa' : '#52525b',
            marginTop: '2px',
            letterSpacing: '0.04em',
            textTransform: 'uppercase'
          }}
        >
          {isUnlocked ? sticker.subtitle : lockedHint}
        </div>
      </div>
    </div>
  );

  const missingSpinCount = SPIN_STICKERS.filter((s) => !unlockedBonusSet.has(s.id)).length;

  return (
    <div
      style={{
        marginTop: '1.5rem',
        background: 'rgba(12, 12, 14, 0.88)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        borderRadius: '18px',
        padding: '1.35rem',
        backdropFilter: 'blur(12px)'
      }}
    >
      {/* Top Vault Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          paddingBottom: '1rem',
          borderBottom: '1px solid rgba(255,255,255,0.08)'
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.66rem',
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
              color: '#71717a',
              fontWeight: 700
            }}
          >
            COLLECTIBLES · STICKER VAULT
          </div>
          <h3 style={{ margin: '0.25rem 0 0', fontSize: '1.1rem', fontWeight: 700, color: '#ffffff' }}>
            Participant Sticker Collection
          </h3>
        </div>
        <div
          style={{
            padding: '0.35rem 0.75rem',
            borderRadius: '999px',
            border: '1px solid rgba(255,255,255,0.16)',
            background: '#09090b',
            fontSize: '0.74rem',
            fontWeight: 700,
            letterSpacing: '0.06em',
            color: '#fafafa'
          }}
        >
          {totalUnlocked} / {totalCount} UNLOCKED
        </div>
      </div>

      {/* SECTION 1: EVENT STICKERS (Only via Event Registrations) */}
      <div style={{ marginTop: '1.25rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            marginBottom: '0.75rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <FiAward size={14} color="#e4e4e7" />
            <span style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#fafafa' }}>
              Event Stickers
            </span>
          </div>
          <span style={{ fontSize: '0.72rem', color: '#71717a' }}>
            Obtainable only by registering for events · {unlockedEventCount}/{EVENT_STICKERS.length}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
            gap: '0.75rem'
          }}
        >
          {EVENT_STICKERS.map((sticker) => {
            const unlocked = unlockedEventIds.includes(sticker.id);
            return renderStickerCard(
              sticker,
              unlocked,
              `Register: ${sticker.title}`,
              () => onGoRegisterEvent?.(sticker.eventSlug)
            );
          })}
        </div>
      </div>

      {/* SECTION 2: SPIN & MILESTONE STICKERS */}
      <div
        style={{
          marginTop: '1.5rem',
          paddingTop: '1.25rem',
          borderTop: '1px solid rgba(255,255,255,0.08)'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
            marginBottom: '0.75rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <FiCrosshair size={14} color="#e4e4e7" />
            <span style={{ fontSize: '0.78rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#fafafa' }}>
              Spin Drops & Milestone
            </span>
          </div>
          <span style={{ fontSize: '0.72rem', color: '#71717a' }}>
            Catch button spin & refer a friend · {unlockedBonusCount}/{BONUS_STICKERS.length}
          </span>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
            gap: '0.75rem'
          }}
        >
          {BONUS_STICKERS.map((sticker) => {
            const unlocked = unlockedBonusSet.has(sticker.id);
            const isMilestone = sticker.id === MILESTONE_REFER_STICKER.id;
            return renderStickerCard(
              sticker,
              unlocked,
              isMilestone ? 'Refer 1 Friend' : 'Spin Catch Drop',
              !isMilestone ? onGoCatchChallenge : handleCopyReferral
            );
          })}
        </div>

        {/* Minimal Monochrome Action Strip: Referral Link + Play Catch & Spin */}
        <div
          style={{
            marginTop: '1rem',
            padding: '0.85rem 1rem',
            borderRadius: '12px',
            background: '#09090b',
            border: '1px solid rgba(255,255,255,0.1)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: '210px', flex: '1 1 260px' }}>
            <FiUsers size={15} color="#a1a1aa" />
            <div style={{ overflow: 'hidden' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#fafafa' }}>
                Refer a Friend → Unlock Ally +1
              </div>
              <div
                style={{
                  fontSize: '0.69rem',
                  color: '#71717a',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {participantCode ? referralUrl : 'Complete pass setup to activate invite link'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {participantCode && (
              <button
                type="button"
                onClick={handleCopyReferral}
                style={{
                  padding: '0.5rem 0.85rem',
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
                  padding: '0.5rem 0.9rem',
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
                <span>Catch & Spin</span>
                <FiArrowUpRight size={13} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
