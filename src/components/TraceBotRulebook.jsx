import React, { useEffect } from 'react';
import { X, Printer, Trophy, Users, Clock, Zap, ShieldAlert, Phone, MapPin, CheckCircle2, AlertTriangle, Scale } from 'lucide-react';

const RULEBOOK_SECTIONS = [
  {
    id: 'problem',
    number: '01',
    title: 'Problem Statement',
    content: (
      <p style={{ margin: 0, color: '#d4d4d8', lineHeight: 1.75, fontSize: '0.96rem' }}>
        The objective is to build an autonomous robot capable of following a black line on a white
        surface (and vice-versa) to complete a complex track in the shortest time possible. Speed is
        essential, but stability is paramount to navigate acute angles, crossovers, and potential surface
        inversions.
      </p>
    ),
  },
  {
    id: 'robot-specs',
    number: '02',
    title: 'Robot Specifications',
    icon: Zap,
    items: [
      {
        label: 'Dimensions',
        text: 'The robot must fit strictly inside a box of dimensions 22cm × 22cm × 22cm at the start of the run.',
      },
      {
        label: 'Weight',
        text: 'Maximum weight is strictly capped at 1 kg (including batteries).',
      },
      {
        label: 'Power',
        text: 'The electric voltage anywhere in the machine must not exceed 12V DC at any point in time.',
      },
      {
        label: 'Batteries',
        text: 'Batteries must be sealed and immobilized (Li-Ion, Li-Po, NiCd, etc.).',
      },
      {
        label: 'Autonomy',
        text: 'The robot must be fully autonomous. No wireless communication (Bluetooth/Wi-Fi) is allowed once the run commences.',
      },
      {
        label: 'Construction',
        text: 'Pre-made Lego kits or "Ready-made" bots are not allowed. The design and construction must be the original work of the team.',
      },
    ],
  },
  {
    id: 'arena-specs',
    number: '03',
    title: 'Arena & Track Specifications',
    icon: MapPin,
    items: [
      {
        label: 'Surface Material',
        text: 'The track is printed on Flex Banner material. Teams are advised to choose tires with appropriate traction.',
      },
      {
        label: 'Line Color',
        text: 'Primarily Black lines on a White background.',
        sub: ['Note: The track may contain sections with color inversion (White lines on Black background).'],
      },
      {
        label: 'Track Features',
        text: 'The path may include acute angles (<90°), crossovers, discontinuities (gaps), curved paths, and combinations of these.',
      },
      {
        label: 'Track Availability',
        text: '',
        sub: [
          'Test Track: A separate test track (featuring complex elements like loops and sharp turns) will be available at all times for calibration during the event.',
          'Main Track: The layout of the Main Competition Track will remain confidential until the official "Track Reveal" at the start of the event.',
        ],
      },
      {
        label: 'Checkpoints',
        text: 'The track is divided into sectors by white markers known as "Checkpoints".',
      },
    ],
  },
  {
    id: 'game-zone',
    number: '04',
    title: 'Game Zone & Conduct',
    icon: ShieldAlert,
    items: [
      {
        label: 'The Zone',
        text: 'An area around the main track will be designated as the GAME ZONE.',
      },
      {
        label: 'Access',
        text: 'No one is allowed inside the Game Zone except the Robot Handler (1 member from team) and the Referees.',
      },
      {
        label: 'Fair Play',
        text: 'The bots must not hinder the performance of any other bot. Any damage caused to the arena or track will lead to immediate disqualification.',
      },
    ],
  },
  {
    id: 'run-procedure',
    number: '05',
    title: 'Run Procedure (The Two-Block System)',
    icon: Clock,
    intro: 'To ensure fairness and flow, the 4-hour event is divided into two strict time blocks.',
    items: [
      {
        label: 'Block 1 (First 2 Hours) — RUN 1 EXCLUSIVE',
        text: '',
        sub: [
          'Teams may only attempt their 1st Run during this period.',
          'The queue operates on a First-Come-First-Serve basis.',
          'Warning: If a team fails to enter the queue before the end of Block 1, their first run will be recorded as a "Void/DNF." It cannot be carried over.',
        ],
        warning: true,
      },
      {
        label: 'The Halftime Reset',
        text: 'At the end of Block 1, the track will be paused for cleaning. The queue will be completely cleared.',
      },
      {
        label: 'Block 2 (Last 2 Hours) — RUN 2 EXCLUSIVE',
        text: '',
        sub: [
          'The queue re-opens fresh for Run 2 attempts only.',
          'Teams that missed Run 1 may participate here to record a single time, but they will not be granted a second attempt.',
        ],
      },
    ],
  },
  {
    id: 'gameplay',
    number: '06',
    title: 'Gameplay Rules',
    icon: CheckCircle2,
    items: [
      {
        label: 'Run Duration',
        text: 'Each team gets a maximum of 3 minutes per run to complete the track.',
      },
      {
        label: 'Sensor Verification (Pre-Run)',
        text: '',
        sub: [
          'Before the official timer starts, the team is allowed one "Sensor Check" run.',
          'The bot may run from the Start Node to Checkpoint 1.',
          'Upon reaching CP1, the bot must be immediately reset to the start. No code changes are allowed during this phase — only hardware tuning.',
        ],
      },
      {
        label: 'Repositioning',
        text: '',
        sub: [
          'If a bot leaves the line or malfunctions, the Team Leader may request a "Reposition".',
          'Maximum 5 Repositions are allowed per run.',
          'The bot must be placed back at the last traversed checkpoint.',
          'Crucial: The timer will NOT stop during repositioning.',
        ],
        warning: true,
      },
      {
        label: 'Calibration',
        text: 'No calibration is allowed on the Main Track. Teams must use the designated Test Track.',
      },
    ],
  },
  {
    id: 'scoring',
    number: '07',
    title: 'Scoring & Evaluation',
    icon: Trophy,
    intro: 'The winner is decided based on the Best Time of the two runs.',
    items: [
      {
        label: 'Tier 1 (Course Completion)',
        text: 'Teams that complete the full track are ranked by time.',
      },
      {
        label: 'Tier 2 (Incomplete Run)',
        text: 'If no bot completes the track, teams are ranked based on the Farthest Checkpoint Reached in the shortest time.',
      },
      {
        label: 'Tie-Breaker',
        text: 'In case of a tie, the average time of both runs (or time to the farthest checkpoint) will be considered.',
      },
    ],
  },
  {
    id: 'general',
    number: '08',
    title: 'General Rules',
    icon: AlertTriangle,
    items: [
      {
        label: 'Arena Damage',
        text: 'Bots must not damage the flex banner. High-traction sticky tires are allowed, but leaving residue or tearing the flex will lead to disqualification.',
      },
      {
        label: 'Team Size',
        text: '2 – 4 members per team.',
      },
      {
        label: 'Prize Money Breakdown (per Rulebook)',
        text: '',
        sub: ['First — ₹7,000', 'Second — ₹5,000'],
      },
    ],
  },
];

