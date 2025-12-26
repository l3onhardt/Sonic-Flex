import React, { useState, useRef, useEffect, useCallback } from 'react';
import { WaveformPlayer } from './components/WaveformPlayer';
import { VisualizerStage } from './components/VisualizerStage';
import { Button } from './components/Button';
import { ExportModal } from './components/ExportModal';
import { useVideoExport, ExportOptions } from './hooks/useVideoExport';
import { VisualizerMode } from './types';

// Icons
const PlayIcon = () => <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>;
const PauseIcon = () => <svg className="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" /></svg>;
const UploadIcon = () => <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>;
const ExportIcon = () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>;

const App: React.FC = () => {
  // Audio State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [fileName, setFileName] = useState<string>("No File Loaded");

  // Visualizer State
  // Default to Cosmic Matter + Spectrum
  const [activeModes, setActiveModes] = useState<Set<VisualizerMode>>(new Set([VisualizerMode.SPECTRUM_BARS, VisualizerMode.COSMIC_MATTER]));

  // Video Export
  const { progress: exportProgress, exportVideo, cancelExport, resetProgress } = useVideoExport();
  const visualizerCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Refs for Audio Context
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const startTimeRef = useRef<number>(0);
  const pausedAtRef = useRef<number>(0);

  // Initialize Audio Context on first user interaction
  const initAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      const analyser = audioContextRef.current.createAnalyser();
      analyser.fftSize = 2048;
      analyserRef.current = analyser;

      const gain = audioContextRef.current.createGain();
      gain.connect(audioContextRef.current.destination);
      gainNodeRef.current = gain;
    }
    // Resume if suspended
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    initAudioContext();
    setIsPlaying(false);
    stopAudio();

    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = async (event) => {
      const arrayBuffer = event.target?.result as ArrayBuffer;
      if (audioContextRef.current) {
        try {
          const decodedBuffer = await audioContextRef.current.decodeAudioData(arrayBuffer);
          setAudioBuffer(decodedBuffer);
          setDuration(decodedBuffer.duration);
          setCurrentTime(0);
          pausedAtRef.current = 0;
        } catch (error) {
          console.error("Error decoding audio", error);
          alert("Error decoding audio file.");
        }
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const playAudio = useCallback(() => {
    if (!audioContextRef.current || !audioBuffer || !analyserRef.current || !gainNodeRef.current) return;

    // Disconnect old source
    if (sourceNodeRef.current) {
      sourceNodeRef.current.disconnect();
    }

    const source = audioContextRef.current.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(analyserRef.current);
    analyserRef.current.connect(gainNodeRef.current);

    // Play from paused position
    const startOffset = pausedAtRef.current;
    source.start(0, startOffset);

    startTimeRef.current = audioContextRef.current.currentTime - startOffset;
    sourceNodeRef.current = source;
    setIsPlaying(true);

    source.onended = () => {
      // Check if it ended naturally (time > duration) or stopped manually
      // Since onended fires on stop(), we rely on state management elsewhere or simple currentTime check
      // For this simple demo, we won't strictly auto-reset IsPlaying in all edge cases to avoid complexity
    };

  }, [audioBuffer]);

  const stopAudio = () => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
      } catch (e) {
        // ignore if already stopped
      }
      sourceNodeRef.current = null;
    }
    setIsPlaying(false);
  };

  const pauseAudio = () => {
    if (!audioContextRef.current) return;
    const elapsed = audioContextRef.current.currentTime - startTimeRef.current;
    pausedAtRef.current = elapsed;
    stopAudio();
  };

  const togglePlay = () => {
    if (isPlaying) {
      pauseAudio();
    } else {
      playAudio();
    }
  };

  const handleSeek = (time: number) => {
    pausedAtRef.current = time;
    if (isPlaying) {
      stopAudio(); // Stop current playback
      playAudio(); // Restart from new time
    } else {
      setCurrentTime(time);
    }
  };

  // Sync Timer
  useEffect(() => {
    let animationFrame: number;

    const updateTime = () => {
      if (isPlaying && audioContextRef.current) {
        const elapsed = audioContextRef.current.currentTime - startTimeRef.current;
        if (elapsed >= duration) {
          setIsPlaying(false);
          pausedAtRef.current = 0;
          setCurrentTime(0);
        } else {
          setCurrentTime(elapsed);
          animationFrame = requestAnimationFrame(updateTime);
        }
      }
    };

    if (isPlaying) {
      animationFrame = requestAnimationFrame(updateTime);
    }

    return () => cancelAnimationFrame(animationFrame);
  }, [isPlaying, duration]);

  const toggleMode = (mode: VisualizerMode) => {
    setActiveModes(prev => {
      const next = new Set(prev);
      if (next.has(mode)) {
        next.delete(mode);
      } else {
        next.add(mode);
      }
      return next;
    });
  };

  // Video Export Handler
  const handleOpenExportModal = () => {
    if (!audioBuffer) return;

    // Stop playback before opening modal
    if (isPlaying) {
      pauseAudio();
    }

    setIsExportModalOpen(true);
  };

  const handleStartExport = async (options: ExportOptions) => {
    if (!audioBuffer || !visualizerCanvasRef.current) return;

    // Close modal settings view (modal will show progress)
    setIsExportModalOpen(false);

    await exportVideo(visualizerCanvasRef.current, audioBuffer, activeModes, {
      ...options,
      fileName: fileName.replace(/\.[^/.]+$/, ''), // Remove extension
    });
  };

  const handleCloseExportModal = () => {
    setIsExportModalOpen(false);
    resetProgress();
  };

  return (
    <div className="relative min-h-screen w-full bg-black text-white overflow-hidden flex flex-col">

      {/* Export Modal */}
      <ExportModal
        progress={exportProgress}
        onCancel={cancelExport}
        onClose={handleCloseExportModal}
        onStartExport={handleStartExport}
        isOpen={isExportModalOpen}
        fileName={fileName.replace(/\.[^/.]+$/, '')}
      />

      {/* Background Visualizer */}
      <VisualizerStage
        ref={visualizerCanvasRef}
        analyser={analyserRef.current}
        activeModes={activeModes}
        isPlaying={isPlaying}
      />

      {/* Top Layer Content */}
      <div className="relative z-10 flex flex-col h-full grow pointer-events-none">

        {/* Top Bar: Waveform & File Info */}
        <div className="pointer-events-auto">
          <WaveformPlayer
            audioBuffer={audioBuffer}
            currentTime={currentTime}
            duration={duration}
            onSeek={handleSeek}
            fileName={fileName}
          />
        </div>

        {/* Center Space (Empty for Visuals) */}
        <div className="grow flex items-center justify-center">
          {!audioBuffer && (
            <div className="text-center p-8 border border-cyan-500/30 bg-black/60 backdrop-blur-md rounded-lg shadow-[0_0_30px_rgba(6,182,212,0.15)] animate-pulse">
              <h1 className="text-4xl font-tech font-bold text-cyan-400 mb-2 tracking-tighter">SONIC<span className="text-white">FLUX</span></h1>
              <p className="text-slate-400 text-sm mb-6 font-mono">IMPORT AUDIO TO INITIALIZE SYSTEM</p>
              <label className="pointer-events-auto inline-flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white px-6 py-3 rounded cursor-pointer font-bold transition-all uppercase tracking-widest text-sm hover:scale-105 active:scale-95">
                <UploadIcon />
                <span>Select Audio File</span>
                <input type="file" accept="audio/*" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          )}
        </div>

        {/* Bottom Control Deck */}
        <div className="bg-black/80 backdrop-blur-xl border-t border-slate-800 p-6 pointer-events-auto pb-8">
          <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">

            {/* Play Controls */}
            <div className="flex items-center gap-4">
              <button
                onClick={togglePlay}
                disabled={!audioBuffer}
                className={`p-4 rounded-full border-2 transition-all duration-300 ${isPlaying
                  ? 'border-cyan-400 text-cyan-400 shadow-[0_0_20px_rgba(34,211,238,0.4)]'
                  : 'border-slate-600 text-slate-300 hover:border-cyan-500 hover:text-white'
                  } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {isPlaying ? <PauseIcon /> : <PlayIcon />}
              </button>

              <div className="flex flex-col">
                <span className="text-xs font-tech text-cyan-500 tracking-widest">STATUS</span>
                <span className="font-bold text-slate-200 w-24">
                  {isPlaying ? 'PLAYING' : 'STANDBY'}
                </span>
              </div>
            </div>

            {/* Effect Selectors */}
            <div className="flex flex-wrap justify-center gap-2">
              {Object.values(VisualizerMode).map(mode => (
                <Button
                  key={mode}
                  active={activeModes.has(mode)}
                  onClick={() => toggleMode(mode)}
                  variant={mode === VisualizerMode.CHAOS_ENGINE ? 'secondary' : 'primary'}
                >
                  {mode.replace('_', ' ')}
                </Button>
              ))}
            </div>

            {/* Quick File Swap & Export */}
            {audioBuffer && (
              <div className="flex items-center gap-4">
                <label className="text-xs text-slate-500 hover:text-cyan-400 cursor-pointer flex items-center gap-1 transition-colors">
                  <UploadIcon />
                  CHANGE TRACK
                  <input type="file" accept="audio/*" onChange={handleFileUpload} className="hidden" />
                </label>

                <button
                  onClick={handleOpenExportModal}
                  disabled={exportProgress.status !== 'idle'}
                  className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-white rounded-lg font-bold text-xs uppercase tracking-widest transition-all duration-200 hover:scale-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 shadow-[0_0_20px_rgba(6,182,212,0.3)]"
                >
                  <ExportIcon />
                  EXPORT VIDEO
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;