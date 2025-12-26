import React, { useEffect, useRef, useState, useMemo } from 'react';

interface WaveformPlayerProps {
  audioBuffer: AudioBuffer | null;
  currentTime: number;
  duration: number;
  onSeek: (time: number) => void;
  fileName: string;
}

export const WaveformPlayer: React.FC<WaveformPlayerProps> = ({
  audioBuffer,
  currentTime,
  duration,
  onSeek,
  fileName
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);

  // Generate peaks for the waveform (memoized)
  const peaks = useMemo(() => {
    if (!audioBuffer) return [];
    
    const channelData = audioBuffer.getChannelData(0); 
    const step = Math.ceil(channelData.length / 500); // 500 bars for cleaner look
    const calculatedPeaks: number[] = [];
    
    for (let i = 0; i < channelData.length; i += step) {
      let sum = 0;
      for (let j = 0; j < step; j++) {
        if (channelData[i + j]) {
          sum += Math.abs(channelData[i + j]);
        }
      }
      calculatedPeaks.push(sum / step); // Average for smoother look
    }
    return calculatedPeaks;
  }, [audioBuffer]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !peaks.length) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.offsetWidth;
    const height = canvas.offsetHeight;

    // High DPI Setup
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, width, height);

    const barWidth = width / peaks.length;
    const gap = 0.5;
    const centerY = height / 2;
    const playProgress = currentTime / duration;

    // Scale peak amplitude
    const maxVal = Math.max(...peaks);
    const scaleY = (height * 0.8) / (maxVal || 1);

    peaks.forEach((peak, index) => {
      const x = index * barWidth;
      let barHeight = peak * scaleY;
      barHeight = Math.max(2, barHeight); 
      
      const isPlayed = (index / peaks.length) < playProgress;
      
      // Styling
      if (isPlayed) {
         ctx.fillStyle = '#22d3ee'; // Bright Cyan
         ctx.shadowColor = '#22d3ee';
         ctx.shadowBlur = 5;
      } else {
         ctx.fillStyle = '#334155'; // Dark Slate
         ctx.shadowBlur = 0;
      }
      
      // Rounded Caps Bar
      const radius = 1;
      const yStart = centerY - barHeight / 2;
      
      ctx.beginPath();
      ctx.roundRect(x, yStart, barWidth - gap, barHeight, radius);
      ctx.fill();
    });

    // Reset shadow
    ctx.shadowBlur = 0;

    // Playhead Line
    const playHeadX = playProgress * width;
    
    // Line
    ctx.beginPath();
    ctx.moveTo(playHeadX, 0);
    ctx.lineTo(playHeadX, height);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Glow
    const gradient = ctx.createRadialGradient(playHeadX, centerY, 0, playHeadX, centerY, 20);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(playHeadX - 20, 0, 40, height);

  }, [peaks, currentTime, duration]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || duration === 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percent = x / rect.width;
    onSeek(percent * duration);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || duration === 0) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percent = Math.max(0, Math.min(1, x / rect.width));
    setHoverTime(percent * duration);
  };

  const formatTime = (time: number) => {
    const min = Math.floor(time / 60);
    const sec = Math.floor(time % 60);
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  if (!audioBuffer) return null;

  return (
    <div className="w-full bg-slate-900/40 border-b border-cyan-900/30 backdrop-blur-xl p-4 animate-fade-in relative z-20">
      <div className="flex justify-between items-end mb-2 font-tech text-cyan-400 text-xs tracking-wider">
        <h2 className="text-xl font-bold text-white truncate max-w-[60%] tracking-tight shadow-black drop-shadow-lg">
          {fileName}
        </h2>
        <div className="flex gap-4 font-mono">
           <span className="text-cyan-200">{formatTime(currentTime)}</span>
           <span className="text-slate-600">/</span>
           <span className="text-slate-400">{formatTime(duration)}</span>
        </div>
      </div>
      
      <div 
        ref={containerRef}
        className="relative h-20 w-full cursor-crosshair group bg-black/20 rounded-lg overflow-hidden border border-slate-800/50 hover:border-cyan-500/50 transition-colors"
        onClick={handleClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverTime(null)}
      >
        <canvas 
          ref={canvasRef}
          className="w-full h-full opacity-90 group-hover:opacity-100 transition-opacity"
        />
        
        {/* Hover Indicator */}
        {hoverTime !== null && (
          <div 
            className="absolute top-0 bottom-0 w-[1px] bg-white z-10"
            style={{ left: `${(hoverTime / duration) * 100}%` }}
          >
            <div className="absolute top-2 left-2 bg-black/80 text-cyan-400 border border-cyan-900 text-[10px] px-1.5 py-0.5 rounded font-mono">
              {formatTime(hoverTime)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};