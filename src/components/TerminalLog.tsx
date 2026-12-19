import React, { useEffect, useRef } from 'react';
import { LogMessage } from '../types';

interface TerminalLogProps {
  logs: LogMessage[];
}

const TerminalLog: React.FC<TerminalLogProps> = ({ logs }) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  return (
    <div className="h-full w-full overflow-y-auto font-mono text-xs p-3 text-sky-300/85 bg-[#020914]/70 border border-sky-500/25 rounded backdrop-blur-sm">
      <div className="mb-2 text-sky-300 font-bold border-b border-sky-500/25 pb-1 tracking-wider">
        SYSTEM_LOGS // LIVE TELEMETRY
      </div>
      <div className="flex flex-col gap-1.5">
        {logs.length === 0 && (
          <div className="text-sky-500/50 py-2">Awaiting neural telemetry...</div>
        )}
        {logs.map((log) => (
          <div
            key={log.id}
            className="flex gap-2 break-words opacity-85 hover:opacity-100 transition-opacity"
          >
            <span className="text-sky-600 whitespace-nowrap">[{log.timestamp}]</span>
            <span
              className={`font-bold shrink-0 ${
                log.source === 'USER'
                  ? 'text-emerald-400'
                  : log.source === 'AI'
                  ? 'text-sky-300'
                  : 'text-amber-400'
              }`}
            >
              {log.source}:
            </span>
            <span className="text-sky-100/90">{log.message}</span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};

export default TerminalLog;
