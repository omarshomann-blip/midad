import React from 'react';
import type { TolkienEraId } from '../types/tolkienAtlas';

interface TolkienHistoricalMapSvgProps {
  era: Exclude<TolkienEraId, 'third_age'>;
  zoom: number;
}

/**
 * Independent hand-crafted antique parchment cartographic layers for
 * Second Age Númenor, First Age Beleriand, and Aman & Valinor.
 */
export const TolkienHistoricalMapSvg: React.FC<TolkienHistoricalMapSvgProps> = ({
  era,
  zoom,
}) => {
  const showDetailContours = zoom >= 1.6;
  const showMicroHachures = zoom >= 2.6;

  return (
    <svg
      viewBox="0 0 1000 625"
      preserveAspectRatio="xMidYMid meet"
      className="h-full w-full select-none"
      aria-label={
        era === 'second_age_numenor'
          ? 'خريطة جزيرة نومينور في العصر الثاني'
          : era === 'first_age_beleriand'
          ? 'خريطة بليرياند والشمال في العصر الأول'
          : 'خريطة أمان وفالينور'
      }
    >
      <defs>
        <radialGradient id="parchment-sea" cx="50%" cy="50%" r="72%">
          <stop offset="0%" stopColor="#DFD7BE" />
          <stop offset="65%" stopColor="#D3C8A8" />
          <stop offset="100%" stopColor="#BDAE89" />
        </radialGradient>
        <linearGradient id="land-tint" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#EDE1BE" />
          <stop offset="55%" stopColor="#E4D2A3" />
          <stop offset="100%" stopColor="#D4BC85" />
        </linearGradient>
        <pattern id="sea-waves" width="32" height="16" patternUnits="userSpaceOnUse">
          <path
            d="M0 10 Q8 6 16 10 T32 10"
            fill="none"
            stroke="#8B7D5E"
            strokeWidth="0.6"
            strokeOpacity="0.22"
          />
        </pattern>
      </defs>

      {/* Base Antique Sea Parchment */}
      <rect width="1000" height="625" fill="url(#parchment-sea)" />
      <rect width="1000" height="625" fill="url(#sea-waves)" />

      {/* Subtle Navigation Rhumb Lines */}
      <g stroke="#786646" strokeWidth="0.5" strokeOpacity="0.18">
        <line x1="0" y1="312" x2="1000" y2="312" />
        <line x1="500" y1="0" x2="500" y2="625" />
        <line x1="120" y1="0" x2="880" y2="625" />
        <line x1="880" y1="0" x2="120" y2="625" />
      </g>

      {era === 'second_age_numenor' && (
        <g>
          {/* Star-Shaped Island of Elenna (Númenor) */}
          <path
            d="M500 58
               C525 110, 560 155, 620 198
               C695 190, 795 182, 868 232
               C815 282, 745 308, 725 316
               C745 340, 775 395, 792 478
               C725 505, 645 485, 588 455
               C545 478, 520 515, 495 552
               C462 500, 422 470, 388 455
               C330 492, 255 512, 208 485
               C235 415, 275 370, 298 345
               C235 315, 172 282, 145 238
               C218 195, 315 192, 382 198
               C435 152, 472 108, 500 58 Z"
            fill="url(#land-tint)"
            stroke="#5C4A2E"
            strokeWidth="2.4"
          />
          {/* Inner Shore Ripple */}
          <path
            d="M500 50 C528 106, 565 150, 625 192 C700 182, 804 176, 879 230 C824 286, 752 313, 733 320 C754 344, 785 400, 802 485 C731 515, 648 494, 588 463 C545 487, 520 525, 495 562 C460 508, 420 478, 385 464 C327 501, 248 521, 198 492 C226 420, 265 374, 288 348 C225 318, 160 284, 134 236 C210 189, 310 186, 378 192 C432 146, 470 102, 500 50 Z"
            fill="none"
            stroke="#4A6B78"
            strokeWidth="1.2"
            strokeOpacity="0.45"
            strokeDasharray="4 4"
          />

          {/* Rivers: Siril & Nunduin */}
          <path
            d="M500 295 C504 345, 492 400, 474 468"
            fill="none"
            stroke="#2E5B78"
            strokeWidth={showDetailContours ? '2.4' : '1.7'}
          />
          <path
            d="M482 292 C430 315, 365 332, 322 338"
            fill="none"
            stroke="#2E5B78"
            strokeWidth={showDetailContours ? '2.2' : '1.5'}
          />

          {/* Central Sacred Mountain Meneltarma */}
          <g transform="translate(500,294)">
            <polygon points="0,-28 -22,12 22,12" fill="#9E7E52" stroke="#4D3B23" strokeWidth="1.5" />
            <polygon points="0,-28 -7,-8 8,-8" fill="#F8F3E6" fillOpacity="0.82" />
            {showDetailContours && (
              <circle cx="0" cy="0" r="38" fill="none" stroke="#6E5738" strokeWidth="0.9" strokeDasharray="3 3" />
            )}
          </g>

          {/* Regional Hills & Royal Road */}
          {showDetailContours && (
            <>
              <path
                d="M242 256 L500 294 L610 300 L720 312"
                fill="none"
                stroke="#6E4E2E"
                strokeWidth="1.6"
                strokeDasharray="6 4"
              />
              <g fill="#6B7B47" fillOpacity="0.35">
                <ellipse cx="685" cy="445" rx="45" ry="22" />
                <ellipse cx="305" cy="360" rx="34" ry="18" />
              </g>
            </>
          )}
          {showMicroHachures && (
            <g stroke="#5B462B" strokeWidth="1" strokeOpacity="0.55">
              <path d="M475 118 l12 -18 l12 18 M502 124 l10 -15 l10 15" fill="none" />
              <path d="M295 450 l12 -16 l12 16 M318 456 l10 -14 l10 14" fill="none" />
            </g>
          )}
        </g>
      )}

      {era === 'first_age_beleriand' && (
        <g>
          {/* Beleriand Landmass + Northern Wastes */}
          <path
            d="M110 42 L910 42 L910 580 L610 580
               C565 555, 515 538, 465 542
               C410 546, 372 528, 345 498
               C312 525, 252 530, 208 492
               C170 460, 145 420, 152 372
               C125 322, 118 258, 128 205
               C112 150, 110 95, 110 42 Z"
            fill="url(#land-tint)"
            stroke="#5C4A2E"
            strokeWidth="2.2"
          />
          {/* Isle of Balar */}
          <path
            d="M282 520 C308 510, 336 520, 332 544 C324 562, 286 558, 276 538 Z"
            fill="url(#land-tint)"
            stroke="#5C4A2E"
            strokeWidth="1.8"
          />
          {/* Great Bay of Balar / Coastline Highlight */}
          <path
            d="M110 520 Q235 585 360 562"
            fill="none"
            stroke="#4A6B78"
            strokeWidth="1"
            strokeOpacity="0.4"
            strokeDasharray="4 4"
          />

          {/* Ered Engrin (Iron Mountains) & Thangorodrim in North */}
          <g fill="#8B6F47" stroke="#4D3B23" strokeWidth="1.2">
            <path d="M160 88 L200 58 L240 88 L280 56 L325 88 L375 55 L440 42 L495 88 L555 55 L615 88 L675 58 L735 88 L795 60 L845 88" fill="none" strokeWidth="2.5" />
            <polygon points="415,88 440,36 465,88" fill="#5B4136" />
            <polygon points="445,88 468,45 490,88" fill="#6D4B3B" />
            <polygon points="390,88 412,48 432,88" fill="#6D4B3B" />
          </g>

          {/* Ered Wethrin & Echoriath (Encircling Mountains of Gondolin) */}
          <path
            d="M195 215 Q285 182 365 210"
            fill="none"
            stroke="#5C4A2E"
            strokeWidth="3"
          />
          <ellipse
            cx="490"
            cy="206"
            rx="46"
            ry="32"
            fill="#DFD6AD"
            stroke="#5C4A2E"
            strokeWidth="2.4"
            strokeDasharray={showDetailContours ? 'none' : '4 2'}
          />

          {/* Ered Luin (Eastern Border) */}
          <path
            d="M785 170 L812 245 L795 335 L825 420 L810 515"
            fill="none"
            stroke="#5C4A2E"
            strokeWidth="3.2"
          />

          {/* Forests: Doriath (Neldoreth/Region) & Taur-im-Duinath */}
          <g fill="#6B7B47" fillOpacity="0.34" stroke="#536336" strokeWidth="0.9">
            <ellipse cx="520" cy="312" rx="76" ry="52" />
            <ellipse cx="385" cy="308" rx="34" ry="26" />
            <ellipse cx="565" cy="458" rx="52" ry="34" />
          </g>

          {/* Sirion & Gelion + Ossiriand Tributaries */}
          <g fill="none" stroke="#2E5B78" strokeWidth={showDetailContours ? '2.4' : '1.8'}>
            <path d="M430 168 C450 225, 460 300, 440 381 C405 462, 360 515, 360 528" />
            <path d="M720 168 C740 262, 730 362, 690 456 C650 510, 620 538, 620 538" />
            {showDetailContours && (
              <>
                <path d="M792 270 L734 295" strokeWidth="1.2" />
                <path d="M798 315 L732 342" strokeWidth="1.2" />
                <path d="M804 358 L724 388" strokeWidth="1.2" />
                <path d="M808 400 L712 426" strokeWidth="1.2" />
                <path d="M802 444 L696 462" strokeWidth="1.2" />
                <path d="M445 310 C400 315, 355 342, 340 362" strokeWidth="1.4" />
              </>
            )}
          </g>
        </g>
      )}

      {era === 'aman_valinor' && (
        <g>
          {/* Western Coast of Aman & Outer Sea Ekkaia */}
          <path
            d="M70 40 L515 40
               C545 105, 595 162, 650 225
               C685 268, 675 315, 625 335
               C582 352, 565 405, 608 455
               C645 498, 635 555, 595 595
               L70 595 Z"
            fill="url(#land-tint)"
            stroke="#5C4A2E"
            strokeWidth="2.4"
          />

          {/* Helcaraxë Ice Bridge in Far Northeast */}
          <path
            d="M520 40 L895 40 L875 112 L755 128 L665 98 L560 88 Z"
            fill="#EAE9E2"
            fillOpacity="0.86"
            stroke="#6C7C85"
            strokeWidth="1.6"
            strokeDasharray="5 3"
          />

          {/* Tol Eressëa in Bay of Eldamar */}
          <path
            d="M748 250 C786 244, 818 272, 810 312 C800 352, 756 364, 738 332 C725 302, 728 262, 748 250 Z"
            fill="url(#land-tint)"
            stroke="#5C4A2E"
            strokeWidth="2"
          />

          {/* Pelóri Mountains Spine with Calacirya Pass */}
          <path
            d="M445 78 L465 148 L475 215 L452 268"
            fill="none"
            stroke="#5C4A2E"
            strokeWidth="4"
          />
          <path
            d="M442 315 L458 388 L495 462 L528 545"
            fill="none"
            stroke="#5C4A2E"
            strokeWidth="4"
          />
          {/* Taniquetil Peak */}
          <polygon points="440,275 416,320 464,320" fill="#8C7352" stroke="#4D3B23" strokeWidth="1.6" />
          <polygon points="440,275 430,295 450,295" fill="#FBF9F5" fillOpacity="0.88" />

          {/* Valmar & Gardens of Lórien */}
          {showDetailContours && (
            <>
              <circle cx="280" cy="312" r="24" fill="#F8F3E4" fillOpacity="0.6" stroke="#8C6D3F" strokeWidth="1.2" strokeDasharray="3 3" />
              <ellipse cx="320" cy="400" rx="54" ry="30" fill="#6B7B47" fillOpacity="0.32" stroke="#536336" strokeWidth="0.9" />
            </>
          )}
        </g>
      )}

      {/* Compass Rose Cartouche */}
      <g transform="translate(88, 536)" opacity="0.82">
        <circle cx="0" cy="0" r="34" fill="#EFE4C7" fillOpacity="0.72" stroke="#6E5738" strokeWidth="1.2" />
        <polygon points="0,-28 5,-5 0,0 -5,-5" fill="#7C2D12" />
        <polygon points="0,28 5,5 0,0 -5,5" fill="#5C4A2E" />
        <polygon points="28,0 5,5 0,0 5,-5" fill="#5C4A2E" />
        <polygon points="-28,0 -5,5 0,0 -5,-5" fill="#5C4A2E" />
        <text x="0" y="-38" textAnchor="middle" fontSize="10" fill="#4D3B23" fontWeight="bold">
          شمال (N)
        </text>
      </g>
    </svg>
  );
};
