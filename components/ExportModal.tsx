import React, { useState } from 'react';
import { ExportProgress, ExportOptions } from '../hooks/useVideoExport';
import { ExportPreset, EXPORT_PRESETS } from '../types';

interface ExportModalProps {
    progress: ExportProgress;
    onCancel: () => void;
    onClose: () => void;
    onStartExport?: (options: ExportOptions) => void;
    isOpen?: boolean;
    fileName?: string;
}

const formatTime = (seconds: number): string => {
    if (!seconds || !isFinite(seconds)) return '--:--';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const getStatusText = (status: ExportProgress['status']): string => {
    switch (status) {
        case 'preparing': return 'Preparing export...';
        case 'analyzing': return 'Analyzing audio...';
        case 'rendering': return 'Rendering frames...';
        case 'finalizing': return 'Encoding audio & finalizing...';
        case 'complete': return 'Export complete!';
        case 'error': return 'Export failed';
        case 'cancelled': return 'Export cancelled';
        default: return 'Select export settings';
    }
};

// Video icon
const VideoIcon = () => (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
    </svg>
);

// Music icon
const MusicIcon = () => (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
    </svg>
);

// Waveform icon
const WaveformIcon = () => (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V5l5 7-5 7zm6-14v14" />
    </svg>
);

export const ExportModal: React.FC<ExportModalProps> = ({
    progress,
    onCancel,
    onClose,
    onStartExport,
    isOpen = false,
    fileName = 'SonicFlux Export'
}) => {
    const [selectedPreset, setSelectedPreset] = useState<ExportPreset>('1080p60');
    const [includeAudio, setIncludeAudio] = useState(true);
    const [showWaveform, setShowWaveform] = useState(true);

    // Show modal if explicitly open OR if export is in progress
    const shouldShow = isOpen || progress.status !== 'idle';
    if (!shouldShow) return null;

    const isIdle = progress.status === 'idle';
    const isComplete = progress.status === 'complete';
    const isError = progress.status === 'error';
    const isCancelled = progress.status === 'cancelled';
    const canClose = isComplete || isError || isCancelled;
    const isExporting = !isIdle && !canClose;

    const selectedConfig = EXPORT_PRESETS[selectedPreset];

    const handleStartExport = () => {
        if (onStartExport) {
            onStartExport({
                preset: selectedPreset,
                fileName,
                includeAudio,
                showWaveform,
            });
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
            <div className="bg-slate-900/95 border border-cyan-500/30 rounded-xl p-8 max-w-md w-full mx-4 shadow-[0_0_50px_rgba(6,182,212,0.2)]">
                {/* Header */}
                <div className="flex items-center gap-3 mb-6">
                    <div className={`w-3 h-3 rounded-full ${isError ? 'bg-red-500' :
                            isComplete ? 'bg-green-500' :
                                isCancelled ? 'bg-yellow-500' :
                                    isIdle ? 'bg-slate-500' :
                                        'bg-cyan-400 animate-pulse'
                        }`} />
                    <h2 className="text-xl font-bold text-white tracking-tight">
                        Video Export
                    </h2>
                </div>

                {/* Status */}
                <p className="text-cyan-400 text-sm font-tech tracking-widest mb-4">
                    {getStatusText(progress.status)}
                </p>

                {/* Settings (only shown when idle) */}
                {isIdle && (
                    <div className="space-y-4 mb-6">
                        {/* Preset Selector */}
                        <div>
                            <label className="block text-xs text-slate-400 uppercase tracking-widest mb-2">
                                Quality Preset
                            </label>
                            <select
                                value={selectedPreset}
                                onChange={(e) => setSelectedPreset(e.target.value as ExportPreset)}
                                className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-4 py-3 text-white font-mono text-sm focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 cursor-pointer"
                            >
                                {Object.entries(EXPORT_PRESETS).map(([key, config]) => (
                                    <option key={key} value={key}>
                                        {config.label} ({config.width}×{config.height})
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Options */}
                        <div className="flex gap-4">
                            {/* Include Audio */}
                            <label className="flex items-center gap-2 cursor-pointer group flex-1">
                                <input
                                    type="checkbox"
                                    checked={includeAudio}
                                    onChange={(e) => setIncludeAudio(e.target.checked)}
                                    className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-cyan-500 focus:ring-offset-0 cursor-pointer"
                                />
                                <MusicIcon />
                                <span className="text-sm text-slate-300 group-hover:text-white transition-colors">
                                    Audio
                                </span>
                            </label>

                            {/* Show Waveform */}
                            <label className="flex items-center gap-2 cursor-pointer group flex-1">
                                <input
                                    type="checkbox"
                                    checked={showWaveform}
                                    onChange={(e) => setShowWaveform(e.target.checked)}
                                    className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-cyan-500 focus:ring-offset-0 cursor-pointer"
                                />
                                <WaveformIcon />
                                <span className="text-sm text-slate-300 group-hover:text-white transition-colors">
                                    Waveform
                                </span>
                            </label>
                        </div>

                        {/* Info */}
                        <div className="bg-slate-800/30 border border-slate-700/50 rounded-lg p-3">
                            <div className="flex justify-between text-xs text-slate-400">
                                <span>Resolution</span>
                                <span className="text-slate-300">{selectedConfig.width} × {selectedConfig.height}</span>
                            </div>
                            <div className="flex justify-between text-xs text-slate-400 mt-1">
                                <span>Frame Rate</span>
                                <span className="text-slate-300">{selectedConfig.fps} fps</span>
                            </div>
                            <div className="flex justify-between text-xs text-slate-400 mt-1">
                                <span>Video Bitrate</span>
                                <span className="text-slate-300">{(selectedConfig.videoBitrate / 1_000_000).toFixed(0)} Mbps</span>
                            </div>
                            {includeAudio && (
                                <div className="flex justify-between text-xs text-slate-400 mt-1">
                                    <span>Audio</span>
                                    <span className="text-slate-300">AAC {(selectedConfig.audioBitrate / 1000).toFixed(0)} kbps</span>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Error message */}
                {isError && progress.error && (
                    <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3 mb-4">
                        <p className="text-red-400 text-sm font-mono">{progress.error}</p>
                    </div>
                )}

                {/* Progress bar (shown when exporting) */}
                {!isIdle && (
                    <>
                        <div className="relative h-2 bg-slate-700/50 rounded-full overflow-hidden mb-4">
                            <div
                                className={`absolute inset-y-0 left-0 transition-all duration-300 ${isError ? 'bg-red-500' :
                                        isComplete ? 'bg-green-500' :
                                            'bg-gradient-to-r from-cyan-500 to-cyan-400'
                                    }`}
                                style={{ width: `${progress.percentage}%` }}
                            />
                            {isExporting && (
                                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-shimmer" />
                            )}
                        </div>

                        {/* Stats */}
                        <div className="flex justify-between text-sm text-slate-400 mb-6">
                            <span className="font-mono">
                                {progress.currentFrame.toLocaleString()} / {progress.totalFrames.toLocaleString()} frames
                            </span>
                            <span className="font-mono">
                                {progress.percentage.toFixed(1)}%
                            </span>
                        </div>

                        {/* Time remaining */}
                        {progress.status === 'rendering' && progress.estimatedTimeRemaining && (
                            <p className="text-center text-slate-500 text-sm mb-6">
                                Estimated time remaining: <span className="text-cyan-400 font-mono">
                                    {formatTime(progress.estimatedTimeRemaining)}
                                </span>
                            </p>
                        )}
                    </>
                )}

                {/* Actions */}
                <div className="flex gap-3">
                    {isIdle ? (
                        <>
                            <button
                                onClick={onClose}
                                className="flex-1 px-6 py-3 bg-slate-800/50 hover:bg-slate-700/50 border border-slate-600 text-slate-300 rounded-lg font-bold transition-all uppercase tracking-widest text-sm"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={handleStartExport}
                                className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-white rounded-lg font-bold transition-all uppercase tracking-widest text-sm shadow-[0_0_20px_rgba(6,182,212,0.3)]"
                            >
                                <VideoIcon />
                                Export
                            </button>
                        </>
                    ) : canClose ? (
                        <button
                            onClick={onClose}
                            className="flex-1 px-6 py-3 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/50 text-cyan-300 rounded-lg font-bold transition-all uppercase tracking-widest text-sm"
                        >
                            Close
                        </button>
                    ) : (
                        <button
                            onClick={onCancel}
                            className="flex-1 px-6 py-3 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 rounded-lg font-bold transition-all uppercase tracking-widest text-sm"
                        >
                            Cancel
                        </button>
                    )}
                </div>

                {/* Format Badge */}
                {!isIdle && (
                    <div className="mt-6 text-center">
                        <span className="inline-block px-3 py-1 bg-slate-800/50 border border-slate-700 rounded-full text-xs text-slate-500 font-mono">
                            {selectedConfig.label} • H.264 {includeAudio ? '+ AAC' : ''}
                        </span>
                    </div>
                )}
            </div>

            {/* Shimmer animation styles */}
            <style>{`
        @keyframes shimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        .animate-shimmer {
          animation: shimmer 1.5s infinite;
        }
      `}</style>
        </div>
    );
};
