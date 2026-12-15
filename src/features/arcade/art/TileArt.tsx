import { useId, type ReactElement } from 'react';
import type { GameId } from '../catalog';

/* Illustrations for the game tiles, carried over from the old casino page. */

const ART: Record<GameId, (u: string) => ReactElement> = {
  twentyone: (u) => (
    <>
      <defs>
        <linearGradient id={`${u}-a21-card`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fffdf4" />
          <stop offset="1" stopColor="#e8d9ed" />
        </linearGradient>
        <linearGradient id={`${u}-a21-accent`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#ffd0e8" />
          <stop offset="1" stopColor="#b9b5ff" />
        </linearGradient>
      </defs>
      <ellipse cx="141" cy="145" rx="91" ry="8" fill="#050711" opacity=".45" />
      <g transform="translate(66 34) rotate(-15 34 48)">
        <rect width="67" height="94" rx="9" fill={`url(#${u}-a21-card)`} stroke="#fff" strokeOpacity=".55" />
        <text x="10" y="24" fill="#b34568" fontSize="19" fontFamily="Georgia" fontWeight="bold">
          A
        </text>
        <text x="32" y="66" fill="#b34568" fontSize="35" textAnchor="middle" fontFamily="Georgia">
          ♠
        </text>
      </g>
      <g transform="translate(107 22) rotate(2 34 48)">
        <rect width="67" height="94" rx="9" fill={`url(#${u}-a21-accent)`} stroke="#fff" strokeOpacity=".8" />
        <text x="10" y="24" fill="#4d2d68" fontSize="19" fontFamily="Georgia" fontWeight="bold">
          7
        </text>
        <text x="33" y="66" fill="#4d2d68" fontSize="35" textAnchor="middle" fontFamily="Georgia">
          ♦
        </text>
      </g>
      <g transform="translate(150 34) rotate(15 34 48)">
        <rect width="67" height="94" rx="9" fill={`url(#${u}-a21-card)`} stroke="#fff" strokeOpacity=".55" />
        <text x="10" y="24" fill="#294e69" fontSize="19" fontFamily="Georgia" fontWeight="bold">
          K
        </text>
        <text x="33" y="66" fill="#294e69" fontSize="35" textAnchor="middle" fontFamily="Georgia">
          ♣
        </text>
      </g>
      <path d="M28 125h224" stroke="#f8c5e4" strokeOpacity=".35" strokeWidth="1" />
      <circle cx="28" cy="125" r="2" fill="#f8c5e4" />
      <circle cx="252" cy="125" r="2" fill="#f8c5e4" />
    </>
  ),
  dice: (u) => (
    <>
      <defs>
        <linearGradient id={`${u}-flux-top`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#f6ffff" />
          <stop offset="1" stopColor="#a7dfe8" />
        </linearGradient>
        <linearGradient id={`${u}-flux-side`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#b7a8f4" />
          <stop offset="1" stopColor="#667bbf" />
        </linearGradient>
      </defs>
      <ellipse cx="144" cy="141" rx="91" ry="9" fill="#06111d" opacity=".5" />
      <g transform="translate(39 58) rotate(-13 43 43)">
        <rect x="4" y="9" width="76" height="76" rx="15" fill="#5577a1" opacity=".7" />
        <rect width="76" height="76" rx="15" fill={`url(#${u}-flux-top)`} stroke="#fff" strokeOpacity=".8" />
        <g fill="#233d59">
          <circle cx="21" cy="21" r="5" />
          <circle cx="55" cy="21" r="5" />
          <circle cx="38" cy="38" r="5" />
          <circle cx="21" cy="55" r="5" />
          <circle cx="55" cy="55" r="5" />
        </g>
      </g>
      <g transform="translate(103 27) rotate(8 43 43)">
        <rect x="5" y="8" width="80" height="80" rx="16" fill="#425c91" opacity=".72" />
        <rect
          width="80"
          height="80"
          rx="16"
          fill={`url(#${u}-flux-side)`}
          stroke="#e6e1ff"
          strokeOpacity=".85"
        />
        <g fill="#fff">
          <circle cx="22" cy="22" r="5" />
          <circle cx="58" cy="22" r="5" />
          <circle cx="22" cy="58" r="5" />
          <circle cx="58" cy="58" r="5" />
        </g>
      </g>
      <g transform="translate(171 58) rotate(15 38 38)">
        <rect x="4" y="7" width="72" height="72" rx="15" fill="#926e42" opacity=".62" />
        <rect width="72" height="72" rx="15" fill="#f4d29d" stroke="#fff4dd" strokeOpacity=".9" />
        <g fill="#4d3b36">
          <circle cx="19" cy="19" r="5" />
          <circle cx="53" cy="19" r="5" />
          <circle cx="36" cy="36" r="5" />
          <circle cx="19" cy="53" r="5" />
          <circle cx="53" cy="53" r="5" />
        </g>
      </g>
    </>
  ),
  memory: (u) => (
    <>
      <defs>
        <linearGradient id={`${u}-pair-back`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fbe3b8" />
          <stop offset="1" stopColor="#d6a7e9" />
        </linearGradient>
      </defs>
      <g transform="translate(55 32) rotate(-10 39 49)">
        <rect
          width="76"
          height="96"
          rx="11"
          fill="#2a2641"
          stroke="#f2bd87"
          strokeOpacity=".8"
          strokeWidth="2"
        />
        <path d="M13 13h50v70H13z" fill="none" stroke="#eec38e" strokeOpacity=".5" />
        <path
          d="M38 25l6 13 14 2-10 10 2 14-12-7-12 7 2-14-10-10 14-2z"
          fill="none"
          stroke="#f6d9b4"
          strokeWidth="2"
        />
      </g>
      <g transform="translate(105 23) rotate(2 39 49)">
        <rect width="76" height="96" rx="11" fill={`url(#${u}-pair-back)`} stroke="#fff0d7" strokeWidth="2" />
        <text x="38" y="65" fill="#684565" fontSize="48" textAnchor="middle" fontFamily="Georgia">
          ✦
        </text>
      </g>
      <g transform="translate(155 32) rotate(11 39 49)">
        <rect
          width="76"
          height="96"
          rx="11"
          fill="#28253e"
          stroke="#d8b3ef"
          strokeOpacity=".8"
          strokeWidth="2"
        />
        <path d="M13 13h50v70H13z" fill="none" stroke="#d8b3ef" strokeOpacity=".5" />
        <text x="38" y="65" fill="#d8b3ef" fontSize="39" textAnchor="middle" fontFamily="Georgia">
          ?
        </text>
      </g>
    </>
  ),
  baccarat: (u) => (
    <>
      <defs>
        <linearGradient id={`${u}-bac-blue`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#e6f5ff" />
          <stop offset="1" stopColor="#98c6ef" />
        </linearGradient>
        <linearGradient id={`${u}-bac-red`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#ffe8ef" />
          <stop offset="1" stopColor="#eea7bd" />
        </linearGradient>
      </defs>
      <ellipse cx="139" cy="144" rx="90" ry="8" fill="#080e1a" opacity=".48" />
      <g transform="translate(55 30) rotate(-14 40 50)">
        <rect width="80" height="100" rx="10" fill={`url(#${u}-bac-blue)`} stroke="#fff" strokeOpacity=".8" />
        <text x="13" y="27" fill="#245b91" fontSize="21" fontFamily="Georgia" fontWeight="bold">
          P
        </text>
        <text x="40" y="73" fill="#245b91" fontSize="42" textAnchor="middle" fontFamily="Georgia">
          ♠
        </text>
      </g>
      <g transform="translate(145 30) rotate(14 40 50)">
        <rect width="80" height="100" rx="10" fill={`url(#${u}-bac-red)`} stroke="#fff" strokeOpacity=".8" />
        <text x="13" y="27" fill="#a63e60" fontSize="21" fontFamily="Georgia" fontWeight="bold">
          B
        </text>
        <text x="40" y="73" fill="#a63e60" fontSize="42" textAnchor="middle" fontFamily="Georgia">
          ♥
        </text>
      </g>
      <circle cx="140" cy="82" r="18" fill="#15243b" stroke="#dcecff" strokeOpacity=".75" />
      <text x="140" y="86" fill="#fff" fontSize="9" textAnchor="middle" fontFamily="monospace">
        VS
      </text>
    </>
  ),
  poker: (u) => (
    <>
      <defs>
        <linearGradient id={`${u}-draw-card`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fffdf6" />
          <stop offset="1" stopColor="#d8e4ec" />
        </linearGradient>
      </defs>
      <ellipse cx="140" cy="144" rx="105" ry="8" fill="#080c1a" opacity=".55" />
      <g transform="translate(33 50) rotate(-23 32 43)">
        <rect width="64" height="89" rx="8" fill={`url(#${u}-draw-card)`} />
        <text x="10" y="23" fill="#ac4265" fontSize="18" fontFamily="Georgia">
          10
        </text>
        <text x="32" y="65" fill="#ac4265" fontSize="35" textAnchor="middle" fontFamily="Georgia">
          ♦
        </text>
      </g>
      <g transform="translate(78 30) rotate(-11 32 43)">
        <rect width="64" height="89" rx="8" fill={`url(#${u}-draw-card)`} />
        <text x="10" y="23" fill="#203f60" fontSize="18" fontFamily="Georgia">
          J
        </text>
        <text x="32" y="65" fill="#203f60" fontSize="35" textAnchor="middle" fontFamily="Georgia">
          ♠
        </text>
      </g>
      <g transform="translate(108 20)">
        <rect width="64" height="89" rx="8" fill="#f2ddff" stroke="#fff" strokeOpacity=".8" />
        <text x="10" y="23" fill="#523575" fontSize="18" fontFamily="Georgia">
          Q
        </text>
        <text x="32" y="65" fill="#523575" fontSize="35" textAnchor="middle" fontFamily="Georgia">
          ♣
        </text>
      </g>
      <g transform="translate(145 30) rotate(11 32 43)">
        <rect width="64" height="89" rx="8" fill={`url(#${u}-draw-card)`} />
        <text x="10" y="23" fill="#ac4265" fontSize="18" fontFamily="Georgia">
          K
        </text>
        <text x="32" y="65" fill="#ac4265" fontSize="35" textAnchor="middle" fontFamily="Georgia">
          ♥
        </text>
      </g>
      <g transform="translate(184 50) rotate(23 32 43)">
        <rect width="64" height="89" rx="8" fill={`url(#${u}-draw-card)`} />
        <text x="10" y="23" fill="#203f60" fontSize="18" fontFamily="Georgia">
          A
        </text>
        <text x="32" y="65" fill="#203f60" fontSize="35" textAnchor="middle" fontFamily="Georgia">
          ♠
        </text>
      </g>
    </>
  ),
  craps: (u) => (
    <>
      <defs>
        <linearGradient id={`${u}-craps-die`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fffaf0" />
          <stop offset="1" stopColor="#dfd4bf" />
        </linearGradient>
      </defs>
      <path d="M20 125Q140 12 260 125" fill="none" stroke="#f2d5a5" strokeOpacity=".35" strokeWidth="2" />
      <path d="M28 139Q140 36 252 139" fill="none" stroke="#f2d5a5" strokeOpacity=".2" strokeWidth="1" />
      <g transform="translate(61 38) rotate(-16 43 43)">
        <rect x="5" y="7" width="86" height="86" rx="16" fill="#a66e4b" opacity=".62" />
        <rect width="86" height="86" rx="16" fill={`url(#${u}-craps-die)`} stroke="#fff" strokeWidth="2" />
        <g fill="#344d50">
          <circle cx="23" cy="23" r="6" />
          <circle cx="63" cy="23" r="6" />
          <circle cx="43" cy="43" r="6" />
          <circle cx="23" cy="63" r="6" />
          <circle cx="63" cy="63" r="6" />
        </g>
      </g>
      <g transform="translate(145 33) rotate(14 43 43)">
        <rect x="5" y="7" width="86" height="86" rx="16" fill="#a66e4b" opacity=".62" />
        <rect width="86" height="86" rx="16" fill="#aee5e6" stroke="#e4ffff" strokeWidth="2" />
        <g fill="#294f61">
          <circle cx="23" cy="23" r="6" />
          <circle cx="63" cy="23" r="6" />
          <circle cx="23" cy="63" r="6" />
          <circle cx="63" cy="63" r="6" />
        </g>
      </g>
    </>
  ),
};

export function TileArt({ game, className }: { game: GameId; className?: string }) {
  // useId can contain characters that are awkward inside url(#…), so keep letters and digits.
  const uid = 'art' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg viewBox="26 12 228 142" focusable="false" aria-hidden className={className}>
      {ART[game](uid)}
    </svg>
  );
}
