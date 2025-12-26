/**
 * Offline Audio Analyser
 * Pre-computes frequency spectrum data for all frames in an audio buffer
 * Used for deterministic video export
 */

export interface OfflineAnalysisResult {
    frequencyData: Uint8Array[];
    totalFrames: number;
    duration: number;
}

/**
 * Precompute frequency data for every frame in the audio
 * Uses OfflineAudioContext with suspend/resume to sample at exact timestamps
 * 
 * @param audioBuffer - The complete audio buffer to analyze
 * @param fps - Target frame rate (default: 60)
 * @param fftSize - FFT size for frequency analysis (default: 2048)
 * @param onProgress - Optional progress callback
 * @returns Promise resolving to array of frequency data for each frame
 */
export async function precomputeFrequencyData(
    audioBuffer: AudioBuffer,
    fps: number = 60,
    fftSize: number = 2048,
    onProgress?: (progress: number) => void
): Promise<OfflineAnalysisResult> {
    const offlineCtx = new OfflineAudioContext(
        audioBuffer.numberOfChannels,
        audioBuffer.length,
        audioBuffer.sampleRate
    );

    const source = offlineCtx.createBufferSource();
    source.buffer = audioBuffer;

    const analyser = offlineCtx.createAnalyser();
    analyser.fftSize = fftSize;
    // Use 0 smoothing for accurate per-frame frequency capture
    // High smoothing causes temporal lag that doesn't work with suspend/resume
    analyser.smoothingTimeConstant = 0;
    // Expand dynamic range for better sensitivity
    analyser.minDecibels = -100;
    analyser.maxDecibels = -10;

    source.connect(analyser);
    analyser.connect(offlineCtx.destination);

    const totalFrames = Math.ceil(audioBuffer.duration * fps);
    const frameDuration = 1 / fps;
    const frequencyData: Uint8Array[] = [];

    // Schedule suspend points for each frame
    const suspendPromises: Promise<void>[] = [];

    for (let i = 0; i < totalFrames; i++) {
        const time = i * frameDuration;

        // Clamp to valid range (avoid suspending at exactly 0 or beyond duration)
        const suspendTime = Math.max(0.001, Math.min(time, audioBuffer.duration - 0.001));

        const promise = offlineCtx.suspend(suspendTime).then(() => {
            const data = new Uint8Array(analyser.frequencyBinCount);
            analyser.getByteFrequencyData(data);
            // Must copy data since getByteFrequencyData reuses the same array
            frequencyData[i] = new Uint8Array(data);

            if (onProgress) {
                onProgress((i + 1) / totalFrames);
            }

            return offlineCtx.resume();
        });

        suspendPromises.push(promise);
    }

    // Start playback
    source.start(0);

    // Wait for rendering to complete
    await offlineCtx.startRendering();

    // Ensure all suspend/resume operations completed
    await Promise.all(suspendPromises);

    return {
        frequencyData,
        totalFrames,
        duration: audioBuffer.duration
    };
}

/**
 * Extract frequency bands from raw frequency data
 * Matches the band extraction logic in VisualizerStage
 */
export function extractFrequencyBands(
    dataArray: Uint8Array
): { bassNorm: number; midNorm: number; trebleNorm: number } {
    const bufferLength = dataArray.length;
    let bass = 0, mid = 0, treble = 0;

    const bassBins = Math.floor(bufferLength * 0.08);
    const midBins = Math.floor(bufferLength * 0.25);

    for (let i = 0; i < bufferLength; i++) {
        const v = dataArray[i];
        if (i < bassBins) bass += v;
        else if (i < midBins) mid += v;
        else treble += v;
    }

    bass /= bassBins;
    mid /= (midBins - bassBins);
    treble /= (bufferLength - midBins);

    return {
        bassNorm: bass / 255,
        midNorm: mid / 255,
        trebleNorm: treble / 255
    };
}
