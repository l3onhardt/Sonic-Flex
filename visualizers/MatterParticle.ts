/**
 * MatterParticle - A 3D particle for Cosmic Matter visualization
 * Supports deterministic behavior through RNG injection for video export
 */

import { RngFunction, defaultRng } from '../utils/random';

// Physics utility
const lerp = (start: number, end: number, t: number) => start * (1 - t) + end * t;

export class MatterParticle {
    x: number;
    y: number;
    z: number;

    homeX: number;
    homeY: number;
    homeZ: number;

    size: number;
    colorOffset: number;
    driftPhase: number;

    private rng: RngFunction;

    constructor(width: number, height: number, rng: RngFunction = defaultRng) {
        this.rng = rng;

        // DISTRIBUTION: "Space Dust" (Rectangular Volume)
        // Spread widely beyond screen bounds for immersion (2.5x screen size)
        this.homeX = (this.rng() - 0.5) * width * 2.5;
        this.homeY = (this.rng() - 0.5) * height * 2.5;
        this.homeZ = (this.rng() - 0.5) * 2000; // Deep depth field

        this.x = this.homeX;
        this.y = this.homeY;
        this.z = this.homeZ;

        // Varied tiny sizes for "dust" look
        this.size = this.rng() * 2 + 0.2;
        this.colorOffset = this.rng() * 100;
        // Each particle drifts at its own pace
        this.driftPhase = this.rng() * Math.PI * 2;
    }

    /**
     * Update particle physics
     * @param bassNorm - Normalized bass frequency (0-1)
     * @param midNorm - Normalized mid frequency (0-1)
     * @param trebleNorm - Normalized treble frequency (0-1)
     * @param isPlaying - Whether audio is playing
     * @param currentTime - Current time in seconds (for deterministic animation)
     */
    update(
        bassNorm: number,
        midNorm: number,
        trebleNorm: number,
        isPlaying: boolean,
        currentTime: number = Date.now() * 0.0005
    ) {
        const time = currentTime;

        // IDLE MOVEMENT: Organic Floating
        // Like dust in a sunbeam, they always drift slightly
        const floatX = Math.sin(time + this.driftPhase) * 30;
        const floatY = Math.cos(time * 0.8 + this.driftPhase) * 30;
        const floatZ = Math.sin(time * 0.5 + this.driftPhase) * 50;

        let targetX = this.homeX + floatX;
        let targetY = this.homeY + floatY;
        let targetZ = this.homeZ + floatZ;

        if (isPlaying) {
            // MUSIC REACTION

            // Bass: "Gravity" - Gentle pull to center
            // We use 0.5 factor so it never fully collapses (avoids the "ball" look)
            const gravity = bassNorm * 0.5;
            targetX = lerp(targetX, 0, gravity);
            targetY = lerp(targetY, 0, gravity);
            targetZ = lerp(targetZ, 0, gravity);

            // Treble: "Excitement" - Jitter
            // Use deterministic jitter based on particle properties instead of Math.random()
            const shake = (trebleNorm * 10) + (midNorm * 5);
            if (shake > 0) {
                // Deterministic jitter using particle's own properties
                const jitterSeed = (this.driftPhase + time) % (Math.PI * 2);
                targetX += (Math.sin(jitterSeed * 13.37) - 0.5) * shake;
                targetY += (Math.cos(jitterSeed * 7.89) - 0.5) * shake;
                targetZ += (Math.sin(jitterSeed * 11.23) - 0.5) * shake;
            }
        }

        // Smooth Physics
        const ease = 0.05;
        this.x = lerp(this.x, targetX, ease);
        this.y = lerp(this.y, targetY, ease);
        this.z = lerp(this.z, targetZ, ease);
    }

    /**
     * Draw the particle to a canvas context
     */
    draw(
        ctx: CanvasRenderingContext2D,
        width: number,
        height: number,
        bassNorm: number,
        rotX: number,
        rotY: number
    ) {
        // CAMERA: Subtle 3D Rotation
        // Apply the rotation matrix (camera view)
        const cosY = Math.cos(rotY);
        const sinY = Math.sin(rotY);
        const cosX = Math.cos(rotX);
        const sinX = Math.sin(rotX);

        // Rotate local coords around 0,0,0
        let rx = this.x * cosY - this.z * sinY;
        let rz = this.x * sinY + this.z * cosY;

        let ry = this.y * cosX - rz * sinX;
        rz = this.y * sinX + rz * cosX;

        // Perspective Projection
        const fov = 600;
        const scale = fov / (fov + rz + 800); // +800 pushes scene back so we are "inside" the cloud

        // Screen Coords
        const sx = (width / 2) + rx * scale;
        const sy = (height / 2) + ry * scale;

        // Viewport culling
        if (scale < 0 || sx < -50 || sx > width + 50 || sy < -50 || sy > height + 50) return;

        // Scale size by depth and bass
        const r = this.size * scale * (1 + bassNorm);
        // Max opacity 0.8 for ghostly feel
        const alpha = Math.min(0.8, scale);

        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);

        // Aesthetic: Cyan/Blue Dust
        const hue = 190 + (bassNorm * 30) + (this.colorOffset % 40);
        const light = 70 + (bassNorm * 30);

        ctx.fillStyle = `hsla(${hue}, 80%, ${light}%, ${alpha})`;
        ctx.fill();
    }

    /**
     * Reset particle to a new position with new RNG
     * Used when starting a new export
     */
    reset(width: number, height: number, rng: RngFunction) {
        this.rng = rng;

        this.homeX = (this.rng() - 0.5) * width * 2.5;
        this.homeY = (this.rng() - 0.5) * height * 2.5;
        this.homeZ = (this.rng() - 0.5) * 2000;

        this.x = this.homeX;
        this.y = this.homeY;
        this.z = this.homeZ;

        this.size = this.rng() * 2 + 0.2;
        this.colorOffset = this.rng() * 100;
        this.driftPhase = this.rng() * Math.PI * 2;
    }
}

/**
 * Create a particle system with specified count
 */
export function createMatterParticleSystem(
    width: number,
    height: number,
    count: number = 1200,
    rng: RngFunction = defaultRng
): MatterParticle[] {
    const particles: MatterParticle[] = [];
    for (let i = 0; i < count; i++) {
        particles.push(new MatterParticle(width, height, rng));
    }
    return particles;
}

/**
 * Reset all particles in a system with new RNG
 */
export function resetParticleSystem(
    particles: MatterParticle[],
    width: number,
    height: number,
    rng: RngFunction
): void {
    particles.forEach(p => p.reset(width, height, rng));
}
