export enum VisualizerMode {
  COSMIC_MATTER = 'COSMIC_MATTER', // Organic floating particles
  SPECTRUM_BARS = 'SPECTRUM_BARS', // Classic Tech
  CHAOS_ENGINE = 'CHAOS_ENGINE',   // Non-circular plasma blob
  WAVE_NET = 'WAVE_NET',           // Classic Grid
  QUANTUM_GRID = 'QUANTUM_GRID'    // Digital Glitch
}

export interface AudioMetadata {
  name: string;
  duration: number;
  size: number;
}

// Video Export Presets
export type ExportPreset = '360p' | '720p30' | '1080p30' | '1080p60' | '4k60';

export interface ExportConfig {
  width: number;
  height: number;
  fps: number;
  videoBitrate: number;
  audioBitrate: number;
  label: string;
}

export const EXPORT_PRESETS: Record<ExportPreset, ExportConfig> = {
  '360p': {
    width: 640,
    height: 360,
    fps: 30,
    videoBitrate: 2_000_000,
    audioBitrate: 128_000,
    label: '360p 30fps (Preview)'
  },
  '720p30': {
    width: 1280,
    height: 720,
    fps: 30,
    videoBitrate: 5_000_000,
    audioBitrate: 192_000,
    label: '720p 30fps'
  },
  '1080p30': {
    width: 1920,
    height: 1080,
    fps: 30,
    videoBitrate: 10_000_000,
    audioBitrate: 192_000,
    label: '1080p 30fps'
  },
  '1080p60': {
    width: 1920,
    height: 1080,
    fps: 60,
    videoBitrate: 15_000_000,
    audioBitrate: 192_000,
    label: '1080p 60fps'
  },
  '4k60': {
    width: 3840,
    height: 2160,
    fps: 60,
    videoBitrate: 25_000_000,
    audioBitrate: 320_000,
    label: '4K 60fps'
  },
};