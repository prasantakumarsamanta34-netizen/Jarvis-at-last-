import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  CameraOff,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Scan,
  SwitchCamera,
  X,
} from 'lucide-react';
import { CameraFacing, VisionScanResult } from '../../types';
import { playAckTick } from '../../utils/soundFx';

export interface VisionHudHandle {
  scanNow: () => Promise<VisionScanResult | null>;
  getLatestResult: () => VisionScanResult | null;
  captureFrame: () => string | null;
}

interface VisionHudProps {
  onClose: () => void;
  onScanUpdate?: (result: VisionScanResult) => void;
  onFrameCapture?: (dataUrl: string) => void;
  isLiveStreaming?: boolean;
  onLog?: (source: 'SYSTEM' | 'USER' | 'AI', message: string) => void;
}

const AUTO_SCAN_INTERVAL_MS = 15000;
const LIVE_FRAME_INTERVAL_MS = 1000;
const MAX_CAPTURE_WIDTH = 512;

export const VisionHud = React.forwardRef<VisionHudHandle, VisionHudProps>(
  function VisionHud({ onClose, onScanUpdate, onFrameCapture, isLiveStreaming = false, onLog }, ref) {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const isScanningRef = useRef(false);
    const mountedRef = useRef(true);
    const latestResultRef = useRef<VisionScanResult | null>(null);
    const onFrameCaptureRef = useRef(onFrameCapture);
    const videoDevicesRef = useRef<MediaDeviceInfo[]>([]);
    const activeDeviceIndexRef = useRef(0);

    useEffect(() => {
      onFrameCaptureRef.current = onFrameCapture;
    }, [onFrameCapture]);

    const [facing, setFacing] = useState<CameraFacing>('environment');
    const [cameraReady, setCameraReady] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [videoAspect, setVideoAspect] = useState<number>(4 / 3);
    const [autoScan, setAutoScan] = useState(false);
    const [isScanning, setIsScanning] = useState(false);
    const [scanError, setScanError] = useState<string | null>(null);
    const [isRateLimited, setIsRateLimited] = useState(false);
    const [result, setResult] = useState<VisionScanResult | null>(null);
    const [hasMultipleCameras, setHasMultipleCameras] = useState(true);
    const hasInitialScannedRef = useRef(false);

    const stopActiveStream = useCallback(() => {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      setCameraReady(false);
    }, []);

    const startCamera = useCallback(
      async (targetFacing: CameraFacing, explicitDeviceId?: string) => {
        stopActiveStream();
        setCameraError(null);
        setScanError(null);

        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError('Camera API unavailable in this browser.');
          return;
        }

        const attemptConstraints: MediaStreamConstraints[] = explicitDeviceId
          ? [
              {
                audio: false,
                video: {
                  deviceId: { exact: explicitDeviceId },
                  width: { ideal: 640 },
                  height: { ideal: 480 },
                },
              },
            ]
          : [
              {
                audio: false,
                video: {
                  facingMode: { exact: targetFacing },
                  width: { ideal: 640 },
                  height: { ideal: 480 },
                },
              },
              {
                audio: false,
                video: {
                  facingMode: { ideal: targetFacing },
                  width: { ideal: 640 },
                  height: { ideal: 480 },
                },
              },
              {
                audio: false,
                video: { width: { ideal: 640 }, height: { ideal: 480 } },
              },
            ];

        let stream: MediaStream | null = null;
        let lastErr: unknown = null;

        for (const constraints of attemptConstraints) {
          try {
            stream = await navigator.mediaDevices.getUserMedia(constraints);
            break;
          } catch (err) {
            lastErr = err;
          }
        }

        if (!mountedRef.current) {
          stream?.getTracks().forEach((t) => t.stop());
          return;
        }

        if (!stream) {
          const msg =
            lastErr instanceof Error && lastErr.name === 'NotAllowedError'
              ? 'Camera permission denied. Allow access to enable Vision.'
              : 'Unable to access camera feed.';
          setCameraError(msg);
          onLog?.('SYSTEM', `Vision error: ${msg}`);
          return;
        }

        streamRef.current = stream;

        // Reflect actual track facing mode if browser exposed it
        const videoTrack = stream.getVideoTracks()[0];
        const settings = videoTrack?.getSettings?.();
        if (settings?.facingMode === 'user' || settings?.facingMode === 'environment') {
          setFacing(settings.facingMode);
        }

        // Update enumerated video devices list for multi-camera switching on desktop
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === 'videoinput');
          videoDevicesRef.current = videoInputs;
          if (videoInputs.length > 0) {
            setHasMultipleCameras(videoInputs.length > 1 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
            const currentId = settings?.deviceId;
            const foundIdx = currentId ? videoInputs.findIndex((d) => d.deviceId === currentId) : -1;
            if (foundIdx >= 0) {
              activeDeviceIndexRef.current = foundIdx;
            }
          }
        } catch {
          // Ignore enumerateDevices errors
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          try {
            await videoRef.current.play();
          } catch {
            // Autoplay promise can reject during rapid switching; onLoadedMetadata handles readiness
          }
        }
      },
      [onLog, stopActiveStream]
    );

    useEffect(() => {
      mountedRef.current = true;
      onLog?.('SYSTEM', 'JARVIS Vision Mode ENABLED (back camera).');
      startCamera('environment');

      return () => {
        mountedRef.current = false;
        stopActiveStream();
        onLog?.('SYSTEM', 'JARVIS Vision Mode DISABLED. Camera released.');
      };
    }, [onLog, startCamera, stopActiveStream]);

    const captureCurrentFrame = useCallback((quality = 0.65): string | null => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        return null;
      }
      if (!captureCanvasRef.current) {
        captureCanvasRef.current = document.createElement('canvas');
      }
      const canvas = captureCanvasRef.current;
      const scale = Math.min(1, MAX_CAPTURE_WIDTH / video.videoWidth);
      const w = Math.max(160, Math.round(video.videoWidth * scale));
      const h = Math.max(120, Math.round(video.videoHeight * scale));
      canvas.width = w;
      canvas.height = h;

      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, w, h);
      return canvas.toDataURL('image/jpeg', quality);
    }, []);

    const performScan = useCallback(async (): Promise<VisionScanResult | null> => {
      const dataUrl = captureCurrentFrame(0.65);
      if (!dataUrl) {
        return latestResultRef.current;
      }
      if (isScanningRef.current) {
        return latestResultRef.current;
      }

      isScanningRef.current = true;
      setIsScanning(true);
      setScanError(null);

      try {
        const controller = new AbortController();
        abortRef.current = controller;

        const res = await fetch('/api/jarvis/vision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: 'image/jpeg',
          }),
          signal: controller.signal,
        });

        const payload = (await res.json()) as Partial<VisionScanResult> & {
          error?: string;
          rateLimited?: boolean;
        };
        if (!res.ok || payload.error) {
          if (res.status === 429 || payload.rateLimited) {
            if (mountedRef.current) {
              setAutoScan(false);
              setIsRateLimited(true);
              setScanError(
                payload.error ||
                  'Vision scan quota reached. Live Voice camera feed remains active.'
              );
            }
            return latestResultRef.current;
          }
          throw new Error(payload.error || `Vision scan failed (${res.status})`);
        }

        const nextResult: VisionScanResult = {
          sceneSummary: typeof payload.sceneSummary === 'string' ? payload.sceneSummary : '',
          objects: Array.isArray(payload.objects) ? payload.objects : [],
          timestamp: typeof payload.timestamp === 'number' ? payload.timestamp : Date.now(),
        };

        if (mountedRef.current) {
          setIsRateLimited(false);
          latestResultRef.current = nextResult;
          setResult(nextResult);
          onScanUpdate?.(nextResult);
        }
        return nextResult;
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') {
          return latestResultRef.current;
        }
        const message = err instanceof Error ? err.message : 'Object scan error.';
        if (mountedRef.current) {
          setScanError(message);
        }
        return latestResultRef.current;
      } finally {
        abortRef.current = null;
        isScanningRef.current = false;
        if (mountedRef.current) {
          setIsScanning(false);
        }
      }
    }, [captureCurrentFrame, onScanUpdate]);

    useImperativeHandle(
      ref,
      () => ({
        scanNow: () => performScan(),
        getLatestResult: () => latestResultRef.current,
        captureFrame: () => captureCurrentFrame(0.68),
      }),
      [captureCurrentFrame, performScan]
    );

    // Stream live JPEG frames at 1 FPS to Gemini Live Voice when connected
    useEffect(() => {
      if (!cameraReady || !isLiveStreaming) return;

      const pushFrame = () => {
        const frame = captureCurrentFrame(0.62);
        if (frame && onFrameCaptureRef.current) {
          onFrameCaptureRef.current(frame);
        }
      };

      pushFrame();
      const liveTimer = window.setInterval(pushFrame, LIVE_FRAME_INTERVAL_MS);
      return () => {
        window.clearInterval(liveTimer);
      };
    }, [cameraReady, captureCurrentFrame, isLiveStreaming]);

    // Perform one initial scan on open (unless Live Voice is already streaming video)
    useEffect(() => {
      if (!cameraReady || hasInitialScannedRef.current || isLiveStreaming) return;
      hasInitialScannedRef.current = true;
      const initialTimer = window.setTimeout(() => {
        if (!isScanningRef.current) {
          void performScan();
        }
      }, 500);
      return () => window.clearTimeout(initialTimer);
    }, [cameraReady, isLiveStreaming, performScan]);

    // Optional Auto-Scan loop (OFF by default, 15s cadence, pauses automatically on 429 or Live Voice)
    useEffect(() => {
      if (!cameraReady || !autoScan || isLiveStreaming) return;

      const intervalId = window.setInterval(() => {
        if (!isScanningRef.current) {
          void performScan();
        }
      }, AUTO_SCAN_INTERVAL_MS);

      return () => {
        window.clearInterval(intervalId);
      };
    }, [autoScan, cameraReady, isLiveStreaming, performScan]);

    const handleSwitchCamera = async () => {
      playAckTick();
      const nextFacing: CameraFacing = facing === 'environment' ? 'user' : 'environment';
      setFacing(nextFacing);
      setResult(null);
      latestResultRef.current = null;

      const devices = videoDevicesRef.current;
      if (devices.length > 1) {
        const nextIdx = (activeDeviceIndexRef.current + 1) % devices.length;
        activeDeviceIndexRef.current = nextIdx;
        const targetDevice = devices[nextIdx];
        // Infer facing heuristically from label if present
        if (/front|user|facetime|integrated/i.test(targetDevice.label)) {
          setFacing('user');
        } else if (/back|rear|environment/i.test(targetDevice.label)) {
          setFacing('environment');
        }
        onLog?.('SYSTEM', `Vision camera switched (${targetDevice.label || nextFacing}).`);
        await startCamera(nextFacing, targetDevice.deviceId);
        return;
      }

      onLog?.('SYSTEM', `Vision camera switched -> ${nextFacing === 'user' ? 'FRONT' : 'BACK'}.`);
      await startCamera(nextFacing);
    };

    const handleVideoReady = () => {
      const video = videoRef.current;
      if (!video) return;
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        const ratio = video.videoWidth / video.videoHeight;
        setVideoAspect(Math.max(0.65, Math.min(1.9, ratio)));
      }
      setCameraReady(true);
    };

    const isMirrored = facing === 'user';
    const objects = result?.objects ?? [];

    return (
      <div
        className="fixed bottom-24 right-3 sm:bottom-5 sm:right-5 z-40 w-[264px] sm:w-[292px] border border-sky-400/50 bg-[#020a18]/90 backdrop-blur-md shadow-[0_0_28px_rgba(14,165,233,0.28)] overflow-hidden"
        role="region"
        aria-label="JARVIS Vision Camera HUD"
      >
        {/* Stark Corner Brackets */}
        <div className="pointer-events-none absolute top-0 left-0 w-2.5 h-2.5 border-t-2 border-l-2 border-sky-300 z-20" />
        <div className="pointer-events-none absolute top-0 right-0 w-2.5 h-2.5 border-t-2 border-r-2 border-sky-300 z-20" />
        <div className="pointer-events-none absolute bottom-0 left-0 w-2.5 h-2.5 border-b-2 border-l-2 border-sky-300 z-20" />
        <div className="pointer-events-none absolute bottom-0 right-0 w-2.5 h-2.5 border-b-2 border-r-2 border-sky-300 z-20" />

        {/* Compact HUD Header */}
        <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-sky-500/30 bg-sky-950/55">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                cameraError
                  ? 'bg-red-400'
                  : isScanning
                  ? 'bg-amber-300 animate-pulse shadow-[0_0_8px_#fcd34d]'
                  : cameraReady
                  ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                  : 'bg-sky-400 animate-pulse'
              }`}
            />
            <span className="text-[10px] font-mono font-semibold tracking-[0.18em] text-sky-100 truncate">
              VISION // {facing === 'user' ? 'FRONT' : 'BACK'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleSwitchCamera}
              disabled={!hasMultipleCameras && !cameraReady}
              className="p-1 border border-sky-500/35 bg-sky-950/70 hover:bg-sky-800/70 disabled:opacity-40 text-sky-200 hover:text-white transition-colors cursor-pointer"
              title={`Switch to ${facing === 'user' ? 'Back' : 'Front'} Camera`}
              aria-label="Switch Camera"
            >
              <SwitchCamera size={12} />
            </button>
            <button
              type="button"
              onClick={() => {
                playAckTick();
                setAutoScan((v) => !v);
              }}
              className={`p-1 border transition-colors cursor-pointer ${
                autoScan
                  ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-900/60'
                  : 'border-sky-500/35 bg-sky-950/70 text-sky-300 hover:text-white'
              }`}
              title={autoScan ? 'Pause Auto-Scan' : 'Resume Auto-Scan'}
              aria-label={autoScan ? 'Pause Auto-Scan' : 'Resume Auto-Scan'}
            >
              {autoScan ? <Pause size={12} /> : <Play size={12} />}
            </button>
            <button
              type="button"
              onClick={() => {
                playAckTick();
                void performScan();
              }}
              disabled={!cameraReady || isScanning}
              className="p-1 border border-sky-500/35 bg-sky-950/70 hover:bg-sky-800/70 disabled:opacity-40 text-sky-200 hover:text-white transition-colors cursor-pointer"
              title="Scan Objects Now"
              aria-label="Scan Objects Now"
            >
              <Scan size={12} />
            </button>
            <button
              type="button"
              onClick={() => {
                playAckTick();
                onClose();
              }}
              className="p-1 border border-sky-500/35 bg-sky-950/70 hover:bg-red-950/70 hover:border-red-400/60 text-sky-300 hover:text-red-300 transition-colors cursor-pointer"
              title="Turn Off Vision Mode"
              aria-label="Close Vision HUD"
            >
              <X size={12} />
            </button>
          </div>
        </div>

        {/* Live Camera Feed + Bounding Box Overlay */}
        <div
          className="relative w-full bg-[#01050c] overflow-hidden"
          style={{ aspectRatio: String(videoAspect) }}
        >
          {cameraError ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3 text-center">
              <CameraOff size={22} className="text-red-400" />
              <p className="text-[11px] font-mono text-red-200/90 leading-snug">{cameraError}</p>
              <button
                type="button"
                onClick={() => startCamera(facing)}
                className="flex items-center gap-1 px-2.5 py-1 border border-sky-400/50 bg-sky-950/60 hover:bg-sky-800/60 text-[10px] font-mono text-sky-100 uppercase tracking-wider cursor-pointer"
              >
                <RefreshCw size={10} />
                Retry
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={handleVideoReady}
                onPlay={handleVideoReady}
                className={`absolute inset-0 w-full h-full object-fill ${
                  isMirrored ? '-scale-x-100' : ''
                }`}
              />

              {/* Subtle Optical Scan Line during active analysis */}
              {isScanning && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
                  <div className="scan-line" />
                </div>
              )}

              {/* Loading indicator before first camera frame */}
              {!cameraReady && (
                <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-[#01050c]/85 z-10">
                  <Loader2 size={14} className="animate-spin text-sky-300" />
                  <span className="text-[10px] font-mono tracking-widest text-sky-300">
                    INITIALIZING OPTICS...
                  </span>
                </div>
              )}

              {/* Detected Object Bounding Boxes */}
              {cameraReady &&
                objects.map((obj, idx) => {
                  const [ymin, xmin, ymax, xmax] = obj.box;
                  const topPct = ymin / 10;
                  const heightPct = Math.max(4, (ymax - ymin) / 10);
                  const rawLeftPct = xmin / 10;
                  const widthPct = Math.max(4, (xmax - xmin) / 10);
                  const leftPct = isMirrored ? 100 - rawLeftPct - widthPct : rawLeftPct;
                  const pctConf = Math.round(obj.confidence * 100);

                  return (
                    <div
                      key={`${obj.label}-${idx}`}
                      className="pointer-events-none absolute z-10 border border-sky-300/85 bg-sky-400/5 shadow-[0_0_8px_rgba(56,189,248,0.45)] transition-all duration-300"
                      style={{
                        top: `${Math.max(0, Math.min(96, topPct))}%`,
                        left: `${Math.max(0, Math.min(96, leftPct))}%`,
                        width: `${Math.min(100, widthPct)}%`,
                        height: `${Math.min(100, heightPct)}%`,
                      }}
                    >
                      <span
                        className={`absolute left-0 ${
                          topPct < 10 ? 'top-0' : '-top-4'
                        } max-w-[140px] truncate bg-[#020a18]/90 border border-sky-300/70 px-1 py-0 text-[8px] font-mono font-semibold tracking-wider text-sky-100 leading-tight`}
                      >
                        {obj.label.toUpperCase()} {pctConf}%
                      </span>
                    </div>
                  );
                })}

              {/* Center subtle reticle */}
              {cameraReady && objects.length === 0 && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-35">
                  <div className="w-8 h-8 border border-sky-400/60 relative">
                    <div className="absolute top-1/2 -left-1.5 w-1.5 h-[1px] bg-sky-300" />
                    <div className="absolute top-1/2 -right-1.5 w-1.5 h-[1px] bg-sky-300" />
                    <div className="absolute -top-1.5 left-1/2 w-[1px] h-1.5 bg-sky-300" />
                    <div className="absolute -bottom-1.5 left-1/2 w-[1px] h-1.5 bg-sky-300" />
                  </div>
                </div>
              )}

              {/* Bottom corner status badge inside feed */}
              {cameraReady && (
                <div className="pointer-events-none absolute bottom-1 left-1.5 right-1.5 flex items-center justify-between text-[9px] font-mono text-sky-200/90 z-20">
                  <span className="bg-[#020a18]/80 px-1.5 py-0.5 border border-sky-500/30">
                    {isScanning ? 'SCANNING...' : `${objects.length} OBJ DETECTED`}
                  </span>
                  <span
                    className={`bg-[#020a18]/80 px-1.5 py-0.5 border uppercase ${
                      isLiveStreaming
                        ? 'border-emerald-400/60 text-emerald-300'
                        : 'border-sky-500/30 text-sky-200/90'
                    }`}
                  >
                    {isLiveStreaming ? 'AI LIVE • 1FPS' : facing === 'user' ? 'FRONT CAM' : 'BACK CAM'}
                  </span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Detected Objects Compact Readout Box */}
        <div className="px-2.5 py-2 border-t border-sky-500/25 bg-[#010712]/95 space-y-1.5">
          {scanError ? (
            <p
              className={`text-[10px] font-mono leading-snug line-clamp-3 ${
                isRateLimited ? 'text-amber-300' : 'text-red-300'
              }`}
            >
              {scanError}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1 max-h-[52px] overflow-y-auto">
                {objects.length > 0 ? (
                  objects.map((obj, idx) => (
                    <span
                      key={`${obj.label}-tag-${idx}`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-sky-400/40 bg-sky-950/70 text-[9px] font-mono text-sky-100 leading-none"
                    >
                      <span className="truncate max-w-[96px]">{obj.label}</span>
                      <span className="text-sky-400 tabular-nums">
                        {Math.round(obj.confidence * 100)}%
                      </span>
                    </span>
                  ))
                ) : (
                  <span className="text-[10px] font-mono text-sky-500/90">
                    {cameraReady
                      ? isScanning
                        ? 'Analyzing optical feed...'
                        : isLiveStreaming
                        ? 'Live camera streaming to JARVIS. Tap Scan for boxes.'
                        : 'Tap Scan to detect objects with boxes.'
                      : 'Standing by for camera feed...'}
                  </span>
                )}
              </div>
              {result?.sceneSummary && (
                <p className="text-[10px] text-sky-300/80 leading-tight line-clamp-2 font-mono">
                  {result.sceneSummary}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    );
  }
);
