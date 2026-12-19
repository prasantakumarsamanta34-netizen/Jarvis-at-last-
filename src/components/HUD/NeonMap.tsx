import React, { useEffect, useState } from 'react';

export default function NeonMap() {
  const [targets, setTargets] = useState<{ id: number; x: number; y: number }[]>([]);

  useEffect(() => {
    const initialTargets = Array.from({ length: 5 }).map((_, i) => ({
      id: i,
      x: Math.random() * 100,
      y: Math.random() * 100,
    }));
    setTargets(initialTargets);

    const interval = setInterval(() => {
      setTargets((prev) =>
        prev.map((t) => ({
          ...t,
          x: (t.x + (Math.random() - 0.5) * 2 + 100) % 100,
          y: (t.y + (Math.random() - 0.5) * 2 + 100) % 100,
        }))
      );
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="relative w-full h-full bg-[#050a10] overflow-hidden rounded-sm border border-cyan-900/30">
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'linear-gradient(rgba(6, 182, 212, 0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(6, 182, 212, 0.3) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      ></div>

      <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-40">
        <path
          d="M 0 50 Q 50 20 100 50 T 200 50 T 300 80"
          stroke="#06b6d4"
          strokeWidth="2"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M 50 0 L 50 100"
          stroke="#06b6d4"
          strokeWidth="1"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M 200 0 L 200 100"
          stroke="#06b6d4"
          strokeWidth="1"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d="M 0 80 L 300 20"
          stroke="#06b6d4"
          strokeWidth="1"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      {targets.map((t) => (
        <div
          key={t.id}
          className="absolute w-2 h-2 bg-cyan-400 rounded-full shadow-[0_0_10px_#06b6d4] transition-all duration-1000 ease-linear"
          style={{ left: `${t.x}%`, top: `${t.y}%` }}
        >
          <div className="absolute -inset-2 border border-cyan-500/30 rounded-full animate-ping"></div>
        </div>
      ))}

      <div className="absolute inset-[-50%] w-[200%] h-[200%] bg-[conic-gradient(from_0deg,transparent_0deg,transparent_300deg,rgba(6,182,212,0.1)_360deg)] animate-[spin_4s_linear_infinite] pointer-events-none origin-center"></div>

      <div className="absolute top-2 left-2 text-[10px] text-cyan-500 font-mono bg-black/60 px-2 py-1 border border-cyan-900/50">
        <div>LAT: 34.0522 N</div>
        <div>LNG: 118.2437 W</div>
      </div>

      <div className="absolute bottom-2 right-2 text-[10px] text-cyan-500 font-mono bg-black/60 px-2 py-1 border border-cyan-900/50 flex items-center gap-2">
        <div className="w-2 h-2 bg-cyan-500 rounded-full animate-pulse"></div>
        <span>LIVE TRACKING</span>
      </div>

      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="w-4 h-4 border border-cyan-400/50 rounded-full flex items-center justify-center">
          <div className="w-1 h-1 bg-cyan-400 rounded-full"></div>
        </div>
      </div>
    </div>
  );
}
