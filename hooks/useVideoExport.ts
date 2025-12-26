/**
 * Video Export Hook
 * Orchestrates offline rendering and video encoding for SonicFlux Visualizer
 * 
 * Features:
 * - Multiple resolution/framerate presets
 * - Audio encoding via AAC
 * - Waveform overlay showing playback progress
 * - WebCodecs API with Mediabunny for MP4 muxing
 */

import { useState, useRef, useCallback } from 'react';
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, AudioBufferSource } from 'mediabunny';
import { mulberry32 } from '../utils/random';
import { precomputeFrequencyData, extractFrequencyBands } from './useOfflineAnalyser';
import { createMatterParticleSystem } from '../visualizers/MatterParticle';
import { VisualizerMode, ExportPreset, EXPORT_PRESETS } from '../types';
import { drawWaveformOverlay, calculatePeaks } from '../utils/renderWaveformOverlay';

// Constants
const DEFAULT_SEED = 12345;
const PARTICLE_COUNT = 1200;

export interface ExportProgress {
    currentFrame: number;
    totalFrames: number;
    percentage: number;
    status: 'idle' | 'preparing' | 'analyzing' | 'rendering' | 'finalizing' | 'complete' | 'error' | 'cancelled';
    error?: string;
    estimatedTimeRemaining?: number;
}

export interface ExportOptions {
    preset: ExportPreset;
    fileName?: string;
    includeAudio?: boolean;
    showWaveform?: boolean;
}

interface ChaosState {
    x: number;
    y: number;
    rotation: number;
    ringRotation: number;
}

// Physics utility
const lerp = (start: number, end: number, t: number) => start * (1 - t) + end * t;

