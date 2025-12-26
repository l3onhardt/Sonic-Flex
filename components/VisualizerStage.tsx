import React, { useEffect, useRef, forwardRef } from 'react';
import { VisualizerMode } from '../types';

interface VisualizerStageProps {
  analyser: AnalyserNode | null;
  activeModes: Set<VisualizerMode>;
  isPlaying: boolean;
}

// --- PHYSICS UTILS ---
const lerp = (start: number, end: number, t: number) => start * (1 - t) + end * t;

// --- COSMIC MATTER PARTICLE ---
class MatterParticle {
  x: number;
  y: number;
  z: number;

  homeX: number;
  homeY: number;
  homeZ: number;

  size: number;
  colorOffset: number;
  driftPhase: number;

  constructor(width: number, height: number) {
    // 1. DISTRIBUTION: "Space Dust" (Rectangular Volume)
    // Spread widely beyond screen bounds for immersion (2.5x screen size)
    this.homeX = (Math.random() - 0.5) * width * 2.5;
    this.homeY = (Math.random() - 0.5) * height * 2.5;
    this.homeZ = (Math.random() - 0.5) * 2000; // Deep depth field

    this.x = this.homeX;
    this.y = this.homeY;
    this.z = this.homeZ;

    // Varied tiny sizes for "dust" look
    this.size = Math.random() * 2 + 0.2;
    this.colorOffset = Math.random() * 100;
    // Each particle drifts at its own pace
    this.driftPhase = Math.random() * Math.PI * 2;
  }

  update(bassNorm: number, midNorm: number, trebleNorm: number, isPlaying: boolean) {
    const time = Date.now() * 0.0005;

    // 2. IDLE MOVEMENT: Organic Floating
    // Like dust in a sunbeam, they always drift slightly
    const floatX = Math.sin(time + this.driftPhase) * 30;
    const floatY = Math.cos(time * 0.8 + this.driftPhase) * 30;
    const floatZ = Math.sin(time * 0.5 + this.driftPhase) * 50;

    let targetX = this.homeX + floatX;
    let targetY = this.homeY + floatY;
    let targetZ = this.homeZ + floatZ;

    if (isPlaying) {
      // 3. MUSIC REACTION

      // Bass: "Gravity" - Gentle pull to center
      // We use 0.5 factor so it never fully collapses (avoids the "ball" look)
      const gravity = bassNorm * 0.5;
      targetX = lerp(targetX, 0, gravity);
      targetY = lerp(targetY, 0, gravity);
      targetZ = lerp(targetZ, 0, gravity);

      // Treble: "Excitement" - Jitter
      const shake = (trebleNorm * 10) + (midNorm * 5);
      if (shake > 0) {
        targetX += (Math.random() - 0.5) * shake;
        targetY += (Math.random() - 0.5) * shake;
        targetZ += (Math.random() - 0.5) * shake;
      }
    }

    // Smooth Physics
    const ease = 0.05;
    this.x = lerp(this.x, targetX, ease);
    this.y = lerp(this.y, targetY, ease);
    this.z = lerp(this.z, targetZ, ease);
  }

