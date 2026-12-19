import React, { useEffect, useRef } from 'react';

interface JarvisVisualizerProps {
  analyser: AnalyserNode | null;
  inputAnalyser: AnalyserNode | null;
  isActive: boolean;
}

const JarvisVisualizer: React.FC<JarvisVisualizerProps> = ({
  analyser,
  inputAnalyser,
  isActive,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;
    const outLen = analyser ? analyser.frequencyBinCount : 512;
    const inLen = inputAnalyser ? inputAnalyser.frequencyBinCount : 512;
    const dataArray = new Uint8Array(outLen);
    const inputDataArray = new Uint8Array(inLen);

    const draw = () => {
      if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
        canvas.width = canvas.clientWidth || 280;
        canvas.height = canvas.clientHeight || 280;
      }

      const { width, height } = canvas;
      const centerX = width / 2;
      const centerY = height / 2;
      const maxRadius = Math.min(width, height) / 2.2;

      ctx.clearRect(0, 0, width, height);

      let average = 0;
      let inputAverage = 0;

      if (isActive) {
        if (analyser) {
          analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < outLen; i++) sum += dataArray[i];
          average = sum / outLen;
        }

        if (inputAnalyser) {
          inputAnalyser.getByteFrequencyData(inputDataArray);
          let sum = 0;
          for (let i = 0; i < inLen; i++) sum += inputDataArray[i];
          inputAverage = sum / inLen;
        }
      } else {
        const time = Date.now() / 1800;
        average = 8 + Math.sin(time) * 4;
      }

      const useInput = inputAverage * 1.4 > average;
      const combinedAverage = Math.max(average, inputAverage * 1.4);
      const intensity = Math.min(1, combinedAverage / 46);

      ctx.globalCompositeOperation = 'screen';

      // Core Glow
      const coreGradient = ctx.createRadialGradient(
        centerX,
        centerY,
        0,
        centerX,
        centerY,
        maxRadius * (0.72 + intensity * 0.18)
      );
      coreGradient.addColorStop(0, `rgba(255, 255, 255, ${0.9 + intensity * 0.1})`);
      coreGradient.addColorStop(0.25, `rgba(186, 230, 253, ${0.8 + intensity * 0.2})`);
      coreGradient.addColorStop(0.55, `rgba(56, 189, 248, ${0.4 + intensity * 0.45})`);
      coreGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');

      ctx.fillStyle = coreGradient;
      ctx.beginPath();
      ctx.arc(centerX, centerY, maxRadius * 0.9, 0, Math.PI * 2);
      ctx.fill();

      // Frequency Spectrum Ring
      const activeBins = useInput ? inputDataArray : dataArray;
      const binCount = 120;
      const radius = maxRadius * 0.56;
      ctx.beginPath();
      for (let i = 0; i <= binCount; i++) {
        const idx = i % binCount;
        const rad = (idx / binCount) * Math.PI * 2;
        const binIndex = Math.floor((idx / binCount) * Math.min(160, activeBins.length));
        const val = isActive ? activeBins[binIndex] : 0;
        const r = radius + (val / 255) * 32;
        const x = centerX + Math.cos(rad) * r;
        const y = centerY + Math.sin(rad) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = useInput
        ? `rgba(134, 239, 172, ${0.45 + intensity * 0.5})`
        : `rgba(125, 211, 252, ${0.45 + intensity * 0.5})`;
      ctx.lineWidth = 2;
      ctx.shadowBlur = 12;
      ctx.shadowColor = useInput ? '#4ade80' : '#38bdf8';
      ctx.stroke();
      ctx.shadowBlur = 0;

      animationId = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [analyser, inputAnalyser, isActive]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full absolute inset-0 z-10 pointer-events-none"
    />
  );
};

export default JarvisVisualizer;
