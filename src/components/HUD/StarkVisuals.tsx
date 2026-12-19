import React from 'react';

export function SystemHealthGauge({ percent = 100 }: { percent?: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke="rgba(56, 189, 248, 0.2)"
            strokeWidth="2.5"
          />
          <circle
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.5"
            strokeDasharray="170"
            strokeDashoffset={170 - (170 * percent) / 100}
            transform="rotate(-90 32 32)"
            className="drop-shadow-[0_0_6px_#38bdf8]"
          />
          <polyline
            points="14,32 22,32 26,22 30,42 34,26 38,36 42,32 50,32"
            fill="none"
            stroke="#7dd3fc"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <div className="flex flex-col leading-none">
        <span className="text-3xl font-bold text-white tracking-wider tabular-nums drop-shadow-[0_0_10px_rgba(56,189,248,0.6)]">
          {percent}%
        </span>
        <span className="text-[10px] tracking-[0.2em] text-sky-400/80 mt-1">
          SYSTEM HEALTH
        </span>
      </div>

      <div className="relative w-14 h-14 shrink-0">
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle
            cx="32"
            cy="32"
            r="26"
            fill="none"
            stroke="rgba(56, 189, 248, 0.25)"
            strokeWidth="1.5"
            strokeDasharray="6 4"
            className="origin-center animate-[spin_18s_linear_infinite]"
          />
          <circle
            cx="32"
            cy="32"
            r="19"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="3"
            strokeDasharray="45 18"
            className="origin-center animate-[spin_10s_linear_infinite_reverse]"
          />
          <circle
            cx="32"
            cy="32"
            r="11"
            fill="none"
            stroke="#7dd3fc"
            strokeWidth="1.5"
            strokeDasharray="16 8"
          />
        </svg>
      </div>
    </div>
  );
}

export function Mark85SuitBlueprint({ compact = false }: { compact?: boolean }) {
  return (
    <svg
      viewBox="0 0 140 260"
      className={`${compact ? 'w-20 h-36' : 'w-28 h-48'} drop-shadow-[0_0_10px_rgba(56,189,248,0.65)]`}
    >
      {/* Holo Pedestal */}
      {compact && (
        <g opacity="0.85">
          <ellipse cx="70" cy="242" rx="44" ry="10" fill="none" stroke="#38bdf8" strokeWidth="1.5" />
          <ellipse cx="70" cy="242" rx="28" ry="6" fill="rgba(56,189,248,0.16)" stroke="#7dd3fc" strokeWidth="1" />
        </g>
      )}
      {/* Helmet & Neck */}
      <path
        d="M58,28 C58,14 82,14 82,28 L80,46 L70,52 L60,46 Z"
        fill="rgba(56,189,248,0.14)"
        stroke="#7dd3fc"
        strokeWidth="1.5"
      />
      <line x1="63" y1="30" x2="68" y2="31" stroke="#e0f2fe" strokeWidth="2" />
      <line x1="72" y1="31" x2="77" y2="30" stroke="#e0f2fe" strokeWidth="2" />
      {/* Shoulders & Torso */}
      <path
        d="M34,64 L54,54 L86,54 L106,64 L96,120 L86,142 L54,142 L44,120 Z"
        fill="rgba(56,189,248,0.12)"
        stroke="#38bdf8"
        strokeWidth="1.5"
      />
      {/* Chest Armor Lines */}
      <path d="M50,62 L70,74 L90,62" fill="none" stroke="#7dd3fc" strokeWidth="1" />
      <path d="M54,104 L70,116 L86,104" fill="none" stroke="#38bdf8" strokeWidth="1" />
      {/* Chest Arc Reactor */}
      <circle cx="70" cy="86" r="9" fill="rgba(186,230,253,0.4)" stroke="#e0f2fe" strokeWidth="1.6" />
      <circle cx="70" cy="86" r="4" fill="#e0f2fe" />
      {/* Left & Right Arms */}
      <path
        d="M34,64 L22,102 L26,144 L36,144 L42,106 L46,82"
        fill="rgba(56,189,248,0.1)"
        stroke="#38bdf8"
        strokeWidth="1.3"
      />
      <path
        d="M106,64 L118,102 L114,144 L104,144 L98,106 L94,82"
        fill="rgba(56,189,248,0.1)"
        stroke="#38bdf8"
        strokeWidth="1.3"
      />
      {/* Palm Repulsors */}
      <circle cx="30" cy="146" r="3" fill="#7dd3fc" />
      <circle cx="110" cy="146" r="3" fill="#7dd3fc" />
      {/* Pelvis */}
      <path
        d="M54,142 L86,142 L88,162 L70,172 L52,162 Z"
        fill="rgba(56,189,248,0.14)"
        stroke="#38bdf8"
        strokeWidth="1.3"
      />
      {/* Legs */}
      <path
        d="M52,162 L46,204 L48,238 L62,238 L66,202 L68,172"
        fill="rgba(56,189,248,0.12)"
        stroke="#38bdf8"
        strokeWidth="1.4"
      />
      <path
        d="M88,162 L94,204 L92,238 L78,238 L74,202 L72,172"
        fill="rgba(56,189,248,0.12)"
        stroke="#38bdf8"
        strokeWidth="1.4"
      />
      {/* Knee Joints */}
      <line x1="48" y1="202" x2="64" y2="202" stroke="#7dd3fc" strokeWidth="1.4" />
      <line x1="76" y1="202" x2="92" y2="202" stroke="#7dd3fc" strokeWidth="1.4" />
    </svg>
  );
}

