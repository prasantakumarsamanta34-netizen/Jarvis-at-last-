import React from 'react';

interface ArcReactorProps {
  children: React.ReactNode;
  isActive: boolean;
  isSpeaking?: boolean;
}

export default function ArcReactor({
  children,
  isActive,
  isSpeaking = false,
}: ArcReactorProps) {
  const segments = 12;

  return (
    <div className="relative w-[270px] h-[270px] sm:w-[320px] sm:h-[320px] xl:w-[360px] xl:h-[360px] flex items-center justify-center transition-all duration-500 select-none">
      {/* Outer Ambient Halo */}
      <div
        className={`absolute inset-[-26px] rounded-full bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.28)_0%,rgba(14,165,233,0.08)_48%,transparent_72%)] blur-2xl pointer-events-none transition-opacity duration-500 ${
          isActive ? (isSpeaking ? 'opacity-100' : 'opacity-80') : 'opacity-40'
        }`}
      ></div>

      {/* Outermost Calibrated Tick Ring */}
      <svg
        viewBox="0 0 400 400"
        className={`absolute inset-[-14px] w-[calc(100%+28px)] h-[calc(100%+28px)] pointer-events-none ${
          isActive ? 'animate-[spin_45s_linear_infinite]' : ''
        }`}
      >
        <circle
          cx="200"
          cy="200"
          r="194"
          fill="none"
          stroke="rgba(56, 189, 248, 0.3)"
          strokeWidth="1.5"
        />
        <circle
          cx="200"
          cy="200"
          r="184"
          fill="none"
          stroke="rgba(125, 211, 252, 0.45)"
          strokeWidth="3"
          strokeDasharray="2 14"
        />
        <circle
          cx="200"
          cy="200"
          r="172"
          fill="none"
          stroke="rgba(56, 189, 248, 0.5)"
          strokeWidth="2"
          strokeDasharray="48 16 12 16"
        />
      </svg>

      {/* Primary Housing Ring */}
      <div className="absolute inset-1 rounded-full border-[5px] border-sky-900/80 bg-[#020b18]/80 shadow-[inset_0_0_32px_rgba(56,189,248,0.28),0_0_30px_rgba(14,165,233,0.25)]"></div>

      {/* Counter-Rotating Precision Mechanical Ring */}
      <div
        className={`absolute inset-4 rounded-full border-[2px] border-sky-400/35 border-dashed ${
          isActive ? 'animate-[spin_22s_linear_infinite_reverse]' : ''
        }`}
      ></div>

      {/* 12 Illuminated Reactor Coils (Matching Photo) */}
      <svg
        viewBox="0 0 360 360"
        className={`absolute inset-0 w-full h-full pointer-events-none ${
          isActive ? 'animate-[spin_36s_linear_infinite]' : ''
        }`}
      >
        {Array.from({ length: segments }).map((_, i) => {
          const angle = (i * 360) / segments;
          return (
            <g key={i} transform={`rotate(${angle} 180 180)`}>
              {/* Outer Fin */}
              <rect
                x="170"
                y="22"
                width="20"
                height="26"
                rx="2"
                fill={isActive ? 'rgba(56, 189, 248, 0.35)' : 'rgba(56, 189, 248, 0.16)'}
                stroke="#7dd3fc"
                strokeWidth="1.2"
              />
              {/* Glowing Inner Coil Block */}
              <rect
                x="167"
                y="58"
                width="26"
                height="32"
                rx="3"
                fill={isActive ? 'rgba(125, 211, 252, 0.68)' : 'rgba(56, 189, 248, 0.32)'}
                stroke="#e0f2fe"
                strokeWidth="1.2"
                className="drop-shadow-[0_0_8px_rgba(56,189,248,0.9)]"
              />
            </g>
          );
        })}
      </svg>

      {/* Inner Containment Ring */}
      <div
        className={`absolute inset-[24%] rounded-full border-[3px] border-sky-300/60 shadow-[0_0_24px_rgba(56,189,248,0.65)] ${
          isActive ? 'animate-[spin_10s_linear_infinite]' : ''
        }`}
      >
        <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-3 h-2 bg-sky-200 rounded-full shadow-[0_0_8px_#fff]"></div>
        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-3 h-2 bg-sky-200 rounded-full shadow-[0_0_8px_#fff]"></div>
      </div>

      {/* Audio-Reactive Palladium Visualizer Canvas */}
      <div className="absolute inset-[14%] z-10 flex items-center justify-center">
        <div className="relative w-full h-full">{children}</div>
      </div>

      {/* Radiant Core Glow */}
      <div
        className={`absolute inset-[34%] rounded-full bg-[radial-gradient(circle_at_center,#ffffff_0%,#bae6fd_30%,#38bdf8_65%,transparent_100%)] blur-sm pointer-events-none transition-all duration-300 ${
          isActive ? (isSpeaking ? 'opacity-90 scale-105' : 'opacity-75') : 'opacity-45'
        }`}
      ></div>
    </div>
  );
}
