import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { MAIN_BASE_URL } from '../utils/appHosts';
import {
  FiArrowLeft,
  FiMail,
  FiPhone,
  FiMapPin,
  FiCalendar,
  FiSend,
  FiCheckCircle,
  FiAlertCircle,
  FiShield,
  FiFileText,
  FiRefreshCw,
  FiInfo,
  FiUser
} from 'react-icons/fi';

const TABS = [
  { path: '/about', label: 'About', icon: FiInfo },
  { path: '/contact', label: 'Contact Us', icon: FiMail },
  { path: '/refund-policy', label: 'Cancellation & Refund', icon: FiRefreshCw },
  { path: '/terms', label: 'Terms & Conditions', icon: FiFileText },
  { path: '/privacy-policy', label: 'Privacy Policy', icon: FiShield }
];

const cardStyle = {
  background: 'rgba(15, 17, 24, 0.86)',
  border: '1px solid rgba(255, 255, 255, 0.1)',
  borderRadius: '14px',
  padding: '1.5rem',
  backdropFilter: 'blur(14px)'
};

const inputStyle = {
  width: '100%',
  padding: '0.82rem 1rem',
  background: 'rgba(9, 11, 16, 0.9)',
  border: '1px solid rgba(255, 255, 255, 0.15)',
  borderRadius: '10px',
  color: '#ffffff',
  fontSize: '0.92rem',
  outline: 'none',
  boxSizing: 'border-box'
};

