import React from 'react';

interface DataGraphProps {
  data: number[];
  color?: string;
  height?: number;
}

export default function DataGraph({
  data,
  color = '#38bdf8',
  height = 50,
}: DataGraphProps) {
  const safeData = data.length >= 2 ? data : [20, 20];
  const max = Math.max(...safeData, 100);
  const min = 0;
  const range = max - min || 1;

  const points = safeData.map((value, index) => {
    const x = (index / (safeData.length - 1)) * 100;
    const y = 100 - ((value - min) / range) * 100;
    return { x, y };
  });

  let d = `M ${points[0].x},${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cp1x = p0.x + (p1.x - p0.x) / 2;
    const cp1y = p0.y;
    const cp2x = p0.x + (p1.x - p0.x) / 2;
    const cp2y = p1.y;
    d += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${p1.x},${p1.y}`;
  }

  const fillD = `${d} L 100,100 L 0,100 Z`;
  const uniqueId = React.useId();

  return (
    <div className="relative w-full overflow-hidden" style={{ height: `${height}px` }}>
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="drop-shadow-[0_0_8px_rgba(56,189,248,0.65)]"
      >
        <defs>
          <linearGradient id={`grad-${uniqueId}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={color} stopOpacity="0.45" />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        <path d={fillD} fill={`url(#grad-${uniqueId})`} />
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <div className="absolute inset-0 border-t border-b border-sky-500/20 flex flex-col justify-between pointer-events-none">
        <div className="border-b border-sky-500/10 w-full h-1/3"></div>
        <div className="border-b border-sky-500/10 w-full h-1/3"></div>
      </div>
    </div>
  );
}