  draw(ctx: CanvasRenderingContext2D, width: number, height: number, bassNorm: number, rotX: number, rotY: number) {
    // 4. CAMERA: Subtle 3D Rotation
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
}

// --- CHAOS ENGINE STATE ---
interface ChaosState {
  x: number;
  y: number;
  rotation: number;
  ringRotation: number;
}

export const VisualizerStage = forwardRef<HTMLCanvasElement, VisualizerStageProps>(({
  analyser,
  activeModes,
  isPlaying
}, forwardedRef) => {
  const internalCanvasRef = useRef<HTMLCanvasElement>(null);
  // Use forwarded ref if provided, otherwise use internal ref
  const canvasRef = (forwardedRef as React.RefObject<HTMLCanvasElement>) || internalCanvasRef;
  const requestRef = useRef<number>();

  const particlesRef = useRef<MatterParticle[]>([]);
  const chaosRef = useRef<ChaosState>({ x: 0, y: 0, rotation: 0, ringRotation: 0 });
  const mouseRef = useRef({ x: 0, y: 0 }); // Normalized -1 to 1

  useEffect(() => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    chaosRef.current = { x: w / 2, y: h / 2, rotation: 0, ringRotation: 0 };

    if (particlesRef.current.length === 0) {
      // Increased count for dense dust field
      for (let i = 0; i < 1200; i++) {
        particlesRef.current.push(new MatterParticle(w, h));
      }
    }

    const handleMouseMove = (e: MouseEvent) => {
      // Normalized -1 to 1
      mouseRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseRef.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('mousemove', handleMouseMove);

    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const bufferLength = analyser ? analyser.frequencyBinCount : 128;
    const dataArray = new Uint8Array(bufferLength);

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.scale(dpr, dpr);

      chaosRef.current.x = window.innerWidth / 2;
      chaosRef.current.y = window.innerHeight / 2;
    };
    window.addEventListener('resize', resize);
    resize();

    const render = (time: number) => {
      requestRef.current = requestAnimationFrame(render);

      const width = window.innerWidth;
      const height = window.innerHeight;
      const centerX = width / 2;
      const centerY = height / 2;

      let bass = 0, mid = 0, treble = 0;

      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(dataArray);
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
      }

      const bassNorm = bass / 255;
      const midNorm = mid / 255;
      const trebleNorm = treble / 255;

      // Reset & Clear
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(5, 5, 8, 0.25)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();

      ctx.globalCompositeOperation = 'lighter';

      // --- 1. COSMIC MATTER ---
      if (activeModes.has(VisualizerMode.COSMIC_MATTER)) {
        // Perspective Control
        // MULTIPLIER 0.15 = SUBTLE (Max ~8 degrees rotation)
        // This prevents the "following mouse like shit" feeling
        const rotX = mouseRef.current.y * 0.15;
        const rotY = mouseRef.current.x * 0.15;

        particlesRef.current.forEach(p => {
          p.update(bassNorm, midNorm, trebleNorm, isPlaying);
          p.draw(ctx, width, height, bassNorm, rotX, rotY);
        });
      }

      // --- 2. CHAOS ENGINE (Cooler Version) ---
      if (activeModes.has(VisualizerMode.CHAOS_ENGINE)) {
        const chaos = chaosRef.current;

        if (isPlaying) {
          const kick = bassNorm * 20;
          chaos.x = lerp(chaos.x, centerX + (Math.random() - 0.5) * kick, 0.1);
          chaos.y = lerp(chaos.y, centerY + (Math.random() - 0.5) * kick, 0.1);

          chaos.rotation += 0.005 + (midNorm * 0.05);
          chaos.ringRotation -= 0.002 + (bassNorm * 0.02);
        } else {
          chaos.x = lerp(chaos.x, centerX, 0.05);
          chaos.y = lerp(chaos.y, centerY, 0.05);
          chaos.rotation += 0.002;
          chaos.ringRotation -= 0.001;
        }

        ctx.translate(chaos.x, chaos.y);

        // Rings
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

        if (midNorm > 0.1 || !isPlaying) {
          drawRing(baseRad * 1.5, chaos.ringRotation, `rgba(6, 182, 212, ${0.3 + midNorm})`, 6);
          drawRing(baseRad * 2.0, chaos.ringRotation * 1.5 + 1, `rgba(147, 51, 234, ${0.2 + trebleNorm})`, 3);
        }

        // Core Blob
        ctx.rotate(chaos.rotation);

        const drawBlob = (radius: number, color: string, seed: number) => {
          ctx.beginPath();
          const detail = 60;
          for (let i = 0; i <= detail; i++) {
            const angle = (i / detail) * Math.PI * 2;
            const noise = Math.sin(angle * 5 + time * 0.004 + seed) * 15
              + Math.cos(angle * 3 - time * 0.002) * (10 + midNorm * 40)
              + Math.sin(angle * 9 + time * 0.01) * (bassNorm * 20);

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

        // Glitch Layers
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

        // Spikes
        if (trebleNorm > 0.3) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.lineWidth = 2;
          const spikes = 16;
          for (let i = 0; i < spikes; i++) {
            ctx.rotate((Math.PI * 2) / spikes);
            const len = baseRad + (Math.random() * trebleNorm * 100);
            ctx.beginPath();
            ctx.moveTo(baseRad * 0.5, 0);
            ctx.lineTo(len, 0);
            ctx.stroke();
          }
        }

        ctx.setTransform(window.devicePixelRatio || 1, 0, 0, window.devicePixelRatio || 1, 0, 0);
      }

      // --- 3. SPECTRUM BARS ---
      if (activeModes.has(VisualizerMode.SPECTRUM_BARS)) {
        const barCount = 80;
        const spacing = 3;
        const totalWidth = width * 0.8;
        const startX = (width - totalWidth) / 2;
        const barWidth = (totalWidth - (barCount * spacing)) / barCount;
        const maxHeight = height * 0.3;
        const yBase = height - 160;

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

      // --- 4. WAVE NET ---
      if (activeModes.has(VisualizerMode.WAVE_NET)) {
        ctx.lineWidth = 2;
        ctx.shadowBlur = 10;
        ctx.shadowColor = 'rgba(34, 211, 238, 0.5)';

        const sliceWidth = width / (bufferLength - 1);
        const maxAmp = height * 0.2;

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

      // --- 5. QUANTUM GRID (Fixed) ---
      if (activeModes.has(VisualizerMode.QUANTUM_GRID)) {
        const horizon = height * 0.55;
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.1 + midNorm * 0.15})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = -width; i < width * 2; i += 100) {
          ctx.moveTo(i, height);
          ctx.lineTo(centerX, horizon);
        }
        const scroll = (time * 0.15) % 100;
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
    };

    render(0);

    return () => {
      window.removeEventListener('resize', resize);
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [analyser, activeModes, isPlaying]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute top-0 left-0 w-full h-full z-0 pointer-events-none"
    />
  );
});