export function VehicleAndChopperHolo() {
  return (
    <div className="flex flex-col items-end gap-5 opacity-85 pointer-events-none select-none">
      {/* Helicopter Blueprint */}
      <svg viewBox="0 0 180 90" className="w-32 h-16 drop-shadow-[0_0_8px_rgba(56,189,248,0.5)]">
        <line x1="25" y1="18" x2="145" y2="18" stroke="#7dd3fc" strokeWidth="1.5" />
        <line x1="85" y1="18" x2="85" y2="30" stroke="#38bdf8" strokeWidth="2" />
        <path
          d="M55,44 C55,30 85,26 108,32 L152,38 L164,26 L168,26 L164,44 L152,46 L112,56 C92,62 60,60 55,44 Z"
          fill="rgba(56,189,248,0.14)"
          stroke="#38bdf8"
          strokeWidth="1.3"
        />
        <path d="M64,34 L82,34 L80,45 L62,45 Z" fill="rgba(186,230,253,0.2)" stroke="#7dd3fc" strokeWidth="1" />
        <line x1="65" y1="60" x2="60" y2="70" stroke="#38bdf8" strokeWidth="1.3" />
        <line x1="100" y1="60" x2="104" y2="70" stroke="#38bdf8" strokeWidth="1.3" />
        <line x1="48" y1="70" x2="116" y2="70" stroke="#7dd3fc" strokeWidth="1.6" />
        <circle cx="164" cy="34" r="7" fill="none" stroke="#7dd3fc" strokeWidth="1" strokeDasharray="3 2" />
      </svg>

      {/* Vehicle Blueprint */}
      <svg viewBox="0 0 180 76" className="w-32 h-14 drop-shadow-[0_0_8px_rgba(56,189,248,0.5)]">
        <path
          d="M16,46 L26,34 L58,28 L96,20 L134,26 L158,36 L164,48 L150,52 L30,52 Z"
          fill="rgba(56,189,248,0.14)"
          stroke="#38bdf8"
          strokeWidth="1.3"
        />
        <path d="M62,28 L94,22 L124,28 L120,36 L58,36 Z" fill="rgba(186,230,253,0.18)" stroke="#7dd3fc" strokeWidth="1" />
        <circle cx="48" cy="52" r="10" fill="#020a16" stroke="#7dd3fc" strokeWidth="1.5" />
        <circle cx="48" cy="52" r="4" fill="none" stroke="#38bdf8" strokeWidth="1" />
        <circle cx="132" cy="52" r="10" fill="#020a16" stroke="#7dd3fc" strokeWidth="1.5" />
        <circle cx="132" cy="52" r="4" fill="none" stroke="#38bdf8" strokeWidth="1" />
        <line x1="8" y1="64" x2="170" y2="64" stroke="rgba(56,189,248,0.35)" strokeWidth="1" />
      </svg>
    </div>
  );
}

export function HoloGlobe() {
  return (
    <svg viewBox="0 0 100 100" className="w-16 h-16 drop-shadow-[0_0_10px_rgba(56,189,248,0.55)]">
      <circle cx="50" cy="50" r="38" fill="rgba(56,189,248,0.08)" stroke="#38bdf8" strokeWidth="1.4" />
      <ellipse cx="50" cy="50" rx="18" ry="38" fill="none" stroke="#7dd3fc" strokeWidth="1" opacity="0.7" />
      <ellipse cx="50" cy="50" rx="38" ry="14" fill="none" stroke="#7dd3fc" strokeWidth="1" opacity="0.7" />
      <line x1="12" y1="50" x2="88" y2="50" stroke="#38bdf8" strokeWidth="0.9" opacity="0.6" />
      <line x1="50" y1="12" x2="50" y2="88" stroke="#38bdf8" strokeWidth="0.9" opacity="0.6" />
      <circle cx="38" cy="40" r="2.5" fill="#bae6fd" />
      <circle cx="66" cy="56" r="2" fill="#38bdf8" />
    </svg>
  );
}

export function TargetingRadar({ active = true }: { active?: boolean }) {
  return (
    <div className="relative w-24 h-24 shrink-0">
      <svg viewBox="0 0 100 100" className="w-full h-full">
        <circle cx="50" cy="50" r="45" fill="rgba(56,189,248,0.05)" stroke="rgba(56,189,248,0.45)" strokeWidth="1.5" />
        <circle cx="50" cy="50" r="32" fill="none" stroke="rgba(56,189,248,0.28)" strokeWidth="1" />
        <circle cx="50" cy="50" r="18" fill="none" stroke="rgba(56,189,248,0.28)" strokeWidth="1" />
        <line x1="50" y1="5" x2="50" y2="95" stroke="rgba(56,189,248,0.25)" strokeWidth="1" />
        <line x1="5" y1="50" x2="95" y2="50" stroke="rgba(56,189,248,0.25)" strokeWidth="1" />
        {/* Blips */}
        <circle cx="68" cy="34" r="2.5" fill="#7dd3fc" />
        <circle cx="34" cy="64" r="2" fill="#38bdf8" />
        <circle cx="50" cy="50" r="2.5" fill="#e0f2fe" />
      </svg>
      {active && (
        <div className="absolute inset-1 rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,transparent_285deg,rgba(56,189,248,0.38)_360deg)] animate-[spin_3.2s_linear_infinite] pointer-events-none" />
      )}
    </div>
  );
}
