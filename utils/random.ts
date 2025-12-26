/**
 * Mulberry32 - A fast, seedable 32-bit PRNG
 * Used for deterministic particle behavior during video export
 * 
 * @param seed - Initial seed value
 * @returns A function that generates pseudo-random numbers between 0 and 1
 */
export function mulberry32(seed: number): () => number {
  return function() {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export type RngFunction = () => number;

/**
 * Default random function that wraps Math.random
 * Used for realtime visualization
 */
export const defaultRng: RngFunction = () => Math.random();
