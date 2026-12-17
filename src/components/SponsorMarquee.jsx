import React, { useEffect, useState } from 'react';
import { fetchSponsors } from '../utils/sponsorsConfig';
import { FiArrowUpRight } from 'react-icons/fi';
import './SponsorMarquee.css';

function getMonogram(name = '') {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'S27';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function isGenericStockUrl(url = '') {
  return !url || url.includes('images.unsplash.com');
}

export default function SponsorMarquee() {
  const [sponsors, setSponsors] = useState([]);
  const [brokenLogos, setBrokenLogos] = useState({});

  useEffect(() => {
    let mounted = true;
    fetchSponsors().then((data) => {
      if (mounted && Array.isArray(data)) {
        setSponsors(data);
      }
    });
    const onSponsorsUpdated = (e) => {
      if (mounted && Array.isArray(e.detail)) {
        setSponsors(e.detail);
      }
    };
    window.addEventListener('srishti_sponsors_updated', onSponsorsUpdated);
    return () => {
      mounted = false;
      window.removeEventListener('srishti_sponsors_updated', onSponsorsUpdated);
    };
  }, []);

  if (sponsors.length === 0) return null;

  // Duplicate evenly (2x) so translateX(-50%) loops seamlessly with zero jump
  const baseTrack = sponsors.length < 4 ? [...sponsors, ...sponsors] : sponsors;
  const marqueeItems = [...baseTrack, ...baseTrack];

  return (
    <section className="sponsors-marquee-section" id="sponsors-section">
      <div className="sponsors-head-container">
        <div className="sponsors-eyebrow">
          <span>PARTNERSHIPS</span>
          <span className="sponsors-sep" aria-hidden="true">/</span>
          <span>SRISHTI 2.7</span>
        </div>
        <h3 className="sponsors-heading">OFFICIAL FEST PARTNERS</h3>
      </div>

      <div className="marquee-wrapper">
        <div className="marquee-track">
          {marqueeItems.map((sp, idx) => {
            const orderNum = String((idx % baseTrack.length) + 1).padStart(2, '0');
            const showCustomImage = sp.logo && !isGenericStockUrl(sp.logo) && !brokenLogos[sp.id];

            return (
              <a
                key={`${sp.id}-${idx}`}
                href={sp.website || '#'}
                target={sp.website ? '_blank' : '_self'}
                rel="noopener noreferrer"
                className="sponsor-slot"
              >
                <span className="sponsor-index">{orderNum}</span>

                {showCustomImage ? (
                  <span className="sponsor-mark">
                    <img
                      src={sp.logo}
                      alt={sp.name}
                      className="sponsor-mark-img"
                      onError={() => setBrokenLogos((prev) => ({ ...prev, [sp.id]: true }))}
                    />
                  </span>
                ) : (
                  <span className="sponsor-monogram" aria-hidden="true">
                    {getMonogram(sp.name)}
                  </span>
                )}

                <span className="sponsor-info">
                  <span className="sponsor-tier">{sp.tier || 'PARTNER'}</span>
                  <span className="sponsor-name">{sp.name}</span>
                </span>

                {sp.website && <FiArrowUpRight className="sponsor-link-icon" size={14} />}
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
}