const RULEBOOK_COORDINATORS = [
  { name: 'Eber Johns C D', phone: '9847586827' },
  { name: 'Samuel P Leo', phone: '9847113128' },
  { name: 'Nitto Joshi', phone: '9895407517' },
];

export default function TraceBotRulebook({ onClose, onRegister, isStandalone = false }) {
  useEffect(() => {
    if (isStandalone) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isStandalone, onClose]);

  const content = (
    <div
      className="tracebot-rulebook-sheet"
      style={{
        width: '100%',
        maxWidth: '880px',
        margin: '0 auto',
        background: 'linear-gradient(180deg, #0b0f19 0%, #07090f 100%)',
        border: '1px solid rgba(125, 211, 252, 0.22)',
        borderRadius: isStandalone ? '24px' : '22px',
        boxShadow: '0 30px 90px rgba(0, 0, 0, 0.78)',
        overflow: 'hidden',
        color: '#f4f4f5',
      }}
    >
      {/* Top Header */}
      <div
        style={{
          padding: '2rem 2rem 1.5rem',
          borderBottom: '1px solid rgba(255, 255, 255, 0.09)',
          background:
            'radial-gradient(circle at top right, rgba(56, 189, 248, 0.14), transparent 55%), rgba(10, 14, 24, 0.92)',
          position: 'relative',
        }}
      >
        <div
          className="no-print"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            marginBottom: '1.15rem',
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.72rem',
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              color: '#7dd3fc',
              background: 'rgba(56, 189, 248, 0.1)',
              border: '1px solid rgba(56, 189, 248, 0.28)',
              padding: '0.32rem 0.75rem',
              borderRadius: '999px',
            }}
          >
            SRISHTI 2.7 // OFFICIAL RULEBOOK
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={() => window.print()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.45rem 0.85rem',
                borderRadius: '999px',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                background: 'rgba(255, 255, 255, 0.05)',
                color: '#e4e4e7',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Printer size={14} /> Print / PDF
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close rulebook"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '36px',
                  height: '36px',
                  borderRadius: '999px',
                  border: '1px solid rgba(255, 255, 255, 0.22)',
                  background: 'rgba(255, 255, 255, 0.06)',
                  color: '#ffffff',
                  cursor: 'pointer',
                }}
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        <h1
          style={{
            margin: 0,
            fontFamily: 'var(--font-akira, inherit)',
            fontSize: 'clamp(1.65rem, 3.8vw, 2.55rem)',
            letterSpacing: '0.02em',
            color: '#ffffff',
            lineHeight: 1.15,
          }}
        >
          TraceBot: Rulebook
        </h1>

        <p
          style={{
            margin: '0.65rem 0 0',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.82rem',
            color: '#a1a1aa',
          }}
        >
          Autonomous Line-Following Robotics Competition — Complete Official Guidelines
        </p>

        {/* Quick Specs Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.75rem',
            marginTop: '1.35rem',
          }}
        >
          {[
            { icon: Users, label: 'Team Size', value: '2 – 4 Members' },
            { icon: Trophy, label: 'Prize Pool', value: '₹12,000 (1st ₹7k | 2nd ₹5k)' },
            { icon: Clock, label: 'Run Duration', value: 'Max 3 Min / Run' },
            { icon: Zap, label: 'Bot Limits', value: '22³ cm · 1 kg · 12V DC' },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                style={{
                  background: 'rgba(255, 255, 255, 0.035)',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  borderRadius: '12px',
                  padding: '0.75rem 0.9rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.66rem',
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: '#7dd3fc',
                    marginBottom: '0.28rem',
                  }}
                >
                  <Icon size={12} /> {stat.label}
                </div>
                <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#ffffff' }}>
                  {stat.value}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Body Sections */}
      <div style={{ padding: '1.75rem 2rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        {RULEBOOK_SECTIONS.map((sec) => {
          const SectionIcon = sec.icon;
          return (
            <section
              key={sec.id}
              style={{
                background: 'rgba(255, 255, 255, 0.025)',
                border: '1px solid rgba(255, 255, 255, 0.085)',
                borderRadius: '16px',
                padding: '1.25rem 1.4rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem',
                  marginBottom: '0.85rem',
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    color: '#09090b',
                    background: '#7dd3fc',
                    borderRadius: '6px',
                    padding: '0.18rem 0.48rem',
                    letterSpacing: '0.06em',
                  }}
                >
                  {sec.number}
                </span>
                <h2
                  style={{
                    margin: 0,
                    fontSize: '1.1rem',
                    fontWeight: 700,
                    color: '#ffffff',
                    letterSpacing: '0.01em',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                  }}
                >
                  {SectionIcon && <SectionIcon size={17} color="#7dd3fc" />}
                  {sec.title}
                </h2>
              </div>

              {sec.content}

              {sec.intro && (
                <p style={{ margin: '0 0 0.75rem', color: '#a1a1aa', fontSize: '0.9rem', lineHeight: 1.6 }}>
                  {sec.intro}
                </p>
              )}

              {sec.items && (
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: '1.15rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.62rem',
                    color: '#e4e4e7',
                    fontSize: '0.92rem',
                    lineHeight: 1.65,
                  }}
                >
                  {sec.items.map((item) => (
                    <li key={item.label}>
                      <strong style={{ color: item.warning ? '#fcd34d' : '#ffffff' }}>
                        {item.label}
                        {item.text ? ':' : ''}
                      </strong>{' '}
                      {item.text && <span style={{ color: '#d4d4d8' }}>{item.text}</span>}
                      {item.sub && item.sub.length > 0 && (
                        <ul
                          style={{
                            margin: '0.35rem 0 0.1rem',
                            paddingLeft: '1.15rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.35rem',
                            color: '#cbd5e1',
                            fontSize: '0.89rem',
                          }}
                        >
                          {item.sub.map((s, idx) => (
                            <li
                              key={idx}
                              style={
                                s.startsWith('Warning:') || s.startsWith('Crucial:')
                                  ? { color: '#fde68a', fontWeight: 600 }
                                  : undefined
                              }
                            >
                              {s}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}

        {/* 09. Contact Information */}
        <section
          style={{
            background: 'rgba(255, 255, 255, 0.025)',
            border: '1px solid rgba(255, 255, 255, 0.085)',
            borderRadius: '16px',
            padding: '1.25rem 1.4rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.85rem' }}>
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.72rem',
                fontWeight: 700,
                color: '#09090b',
                background: '#7dd3fc',
                borderRadius: '6px',
                padding: '0.18rem 0.48rem',
                letterSpacing: '0.06em',
              }}
            >
              09
            </span>
            <h2
              style={{
                margin: 0,
                fontSize: '1.1rem',
                fontWeight: 700,
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <Phone size={17} color="#7dd3fc" /> Contact Information
            </h2>
          </div>

          <p style={{ margin: '0 0 0.85rem', color: '#a1a1aa', fontSize: '0.9rem' }}>
            For technical queries or clarifications regarding the rulebook, reach out to the Student Coordinators:
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '0.7rem',
            }}
          >
            {RULEBOOK_COORDINATORS.map((c) => (
              <a
                key={c.phone}
                href={`tel:+91${c.phone}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  padding: '0.75rem 0.95rem',
                  borderRadius: '10px',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  background: 'rgba(255, 255, 255, 0.04)',
                  color: '#f4f4f5',
                  textDecoration: 'none',
                  fontSize: '0.88rem',
                }}
              >
                <span style={{ fontWeight: 600 }}>{c.name}</span>
                <span style={{ fontFamily: 'var(--font-mono)', color: '#7dd3fc', fontSize: '0.82rem' }}>
                  {c.phone}
                </span>
              </a>
            ))}
          </div>
        </section>

        {/* Judge's Verdict Callout */}
        <div
          style={{
            borderRadius: '16px',
            border: '1px solid rgba(252, 211, 77, 0.35)',
            background: 'rgba(252, 211, 77, 0.07)',
            padding: '1.15rem 1.4rem',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.76rem',
              color: '#fde68a',
              marginBottom: '0.35rem',
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
            }}
          >
            <Scale size={14} /> Official Summary
          </div>
          <div style={{ fontSize: '0.9rem', color: '#e4e4e7', marginBottom: '0.55rem' }}>
            Team Size: <strong>2 – 4</strong> &nbsp;|&nbsp; Prize Pool:{' '}
            <strong>₹12,000</strong> (1st: ₹7,000 | 2nd: ₹5,000) &nbsp;|&nbsp; Registration Fee:{' '}
            <strong>₹200 per Team</strong>
          </div>
          <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#ffffff' }}>
            Judge&apos;s Verdict: The decision of the event coordinators/judges is final.
          </div>
        </div>

        {/* Bottom Actions */}
        <div
          className="no-print"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
            paddingTop: '0.35rem',
          }}
        >
          <button
            type="button"
            onClick={() => window.print()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.68rem 1.15rem',
              borderRadius: '10px',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              background: 'rgba(255, 255, 255, 0.05)',
              color: '#f4f4f5',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Printer size={15} /> Print / Save as PDF
          </button>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                style={{
                  padding: '0.68rem 1.15rem',
                  borderRadius: '10px',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                  background: 'transparent',
                  color: '#d4d4d8',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                }}
              >
                Close
              </button>
            )}
            {onRegister && (
              <button
                type="button"
                onClick={onRegister}
                style={{
                  padding: '0.68rem 1.35rem',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#ffffff',
                  color: '#09090b',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.8rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Register for TraceBot →
              </button>
            )}
          </div>
        </div>
      </div>

      <style>{`
        @media print {
          body * { visibility: hidden; }
          .tracebot-rulebook-sheet, .tracebot-rulebook-sheet * { visibility: visible; }
          .tracebot-rulebook-sheet {
            position: absolute !important;
            inset: 0 !important;
            max-width: 100% !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            background: #ffffff !important;
            color: #111827 !important;
          }
          .tracebot-rulebook-sheet h1,
          .tracebot-rulebook-sheet h2,
          .tracebot-rulebook-sheet strong {
            color: #111827 !important;
          }
          .tracebot-rulebook-sheet p,
          .tracebot-rulebook-sheet li,
          .tracebot-rulebook-sheet span,
          .tracebot-rulebook-sheet div {
            color: #1f2937 !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>
    </div>
  );

  if (isStandalone) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: '#05070d',
          padding: '2.5rem 1.25rem 4rem',
          boxSizing: 'border-box',
        }}
      >
        {content}
      </div>
    );
  }

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 250000,
        background: 'rgba(2, 4, 10, 0.86)',
        backdropFilter: 'blur(10px)',
        overflowY: 'auto',
        padding: '2rem 1rem 3rem',
        boxSizing: 'border-box',
      }}
    >
      {content}
    </div>
  );
}