export function useVideoExport() {
    const [progress, setProgress] = useState<ExportProgress>({
        currentFrame: 0,
        totalFrames: 0,
        percentage: 0,
        status: 'idle',
    });

    const cancelledRef = useRef(false);
    const exportingRef = useRef(false);
    const startTimeRef = useRef(0);

    const cancelExport = useCallback(() => {
        cancelledRef.current = true;
        setProgress(prev => ({ ...prev, status: 'cancelled' }));
    }, []);

    const exportVideo = useCallback(async (
        canvas: HTMLCanvasElement,
        audioBuffer: AudioBuffer,
        activeModes: Set<VisualizerMode>,
        options: ExportOptions = { preset: '1080p60', includeAudio: true, showWaveform: true }
    ): Promise<void> => {
        if (exportingRef.current) {
            console.warn('Export already in progress');
            return;
        }

        exportingRef.current = true;
        cancelledRef.current = false;
        startTimeRef.current = performance.now();

        // Get config from preset
        const config = EXPORT_PRESETS[options.preset];
        const { width, height, fps, videoBitrate, audioBitrate } = config;
        const includeAudio = options.includeAudio !== false;
        const showWaveform = options.showWaveform !== false;
        const exportFileName = options.fileName || 'SonicFlux Export';

        // Store original canvas size
        const originalWidth = canvas.width;
        const originalHeight = canvas.height;
        const originalStyle = {
            width: canvas.style.width,
            height: canvas.style.height,
        };

        // Calculate waveform peaks if needed
        let peaks: number[] = [];
        if (showWaveform) {
            peaks = calculatePeaks(audioBuffer, 200);
        }

        try {
            // Phase 1: Preparing
            setProgress({
                currentFrame: 0,
                totalFrames: 0,
                percentage: 0,
                status: 'preparing',
            });

            // Resize canvas to target resolution
            canvas.width = width;
            canvas.height = height;
            canvas.style.width = `${width}px`;
            canvas.style.height = `${height}px`;

            const ctx = canvas.getContext('2d', { alpha: false });
            if (!ctx) {
                throw new Error('Failed to get canvas 2D context');
            }

            // Phase 2: Analyzing audio
            setProgress(prev => ({ ...prev, status: 'analyzing' }));

            const analysisResult = await precomputeFrequencyData(
                audioBuffer,
                fps,
                2048,
                (p) => {
                    setProgress(prev => ({
                        ...prev,
                        percentage: p * 10, // Analyzing is 10% of total
                    }));
                }
            );

            if (cancelledRef.current) {
                throw new Error('Export cancelled');
            }

            const { frequencyData, totalFrames, duration } = analysisResult;

            // Phase 3: Setup encoding
            setProgress(prev => ({
                ...prev,
                totalFrames,
                status: 'rendering',
                percentage: 10,
            }));

            // Initialize Mediabunny
            const target = new BufferTarget();
            const output = new Output({
                format: new Mp4OutputFormat(),
                target: target,
            });

            // Initialize video encoder
            const videoSource = new CanvasSource(canvas, {
                codec: 'avc',
                bitrate: videoBitrate,
            });
            output.addVideoTrack(videoSource);

            // Initialize audio encoder if enabled
            let audioSource: AudioBufferSource | null = null;
            if (includeAudio) {
                audioSource = new AudioBufferSource({
                    codec: 'aac',
                    bitrate: audioBitrate,
                });
                output.addAudioTrack(audioSource);
            }

            await output.start();

            // Create deterministic particle system
            const rng = mulberry32(DEFAULT_SEED);
            const particles = createMatterParticleSystem(width, height, PARTICLE_COUNT, rng);

            // Initialize chaos state for Chaos Engine
            const chaos: ChaosState = { x: width / 2, y: height / 2, rotation: 0, ringRotation: 0 };

            // Fixed time step
            const dt = 1 / fps;
            const dataArray = new Uint8Array(1024);

            // Phase 4: Render loop
            for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
                if (cancelledRef.current) {
                    throw new Error('Export cancelled');
                }

                const virtualTime = frameIdx * dt;
                const progress = frameIdx / totalFrames;

                // Get frequency data for this frame
                const frameFreqData = frequencyData[frameIdx] || new Uint8Array(1024);
                const { bassNorm, midNorm, trebleNorm } = extractFrequencyBands(frameFreqData);

                // Copy frequency data for spectrum bars with light temporal smoothing
                // Lower smoothing = more responsive, higher = smoother
                const smoothingFactor = 0.4; // 0 = instant, 1 = no change
                for (let i = 0; i < Math.min(frameFreqData.length, dataArray.length); i++) {
                    // Blend previous value with new value, then boost for sensitivity
                    const rawValue = frameFreqData[i];
                    // Apply amplitude boost for more sensitivity (1.5x)
                    const boostedValue = Math.min(255, rawValue * 1.5);
                    dataArray[i] = Math.round(
                        dataArray[i] * smoothingFactor + boostedValue * (1 - smoothingFactor)
                    );
                }

                // CRITICAL: Reset all transforms before each frame
                // This prevents transform leaking from previous visualizer modes
                ctx.resetTransform();

                // Clear canvas with trail effect
                ctx.globalCompositeOperation = 'source-over';
                ctx.fillStyle = 'rgba(5, 5, 8, 0.2)'; // Slightly less trail for cleaner look
                ctx.fillRect(0, 0, width, height);

                ctx.globalCompositeOperation = 'lighter';

                // --- Render Cosmic Matter ---
                if (activeModes.has(VisualizerMode.COSMIC_MATTER)) {
                    const rotX = 0;
                    const rotY = 0;
                    particles.forEach(p => {
                        p.update(bassNorm, midNorm, trebleNorm, true, virtualTime * 0.5);
                        p.draw(ctx, width, height, bassNorm, rotX, rotY);
                    });
                }

                // --- Render Chaos Engine ---
                if (activeModes.has(VisualizerMode.CHAOS_ENGINE)) {
                    const centerX = width / 2;
                    const centerY = height / 2;
                    const kick = bassNorm * 20;
                    const jitterX = Math.sin(virtualTime * 7.3) * 0.5;
                    const jitterY = Math.cos(virtualTime * 5.7) * 0.5;

                    chaos.x = lerp(chaos.x, centerX + jitterX * kick, 0.1);
                    chaos.y = lerp(chaos.y, centerY + jitterY * kick, 0.1);
                    chaos.rotation += 0.005 + (midNorm * 0.05);
                    chaos.ringRotation -= 0.002 + (bassNorm * 0.02);

                    ctx.save();
                    ctx.translate(chaos.x, chaos.y);

                    const drawRing = (rad: number, rot: number, color: string, segments: number) => {
                        ctx.save();
                        ctx.rotate(rot);
                        ctx.strokeStyle = color;
                        ctx.lineWidth = 2 + bassNorm * 4;
                        ctx.beginPath();
                        const segAngle = (Math.PI * 2) / segments;
                        for (let i = 0; i < segments; i++) {
                            if (i % 2 === 0) {
                                ctx.arc(0, 0, rad, i * segAngle, (i + 1) * segAngle);
                            }
                        }
                        ctx.stroke();
                        ctx.restore();
                    };

                    const baseRad = 60 + (bassNorm * 60);

                    if (midNorm > 0.1) {
                        drawRing(baseRad * 1.5, chaos.ringRotation, `rgba(6, 182, 212, ${0.3 + midNorm})`, 6);
                        drawRing(baseRad * 2.0, chaos.ringRotation * 1.5 + 1, `rgba(147, 51, 234, ${0.2 + trebleNorm})`, 3);
                    }

                    ctx.rotate(chaos.rotation);

                    const drawBlob = (radius: number, color: string, blobSeed: number) => {
                        ctx.beginPath();
                        const detail = 60;
                        for (let i = 0; i <= detail; i++) {
                            const angle = (i / detail) * Math.PI * 2;
                            const timeMs = virtualTime * 1000;
                            const noise = Math.sin(angle * 5 + timeMs * 0.004 + blobSeed) * 15
                                + Math.cos(angle * 3 - timeMs * 0.002) * (10 + midNorm * 40)
                                + Math.sin(angle * 9 + timeMs * 0.01) * (bassNorm * 20);
                            const r = radius + noise;
                            const x = Math.cos(angle) * r;
                            const y = Math.sin(angle) * r;
                            if (i === 0) ctx.moveTo(x, y);
                            else ctx.lineTo(x, y);
                        }
                        ctx.closePath();
                        ctx.fillStyle = color;
                        ctx.fill();
                        ctx.strokeStyle = color;
                        ctx.lineWidth = 2;
                        ctx.stroke();
                    };

                    if (bassNorm > 0.5) {
                        ctx.save();
                        ctx.translate(5, 0);
                        drawBlob(baseRad, 'rgba(255, 0, 0, 0.3)', 0);
                        ctx.restore();
                        ctx.save();
                        ctx.translate(-5, 0);
                        drawBlob(baseRad, 'rgba(0, 255, 255, 0.3)', 0);
                        ctx.restore();
                    }

                    drawBlob(baseRad, 'rgba(6, 182, 212, 0.4)', 10);
                    drawBlob(baseRad * 0.5, 'rgba(255, 255, 255, 0.9)', 20);

                    if (trebleNorm > 0.3) {
                        ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
                        ctx.lineWidth = 2;
                        const spikes = 16;
                        for (let i = 0; i < spikes; i++) {
                            ctx.rotate((Math.PI * 2) / spikes);
                            const spikeNoise = Math.sin(virtualTime * 13 + i * 2.7);
                            const len = baseRad + (spikeNoise * 0.5 + 0.5) * trebleNorm * 100;
                            ctx.beginPath();
                            ctx.moveTo(baseRad * 0.5, 0);
                            ctx.lineTo(len, 0);
                            ctx.stroke();
                        }
                    }

                    ctx.restore();
                }

                // --- Render Spectrum Bars ---
                if (activeModes.has(VisualizerMode.SPECTRUM_BARS)) {
                    const barCount = 80;
                    const spacing = 3;
                    const totalBarWidth = width * 0.8;
                    const startX = (width - totalBarWidth) / 2;
                    const barWidth = (totalBarWidth - (barCount * spacing)) / barCount;
                    const maxHeight = height * 0.3;
                    const yBase = height - 160;
                    const bufferLength = dataArray.length;

                    for (let i = 0; i < barCount; i++) {
                        const dataIndex = Math.floor(i * (bufferLength / barCount));
                        const v = dataArray[dataIndex];
                        const h = (v / 255) * maxHeight;
                        const x = startX + i * (barWidth + spacing);
                        const hue = 190 + (i / barCount) * 60 + (bassNorm * 40);

                        ctx.fillStyle = `hsla(${hue}, 100%, 60%, 0.8)`;
                        ctx.beginPath();
                        ctx.roundRect(x, yBase - h, barWidth, h, [4, 4, 0, 0]);
                        ctx.fill();

                        const gradient = ctx.createLinearGradient(0, yBase, 0, yBase + h * 0.5);
                        gradient.addColorStop(0, `hsla(${hue}, 100%, 60%, 0.2)`);
                        gradient.addColorStop(1, `hsla(${hue}, 100%, 60%, 0)`);
                        ctx.fillStyle = gradient;
                        ctx.fillRect(x, yBase, barWidth, h * 0.5);
                    }
                }

                // --- Render Wave Net ---
                if (activeModes.has(VisualizerMode.WAVE_NET)) {
                    ctx.lineWidth = 2;
                    ctx.shadowBlur = 10;
                    ctx.shadowColor = 'rgba(34, 211, 238, 0.5)';

                    const bufferLength = dataArray.length;
                    const sliceWidth = width / (bufferLength - 1);
                    const maxAmp = height * 0.2;
                    const centerY = height / 2;

                    const drawWave = (polarity: number, color: string) => {
                        ctx.strokeStyle = color;
                        ctx.beginPath();
                        let x = 0;
                        let y = centerY;
                        const step = 2;
                        ctx.moveTo(0, centerY);

                        for (let i = 0; i < bufferLength; i += step) {
                            const v = dataArray[i] / 128.0;
                            const amp = (v - 1) * maxAmp * polarity;
                            const targetX = i * sliceWidth;
                            const targetY = centerY - amp;
                            const midX = (x + targetX) / 2;
                            const midY = (y + targetY) / 2;
                            if (i === 0) ctx.moveTo(targetX, targetY);
                            else ctx.quadraticCurveTo(x, y, midX, midY);
                            x = targetX;
                            y = targetY;
                        }
                        ctx.lineTo(width, centerY);
                        ctx.stroke();
                    };

                    drawWave(1, 'rgba(34, 211, 238, 0.8)');
                    drawWave(-1, 'rgba(168, 85, 247, 0.6)');
                    ctx.shadowBlur = 0;
                }

                // --- Render Quantum Grid ---
                if (activeModes.has(VisualizerMode.QUANTUM_GRID)) {
                    const horizon = height * 0.55;
                    const centerX = width / 2;
                    ctx.strokeStyle = `rgba(255, 255, 255, ${0.1 + midNorm * 0.15})`;
                    ctx.lineWidth = 1;
                    ctx.beginPath();

                    for (let i = -width; i < width * 2; i += 100) {
                        ctx.moveTo(i, height);
                        ctx.lineTo(centerX, horizon);
                    }

                    const timeMs = virtualTime * 1000;
                    const scroll = (timeMs * 0.15) % 100;
                    const numRows = 20;

                    for (let r = 0; r < numRows; r++) {
                        const perspective = Math.pow(r / numRows, 2.5);
                        const rowY = horizon + perspective * (height - horizon) + scroll * (perspective * 0.1);
                        const drawY = rowY > height ? rowY - (height - horizon) : rowY;
                        if (drawY > horizon && drawY < height) {
                            ctx.moveTo(0, drawY);
                            ctx.lineTo(width, drawY);
                        }
                    }
                    ctx.stroke();
                }

                // --- Draw Waveform Overlay ---
                if (showWaveform) {
                    drawWaveformOverlay(ctx, width, height, peaks, progress, {
                        fileName: exportFileName,
                        showTime: true,
                        currentTime: virtualTime,
                        duration: duration,
                    });
                }

                // Encode frame
                const timestamp = frameIdx * dt;
                const frameDuration = dt;
                await videoSource.add(timestamp, frameDuration);

                // Update progress
                const elapsed = performance.now() - startTimeRef.current;
                const framesPerMs = (frameIdx + 1) / elapsed;
                const remainingFrames = totalFrames - frameIdx - 1;
                const estimatedTimeRemaining = remainingFrames / framesPerMs / 1000;

                setProgress({
                    currentFrame: frameIdx + 1,
                    totalFrames,
                    percentage: 10 + (frameIdx / totalFrames) * 85,
                    status: 'rendering',
                    estimatedTimeRemaining,
                });

                // Yield to UI thread every 10 frames
                if (frameIdx % 10 === 0) {
                    await new Promise(r => setTimeout(r, 0));
                }
            }

            // Phase 5: Add audio and finalize
            setProgress(prev => ({ ...prev, status: 'finalizing', percentage: 95 }));

            // Add audio data
            if (audioSource && includeAudio) {
                await audioSource.add(audioBuffer);
                audioSource.close();
            }

            // Close video source
            videoSource.close();
            await output.finalize();

            // Trigger download
            const blob = new Blob([target.buffer], { type: 'video/mp4' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const presetLabel = config.label.replace(/\s+/g, '_');
            a.download = `sonicflux_${presetLabel}_${Date.now()}.mp4`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            setProgress(prev => ({ ...prev, status: 'complete', percentage: 100 }));

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Unknown error';

            if (errorMessage === 'Export cancelled') {
                setProgress(prev => ({ ...prev, status: 'cancelled', percentage: 0 }));
            } else {
                console.error('Export failed:', error);
                setProgress(prev => ({
                    ...prev,
                    status: 'error',
                    error: errorMessage,
                }));
            }
        } finally {
            // Restore original canvas size
            canvas.width = originalWidth;
            canvas.height = originalHeight;
            canvas.style.width = originalStyle.width;
            canvas.style.height = originalStyle.height;

            exportingRef.current = false;
        }
    }, []);

    const resetProgress = useCallback(() => {
        setProgress({
            currentFrame: 0,
            totalFrames: 0,
            percentage: 0,
            status: 'idle',
        });
    }, []);

    return {
        progress,
        exportVideo,
        cancelExport,
        resetProgress,
        isExporting: exportingRef.current,
    };
}
