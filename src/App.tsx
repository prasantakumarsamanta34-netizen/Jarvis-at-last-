import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Power,
  Activity,
  Hand,
  Heart,
  ThumbsUp,
  Volume2,
  VolumeX,
  Send,
  Lock,
  ExternalLink,
  Trash2,
  X,
  Brain,
  Terminal,
  Crosshair,
  Rocket,
  Zap,
  Radio,
  AudioLines,
  Eye,
  EyeOff,
} from 'lucide-react';
import JarvisVisualizer from './components/JarvisVisualizer';
import TerminalLog from './components/TerminalLog';
import FaceLogin from './components/FaceLogin';
import ArcReactor from './components/HUD/ArcReactor';
import TechPanel from './components/HUD/TechPanel';
import DataGraph from './components/HUD/DataGraph';
import {
  HoloGlobe,
  Mark85SuitBlueprint,
  SystemHealthGauge,
  TargetingRadar,
  VehicleAndChopperHolo,
} from './components/HUD/StarkVisuals';
import { VoiceMatrixModal } from './components/HUD/VoiceMatrixModal';
import { VisionHud, VisionHudHandle } from './components/HUD/VisionHud';
import {
  DEFAULT_VOICE_PRESET_ID,
  getVoicePresetById,
  NeuralVoiceEntry,
  VoicePreset,
} from './data/voicePresets';
import { ConnectionState, LogMessage, VisionScanResult } from './types';
import { MEMORY_KEY, MemoryEntry, memoryService } from './services/memoryService';
import { base64ToBytes, pcmToBlob } from './utils/audioUtils';
import { playAckTick, playBootSequence } from './utils/soundFx';

const VOICE_PRESET_STORAGE_KEY = 'jarvis_voice_preset_id';
const CUSTOM_VOICE_STORAGE_KEY = 'jarvis_custom_voice_v1';

interface OpenedWindow {
  win: Window;
  url: string;
}

interface FunctionCallItem {
  id: string;
  name: string;
  args: Record<string, any>;
}

interface InteractResponse {
  interactionId: string;
  functionCalls: FunctionCallItem[];
  text: string;
  error?: string;
}

