import React, { useMemo, useState } from 'react';
import { AudioLines, Check, Loader2, Search, Sparkles, Volume2, X } from 'lucide-react';
import {
  NeuralVoiceEntry,
  VOICE_PRESETS,
  VoiceCategory,
  VoicePreset,
} from '../../data/voicePresets';

interface VoiceMatrixModalProps {
  isOpen: boolean;
  onClose: () => void;
  activePresetId: string;
  activeCustomVoiceId: string | null;
  neuralVoices: NeuralVoiceEntry[];
  elevenLabsConfigured: boolean;
  previewingId: string | null;
  onSelectPreset: (preset: VoicePreset) => void;
  onSelectCustomVoice: (voice: NeuralVoiceEntry) => void;
  onPreviewVoice: (opts: {
    id: string;
    text: string;
    presetId?: string;
    customVoiceId?: string;
    customLanguage?: string;
  }) => void;
}

type TabKey = 'all' | VoiceCategory | 'neural';

export const VoiceMatrixModal: React.FC<VoiceMatrixModalProps> = ({
  isOpen,
  onClose,
  activePresetId,
  activeCustomVoiceId,
  neuralVoices,
  elevenLabsConfigured,
  previewingId,
  onSelectPreset,
  onSelectCustomVoice,
  onPreviewVoice,
}) => {
  const [activeTab, setActiveTab] = useState<TabKey>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return VOICE_PRESETS.filter((p) => {
      if (activeTab !== 'all' && activeTab !== 'neural' && p.category !== activeTab) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.accent.toLowerCase().includes(q) ||
        p.badge.toLowerCase().includes(q) ||
        p.elevenLabsLabel.toLowerCase().includes(q)
      );
    });
  }, [activeTab, searchQuery]);

  const filteredNeural = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return neuralVoices
      .filter((v) => {
        if (!q) return true;
        return (
          v.id.toLowerCase().includes(q) ||
          v.displayName.toLowerCase().includes(q) ||
          v.description.toLowerCase().includes(q) ||
          v.accent.toLowerCase().includes(q) ||
          v.languageCode.toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [neuralVoices, searchQuery]);

  if (!isOpen) return null;

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'all', label: `ALL PROFILES (${VOICE_PRESETS.length})` },
    { key: 'boy', label: 'BOY // CONFIDENT' },
    { key: 'amitabh', label: 'AMITABH STYLE' },
    { key: 'elevenlabs', label: 'ELEVENLABS' },
    { key: 'classic', label: 'CLASSIC' },
    { key: 'female', label: 'FEMALE AI' },
    { key: 'neural', label: `NEURAL BANK (${neuralVoices.length || '...'})` },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[86vh] flex flex-col border border-sky-400/50 bg-[#030c1a] shadow-[0_0_50px_rgba(56,189,248,0.28)] relative">
        {/* Corner brackets */}
        <div className="absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-sky-400 pointer-events-none" />
        <div className="absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-sky-400 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-sky-400 pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-sky-400 pointer-events-none" />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-sky-500/25">
          <div className="flex items-center gap-2.5">
            <AudioLines className="w-5 h-5 text-sky-300" />
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-[0.2em] text-sky-100">
                VOICE &amp; PERSONA MATRIX
              </h2>
              <p className="text-[10px] font-mono tracking-widest text-sky-400/80">
                {elevenLabsConfigured
                  ? 'ELEVENLABS + NEURAL VOICE ENGINE // REAL-TIME DUPLEX READY'
                  : 'NEURAL VOICE ENGINE + ELEVENLABS PERSONA PROFILES // LIVE READY'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 border border-sky-500/30 text-sky-400 hover:text-white hover:border-sky-300 transition-colors cursor-pointer"
            title="Close Voice Matrix"
          >
            <X size={18} />
          </button>
        </div>

        {/* Search & Tabs */}
        <div className="px-5 py-3 border-b border-sky-500/20 space-y-2.5 bg-[#020814]">
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-sky-500 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search voices (Confident Boy, Amitabh, ElevenLabs, British, Indian...)"
              className="w-full bg-[#030c1a] border border-sky-500/30 focus:border-sky-300 pl-9 pr-3 py-1.5 text-xs font-mono text-sky-100 placeholder:text-sky-600 outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-2.5 py-1 text-[10px] font-mono tracking-wider border transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-300 bg-sky-500/25 text-white shadow-[0_0_10px_rgba(56,189,248,0.3)]'
                      : 'border-sky-500/25 bg-sky-950/30 text-sky-400 hover:text-sky-200 hover:border-sky-400/50'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Voice Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab !== 'neural' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredPresets.map((preset) => {
                const isSelected = !activeCustomVoiceId && activePresetId === preset.id;
                const isPreviewing = previewingId === preset.id;
                const isAmitabh = preset.category === 'amitabh';
                const isBoy = preset.category === 'boy';

                return (
                  <div
                    key={preset.id}
                    className={`flex flex-col justify-between p-3.5 border transition-all ${
                      isSelected
                        ? 'border-sky-300 bg-sky-950/55 shadow-[0_0_18px_rgba(56,189,248,0.22)]'
                        : 'border-sky-500/25 bg-[#01060e]/85 hover:border-sky-400/60'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-sky-100 tracking-wide">
                              {preset.name}
                            </span>
                            {isBoy && <Sparkles size={12} className="text-amber-300" />}
                          </div>
                          <div className="text-[10px] font-mono text-sky-400/80 mt-0.5">
                            {preset.accent} • {preset.elevenLabsLabel}
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 text-[9px] font-mono tracking-widest border shrink-0 ${
                            isAmitabh
                              ? 'border-amber-400/50 bg-amber-950/40 text-amber-300'
                              : isBoy
                              ? 'border-emerald-400/50 bg-emerald-950/40 text-emerald-300'
                              : 'border-sky-500/40 bg-sky-950/50 text-sky-300'
                          }`}
                        >
                          {preset.badge}
                        </span>
                      </div>

                      <p className="text-xs text-sky-200/80 mt-2 leading-relaxed">
                        {preset.subtitle}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-sky-500/15">
                      <button
                        onClick={() =>
                          onPreviewVoice({
                            id: preset.id,
                            text: preset.sampleLine,
                            presetId: preset.id,
                          })
                        }
                        disabled={isPreviewing}
                        className="flex items-center gap-1.5 px-2.5 py-1 border border-sky-500/35 bg-sky-950/40 hover:bg-sky-900/55 text-[11px] font-mono text-sky-200 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {isPreviewing ? (
                          <Loader2 size={12} className="animate-spin text-sky-300" />
                        ) : (
                          <Volume2 size={12} className="text-sky-300" />
                        )}
                        <span>{isPreviewing ? 'SPEAKING...' : 'TEST VOICE'}</span>
                      </button>

                      <button
                        onClick={() => onSelectPreset(preset)}
                        className={`flex items-center gap-1.5 px-3 py-1 text-[11px] font-mono font-bold tracking-wider border transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-sky-400/60 bg-sky-500/20 hover:bg-sky-500/35 text-sky-100'
                        }`}
                      >
                        {isSelected && <Check size={12} />}
                        <span>{isSelected ? 'ACTIVE' : 'SELECT VOICE'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredPresets.length === 0 && (
                <div className="col-span-full text-center py-8 text-xs font-mono text-sky-500">
                  No voice profiles matched &quot;{searchQuery}&quot;. Try &quot;Neural Bank&quot; tab for 200+ more voices.
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {filteredNeural.map((voice) => {
                const isSelected = activeCustomVoiceId === voice.id;
                const isPreviewing = previewingId === `neural:${voice.id}`;
                return (
                  <div
                    key={voice.id}
                    className={`flex flex-col justify-between p-3 border transition-all ${
                      isSelected
                        ? 'border-sky-300 bg-sky-950/55'
                        : 'border-sky-500/20 bg-[#01060e]/85 hover:border-sky-400/50'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-sky-100 font-mono">
                          {voice.displayName} ({voice.id})
                        </span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 border border-sky-500/30 text-sky-300 uppercase">
                          {voice.languageCode} • {voice.gender}
                        </span>
                      </div>
                      <p className="text-[11px] text-sky-300/75 mt-1 leading-snug">
                        {voice.description || `${voice.accent} ${voice.pitch} pitch voice`}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-sky-500/15">
                      <button
                        onClick={() =>
                          onPreviewVoice({
                            id: `neural:${voice.id}`,
                            text: 'All tactical subsystems are nominal and ready for your directive.',
                            presetId: activePresetId,
                            customVoiceId: voice.id,
                            customLanguage: voice.languageCode,
                          })
                        }
                        disabled={isPreviewing}
                        className="flex items-center gap-1 px-2 py-0.5 border border-sky-500/30 bg-sky-950/40 hover:bg-sky-900/50 text-[10px] font-mono text-sky-200 cursor-pointer"
                      >
                        {isPreviewing ? (
                          <Loader2 size={11} className="animate-spin" />
                        ) : (
                          <Volume2 size={11} />
                        )}
                        <span>{isPreviewing ? 'TESTING...' : 'PREVIEW'}</span>
                      </button>

                      <button
                        onClick={() => onSelectCustomVoice(voice)}
                        className={`flex items-center gap-1 px-2.5 py-0.5 border text-[10px] font-mono font-bold cursor-pointer ${
                          isSelected
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/30 text-sky-100'
                        }`}
                      >
                        {isSelected && <Check size={11} />}
                        <span>{isSelected ? 'ACTIVE' : 'USE VOICE'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredNeural.length === 0 && (
                <div className="col-span-full text-center py-8 text-xs font-mono text-sky-500">
                  No neural voices found matching &quot;{searchQuery}&quot;.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
