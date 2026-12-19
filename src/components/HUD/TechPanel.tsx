import React from 'react';

interface TechPanelProps {
  title: string;
  children: React.ReactNode;
  className?: string;
  isActive?: boolean;
  rightLabel?: string;
}

export default function TechPanel({
  title,
  children,
  className = '',
  isActive = true,
  rightLabel,
}: TechPanelProps) {
  return (
    <div
      className={`relative border border-sky-500/30 bg-[#030d1c]/75 backdrop-blur-md px-3.5 py-2.5 overflow-hidden group ${className}`}
    >
      {/* Stark Chamfer Corner Brackets */}
      <div className="absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-sky-400"></div>
      <div className="absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-sky-400"></div>
      <div className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 border-sky-400"></div>
      <div className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-sky-400"></div>

      {/* Header */}
      <div className="flex items-center justify-between mb-2 border-b border-sky-500/20 pb-1">
        <h3 className="text-[11px] font-bold tracking-[0.22em] text-sky-300 uppercase drop-shadow-[0_0_6px_rgba(56,189,248,0.65)]">
          {title}
        </h3>
        <div className="flex items-center gap-2">
          {rightLabel && (
            <span className="text-[9px] font-mono tracking-widest text-sky-400/70 uppercase">
              {rightLabel}
            </span>
          )}
          <div
            className={`w-1.5 h-1.5 rounded-full ${
              isActive ? 'bg-sky-400 shadow-[0_0_6px_#38bdf8]' : 'bg-slate-600'
            }`}
          ></div>
        </div>
      </div>

      {/* Content */}
      <div className="relative z-10 font-mono text-xs text-sky-100/90 h-[calc(100%-26px)]">
        {children}
      </div>

      {/* Subtle Tech Micro-Grid */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.06]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(56, 189, 248, 0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(56, 189, 248, 0.25) 1px, transparent 1px)',
          backgroundSize: '18px 18px',
        }}
      ></div>
    </div>
  );
}
