/**
 * Waveform Overlay Renderer
 * Draws a waveform progress bar for video export
 */

export interface WaveformOverlayOptions {
    /** Height of the waveform bar in pixels */
    barHeight?: number;
    /** Y offset from top of canvas */
    yOffset?: number;
    /** Background color */
    backgroundColor?: string;
    /** Played section color */
    playedColor?: string;
    /** Unplayed section color */
    unplayedColor?: string;
    /** Show file name */
    fileName?: string;
    /** Show time display */
    showTime?: boolean;
    /** Current time in seconds */
    currentTime?: number;
    /** Total duration in seconds */
    duration?: number;
}

const defaultOptions: Required<WaveformOverlayOptions> = {
    barHeight: 60,
    yOffset: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    playedColor: '#22d3ee', // Cyan
    unplayedColor: '#334155', // Slate
    fileName: '',
    showTime: true,
    currentTime: 0,
    duration: 0,
};

/**
 * Draws a waveform progress bar at the top of the canvas
 * 
 * @param ctx - Canvas 2D rendering context
 * @param width - Canvas width
 * @param height - Canvas height (used for scaling)
 * @param peaks - Array of peak values (0-1) representing waveform
 * @param progress - Playback progress (0-1)
 * @param options - Styling options
 */
export function drawWaveformOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    peaks: number[],
    progress: number,
    options?: WaveformOverlayOptions
): void {
    const opts = { ...defaultOptions, ...options };

    // Scale bar dimensions based on export resolution
    const scale = height / 1080; // Base scale on 1080p
    const barHeight = opts.barHeight * scale;
    const yOffset = opts.yOffset * scale;
    const padding = 20 * scale;
    const fontSize = 14 * scale;
    const titleFontSize = 18 * scale;

    // Container dimensions
    const containerHeight = barHeight + (opts.showTime ? fontSize + 10 * scale : 0) + padding * 2;
    const waveformY = yOffset + padding + (opts.fileName ? titleFontSize + 10 * scale : 0);

    // Draw background container
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = opts.backgroundColor;
    ctx.beginPath();
    ctx.roundRect(padding, yOffset, width - padding * 2, containerHeight + (opts.fileName ? titleFontSize + 10 * scale : 0), 10 * scale);
    ctx.fill();

    // Draw file name if provided
    if (opts.fileName) {
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${titleFontSize}px system-ui, sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(opts.fileName, padding * 2, yOffset + padding, width - padding * 4);
    }

    // Draw waveform bars
    if (peaks.length > 0) {
        const waveformWidth = width - padding * 4;
        const barWidth = waveformWidth / peaks.length;
        const gap = Math.max(0.5 * scale, 1);
        const maxBarHeight = barHeight * 0.8;
        const centerY = waveformY + barHeight / 2;

        // Find max peak for normalization
        const maxPeak = Math.max(...peaks, 0.01);

        peaks.forEach((peak, index) => {
            const x = padding * 2 + index * barWidth;
            const normalizedPeak = peak / maxPeak;
            const h = Math.max(2 * scale, normalizedPeak * maxBarHeight);

            const isPlayed = (index / peaks.length) < progress;

            ctx.fillStyle = isPlayed ? opts.playedColor : opts.unplayedColor;

            // Draw centered bar
            ctx.beginPath();
            ctx.roundRect(x, centerY - h / 2, barWidth - gap, h, 1 * scale);
            ctx.fill();
        });

        // Draw playhead
        const playheadX = padding * 2 + progress * waveformWidth;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2 * scale;
        ctx.beginPath();
        ctx.moveTo(playheadX, waveformY);
        ctx.lineTo(playheadX, waveformY + barHeight);
        ctx.stroke();

        // Playhead glow
        const glowGradient = ctx.createRadialGradient(
            playheadX, centerY, 0,
            playheadX, centerY, 15 * scale
        );
        glowGradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
        glowGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = glowGradient;
        ctx.fillRect(playheadX - 15 * scale, waveformY, 30 * scale, barHeight);
    }

    // Draw time display
    if (opts.showTime && opts.duration > 0) {
        const formatTime = (time: number): string => {
            const min = Math.floor(time / 60);
            const sec = Math.floor(time % 60);
            return `${min}:${sec.toString().padStart(2, '0')}`;
        };

        const timeY = waveformY + barHeight + fontSize + 5 * scale;
        ctx.font = `${fontSize}px monospace`;
        ctx.textBaseline = 'top';

        // Current time (left)
        ctx.fillStyle = '#22d3ee';
        ctx.textAlign = 'left';
        ctx.fillText(formatTime(opts.currentTime || 0), padding * 2, timeY);

        // Duration (right)
        ctx.fillStyle = '#64748b';
        ctx.textAlign = 'right';
        ctx.fillText(formatTime(opts.duration), width - padding * 2, timeY);
    }

    ctx.restore();
}

/**
 * Calculate peaks from AudioBuffer for waveform display
 * Returns normalized peak values suitable for rendering
 */
export function calculatePeaks(audioBuffer: AudioBuffer, numBars: number = 200): number[] {
    const channelData = audioBuffer.getChannelData(0);
    const step = Math.ceil(channelData.length / numBars);
    const peaks: number[] = [];

    for (let i = 0; i < channelData.length; i += step) {
        let sum = 0;
        for (let j = 0; j < step; j++) {
            if (channelData[i + j]) {
                sum += Math.abs(channelData[i + j]);
            }
        }
        peaks.push(sum / step);
    }

    return peaks;
}