export default function App() {
  // ----------------------------------------------------------------------------
  // AUTH & CONNECTION STATE (Camera is ONLY used inside FaceLogin)
  // ----------------------------------------------------------------------------
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    ConnectionState.DISCONNECTED
  );
  const [logs, setLogs] = useState<LogMessage[]>([]);
  const [isMicEnabled, setIsMicEnabled] = useState(true);
  const [isSpeakerEnabled, setIsSpeakerEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const [commandInput, setCommandInput] = useState('');
  const [liveUserLine, setLiveUserLine] = useState('');
  const [lastReply, setLastReply] = useState<string>('');
  const [lastActionLink, setLastActionLink] = useState<{ label: string; url: string } | null>(null);
  const [activeHologram, setActiveHologram] = useState<string | null>(null);

  const [showMemoryModal, setShowMemoryModal] = useState(false);
  const [showLogsModal, setShowLogsModal] = useState(false);
  const [showVoiceModal, setShowVoiceModal] = useState(false);
  const [isVisionOpen, setIsVisionOpen] = useState(false);
  const [visionObjectCount, setVisionObjectCount] = useState(0);
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [nowDate, setNowDate] = useState(() => new Date());
  const [uptimeSeconds, setUptimeSeconds] = useState(0);

  const [activePresetId, setActivePresetId] = useState<string>(() => {
    try {
      return localStorage.getItem(VOICE_PRESET_STORAGE_KEY) || DEFAULT_VOICE_PRESET_ID;
    } catch {
      return DEFAULT_VOICE_PRESET_ID;
    }
  });
  const [activeCustomVoice, setActiveCustomVoice] = useState<{
    id: string;
    displayName: string;
    languageCode: string;
  } | null>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_VOICE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [neuralVoices, setNeuralVoices] = useState<NeuralVoiceEntry[]>([]);
  const [elevenLabsConfigured, setElevenLabsConfigured] = useState(false);
  const [previewingId, setPreviewingId] = useState<string | null>(null);

  const [weaponsArmed, setWeaponsArmed] = useState<Record<string, boolean>>({
    missiles: true,
    unibeam: true,
    repulsors: true,
    smartguns: true,
  });

  // ----------------------------------------------------------------------------
  // AUDIO & LIVE SESSION REFS (No video refs in main HUD)
  // ----------------------------------------------------------------------------
  const openedWindowsRef = useRef<OpenedWindow[]>([]);
  const previousInteractionIdRef = useRef<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeOutputSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const fallbackAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const [outputAnalyserState, setOutputAnalyserState] = useState<AnalyserNode | null>(null);
  const [inputAnalyserState, setInputAnalyserState] = useState<AnalyserNode | null>(null);

  const isMicEnabledRef = useRef(true);
  const isSpeakerEnabledRef = useRef(true);
  const isVisionOpenRef = useRef(false);
  const visionHudRef = useRef<VisionHudHandle | null>(null);
  const latestVisionResultRef = useRef<VisionScanResult | null>(null);
  const outputTranscriptBufRef = useRef('');
  const inputTranscriptBufRef = useRef('');

  useEffect(() => {
    isMicEnabledRef.current = isMicEnabled;
  }, [isMicEnabled]);

  useEffect(() => {
    isSpeakerEnabledRef.current = isSpeakerEnabled;
  }, [isSpeakerEnabled]);

  useEffect(() => {
    isVisionOpenRef.current = isVisionOpen;
    if (!isVisionOpen) {
      latestVisionResultRef.current = null;
      setVisionObjectCount(0);
    }
  }, [isVisionOpen]);

  const refreshMemories = useCallback(() => {
    try {
      const raw = localStorage.getItem(MEMORY_KEY);
      setMemories(raw ? JSON.parse(raw) : []);
    } catch {
      setMemories([]);
    }
  }, []);

  useEffect(() => {
    refreshMemories();
  }, [refreshMemories]);

  useEffect(() => {
    fetch('/api/jarvis/voices')
      .then((res) => res.json())
      .then(
        (data: {
          neuralVoices?: NeuralVoiceEntry[];
          elevenLabsConfigured?: boolean;
        }) => {
          if (Array.isArray(data.neuralVoices)) {
            setNeuralVoices(data.neuralVoices);
          }
          setElevenLabsConfigured(Boolean(data.elevenLabsConfigured));
        }
      )
      .catch(() => {});
  }, []);

  // ----------------------------------------------------------------------------
  // HELPERS
  // ----------------------------------------------------------------------------
  const addLog = useCallback((source: 'SYSTEM' | 'USER' | 'AI', message: string) => {
    const timestamp = new Date().toLocaleTimeString([], {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setLogs((prev) => [
      ...prev.slice(-79),
      { id: Math.random().toString(36).slice(2, 11), timestamp, source, message },
    ]);
  }, []);

  const trackWindow = (win: Window | null, url: string) => {
    if (win) {
      openedWindowsRef.current.push({ win, url });
    }
  };

  useEffect(() => {
    if (activeHologram) {
      const timer = setTimeout(() => setActiveHologram(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [activeHologram]);

  // ----------------------------------------------------------------------------
  // TOOL EXECUTOR (Works identically for Live Voice & Text Modes)
  // ----------------------------------------------------------------------------
  const executeToolCall = useCallback(
    async (name: string, args: Record<string, any>): Promise<string> => {
      addLog('AI', `Function Call: ${name}`);
      try {
        if (name === 'open_website') {
          const url = String(args.url || '');
          setLastActionLink({ label: `Open ${url}`, url });
          const win = window.open(url, '_blank');
          trackWindow(win, url);
          return win
            ? `Opened ${url}`
            : `Prepared link to ${url} on the HUD.`;
        } else if (name === 'google_search') {
          const query = String(args.query || '');
          const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
          setLastActionLink({ label: `Google: ${query}`, url });
          const win = window.open(url, '_blank');
          trackWindow(win, url);
          return win
            ? `Searched Google for ${query}`
            : `Prepared Google search link for "${query}" on the HUD.`;
        } else if (name === 'play_music') {
          const song = String(args.song || '');
          const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(song)}`;
          setLastActionLink({ label: `Play: ${song}`, url });
          const win = window.open(url, '_blank');
          trackWindow(win, url);
          return win
            ? `Playing ${song}`
            : `Prepared YouTube link for "${song}" on the HUD.`;
        } else if (name === 'close_tab') {
          const keyword = args.keyword?.toLowerCase();
          const windows = openedWindowsRef.current;
          if (windows.length === 0) return 'No open tabs to close.';

          let closed = false;
          if (keyword) {
            const idx = [...windows]
              .reverse()
              .findIndex((w) => w.url.toLowerCase().includes(keyword));
            if (idx !== -1) {
              const realIdx = windows.length - 1 - idx;
              windows[realIdx].win.close();
              windows.splice(realIdx, 1);
              closed = true;
            }
          }
          if (!closed) {
            const last = windows.pop();
            last?.win.close();
          }
          return 'Tab closed.';
        } else if (name === 'display_hologram') {
          const type = String(args.type || 'wave');
          setActiveHologram(type);
          addLog('SYSTEM', `VISUAL_EVENT: ${type.toUpperCase()}`);
          return `Displayed ${type} hologram.`;
        } else if (name === 'remember_fact') {
          const res = memoryService.saveMemory(args.fact, args.topic);
          refreshMemories();
          return res;
        } else if (name === 'recall_memory') {
          return memoryService.recallMemory(args.query);
        } else if (name === 'forget_memory') {
          const res = memoryService.forgetMemory(args.keyword);
          refreshMemories();
          return res;
        } else if (name === 'get_vision_scan') {
          if (!isVisionOpenRef.current) {
            return 'Vision Mode is currently OFF. Please turn on Vision Mode on the HUD first so I can access the camera.';
          }
          const wantsRefresh = Boolean(args.refresh) || !latestVisionResultRef.current;
          const scanResult = wantsRefresh
            ? await visionHudRef.current?.scanNow()
            : latestVisionResultRef.current;
          if (!scanResult) {
            return 'Vision Mode is active, but no optical frame could be analyzed yet.';
          }
          const objList = scanResult.objects.length
            ? scanResult.objects
                .map((o) => `${o.label} (${Math.round(o.confidence * 100)}%)`)
                .join(', ')
            : 'no distinct objects';
          return `Objects detected: ${objList}. Scene: ${scanResult.sceneSummary}`;
        }
      } catch (e) {
        return `Error: ${String(e)}`;
      }
      return 'Unknown tool.';
    },
    [addLog, refreshMemories]
  );

  // ----------------------------------------------------------------------------
  // AUDIO PLAYBACK HELPERS (24kHz PCM Live Stream + Gapless Scheduling)
  // ----------------------------------------------------------------------------
  const clearQueuedOutputAudio = useCallback(() => {
    activeOutputSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch (_) {}
    });
    activeOutputSourcesRef.current.clear();

    if (fallbackAudioSourceRef.current) {
      try {
        fallbackAudioSourceRef.current.stop();
      } catch (_) {}
      fallbackAudioSourceRef.current = null;
    }

    if (outputAudioCtxRef.current) {
      nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setIsSpeaking(false);
  }, []);

  const ensureOutputAudioReady = useCallback(async () => {
    if (!outputAudioCtxRef.current) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      outputAudioCtxRef.current = new Ctx({ sampleRate: 24000 });
    }
    const ctx = outputAudioCtxRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (!outputAnalyserRef.current) {
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.6;
      analyser.connect(ctx.destination);
      outputAnalyserRef.current = analyser;
      setOutputAnalyserState(analyser);
    }
    return { ctx, analyser: outputAnalyserRef.current };
  }, []);

  const scheduleLivePcmChunk = useCallback(
    async (base64Pcm: string) => {
      if (!isSpeakerEnabledRef.current) return;
      const { ctx, analyser } = await ensureOutputAudioReady();

      const bytes = base64ToBytes(base64Pcm);
      const int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
      if (int16.length === 0) return;

      const float32 = new Float32Array(int16.length);
      for (let i = 0; i < int16.length; i++) {
        float32[i] = int16[i] / 32768.0;
      }

      const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
      audioBuffer.copyToChannel(float32, 0);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(analyser);

      const now = ctx.currentTime;
      const startTime = Math.max(now + 0.02, nextStartTimeRef.current);
      nextStartTimeRef.current = startTime + audioBuffer.duration;

      activeOutputSourcesRef.current.add(source);
      setIsSpeaking(true);

      source.onended = () => {
        activeOutputSourcesRef.current.delete(source);
        if (activeOutputSourcesRef.current.size === 0) {
          setIsSpeaking(false);
        }
      };

      source.start(startTime);
    },
    [ensureOutputAudioReady]
  );

  // Expressive Neural TTS playback (used for text mode + voice previews)
  const speakTextWithVoice = useCallback(
    async (
      text: string,
      opts?: {
        presetId?: string;
        customVoiceId?: string | null;
        customLanguage?: string;
        previewKey?: string;
      }
    ) => {
      if (!text || (!isSpeakerEnabledRef.current && !opts?.previewKey)) return;
      clearQueuedOutputAudio();
      setIsSpeaking(true);
      if (opts?.previewKey) {
        setPreviewingId(opts.previewKey);
      }

      try {
        const res = await fetch('/api/jarvis/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            presetId: opts?.presetId ?? activePresetId,
            customVoiceId:
              opts?.customVoiceId !== undefined
                ? opts.customVoiceId || undefined
                : activeCustomVoice?.id,
            customLanguage: opts?.customLanguage ?? activeCustomVoice?.languageCode,
          }),
        });
        if (!res.ok) throw new Error('TTS failed');
        const data = (await res.json()) as { audioBase64?: string };
        if (!data.audioBase64) throw new Error('No audio');

        const { ctx, analyser } = await ensureOutputAudioReady();
        const bytes = base64ToBytes(data.audioBase64);
        const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        const decoded = await ctx.decodeAudioData(buf);

        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.connect(analyser);
        fallbackAudioSourceRef.current = src;
        src.onended = () => {
          if (fallbackAudioSourceRef.current === src) fallbackAudioSourceRef.current = null;
          setIsSpeaking(false);
          if (opts?.previewKey) setPreviewingId(null);
        };
        src.start(0);
      } catch {
        setIsSpeaking(false);
        if (opts?.previewKey) setPreviewingId(null);
      }
    },
    [activeCustomVoice, activePresetId, clearQueuedOutputAudio, ensureOutputAudioReady]
  );

  // ----------------------------------------------------------------------------
  // GEMINI LIVE WEBSOCKET CONNECTION (Real-Time Duplex Talking)
  // ----------------------------------------------------------------------------
  const disconnectLive = useCallback(() => {
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch (_) {}
      processorRef.current = null;
    }

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }

    if (inputAudioCtxRef.current) {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch (_) {}
      wsRef.current = null;
    }

    clearQueuedOutputAudio();
    setInputAnalyserState(null);
    inputAnalyserRef.current = null;
    setConnectionState(ConnectionState.DISCONNECTED);
    addLog('SYSTEM', 'Live voice channel closed.');
  }, [addLog, clearQueuedOutputAudio]);

  const connectLiveVoice = useCallback(
    async (overridePresetId?: string, overrideCustomVoiceId?: string | null) => {
      const targetPresetId =
        typeof overridePresetId === 'string' ? overridePresetId : activePresetId;
      const targetCustomVoice =
        overrideCustomVoiceId !== undefined
          ? overrideCustomVoiceId
          : activeCustomVoice?.id ?? null;

      if (
        !overridePresetId &&
        overrideCustomVoiceId === undefined &&
        (connectionState === ConnectionState.CONNECTING ||
          connectionState === ConnectionState.CONNECTED)
      ) {
        return;
      }

      const selectedPreset = getVoicePresetById(targetPresetId);
      setConnectionState(ConnectionState.CONNECTING);
      addLog(
        'SYSTEM',
        `Initializing Live Voice Link (${
          targetCustomVoice ? `Neural: ${targetCustomVoice}` : selectedPreset.name
        })...`
      );
      playBootSequence();

      try {
        const healthRes = await fetch('/api/health');
        const health = (await healthRes.json()) as { configured?: boolean };
        if (!health.configured) {
          addLog('SYSTEM', 'ERROR: GEMINI_API_KEY not configured.');
          setConnectionState(ConnectionState.ERROR);
          return;
        }

        await ensureOutputAudioReady();

        // 1. Capture 16kHz microphone audio (No camera!)
        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
          video: false,
        });
        micStreamRef.current = micStream;

        const Ctx = window.AudioContext || (window as any).webkitAudioContext;
        const inputCtx = new Ctx({ sampleRate: 16000 });
        inputAudioCtxRef.current = inputCtx;
        if (inputCtx.state === 'suspended') {
          await inputCtx.resume();
        }

        const source = inputCtx.createMediaStreamSource(micStream);
        const inputAnalyser = inputCtx.createAnalyser();
        inputAnalyser.fftSize = 1024;
        inputAnalyser.smoothingTimeConstant = 0.6;
        inputAnalyserRef.current = inputAnalyser;
        setInputAnalyserState(inputAnalyser);

        const processor = inputCtx.createScriptProcessor(2048, 1, 1);
        processorRef.current = processor;

        const silentGain = inputCtx.createGain();
        silentGain.gain.value = 0;

        source.connect(inputAnalyser);
        inputAnalyser.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(inputCtx.destination);

        // 2. Connect WebSocket bridge to Gemini Live API with selected voice & persona
        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const qs = new URLSearchParams({ presetId: targetPresetId });
        if (targetCustomVoice) {
          qs.set('voiceId', targetCustomVoice);
        }
        const ws = new WebSocket(`${wsProto}//${window.location.host}/live?${qs.toString()}`);
        wsRef.current = ws;

        processor.onaudioprocess = (event) => {
          if (!isMicEnabledRef.current || ws.readyState !== WebSocket.OPEN) return;
          const floatData = event.inputBuffer.getChannelData(0);
          const pcm = pcmToBlob(floatData);
          ws.send(JSON.stringify({ type: 'audio', data: pcm.data }));
        };

        ws.onmessage = async (event) => {
          const msg = JSON.parse(event.data) as {
            type: string;
            data?: string;
            text?: string;
            presetName?: string;
            calls?: Array<{ id: string; name: string; args: Record<string, any> }>;
            error?: string;
          };

          if (msg.type === 'ready') {
            setConnectionState(ConnectionState.CONNECTED);
            addLog(
              'SYSTEM',
              `Live Voice Active (${msg.presetName || selectedPreset.name}). Speak naturally!`
            );
            if (isVisionOpenRef.current) {
              const initialFrame = visionHudRef.current?.captureFrame();
              if (initialFrame) {
                ws.send(JSON.stringify({ type: 'video', data: initialFrame }));
              }
            }
            ws.send(
              JSON.stringify({
                type: 'text',
                text: isVisionOpenRef.current
                  ? `Introduce yourself briefly in character in 1-2 lively sentences and confirm Mark LXXXV HUD and live Vision feed are online.`
                  : `Introduce yourself briefly in character in 1-2 lively sentences and confirm all Mark LXXXV HUD systems are online and ready.`,
              })
            );
        } else if (msg.type === 'audio' && msg.data) {
          await scheduleLivePcmChunk(msg.data);
        } else if (msg.type === 'interrupted') {
          clearQueuedOutputAudio();
          addLog('SYSTEM', 'Voice stream interrupted by Sir.');
        } else if (msg.type === 'input_transcript' && msg.text) {
          inputTranscriptBufRef.current += msg.text;
          setLiveUserLine(inputTranscriptBufRef.current.trim());
        } else if (msg.type === 'output_transcript' && msg.text) {
          outputTranscriptBufRef.current += msg.text;
          setLastReply(outputTranscriptBufRef.current.trim());
        } else if (msg.type === 'turn_complete') {
          if (inputTranscriptBufRef.current.trim()) {
            addLog('USER', inputTranscriptBufRef.current.trim());
            inputTranscriptBufRef.current = '';
          }
          if (outputTranscriptBufRef.current.trim()) {
            addLog('AI', outputTranscriptBufRef.current.trim());
            outputTranscriptBufRef.current = '';
          }
        } else if (msg.type === 'tool_call' && msg.calls?.length) {
          const responses = [];
          for (const call of msg.calls) {
            const result = await executeToolCall(call.name, call.args || {});
            responses.push({
              id: call.id,
              name: call.name,
              response: { result },
            });
          }
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'tool_response', responses }));
          }
        } else if (msg.type === 'error') {
          addLog('SYSTEM', `Live Voice Error: ${msg.error || 'Unknown error'}`);
          setConnectionState(ConnectionState.ERROR);
        } else if (msg.type === 'closed') {
          disconnectLive();
        }
      };

      ws.onerror = () => {
        addLog('SYSTEM', 'WebSocket connection error.');
        disconnectLive();
        setConnectionState(ConnectionState.ERROR);
      };

      ws.onclose = () => {
        if (wsRef.current === ws) {
          disconnectLive();
        }
      };
    } catch (err: any) {
      addLog('SYSTEM', `Live Voice Init Failed: ${err?.message || String(err)}`);
      disconnectLive();
      setConnectionState(ConnectionState.ERROR);
    }
  }, [
    activeCustomVoice,
    activePresetId,
    addLog,
    clearQueuedOutputAudio,
    connectionState,
    disconnectLive,
    ensureOutputAudioReady,
    executeToolCall,
    scheduleLivePcmChunk,
  ]);

  const handleSelectPreset = useCallback(
    (preset: VoicePreset) => {
      playAckTick();
      setActivePresetId(preset.id);
      setActiveCustomVoice(null);
      previousInteractionIdRef.current = null;
      try {
        localStorage.setItem(VOICE_PRESET_STORAGE_KEY, preset.id);
        localStorage.removeItem(CUSTOM_VOICE_STORAGE_KEY);
      } catch {}
      addLog('SYSTEM', `Voice Persona Switched -> ${preset.name}`);
      setShowVoiceModal(false);

      if (
        connectionState === ConnectionState.CONNECTED ||
        connectionState === ConnectionState.CONNECTING
      ) {
        disconnectLive();
        setTimeout(() => {
          connectLiveVoice(preset.id, null);
        }, 250);
      } else {
        speakTextWithVoice(preset.sampleLine, {
          presetId: preset.id,
          customVoiceId: null,
        });
      }
    },
    [addLog, connectLiveVoice, connectionState, disconnectLive, speakTextWithVoice]
  );

  const handleSelectCustomVoice = useCallback(
    (voice: NeuralVoiceEntry) => {
      playAckTick();
      const customObj = {
        id: voice.id,
        displayName: voice.displayName,
        languageCode: voice.languageCode,
      };
      setActiveCustomVoice(customObj);
      previousInteractionIdRef.current = null;
      try {
        localStorage.setItem(CUSTOM_VOICE_STORAGE_KEY, JSON.stringify(customObj));
      } catch {}
      addLog('SYSTEM', `Neural Voice Switched -> ${voice.displayName} (${voice.id})`);
      setShowVoiceModal(false);

      if (
        connectionState === ConnectionState.CONNECTED ||
        connectionState === ConnectionState.CONNECTING
      ) {
        disconnectLive();
        setTimeout(() => {
          connectLiveVoice(activePresetId, voice.id);
        }, 250);
      } else {
        speakTextWithVoice('Voice profile calibrated and standing by.', {
          presetId: activePresetId,
          customVoiceId: voice.id,
          customLanguage: voice.languageCode,
        });
      }
    },
    [
      activePresetId,
      addLog,
      connectLiveVoice,
      connectionState,
      disconnectLive,
      speakTextWithVoice,
    ]
  );

  // ----------------------------------------------------------------------------
  // TEXT COMMAND HANDLER (Injects into Live Voice if active, or REST API)
  // ----------------------------------------------------------------------------
  const postTextInteract = useCallback(async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/jarvis/interact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as InteractResponse;
    if (!res.ok || data.error) {
      throw new Error(data.error || `Server error (${res.status})`);
    }
    if (data.interactionId) {
      previousInteractionIdRef.current = data.interactionId;
    }
    return data;
  }, []);

  const handleCommandSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = commandInput.trim();
    if (!text || isProcessing) return;

    setCommandInput('');
    setLiveUserLine(text);
    addLog('USER', text);
    playAckTick();

    // If Live Voice WebSocket is open, send directly into Live session so JARVIS replies aloud
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      if (isVisionOpenRef.current) {
        const freshFrame = visionHudRef.current?.captureFrame();
        if (freshFrame) {
          wsRef.current.send(JSON.stringify({ type: 'video', data: freshFrame }));
        }
      }
      outputTranscriptBufRef.current = '';
      wsRef.current.send(JSON.stringify({ type: 'text', text }));
      return;
    }

    // Otherwise use REST Interactions + Gemini TTS (attach live camera frame if Vision Mode is ON)
    setIsProcessing(true);
    setLastActionLink(null);
    const liveFrame = isVisionOpenRef.current ? visionHudRef.current?.captureFrame() : null;
    try {
      let data = await postTextInteract({
        message: text,
        previousInteractionId: previousInteractionIdRef.current ?? undefined,
        presetId: activePresetId,
        visionActive: isVisionOpenRef.current,
        ...(liveFrame ? { imageBase64: liveFrame, mimeType: 'image/jpeg' } : {}),
      });

      while (data.functionCalls && data.functionCalls.length > 0) {
        const toolResults = [];
        for (const call of data.functionCalls) {
          const toolResult = await executeToolCall(call.name, call.args || {});
          toolResults.push({
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: toolResult,
          });
        }
        data = await postTextInteract({
          previousInteractionId: previousInteractionIdRef.current ?? undefined,
          toolResults,
          presetId: activePresetId,
        });
      }

      const reply = (data.text || '').trim();
      if (reply) {
        setLastReply(reply);
        addLog('AI', reply);
        await speakTextWithVoice(reply);
      }
    } catch (err: any) {
      addLog('SYSTEM', `Error: ${err?.message || String(err)}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleMic = () => {
    const next = !isMicEnabled;
    setIsMicEnabled(next);
    isMicEnabledRef.current = next;
    if (micStreamRef.current) {
      micStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = next;
      });
    }
    addLog('SYSTEM', `Microphone ${next ? 'LIVE' : 'MUTED'}.`);
  };

  const toggleSpeaker = () => {
    const next = !isSpeakerEnabled;
    setIsSpeakerEnabled(next);
    isSpeakerEnabledRef.current = next;
    if (!next) {
      clearQueuedOutputAudio();
    }
    addLog('SYSTEM', `Audio output ${next ? 'ACTIVE' : 'MUTED'}.`);
  };

  const toggleVisionMode = useCallback(() => {
    playAckTick();
    setIsVisionOpen((prev) => !prev);
  }, []);

  const handleVisionScanUpdate = useCallback((scan: VisionScanResult) => {
    latestVisionResultRef.current = scan;
    setVisionObjectCount(scan.objects.length);
  }, []);

  const handleLiveVideoFrame = useCallback((frameDataUrl: string) => {
    if (!isVisionOpenRef.current) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'video', data: frameDataUrl }));
    }
  }, []);

  const handleCloseVision = useCallback(() => {
    setIsVisionOpen(false);
  }, []);

  const handleLockSystem = () => {
    setIsVisionOpen(false);
    disconnectLive();
    setIsAuthenticated(false);
  };

  // ----------------------------------------------------------------------------
  // REAL TELEMETRY & CLOCK & ENVIRONMENT
  // ----------------------------------------------------------------------------
  const [stats, setStats] = useState({
    health: 100,
    cores: [64, 58, 72, 52],
    ramPct: 62,
    swapPct: 28,
    uplinkMbps: 128.6,
    downlinkMbps: 256.4,
    networkHistory: [28, 42, 35, 58, 46, 62, 51, 68, 54, 72, 60, 64],
    power: 100,
    charging: true,
    activeProcesses: typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 8) * 16 : 128,
    tempC: 24,
    humidity: 48,
    pressure: 1013,
  });

  useEffect(() => {
    const timer = setInterval(() => {
      setNowDate(new Date());
      setUptimeSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if ((navigator as any).getBattery) {
      (navigator as any)
        .getBattery()
        .then((bat: any) => {
          setStats((prev) => ({
            ...prev,
            power: Math.round(bat.level * 100),
            charging: Boolean(bat.charging),
          }));
        })
        .catch(() => {});
    }

    // Real network & memory telemetry sampling
    const interval = setInterval(async () => {
      const start = performance.now();
      let pingMs = 16;
      try {
        await fetch('/api/health');
        pingMs = Math.max(2, Math.round(performance.now() - start));
      } catch (_) {}

      const conn = (navigator as any).connection;
      const downlink = typeof conn?.downlink === 'number' && conn.downlink > 0 ? conn.downlink * 12 : 240 + Math.random() * 24;
      const uplink = Math.round(downlink * 0.48 * 10) / 10;

      const perfMem = (performance as any).memory;
      const ramPct = perfMem
        ? Math.min(95, Math.max(24, Math.round((perfMem.usedJSHeapSize / perfMem.jsHeapSizeLimit) * 100) + 38))
        : 64 + Math.round(Math.random() * 12);

      const loadBoost = isSpeaking || isProcessing ? 18 : 0;

      setStats((prev) => ({
        ...prev,
        cores: prev.cores.map((c) =>
          Math.min(98, Math.max(25, Math.round(c + (Math.random() * 14 - 7) + loadBoost * 0.15)))
        ),
        ramPct,
        swapPct: Math.min(75, Math.max(18, Math.round(ramPct * 0.55))),
        uplinkMbps: Number(uplink.toFixed(1)),
        downlinkMbps: Number(downlink.toFixed(1)),
        networkHistory: [...prev.networkHistory.slice(1), Math.min(100, Math.max(15, 100 - pingMs + Math.random() * 20))],
      }));
    }, 2200);

    return () => clearInterval(interval);
  }, [isProcessing, isSpeaking]);

  useEffect(() => {
    return () => {
      disconnectLive();
    };
  }, [disconnectLive]);

  const formatUptime = (sec: number) => {
    const h = String(Math.floor(sec / 3600)).padStart(2, '0');
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `00:${h}:${m}:${s}`;
  };

  if (!isAuthenticated) {
    return <FaceLogin onLogin={() => setIsAuthenticated(true)} />;
  }

  const isLive = connectionState === ConnectionState.CONNECTED;
  const activeSegments = isSpeaking ? 16 : isLive ? 14 : 12;

  return (
    <div className="relative w-screen h-screen bg-[#01060e] text-sky-300 overflow-hidden flex flex-col font-[Rajdhani] select-none">
      {/* Deep Space Ambient Lighting & Subtle Grid */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(14,74,132,0.42)_0%,rgba(2,10,24,0.85)_55%,#01040a_100%)]"></div>
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(56, 189, 248, 0.25) 1px, transparent 1px), linear-gradient(90deg, rgba(56, 189, 248, 0.25) 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        ></div>
      </div>

      {/* ================= TOP STARK HUD HEADER ================= */}
      <header className="relative z-30 w-full px-5 pt-2.5 pb-1.5 flex items-start justify-between shrink-0">
        {/* Top-Left System Status */}
        <div className="flex items-center gap-5 text-[11px] font-mono tracking-widest text-sky-400/90 pt-1">
          <span>JARVIS OS Ver. 2.0.1</span>
          <span className="text-sky-600">|</span>
          <span>
            STATUS:{' '}
            <strong className={isLive ? 'text-emerald-400' : 'text-sky-200'}>
              {isLive ? 'LIVE VOICE' : 'ONLINE'}
            </strong>
          </span>
        </div>

        {/* Center JARVIS Title Lockup */}
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-4">
            <div className="hidden md:flex items-center">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
              <span className="w-24 lg:w-36 h-[1px] bg-gradient-to-r from-sky-400/70 to-transparent"></span>
            </div>
            <h1 className="text-3xl md:text-5xl font-bold tracking-[0.28em] text-sky-300 drop-shadow-[0_0_16px_rgba(56,189,248,0.85)] leading-none">
              JARVIS
            </h1>
            <div className="hidden md:flex items-center">
              <span className="w-24 lg:w-36 h-[1px] bg-gradient-to-l from-sky-400/70 to-transparent"></span>
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>
            </div>
          </div>
          <p className="text-[10px] md:text-[11px] tracking-[0.34em] text-sky-400/80 uppercase mt-1">
            JUST A RATHER VERY INTELLIGENT SYSTEM
          </p>
        </div>

        {/* Top-Right Date / Time / Quick Controls */}
        <div className="flex items-center gap-2.5 pt-1">
          <div className="hidden xl:flex items-center gap-4 text-[11px] font-mono tracking-widest text-sky-400/90 mr-1">
            <span className="tabular-nums">DATE: {nowDate.toLocaleDateString()}</span>
            <span className="tabular-nums">
              TIME: {nowDate.toLocaleTimeString([], { hour12: false })}
            </span>
          </div>
          <button
            onClick={() => setShowVoiceModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 border border-sky-400/50 bg-sky-950/45 hover:bg-sky-900/60 text-[11px] font-mono text-sky-100 transition-colors cursor-pointer"
            title="Select Voice Style & Persona (Boy, Amitabh Style, ElevenLabs)"
          >
            <AudioLines size={13} className="text-sky-300" />
            <span className="hidden sm:inline uppercase truncate max-w-[140px]">
              {activeCustomVoice
                ? activeCustomVoice.displayName
                : getVoicePresetById(activePresetId).name.split('—')[0].trim()}
            </span>
          </button>
          <button
            onClick={toggleVisionMode}
            className={`flex items-center gap-1.5 px-2.5 py-1 border text-[11px] font-mono transition-colors cursor-pointer ${
              isVisionOpen
                ? 'border-emerald-400/70 bg-emerald-950/60 text-emerald-200 shadow-[0_0_12px_rgba(52,211,153,0.3)] hover:bg-emerald-900/60'
                : 'border-sky-500/35 bg-sky-950/35 hover:bg-sky-900/50 text-sky-200'
            }`}
            title={isVisionOpen ? 'Turn Off JARVIS Vision Mode' : 'Turn On JARVIS Vision Mode (Object Detection)'}
          >
            {isVisionOpen ? <Eye size={13} /> : <EyeOff size={13} />}
            <span className="hidden sm:inline uppercase">VISION</span>
            {isVisionOpen && <span className="tabular-nums text-[10px]">{visionObjectCount}</span>}
          </button>
          <button
            onClick={() => {
              refreshMemories();
              setShowMemoryModal(true);
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 border border-sky-500/35 bg-sky-950/35 hover:bg-sky-900/50 text-[11px] font-mono text-sky-200 transition-colors cursor-pointer"
            title="Memory Bank"
          >
            <Brain size={13} />
            <span className="tabular-nums">{memories.length}</span>
          </button>
          <button
            onClick={() => setShowLogsModal(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 border border-sky-500/35 bg-sky-950/35 hover:bg-sky-900/50 text-[11px] font-mono text-sky-200 transition-colors cursor-pointer"
            title="System Logs"
          >
            <Terminal size={13} />
          </button>
          <button
            onClick={handleLockSystem}
            className="flex items-center gap-1.5 px-2.5 py-1 border border-sky-500/35 bg-sky-950/35 hover:bg-red-950/50 hover:border-red-400/50 hover:text-red-300 text-[11px] font-mono text-sky-200 transition-colors cursor-pointer"
            title="Lock System (Face Unlock)"
          >
            <Lock size={13} />
            <span className="hidden sm:inline">LOCK</span>
          </button>
        </div>
      </header>

      {/* ================= MAIN 3-COLUMN STARK HUD BODY ================= */}
      <main className="relative z-20 flex-1 grid grid-cols-1 lg:grid-cols-[260px_1fr_260px] xl:grid-cols-[290px_1fr_290px] gap-4 px-4 pb-3 pt-1 min-h-0 overflow-hidden">
        {/* -------- LEFT COLUMN (Diagnostics, CPU, Memory, Network, Environment) -------- */}
        <aside className="hidden lg:flex flex-col gap-2.5 min-h-0">
          <TechPanel title="SYSTEM DIAGNOSTICS" className="shrink-0">
            <SystemHealthGauge percent={stats.health} />
          </TechPanel>

          <TechPanel title="CPU USAGE" className="shrink-0">
            <div className="space-y-1.5">
              {stats.cores.map((val, idx) => (
                <div key={idx} className="flex items-center gap-2 text-[10px]">
                  <span className="w-14 text-sky-400/80 shrink-0">CORE {idx + 1}</span>
                  <div className="flex-1 h-1.5 bg-sky-950/80 border border-sky-500/20 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-sky-500 to-cyan-200 shadow-[0_0_8px_#38bdf8] transition-all duration-700"
                      style={{ width: `${val}%` }}
                    ></div>
                  </div>
                  <span className="w-8 text-right text-sky-200 tabular-nums">{val}%</span>
                </div>
              ))}
            </div>
          </TechPanel>

          <TechPanel title="MEMORY USAGE" className="shrink-0">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-[10px]">
                <span className="w-12 text-sky-400/80">RAM</span>
                <div className="flex-1 h-1.5 bg-sky-950/80 border border-sky-500/20 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-sky-500 to-cyan-200 transition-all duration-700"
                    style={{ width: `${stats.ramPct}%` }}
                  ></div>
                </div>
                <span className="w-8 text-right text-sky-200 tabular-nums">{stats.ramPct}%</span>
              </div>
              <div className="flex items-center gap-2 text-[10px]">
                <span className="w-12 text-sky-400/80">SWAP</span>
                <div className="flex-1 h-1.5 bg-sky-950/80 border border-sky-500/20 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-sky-500 to-cyan-200 transition-all duration-700"
                    style={{ width: `${stats.swapPct}%` }}
                  ></div>
                </div>
                <span className="w-8 text-right text-sky-200 tabular-nums">{stats.swapPct}%</span>
              </div>
            </div>
          </TechPanel>

          <TechPanel title="NETWORK STATUS" className="flex-1 min-h-[115px]">
            <div className="flex flex-col justify-between h-full gap-1.5">
              <div className="space-y-0.5 text-[10px]">
                <div className="flex justify-between">
                  <span className="text-sky-400/75">UPLINK</span>
                  <span className="text-sky-200 tabular-nums">{stats.uplinkMbps} Mbps</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sky-400/75">DOWNLINK</span>
                  <span className="text-sky-200 tabular-nums">{stats.downlinkMbps} Mbps</span>
                </div>
              </div>
              <div className="flex-1 min-h-0 flex items-end">
                <DataGraph data={stats.networkHistory} height={48} color="#38bdf8" />
              </div>
            </div>
          </TechPanel>

          <TechPanel title="ENVIRONMENT" className="shrink-0">
            <div className="space-y-1.5 text-[10px]">
              <div className="flex items-center gap-2">
                <span className="w-16 text-sky-400/80">TEMP</span>
                <div className="flex-1 h-1.5 bg-sky-950/80 overflow-hidden">
                  <div className="h-full bg-sky-400" style={{ width: '58%' }}></div>
                </div>
                <span className="w-12 text-right text-sky-200 tabular-nums">{stats.tempC}°C</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-16 text-sky-400/80">HUMIDITY</span>
                <div className="flex-1 h-1.5 bg-sky-950/80 overflow-hidden">
                  <div className="h-full bg-sky-400" style={{ width: `${stats.humidity}%` }}></div>
                </div>
                <span className="w-12 text-right text-sky-200 tabular-nums">{stats.humidity}%</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-16 text-sky-400/80">PRESSURE</span>
                <div className="flex-1 h-1.5 bg-sky-950/80 overflow-hidden">
                  <div className="h-full bg-sky-400" style={{ width: '74%' }}></div>
                </div>
                <span className="w-12 text-right text-sky-200 tabular-nums">{stats.pressure} hPa</span>
              </div>
            </div>
          </TechPanel>
        </aside>

        {/* -------- CENTER ARENA (Arc Reactor + Flanks + Live Talking + Status Bar) -------- */}
        <section className="flex flex-col items-center justify-between min-h-0 relative">
          {/* Upper/Middle Center Stage */}
          <div className="flex-1 w-full flex items-center justify-center gap-4 xl:gap-8 relative min-h-0">
            {/* Left Flank Telemetry + Holo Figure */}
            <div className="hidden md:flex flex-col items-center justify-between h-[330px] w-32 shrink-0">
              <div className="w-full border border-sky-500/25 bg-[#030d1c]/65 px-3 py-2 text-left">
                <div className="text-[10px] tracking-[0.18em] text-sky-400/80">POWER LEVEL</div>
                <div className="text-2xl font-bold text-white leading-tight tabular-nums">
                  {stats.power}%
                </div>
                <div className="text-[9px] tracking-[0.2em] text-sky-400/70">
                  {stats.charging ? 'CURRENTLY' : 'BATTERY'}
                </div>

                <div className="mt-2 pt-2 border-t border-sky-500/20">
                  <div className="text-[10px] tracking-[0.18em] text-sky-400/80">HOLDING</div>
                  <div className="text-xl font-bold text-white leading-tight tabular-nums">
                    100%
                  </div>
                  <div className="text-[9px] tracking-[0.2em] text-sky-400/70">STABLE</div>
                </div>
              </div>

              <Mark85SuitBlueprint compact />

              <HoloGlobe />
            </div>

            {/* Central Arc Reactor + Interactive Live Voice Trigger */}
            <div className="relative flex items-center justify-center">
              <ArcReactor isActive={isLive} isSpeaking={isSpeaking}>
                <JarvisVisualizer
                  analyser={outputAnalyserState}
                  inputAnalyser={inputAnalyserState}
                  isActive={isLive}
                />
              </ArcReactor>

              {/* Hologram Overlay */}
              {activeHologram && (
                <div className="absolute inset-0 z-40 flex items-center justify-center pointer-events-none animate-in fade-in zoom-in duration-300">
                  <div className="p-6 rounded-full bg-black/60 backdrop-blur-md border border-sky-400/60 shadow-[0_0_32px_rgba(56,189,248,0.65)]">
                    {activeHologram === 'wave' && (
                      <Hand className="w-20 h-20 text-sky-100 drop-shadow-[0_0_12px_rgba(255,255,255,0.9)]" />
                    )}
                    {activeHologram === 'handshake' && (
                      <div className="flex">
                        <Hand className="w-20 h-20 text-sky-100 -mr-5" />
                        <Hand className="w-20 h-20 text-sky-300 scale-x-[-1]" />
                      </div>
                    )}
                    {activeHologram === 'heart' && (
                      <Heart className="w-20 h-20 text-pink-400 fill-pink-500/25 drop-shadow-[0_0_24px_rgba(236,72,153,0.9)]" />
                    )}
                    {activeHologram === 'thumb' && (
                      <ThumbsUp className="w-20 h-20 text-sky-100 drop-shadow-[0_0_12px_rgba(255,255,255,0.9)]" />
                    )}
                    {activeHologram === 'alert' && (
                      <Activity className="w-20 h-20 text-red-400 drop-shadow-[0_0_24px_rgba(239,68,68,0.9)]" />
                    )}
                  </div>
                </div>
              )}

              {/* Center Interactive Power / Voice Ring */}
              <div className="absolute inset-0 z-30 flex items-center justify-center pointer-events-none">
                {!isLive && connectionState !== ConnectionState.CONNECTING && (
                  <button
                    onClick={() => connectLiveVoice()}
                    className="pointer-events-auto group flex flex-col items-center justify-center w-24 h-24 rounded-full border-2 border-sky-300/60 bg-[#020a18]/75 hover:bg-sky-900/60 transition-all duration-300 shadow-[0_0_28px_rgba(56,189,248,0.5)] hover:shadow-[0_0_46px_rgba(56,189,248,0.85)] cursor-pointer"
                    title="Start Live Voice Conversation with JARVIS"
                  >
                    <Power className="w-7 h-7 text-sky-200 group-hover:text-white transition-colors" />
                    <span className="text-[9px] tracking-[0.22em] text-sky-300 mt-1 font-bold">
                      TALK
                    </span>
                  </button>
                )}
                {connectionState === ConnectionState.CONNECTING && (
                  <div className="flex flex-col items-center justify-center w-24 h-24 rounded-full border-2 border-sky-400/50 bg-[#020a18]/80">
                    <div className="w-7 h-7 border-2 border-sky-300 border-t-transparent rounded-full animate-spin"></div>
                    <span className="text-[8px] tracking-[0.2em] text-sky-300 mt-1.5">
                      LINKING
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Right Flank Telemetry + Blueprints */}
            <div className="hidden md:flex flex-col items-center justify-between h-[330px] w-36 shrink-0">
              <div className="w-full border border-sky-500/25 bg-[#030d1c]/65 px-3 py-2 text-left">
                <div className="text-[10px] tracking-[0.18em] text-sky-400/80">SYSTEM UPTIME</div>
                <div className="text-base font-mono font-bold text-white tabular-nums mt-0.5">
                  {formatUptime(uptimeSeconds)}
                </div>

                <div className="mt-2 pt-2 border-t border-sky-500/20 flex justify-between items-baseline">
                  <span className="text-[9px] text-sky-400/75">ACTIVE PROCESSES</span>
                  <span className="text-sm font-bold text-white tabular-nums">
                    {stats.activeProcesses}
                  </span>
                </div>
                <div className="mt-1 flex justify-between items-baseline">
                  <span className="text-[9px] text-sky-400/75">THREATS DETECTED</span>
                  <span className="text-sm font-bold text-emerald-300 tabular-nums">0</span>
                </div>
              </div>

              <VehicleAndChopperHolo />
            </div>
          </div>

          {/* Lower Center: SYSTEM STATUS Banner + Live Conversation Readout + Command Bar & Bottom Dock */}
          <div className="w-full max-w-2xl flex flex-col items-center gap-2 z-30 shrink-0">
            {/* Live Voice Transcript / Reply Pill */}
            {(liveUserLine || lastReply || lastActionLink) && (
              <div className="w-full px-3 py-1.5 border border-sky-500/30 bg-[#020a18]/80 backdrop-blur-md text-center space-y-1">
                {liveUserLine && (
                  <div className="text-[11px] font-mono text-emerald-300/90 truncate">
                    SIR: &quot;{liveUserLine}&quot;
                  </div>
                )}
                {lastReply && (
                  <div className="text-xs md:text-sm text-sky-100 leading-snug line-clamp-2">
                    JARVIS: {lastReply}
                  </div>
                )}
                {lastActionLink && (
                  <div>
                    <a
                      href={lastActionLink.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 border border-sky-400/40 bg-sky-950/60 text-[11px] text-sky-200 hover:text-white"
                    >
                      <ExternalLink size={11} />
                      <span>{lastActionLink.label}</span>
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Photo-style SYSTEM STATUS Panel with 16-segment meter */}
            <div className="w-full border border-sky-500/35 bg-[#030d1c]/80 backdrop-blur-md px-5 py-2 flex flex-col items-center relative">
              <div className="absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-sky-400"></div>
              <div className="absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-sky-400"></div>
              <div className="absolute bottom-0 left-0 w-2 h-2 border-b-2 border-l-2 border-sky-400"></div>
              <div className="absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-sky-400"></div>

              <span className="text-[10px] tracking-[0.26em] text-sky-400/80 uppercase">
                SYSTEM STATUS
              </span>
              <span className="text-lg md:text-xl font-bold tracking-[0.22em] text-sky-100 drop-shadow-[0_0_10px_rgba(56,189,248,0.75)]">
                {isSpeaking
                  ? 'JARVIS SPEAKING'
                  : isLive
                  ? isMicEnabled
                    ? 'LIVE VOICE CHANNEL ACTIVE'
                    : 'LIVE VOICE // MIC MUTED'
                  : isProcessing
                  ? 'PROCESSING DIRECTIVE'
                  : 'ALL SYSTEMS OPERATIONAL'}
              </span>
              <div className="flex items-center gap-1 mt-1.5">
                {Array.from({ length: 16 }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2.5 h-3 transition-all duration-150 ${
                      idx < activeSegments
                        ? 'bg-sky-400 shadow-[0_0_6px_#38bdf8]'
                        : 'bg-sky-950 border border-sky-800/40'
                    }`}
                  ></span>
                ))}
              </div>
            </div>

            {/* Typed Command Input + Bottom Circular HUD Controls */}
            <div className="w-full flex items-center gap-2">
              <form onSubmit={handleCommandSubmit} className="flex-1 flex items-center gap-1.5">
                <input
                  type="text"
                  value={commandInput}
                  onChange={(e) => setCommandInput(e.target.value)}
                  placeholder={
                    isLive
                      ? 'Speak freely with JARVIS, or type a command here...'
                      : 'Click TALK on the Arc Reactor for live voice, or type here...'
                  }
                  className="flex-1 bg-[#020a18]/85 border border-sky-500/35 focus:border-sky-300 px-3.5 py-2 text-xs md:text-sm font-mono text-sky-100 placeholder:text-sky-600 outline-none"
                />
                <button
                  type="submit"
                  disabled={!commandInput.trim() || isProcessing}
                  className="px-3.5 py-2 border border-sky-400/50 bg-sky-950/60 hover:bg-sky-800/60 disabled:opacity-40 text-sky-200 transition-colors cursor-pointer"
                  title="Send Command"
                >
                  <Send size={15} />
                </button>
              </form>

              {/* Circular Bottom HUD Action Nodes (matching photo footer strip) */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => (isLive ? disconnectLive() : connectLiveVoice())}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
                    isLive
                      ? 'border-red-400/70 bg-red-950/50 text-red-300 hover:bg-red-900/60'
                      : 'border-sky-400/60 bg-sky-950/60 text-sky-200 hover:bg-sky-800/60'
                  }`}
                  title={isLive ? 'Disconnect Live Voice' : 'Connect Live Voice'}
                >
                  <Power size={15} />
                </button>

                <button
                  onClick={() => setShowVoiceModal(true)}
                  className="w-9 h-9 rounded-full border border-sky-500/45 bg-sky-950/45 hover:bg-sky-900/60 text-sky-300 hover:text-white flex items-center justify-center transition-all cursor-pointer"
                  title="Change Voice Style (Boy, Amitabh, ElevenLabs, Neural)"
                >
                  <AudioLines size={15} />
                </button>

                <button
                  onClick={toggleMic}
                  disabled={!isLive}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all cursor-pointer disabled:opacity-35 ${
                    !isMicEnabled
                      ? 'border-red-400/60 bg-red-950/40 text-red-300'
                      : 'border-sky-500/45 bg-sky-950/45 text-sky-300 hover:text-white'
                  }`}
                  title={isMicEnabled ? 'Mute Mic' : 'Unmute Mic'}
                >
                  {isMicEnabled ? <Mic size={15} /> : <MicOff size={15} />}
                </button>

                <button
                  onClick={toggleVisionMode}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
                    isVisionOpen
                      ? 'border-emerald-400/75 bg-emerald-950/60 text-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.4)] hover:bg-emerald-900/60'
                      : 'border-sky-500/45 bg-sky-950/45 text-sky-300 hover:text-white'
                  }`}
                  title={isVisionOpen ? 'Disable Vision Mode' : 'Enable Vision Mode (Camera Object Detection)'}
                >
                  {isVisionOpen ? <Eye size={15} /> : <EyeOff size={15} />}
                </button>

                <button
                  onClick={toggleSpeaker}
                  className={`w-9 h-9 rounded-full border flex items-center justify-center transition-all cursor-pointer ${
                    !isSpeakerEnabled
                      ? 'border-amber-400/60 bg-amber-950/40 text-amber-300'
                      : 'border-sky-500/45 bg-sky-950/45 text-sky-300 hover:text-white'
                  }`}
                  title={isSpeakerEnabled ? 'Mute Speaker' : 'Unmute Speaker'}
                >
                  {isSpeakerEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* -------- RIGHT COLUMN (Weapons Systems, Suit Diagnostics, Targeting System) -------- */}
        <aside className="hidden lg:flex flex-col gap-2.5 min-h-0">
          <TechPanel title="WEAPONS SYSTEMS" className="shrink-0">
            <div className="space-y-2 text-[11px]">
              {[
                { key: 'missiles', label: 'MISSILES', val: '12', sub: 'LOADED', icon: Rocket },
                { key: 'unibeam', label: 'UNIBEAM', val: '100%', sub: 'CHARGED', icon: Zap },
                { key: 'repulsors', label: 'REPULSORS', val: '100%', sub: 'ONLINE', icon: Radio },
                { key: 'smartguns', label: 'SMART GUNS', val: '100%', sub: 'ONLINE', icon: Crosshair },
              ].map((w) => {
                const Icon = w.icon;
                const active = weaponsArmed[w.key];
                return (
                  <button
                    key={w.key}
                    onClick={() => {
                      setWeaponsArmed((prev) => ({ ...prev, [w.key]: !prev[w.key] }));
                      playAckTick();
                      addLog('SYSTEM', `${w.label}: ${active ? 'STANDBY' : 'ARMED'}`);
                    }}
                    className="w-full flex items-center justify-between gap-2 text-left hover:bg-sky-500/10 px-1 py-0.5 rounded transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                          active
                            ? 'border-sky-400/70 bg-sky-500/20 text-sky-300'
                            : 'border-slate-700 bg-slate-900 text-slate-500'
                        }`}
                      >
                        <Icon size={11} />
                      </span>
                      <div className="leading-tight">
                        <div className="text-sky-200 font-semibold tracking-wider">{w.label}</div>
                        <div className="text-[8px] text-sky-500 tracking-widest">
                          {active ? w.sub : 'STANDBY'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sky-100 font-bold tabular-nums">{w.val}</span>
                      <span
                        className={`w-10 h-1.5 ${
                          active ? 'bg-sky-400 shadow-[0_0_6px_#38bdf8]' : 'bg-slate-800'
                        }`}
                      ></span>
                    </div>
                  </button>
                );
              })}
            </div>
          </TechPanel>

          <TechPanel title="SUIT DIAGNOSTICS" rightLabel="MARK LXXXV" className="flex-1 min-h-[210px]">
            <div className="flex flex-col justify-between h-full">
              <div className="flex items-center gap-3 flex-1 min-h-0">
                <div className="shrink-0 flex items-center justify-center">
                  <Mark85SuitBlueprint />
                </div>
                <div className="flex-1 space-y-1.5 text-[10px]">
                  {[
                    ['POWER UNIT', `${stats.power}%`],
                    ['ARC REACTOR', '100%'],
                    ['SYSTEMS', '100%'],
                    ['MOBILITY', '100%'],
                    ['WEAPONS', weaponsArmed.repulsors ? '100%' : '85%'],
                    ['DEFENSES', '100%'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between border-b border-sky-500/15 pb-0.5">
                      <span className="text-sky-400/80">{k}</span>
                      <span className="text-sky-100 font-bold tabular-nums">{v}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="text-center text-[10px] tracking-[0.22em] text-sky-300 border-t border-sky-500/20 pt-1.5">
                ALL SYSTEMS OPERATIONAL
              </div>
            </div>
          </TechPanel>

          <TechPanel title="TARGETING SYSTEM" className="shrink-0">
            <div className="flex items-center justify-between gap-3">
              <TargetingRadar active={isLive || true} />
              <div className="flex-1 space-y-1.5 text-[10px]">
                <div className="flex justify-between">
                  <span className="text-sky-400/80">TARGETS</span>
                  <span className="text-sky-100 font-bold tabular-nums">12</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sky-400/80">RANGE</span>
                  <span className="text-sky-100 font-bold tabular-nums">2.3 KM</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sky-400/80">ACCURACY</span>
                  <span className="text-sky-100 font-bold tabular-nums">98.7%</span>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-sky-500/20">
                  <span className="text-sky-300 font-bold">LOCKED ON</span>
                  <Lock size={12} className="text-sky-300" />
                </div>
              </div>
            </div>
          </TechPanel>
        </aside>
      </main>

      {/* Memory Bank Modal */}
      {showMemoryModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg border border-sky-400/45 bg-[#030c1a] p-6 shadow-[0_0_40px_rgba(56,189,248,0.25)]">
            <div className="flex items-center justify-between border-b border-sky-500/25 pb-3 mb-4">
              <div className="flex items-center gap-2 text-sky-200 font-bold tracking-widest">
                <Brain size={18} />
                <span>LONG-TERM MEMORY BANK</span>
              </div>
              <button
                onClick={() => setShowMemoryModal(false)}
                className="text-sky-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {memories.length === 0 ? (
              <p className="text-sm text-sky-400/70 font-mono py-8 text-center">
                No memories stored yet. Say or type &quot;Remember that...&quot; to store a fact.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {memories.map((m, i) => (
                  <div
                    key={i}
                    className="flex items-start justify-between gap-3 p-3 border border-sky-500/25 bg-[#01060e]/80"
                  >
                    <div className="min-w-0">
                      {m.topic && (
                        <div className="text-[10px] font-mono text-sky-400 uppercase tracking-wider">
                          {m.topic}
                        </div>
                      )}
                      <div className="text-sm text-sky-100">{m.fact}</div>
                      <div className="text-[10px] font-mono text-sky-600 mt-1">
                        {new Date(m.timestamp).toLocaleString()}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        memoryService.forgetMemory(m.fact);
                        refreshMemories();
                      }}
                      className="text-sky-600 hover:text-red-400 transition-colors cursor-pointer shrink-0"
                      title="Delete memory"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* System Logs Drawer Modal */}
      {showLogsModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl h-[70vh] flex flex-col border border-sky-400/45 bg-[#030c1a] p-5 shadow-[0_0_40px_rgba(56,189,248,0.25)]">
            <div className="flex items-center justify-between border-b border-sky-500/25 pb-3 mb-3">
              <div className="flex items-center gap-2 text-sky-200 font-bold tracking-widest">
                <Terminal size={18} />
                <span>SYSTEM DIAGNOSTIC LOGS</span>
              </div>
              <button
                onClick={() => setShowLogsModal(false)}
                className="text-sky-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <TerminalLog logs={logs} />
            </div>
          </div>
        </div>
      )}

      {/* Voice & Persona Matrix Modal */}
      <VoiceMatrixModal
        isOpen={showVoiceModal}
        onClose={() => setShowVoiceModal(false)}
        activePresetId={activePresetId}
        activeCustomVoiceId={activeCustomVoice?.id ?? null}
        neuralVoices={neuralVoices}
        elevenLabsConfigured={elevenLabsConfigured}
        previewingId={previewingId}
        onSelectPreset={handleSelectPreset}
        onSelectCustomVoice={handleSelectCustomVoice}
        onPreviewVoice={({ id, text, presetId, customVoiceId, customLanguage }) => {
          speakTextWithVoice(text, {
            presetId,
            customVoiceId: customVoiceId ?? null,
            customLanguage,
            previewKey: id,
          });
        }}
      />
      {/* Opt-in Corner Vision Camera HUD (ONLY active when Vision Mode is turned ON) */}
      {isVisionOpen && (
        <VisionHud
          ref={visionHudRef}
          onClose={handleCloseVision}
          onScanUpdate={handleVisionScanUpdate}
          onFrameCapture={handleLiveVideoFrame}
          isLiveStreaming={isLive}
          onLog={addLog}
        />
      )}
    </div>
  );
}