export default function InfoPages({ page = 'about', events = [] }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [topic, setTopic] = useState('Event Registration');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    setStatusMsg(null);
    try {
      const payload = JSON.stringify({ name, email, phone, topic, message });
      const endpoints = ['/api/contact'];
      const fallbackBase = (MAIN_BASE_URL || 'https://srishti2-7.vercel.app').replace(/\/$/, '');
      if (fallbackBase && !endpoints.includes(`${fallbackBase}/api/contact`)) {
        endpoints.push(`${fallbackBase}/api/contact`);
      }

      let delivered = false;
      let lastError = 'Unable to send email right now.';

      for (const endpoint of endpoints) {
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload
          });
          const data = await res.json().catch(() => null);
          if (res.ok && data?.success) {
            setStatusMsg({
              type: 'success',
              text: data.message || 'Your message has been delivered to srishti2.7stc@gmail.com!'
            });
            delivered = true;
            break;
          }
          if (data?.error) lastError = data.error;
        } catch (err) {
          lastError = err.message || lastError;
        }
      }

      if (!delivered) {
        throw new Error(lastError);
      }

      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err.message || 'Delivery failed. Please email srishti2.7stc@gmail.com or call +91 9188811692.'
      });
    } finally {
      setSending(false);
    }
  };

  const competitions = events.filter((ev) => !ev.isMerch);
  const merchItems = events.filter((ev) => ev.isMerch);

  return (
    <div style={{
      minHeight: '100vh',
      background: '#08090d',
      backgroundImage: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)',
      backgroundSize: '24px 24px',
      color: '#e4e4e7',
      padding: '2.25rem 1.25rem 7rem',
      fontFamily: 'var(--font-sans, Inter, system-ui, sans-serif)'
    }}>
      <div style={{ maxWidth: '960px', margin: '0 auto' }}>
        {/* Top bar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', marginBottom: '2rem' }}>
          <Link
            to="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: '#e4e4e7',
              textDecoration: 'none',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.8rem',
              letterSpacing: '0.08em',
              padding: '0.55rem 0.9rem',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.04)'
            }}
          >
            <FiArrowLeft size={14} /> RETURN HOME
          </Link>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            {TABS.map((t) => {
              const Icon = t.icon;
              const active =
                (page === 'about' && t.path === '/about') ||
                (page === 'contact' && t.path === '/contact') ||
                (page === 'refund' && t.path === '/refund-policy') ||
                (page === 'terms' && t.path === '/terms') ||
                (page === 'privacy' && t.path === '/privacy-policy');
              return (
                <Link
                  key={t.path}
                  to={t.path}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    textDecoration: 'none',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.72rem',
                    letterSpacing: '0.06em',
                    padding: '0.48rem 0.78rem',
                    borderRadius: '8px',
                    border: active ? '1px solid #ffffff' : '1px solid rgba(255,255,255,0.12)',
                    background: active ? '#ffffff' : 'rgba(255,255,255,0.03)',
                    color: active ? '#09090b' : '#cbd5e1',
                    fontWeight: active ? 700 : 500
                  }}
                >
                  <Icon size={13} />
                  <span>{t.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* ABOUT PAGE */}
        {page === 'about' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.2em', color: '#71717a', textTransform: 'uppercase' }}>
                OFFICIAL FEST OVERVIEW // EDITION 2.7
              </div>
              <h1 style={{ fontFamily: 'var(--font-akira)', fontSize: 'clamp(1.6rem, 3.6vw, 2.4rem)', color: '#ffffff', margin: '0.4rem 0 0.75rem' }}>
                ABOUT SRISHTI 2.7
              </h1>
              <p style={{ color: '#a1a1aa', lineHeight: 1.7, maxWidth: '780px', margin: 0 }}>
                <strong style={{ color: '#ffffff' }}>SRISHTI 2.7</strong> is the annual National Level Techno-Cultural Fest organized by the{' '}
                <strong style={{ color: '#ffffff' }}>Department of Computer Science, St. Thomas College (Autonomous), Thrissur, Kerala</strong>.
                Designed to bring together student innovators, developers, robotics builders, and performers across India, the fest hosts flagship competitions, campus quests, and official fest merchandise on a single action-packed day.
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
              <div style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', color: '#7dd3fc', fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.14em', marginBottom: '0.45rem' }}>
                  <FiCalendar size={14} /> DATE &amp; HOURS
                </div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#ffffff' }}>January 8, 2027</div>
                <div style={{ fontSize: '0.84rem', color: '#a1a1aa', marginTop: '0.25rem' }}>09:00 AM – 06:00 PM IST</div>
              </div>

              <div style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', color: '#7dd3fc', fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.14em', marginBottom: '0.45rem' }}>
                  <FiMapPin size={14} /> HOST INSTITUTION &amp; VENUE
                </div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#ffffff' }}>St. Thomas College (Autonomous)</div>
                <div style={{ fontSize: '0.84rem', color: '#a1a1aa', marginTop: '0.25rem' }}>
                  Dept. of Computer Science, Thrissur, Kerala — 680001
                </div>
              </div>

              <div style={cardStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', color: '#7dd3fc', fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.14em', marginBottom: '0.45rem' }}>
                  <FiUser size={14} /> HELP &amp; SUPPORT
                </div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#ffffff' }}>ABHIRAM C S</div>
                <div style={{ fontSize: '0.84rem', color: '#a1a1aa', marginTop: '0.25rem' }}>
                  +91 9188811692 • srishti2.7stc@gmail.com
                </div>
              </div>
            </div>

            <div style={cardStyle}>
              <h2 style={{ fontFamily: 'var(--font-akira)', fontSize: '1.05rem', color: '#ffffff', margin: '0 0 1rem' }}>
                EVENTS &amp; REGISTRATION FEE SCHEDULE
              </h2>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.14)', color: '#71717a', fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }}>
                      <th style={{ padding: '0.65rem 0.5rem' }}>ITEM / EVENT</th>
                      <th style={{ padding: '0.65rem 0.5rem' }}>CATEGORY</th>
                      <th style={{ padding: '0.65rem 0.5rem' }}>DATE &amp; TIME</th>
                      <th style={{ padding: '0.65rem 0.5rem' }}>VENUE</th>
                      <th style={{ padding: '0.65rem 0.5rem' }}>FEE (INR)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...competitions, ...merchItems].map((ev) => {
                      const feeNum = Math.max(0, Number(ev.fee) || 0);
                      return (
                        <tr key={ev.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                          <td style={{ padding: '0.75rem 0.5rem', fontWeight: 600, color: '#ffffff' }}>{ev.label}</td>
                          <td style={{ padding: '0.75rem 0.5rem', color: '#a1a1aa' }}>{ev.isMerch ? 'Official Merch' : ev.category}</td>
                          <td style={{ padding: '0.75rem 0.5rem', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: '#cbd5e1' }}>
                            {ev.date || 'Jan 8, 2027'} • {ev.time || '10:00 - 12:00'}
                          </td>
                          <td style={{ padding: '0.75rem 0.5rem', color: '#cbd5e1' }}>{ev.venue || 'Campus Venue'}</td>
                          <td style={{ padding: '0.75rem 0.5rem', fontFamily: 'var(--font-mono)', fontWeight: 700, color: '#ffffff' }}>
                            {feeNum > 0 ? `₹${feeNum.toLocaleString('en-IN')}` : 'FREE'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div style={{ marginTop: '1.25rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                <Link
                  to="/register"
                  style={{
                    padding: '0.75rem 1.25rem',
                    borderRadius: '8px',
                    background: '#ffffff',
                    color: '#09090b',
                    fontFamily: 'var(--font-akira)',
                    fontSize: '0.75rem',
                    textDecoration: 'none',
                    fontWeight: 800
                  }}
                >
                  REGISTER / ORDER MERCH →
                </Link>
                <Link
                  to="/refund-policy"
                  style={{
                    padding: '0.75rem 1.25rem',
                    borderRadius: '8px',
                    border: '1px solid rgba(255,255,255,0.2)',
                    color: '#e4e4e7',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.76rem',
                    textDecoration: 'none'
                  }}
                >
                  VIEW CANCELLATION &amp; DELIVERY POLICY
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* CONTACT US PAGE */}
        {page === 'contact' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.2em', color: '#71717a', textTransform: 'uppercase' }}>
                SRISHTI 2.7 // OFFICIAL HELPDESK
              </div>
              <h1 style={{ fontFamily: 'var(--font-akira)', fontSize: 'clamp(1.6rem, 3.6vw, 2.4rem)', color: '#ffffff', margin: '0.4rem 0 0.75rem' }}>
                CONTACT US
              </h1>
              <p style={{ color: '#a1a1aa', lineHeight: 1.65, maxWidth: '720px', margin: 0 }}>
                Have questions regarding event rules, team registrations, fee verification, or merchandise pickup? Send us a direct message below — it routes straight to our official Gmail inbox, or reach our lead coordinator directly by phone.
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
              {/* Left: Coordinator & Institution Details */}
              <div style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', letterSpacing: '0.16em', color: '#71717a', marginBottom: '0.35rem' }}>
                    PRIMARY COORDINATOR
                  </div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#ffffff' }}>ABHIRAM C S</div>
                  <a
                    href="tel:+919188811692"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      color: '#7dd3fc',
                      textDecoration: 'none',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.92rem',
                      fontWeight: 600,
                      marginTop: '0.35rem'
                    }}
                  >
                    <FiPhone size={15} /> +91 9188811692
                  </a>
                </div>

                <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '1rem' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', letterSpacing: '0.16em', color: '#71717a', marginBottom: '0.35rem' }}>
                    OFFICIAL FEST EMAIL
                  </div>
                  <a
                    href="mailto:srishti2.7stc@gmail.com"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      color: '#ffffff',
                      textDecoration: 'none',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.9rem'
                    }}
                  >
                    <FiMail size={15} /> srishti2.7stc@gmail.com
                  </a>
                </div>

                <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '1rem' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', letterSpacing: '0.16em', color: '#71717a', marginBottom: '0.35rem' }}>
                    HOST INSTITUTION &amp; ADDRESS
                  </div>
                  <div style={{ color: '#e4e4e7', fontSize: '0.9rem', lineHeight: 1.6 }}>
                    <strong>Department of Computer Science</strong><br />
                    St. Thomas College (Autonomous)<br />
                    Thrissur, Kerala — 680001, India
                  </div>
                </div>

                <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '1rem' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', letterSpacing: '0.16em', color: '#71717a', marginBottom: '0.35rem' }}>
                    SUPPORT HOURS
                  </div>
                  <div style={{ color: '#a1a1aa', fontSize: '0.86rem' }}>
                    Monday – Saturday • 09:00 AM to 06:00 PM IST
                  </div>
                </div>
              </div>

              {/* Right: Live Contact Inquiry Form -> Gmail */}
              <form onSubmit={handleSubmit} style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ fontFamily: 'var(--font-akira)', fontSize: '0.98rem', color: '#ffffff' }}>
                  SEND DIRECT MESSAGE
                </div>

                <div>
                  <label style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: '#a1a1aa', marginBottom: '0.35rem' }}>
                    FULL NAME *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your Full Name"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: '#a1a1aa', marginBottom: '0.35rem' }}>
                    YOUR EMAIL *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    style={inputStyle}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: '#a1a1aa', marginBottom: '0.35rem' }}>
                      PHONE NUMBER
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 9876543210"
                      style={inputStyle}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: '#a1a1aa', marginBottom: '0.35rem' }}>
                      TOPIC
                    </label>
                    <select
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="Event Registration">Event Registration</option>
                      <option value="Payment / Fee Support">Payment / Fee Support</option>
                      <option value="Merchandise Order">Merchandise Order</option>
                      <option value="General Inquiry">General Inquiry</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: '#a1a1aa', marginBottom: '0.35rem' }}>
                    MESSAGE *
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Describe your query or share your Delegate ID / Payment Reference..."
                    style={{ ...inputStyle, resize: 'vertical' }}
                  />
                </div>

                {statusMsg && (
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.55rem',
                    padding: '0.8rem 0.95rem',
                    borderRadius: '8px',
                    fontSize: '0.84rem',
                    background: statusMsg.type === 'success' ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)',
                    border: `1px solid ${statusMsg.type === 'success' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(239, 68, 68, 0.4)'}`,
                    color: statusMsg.type === 'success' ? '#6ee7b7' : '#fca5a5'
                  }}>
                    {statusMsg.type === 'success' ? <FiCheckCircle size={16} /> : <FiAlertCircle size={16} />}
                    <span>{statusMsg.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={sending}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '0.9rem 1.25rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: '#ffffff',
                    color: '#09090b',
                    fontFamily: 'var(--font-akira)',
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    cursor: sending ? 'wait' : 'pointer'
                  }}
                >
                  <FiSend size={14} />
                  <span>{sending ? 'SENDING TO GMAIL...' : 'SEND MESSAGE'}</span>
                </button>
              </form>
            </div>
          </div>
        )}

        {/* CANCELLATION & REFUND POLICY PAGE */}
        {page === 'refund' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.2em', color: '#71717a', textTransform: 'uppercase' }}>
                SRISHTI 2.7 // OFFICIAL POLICY
              </div>
              <h1 style={{ fontFamily: 'var(--font-akira)', fontSize: 'clamp(1.5rem, 3.4vw, 2.2rem)', color: '#ffffff', margin: '0.4rem 0 0.75rem' }}>
                CANCELLATION, REFUND &amp; DELIVERY POLICY
              </h1>
              <p style={{ color: '#a1a1aa', margin: 0, lineHeight: 1.65 }}>
                Effective for all competitions, team registrations, and official merchandise orders placed for <strong style={{ color: '#ffffff' }}>SRISHTI 2.7</strong> at St. Thomas College (Autonomous), Thrissur.
              </p>
            </div>

            <div style={cardStyle}>
              <h3 style={{ color: '#ffffff', margin: '0 0 0.5rem', fontSize: '1.05rem' }}>01. Strict No-Cancellation Policy</h3>
              <p style={{ color: '#cbd5e1', lineHeight: 1.7, margin: 0 }}>
                Once a participant or team completes registration for any SRISHTI 2.7 event, or places an order for official merchandise (including the Official Fest Tee or Mascot Plushie), <strong>cancellations are strictly not supported</strong>. No requests for withdrawal, slot cancellation, or change of mind will be entertained after submission.
              </p>
            </div>

            <div style={cardStyle}>
              <h3 style={{ color: '#ffffff', margin: '0 0 0.5rem', fontSize: '1.05rem' }}>02. Non-Refundable Registration Fees &amp; Merchandise</h3>
              <p style={{ color: '#cbd5e1', lineHeight: 1.7, margin: 0 }}>
                All event registration fees and merchandise payments are <strong>final and non-refundable</strong> once payment has been captured and slot confirmation is issued. Absence on the day of the fest (January 8, 2027), late arrival, or disqualification due to rule violations does not qualify for a refund.
              </p>
            </div>

            <div style={cardStyle}>
              <h3 style={{ color: '#ffffff', margin: '0 0 0.5rem', fontSize: '1.05rem' }}>03. Gateway Failures, Duplicate Debits &amp; Organizer Cancellation</h3>
              <p style={{ color: '#cbd5e1', lineHeight: 1.7, margin: 0 }}>
                Refunds are strictly restricted to: (a) verified duplicate payment transactions where an account was debited twice for the same registration reference, or (b) complete cancellation of a specific competition by the SRISHTI 2.7 Organizing Committee. Approved reversals are processed within <strong>5–7 business days</strong> back to the original payment instrument upon reporting to{' '}
                <a href="mailto:srishti2.7stc@gmail.com" style={{ color: '#7dd3fc' }}>srishti2.7stc@gmail.com</a> or calling <strong style={{ color: '#ffffff' }}>+91 9188811692 (Abhiram C S)</strong>.
              </p>
            </div>

            <div style={cardStyle}>
              <h3 style={{ color: '#ffffff', margin: '0 0 0.5rem', fontSize: '1.05rem' }}>04. Registration Confirmation &amp; Delivery Policy</h3>
              <p style={{ color: '#cbd5e1', lineHeight: 1.7, margin: 0 }}>
                Upon successful payment verification, registrations are confirmed immediately on-screen and a signed digital QR <strong>Delegate Pass</strong> is issued inside your <Link to="/profile" style={{ color: '#7dd3fc' }}>Participant Profile</Link>, emailed to your registered inbox, and dispatched to WhatsApp. Event passes are strictly digital (no physical courier shipping). Pre-ordered merchandise items (Official Fest Tee &amp; Mascot Plushie) are fulfilled exclusively via in-person collection at the <strong>SRISHTI 2.7 Merch Desk</strong> on campus on <strong>January 8, 2027</strong> upon presenting your Delegate QR Pass.
              </p>
            </div>
          </div>
        )}

        {/* TERMS & CONDITIONS PAGE */}
        {page === 'terms' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.2em', color: '#71717a', textTransform: 'uppercase' }}>
                SRISHTI 2.7 // TERMS OF SERVICE
              </div>
              <h1 style={{ fontFamily: 'var(--font-akira)', fontSize: 'clamp(1.5rem, 3.4vw, 2.2rem)', color: '#ffffff', margin: '0.4rem 0 0.75rem' }}>
                TERMS &amp; CONDITIONS
              </h1>
            </div>

            <div style={cardStyle}>
              <h3 style={{ color: '#ffffff', margin: '0 0 0.5rem' }}>01. Eligibility &amp; Campus Identity Verification</h3>
              <p style={{ color: '#cbd5e1', lineHeight: 1.7, margin: 0 }}>
                Competitions are open to bonafide college students. Carrying a valid college-issued photo ID card and your official SRISHTI 2.7 Digital QR Pass is mandatory for gate entry, event check-in, and merchandise collection on January 8, 2027 at St. Thomas College (Autonomous), Thrissur.
              </p>
            </div>

            <div style={cardStyle}>
              <h3 style={{ color: '#ffffff', margin: '0 0 0.5rem' }}>02. Fees, Payments &amp; Non-Cancellation</h3>
              <p style={{ color: '#cbd5e1', lineHeight: 1.7, margin: 0 }}>
                Registration fees displayed per competition and merchandise item (inclusive of applicable charges) must be paid online during checkout. Once confirmed, registrations cannot be cancelled and fees are non-refundable under our <Link to="/refund-policy" style={{ color: '#7dd3fc' }}>Cancellation &amp; Refund Policy</Link>.
              </p>
            </div>

            <div style={cardStyle}>
              <h3 style={{ color: '#ffffff', margin: '0 0 0.5rem' }}>03. Event Adjudication &amp; Campus Conduct</h3>
              <p style={{ color: '#cbd5e1', lineHeight: 1.7, margin: 0 }}>
                Decisions made by the judging panel and Department of Computer Science faculty coordinators are final and binding. Plagiarism, misconduct, or damage to campus equipment will result in immediate disqualification. St. Thomas College is a strictly substance-free campus.
              </p>
            </div>
          </div>
        )}

        {/* PRIVACY POLICY PAGE */}
        {page === 'privacy' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', letterSpacing: '0.2em', color: '#71717a', textTransform: 'uppercase' }}>
                SRISHTI 2.7 // DATA &amp; SECURITY
              </div>
              <h1 style={{ fontFamily: 'var(--font-akira)', fontSize: 'clamp(1.5rem, 3.4vw, 2.2rem)', color: '#ffffff', margin: '0.4rem 0 0.75rem' }}>
                PRIVACY POLICY
              </h1>
            </div>

            <div style={cardStyle}>
              <h3 style={{ color: '#ffffff', margin: '0 0 0.5rem' }}>01. Information Collected</h3>
              <p style={{ color: '#cbd5e1', lineHeight: 1.7, margin: 0 }}>
                We collect participant details required solely for event administration and pass issuance: full name, email address, phone number, college/institute, department, year of study, event/merch selections, and gateway transaction references. Card numbers, UPI PINs, or banking credentials are handled exclusively by PCI-DSS compliant payment gateways and are never stored on our servers.
              </p>
            </div>

            <div style={cardStyle}>
              <h3 style={{ color: '#ffffff', margin: '0 0 0.5rem' }}>02. Use &amp; Retention of Records</h3>
              <p style={{ color: '#cbd5e1', lineHeight: 1.7, margin: 0 }}>
                Participant information is used strictly to generate Delegate QR Passes, verify entry &amp; attendance at St. Thomas College (Autonomous), Thrissur, dispatch confirmation emails/WhatsApp passes, and issue merit/participation certificates. Records are protected by Row-Level Security and restricted to authorized faculty and fest coordinators.
              </p>
            </div>

            <div style={cardStyle}>
              <h3 style={{ color: '#ffffff', margin: '0 0 0.5rem' }}>03. Data Inquiries</h3>
              <p style={{ color: '#cbd5e1', lineHeight: 1.7, margin: 0 }}>
                For data correction or privacy questions, contact <strong style={{ color: '#ffffff' }}>ABHIRAM C S</strong> at{' '}
                <a href="tel:+919188811692" style={{ color: '#7dd3fc' }}>+91 9188811692</a> or{' '}
                <a href="mailto:srishti2.7stc@gmail.com" style={{ color: '#7dd3fc' }}>srishti2.7stc@gmail.com</a>.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
