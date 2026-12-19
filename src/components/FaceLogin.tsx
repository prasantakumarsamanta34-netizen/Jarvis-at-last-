import React, { useEffect, useRef, useState } from 'react';
import { Scan, ShieldAlert, Loader2, Lock, Unlock, RotateCcw } from 'lucide-react';
import { playUnlockChime } from '../utils/soundFx';

// Declare faceapi as it is loaded via script tag
declare const faceapi: any;

interface FaceLoginProps {
  onLogin: () => void;
}

const MODELS_URI = 'https://justadudewhohacks.github.io/face-api.js/models';
const REGISTRATION_SAMPLES = 6;
const MATCH_FRAMES_REQUIRED = 3;
const MATCH_DISTANCE_THRESHOLD = 0.48;

export default function FaceLogin({ onLogin }: FaceLoginProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const matchCounterRef = useRef(0);
  const collectedSamplesRef = useRef<Float32Array[]>([]);
  const isRegisteredRef = useRef(false);
  const storedDescriptorRef = useRef<Float32Array | null>(null);
  const intervalRef = useRef<number | null>(null);
  const isUnlockedRef = useRef(false);
  const detectingRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('INITIALIZING BIOMETRICS...');
  const [error, setError] = useState<string | null>(null);
  const [visualScanProgress, setVisualScanProgress] = useState(0);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isRegisteredState, setIsRegisteredState] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [matchConfidence, setMatchConfidence] = useState<number | null>(null);

  const stopCamera = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    const existingDescriptor = localStorage.getItem('jarvis_face_descriptor');
    if (existingDescriptor) {
      try {
        const parsed = JSON.parse(existingDescriptor);
        if (Array.isArray(parsed) && parsed.length === 128) {
          isRegisteredRef.current = true;
          setIsRegisteredState(true);
          storedDescriptorRef.current = new Float32Array(parsed);
        }
      } catch {
        localStorage.removeItem('jarvis_face_descriptor');
      }
    }

    let cancelled = false;

    const waitForFaceApi = async (): Promise<boolean> => {
      for (let i = 0; i < 80; i++) {
        if (typeof faceapi !== 'undefined') return true;
        await new Promise((r) => setTimeout(r, 100));
      }
      return false;
    };

    const loadModels = async () => {
      try {
        setStatus('LOADING BIOMETRIC ENGINE...');
        const ready = await waitForFaceApi();
        if (!ready || cancelled) {
          if (!cancelled) {
            setError('BIOMETRIC ENGINE UNAVAILABLE. MANUAL OVERRIDE REQUIRED.');
            setLoading(false);
          }
          return;
        }

        setStatus('LOADING NEURAL NETWORKS...');
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODELS_URI),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODELS_URI),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODELS_URI),
        ]);
        if (!cancelled) {
          startVideo();
        }
      } catch (e) {
        console.error(e);
        if (!cancelled) {
          setError('NEURAL NETWORKS OFFLINE. MANUAL OVERRIDE REQUIRED.');
          setLoading(false);
        }
      }
    };

    loadModels();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, []);

  const startVideo = () => {
    setStatus('ACCESSING CAMERA FEED...');
    navigator.mediaDevices
      .getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      })
      .then((stream) => {
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        setError('CAMERA ACCESS DENIED. GRANT CAMERA PERMISSION OR USE OVERRIDE.');
        setLoading(false);
      });
  };

  const averageDescriptors = (samples: Float32Array[]): Float32Array => {
    const len = samples[0].length;
    const avg = new Float32Array(len);
    for (const sample of samples) {
      for (let i = 0; i < len; i++) {
        avg[i] += sample[i];
      }
    }
    for (let i = 0; i < len; i++) {
      avg[i] /= samples.length;
    }
    return avg;
  };

  const handleVideoPlay = () => {
    setLoading(false);
    setStatus(isRegisteredRef.current ? 'SCANNING IDENTITY...' : 'ALIGN FACE FOR REGISTRATION');

    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }

    const displaySize = {
      width: video.videoWidth || 640,
      height: video.videoHeight || 480,
    };
    canvas.width = displaySize.width;
    canvas.height = displaySize.height;
    faceapi.matchDimensions(canvas, displaySize);

    intervalRef.current = window.setInterval(async () => {
      if (video.paused || video.ended || isUnlockedRef.current || detectingRef.current) return;
      if (video.readyState < 2) return;

      detectingRef.current = true;
      try {
        const detection = await faceapi
          .detectSingleFace(
            video,
            new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 })
          )
          .withFaceLandmarks()
          .withFaceDescriptor();

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (detection) {
          const resizedDetection = faceapi.resizeResults(detection, displaySize);
          const box = resizedDetection.detection.box;

          // Draw subtle facial landmark mesh dots
          const landmarks = resizedDetection.landmarks?.positions ?? [];
          ctx.fillStyle = isUnlockedRef.current ? 'rgba(52, 211, 153, 0.7)' : 'rgba(34, 211, 238, 0.55)';
          for (let i = 0; i < landmarks.length; i += 2) {
            const pt = landmarks[i];
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 1.3, 0, Math.PI * 2);
            ctx.fill();
          }

          // Draw Sci-Fi Corner Brackets
          ctx.strokeStyle = isUnlockedRef.current
            ? '#34d399'
            : isRegisteredRef.current
            ? '#ffffff'
            : '#06b6d4';
          ctx.lineWidth = 2;
          const lineLen = Math.min(30, box.width * 0.22);

          ctx.beginPath();
          ctx.moveTo(box.x, box.y + lineLen);
          ctx.lineTo(box.x, box.y);
          ctx.lineTo(box.x + lineLen, box.y);
          ctx.moveTo(box.x + box.width - lineLen, box.y);
          ctx.lineTo(box.x + box.width, box.y);
          ctx.lineTo(box.x + box.width, box.y + lineLen);
          ctx.moveTo(box.x, box.y + box.height - lineLen);
          ctx.lineTo(box.x, box.y + box.height);
          ctx.lineTo(box.x + lineLen, box.y + box.height);
          ctx.moveTo(box.x + box.width - lineLen, box.y + box.height);
          ctx.lineTo(box.x + box.width, box.y + box.height);
          ctx.lineTo(box.x + box.width, box.y + box.height - lineLen);
          ctx.stroke();

          if (!isRegisteredRef.current) {
            // --- MULTI-SAMPLE REGISTRATION MODE ---
            if (detection.detection.score > 0.72) {
              collectedSamplesRef.current.push(new Float32Array(detection.descriptor));
              const progress = Math.min(
                100,
                Math.round((collectedSamplesRef.current.length / REGISTRATION_SAMPLES) * 100)
              );
              setVisualScanProgress(progress);
              setStatus(`ACQUIRING BIOMETRICS... ${progress}%`);

              if (collectedSamplesRef.current.length >= REGISTRATION_SAMPLES) {
                const averaged = averageDescriptors(collectedSamplesRef.current);
                localStorage.setItem('jarvis_face_descriptor', JSON.stringify(Array.from(averaged)));
                localStorage.setItem(
                  'jarvis_face_profile_meta',
                  JSON.stringify({
                    enrolledAt: new Date().toISOString(),
                    samples: collectedSamplesRef.current.length,
                  })
                );

                isRegisteredRef.current = true;
                storedDescriptorRef.current = averaged;
                setIsRegisteredState(true);
                collectedSamplesRef.current = [];

                setStatus('IDENTITY CONFIRMED. PROFILE CREATED.');
                handleSuccess();
              }
            } else {
              setStatus('CENTER FACE & HOLD STILL...');
            }
          } else if (storedDescriptorRef.current) {
            // --- LOGIN VERIFICATION MODE ---
            const distance = faceapi.euclideanDistance(
              detection.descriptor,
              storedDescriptorRef.current
            );
            const similarity = Math.max(0, Math.min(100, Math.round((1 - distance) * 100)));
            setMatchConfidence(similarity);

            // Mirror text back upright inside mirrored canvas
            ctx.save();
            ctx.translate(box.x + box.width, box.y - 10);
            ctx.scale(-1, 1);
            ctx.fillStyle = distance < MATCH_DISTANCE_THRESHOLD ? '#34d399' : '#22d3ee';
            ctx.font = '12px Share Tech Mono, monospace';
            ctx.fillText(`DELTA: ${distance.toFixed(4)} (${similarity}%)`, 0, 0);
            ctx.restore();

            if (distance < MATCH_DISTANCE_THRESHOLD) {
              matchCounterRef.current += 1;
              const progress = Math.min(100, (matchCounterRef.current / MATCH_FRAMES_REQUIRED) * 100);
              setVisualScanProgress(progress);

              if (matchCounterRef.current >= MATCH_FRAMES_REQUIRED) {
                handleSuccess();
              } else {
                setStatus('VERIFYING BIOMETRIC MATCH...');
              }
            } else {
              matchCounterRef.current = Math.max(0, matchCounterRef.current - 1);
              setVisualScanProgress(0);
              setStatus('SUBJECT UNRECOGNIZED');
            }
          }
        } else {
          setStatus(isRegisteredRef.current ? 'NO FACE DETECTED' : 'ALIGN FACE IN FRAME');
          matchCounterRef.current = 0;
          setVisualScanProgress(0);
          setMatchConfidence(null);
        }
      } finally {
        detectingRef.current = false;
      }
    }, 90);
  };

  const handleSuccess = () => {
    if (isUnlockedRef.current) return;
    isUnlockedRef.current = true;
    setIsUnlocked(true);
    setVisualScanProgress(100);
    setStatus('ACCESS GRANTED. WELCOME SIR.');
    playUnlockChime();
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setTimeout(() => {
      stopCamera();
      onLogin();
    }, 600);
  };

  const manualOverride = () => {
    if (isUnlockedRef.current) return;
    isUnlockedRef.current = true;
    setIsUnlocked(true);
    setStatus('MANUAL OVERRIDE ACCEPTED.');
    playUnlockChime();
    setTimeout(() => {
      stopCamera();
      onLogin();
    }, 600);
  };

  const handleResetProfile = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3500);
      return;
    }
    localStorage.removeItem('jarvis_face_descriptor');
    localStorage.removeItem('jarvis_face_profile_meta');
    isRegisteredRef.current = false;
    storedDescriptorRef.current = null;
    collectedSamplesRef.current = [];
    matchCounterRef.current = 0;
    setIsRegisteredState(false);
    setConfirmReset(false);
    setVisualScanProgress(0);
    setMatchConfidence(null);
    setStatus('ALIGN FACE FOR NEW REGISTRATION');
  };

  return (
    <div className="absolute inset-0 z-50 bg-black flex flex-col items-center justify-center font-[Rajdhani] text-cyan-500 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,#062d42_0%,#000000_90%)] opacity-80"></div>

      {/* Animated Scan Line Background */}
      <div
        className="absolute inset-0 opacity-20 pointer-events-none"
        style={{
          background:
            'linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.25) 50%), linear-gradient(90deg, rgba(255, 0, 0, 0.06), rgba(0, 255, 0, 0.02), rgba(0, 0, 255, 0.06))',
          backgroundSize: '100% 2px, 3px 100%',
        }}
      ></div>

      <div className="relative z-10 flex flex-col items-center gap-5 w-full max-w-4xl px-4">
        <div className="flex flex-col items-center mb-1">
          <h1 className="text-4xl md:text-6xl font-bold tracking-[0.2em] text-white drop-shadow-[0_0_15px_rgba(6,182,212,0.8)]">
            BIOMETRIC LOGIN
          </h1>
          <div className="h-1 w-32 bg-cyan-500 mt-3 shadow-[0_0_10px_#06b6d4]"></div>
        </div>

        <div className="relative w-full max-w-[600px] aspect-[4/3] border-2 border-cyan-900 bg-black/50 rounded-lg overflow-hidden shadow-[0_0_30px_rgba(6,182,212,0.2)]">
          {loading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 z-20 gap-4">
              <Loader2 className="w-14 h-14 animate-spin text-cyan-500" />
              <span className="animate-pulse tracking-widest text-sm">{status}</span>
            </div>
          )}

          {error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/90 z-20 p-6">
              <ShieldAlert className="w-16 h-16 text-red-500" />
              <span className="text-red-400 tracking-widest text-lg text-center max-w-md">
                {error}
              </span>
              <button
                onClick={manualOverride}
                className="px-8 py-3 border border-red-500 text-red-400 hover:bg-red-500/20 transition-all uppercase tracking-widest text-sm mt-2 cursor-pointer"
              >
                Initiate Override
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onPlay={handleVideoPlay}
                className={`absolute inset-0 w-full h-full object-cover -scale-x-100 transition-opacity duration-500 ${
                  isUnlocked ? 'opacity-100 contrast-125' : 'opacity-65 grayscale-[40%]'
                }`}
              />
              <canvas
                ref={canvasRef}
                className="absolute inset-0 w-full h-full object-cover -scale-x-100 pointer-events-none"
              />

              {isUnlocked && (
                <div className="absolute inset-0 flex items-center justify-center bg-emerald-500/15 z-30 animate-pulse">
                  <Unlock className="w-28 h-28 text-emerald-200 drop-shadow-[0_0_20px_rgba(52,211,153,0.9)]" />
                </div>
              )}

              <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
                {!isUnlocked && <div className="scan-line"></div>}

                <div className="absolute top-4 left-4 flex items-center gap-2 bg-black/50 px-3 py-1 rounded border border-cyan-500/30">
                  <div
                    className={`w-2 h-2 rounded-full ${
                      visualScanProgress > 0 ? 'bg-red-500 animate-pulse' : 'bg-cyan-500'
                    }`}
                  ></div>
                  <span className="text-xs tracking-widest text-cyan-100">LIVE FEED</span>
                </div>

                {matchConfidence !== null && !isUnlocked && (
                  <div className="absolute top-4 right-4 bg-black/50 px-3 py-1 rounded border border-cyan-500/30 text-xs font-mono text-cyan-300 tabular-nums">
                    CONFIDENCE: {matchConfidence}%
                  </div>
                )}

                <div className="absolute bottom-4 right-4 text-xs font-mono text-cyan-500/50">
                  SYS_SECURE // V.4.2
                </div>

                {!isUnlocked && (
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 border border-cyan-500/15 rounded-full flex items-center justify-center">
                    <div className="absolute top-0 w-[1px] h-4 bg-cyan-500/50"></div>
                    <div className="absolute bottom-0 w-[1px] h-4 bg-cyan-500/50"></div>
                    <div className="absolute left-0 h-[1px] w-4 bg-cyan-500/50"></div>
                    <div className="absolute right-0 h-[1px] w-4 bg-cyan-500/50"></div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Status Bar */}
        <div className="w-full max-w-[600px] flex items-center justify-between px-6 py-4 bg-cyan-950/20 border border-cyan-900/50 rounded backdrop-blur-md">
          <div className="flex items-center gap-4">
            {isUnlocked ? (
              <Unlock className="text-emerald-400 w-6 h-6" />
            ) : isRegisteredState ? (
              <Lock className="text-cyan-400 w-6 h-6" />
            ) : (
              <Scan className="text-amber-400 w-6 h-6" />
            )}
            <div className="flex flex-col">
              <span className="font-mono text-lg tracking-widest text-cyan-100 leading-none">
                {isUnlocked ? 'GRANTED' : isRegisteredState ? 'LOCKED' : 'REGISTERING'}
              </span>
              <span className="text-[11px] text-cyan-400 tracking-[0.18em] mt-1">{status}</span>
            </div>
          </div>

          {(visualScanProgress > 0 || isUnlocked) && (
            <div className="flex flex-col items-end gap-1 w-32 md:w-44">
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    isUnlocked ? 'bg-emerald-500' : 'bg-cyan-500'
                  }`}
                  style={{ width: `${isUnlocked ? 100 : visualScanProgress}%` }}
                ></div>
              </div>
              <span className="font-mono text-[10px] text-cyan-400 tabular-nums">
                {Math.round(isUnlocked ? 100 : visualScanProgress)}% MATCH
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-6 mt-1">
          {isRegisteredState && !isUnlocked && (
            <button
              onClick={handleResetProfile}
              className="flex items-center gap-1.5 text-[11px] text-cyan-700 hover:text-amber-400 transition-colors tracking-[0.2em] uppercase cursor-pointer"
            >
              <RotateCcw size={12} />
              {confirmReset ? '[ Click Again to Confirm Reset ]' : '[ Re-Enroll Face ]'}
            </button>
          )}
          <button
            onClick={manualOverride}
            className="text-[11px] text-cyan-800 hover:text-cyan-400 transition-colors tracking-[0.25em] uppercase cursor-pointer"
          >
            [ System Bypass ]
          </button>
        </div>
      </div>
    </div>
  );
}
