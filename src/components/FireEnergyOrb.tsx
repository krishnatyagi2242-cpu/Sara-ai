import React, { useEffect, useRef } from 'react';
import { OrbState } from '../types/sara';

interface FireEnergyOrbProps {
  state?: OrbState;
  size?: number;
  onClick?: () => void;
  ariaLabel?: string;
  active?: boolean;
  className?: string;
}

interface EmberParticle {
  angle: number;
  radiusNorm: number;
  speed: number;
  size: number;
  life: number;
  hue: number;
}

export const FireEnergyOrb: React.FC<FireEnergyOrbProps> = ({
  state = 'idle',
  size = 64,
  onClick,
  ariaLabel = 'Open SARA Live Interaction',
  active = false,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const embers: EmberParticle[] = Array.from({ length: 28 }, (_, i) => ({
      angle: (i / 28) * Math.PI * 2,
      radiusNorm: 0.25 + (i % 7) * 0.08,
      speed: 0.012 + (i % 5) * 0.004,
      size: 0.9 + (i % 3) * 0.55,
      life: (i * 0.17) % 1,
      hue: i % 4 === 0 ? 192 : i % 3 === 0 ? 38 : 18,
    }));

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let t = 0;

    const render = () => {
      const curState = stateRef.current;
      const step = prefersReducedMotion
        ? 0.005
        : curState === 'speaking'
          ? 0.052
          : curState === 'thinking'
            ? 0.06
            : curState === 'listening'
              ? 0.044
              : 0.028;
      t += step;

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const coreR = size * 0.25;
      const pulse =
        1 +
        (curState === 'speaking' ? 0.12 : curState === 'listening' ? 0.08 : 0.05) *
          Math.sin(t * 2.4);

      // 1. Deep Fiery + Cyan/Violet Outer Corona
      const outerGlow = ctx.createRadialGradient(cx, cy, coreR * 0.2, cx, cy, size * 0.5);
      outerGlow.addColorStop(0, 'rgba(255, 240, 200, 0.92)');
      outerGlow.addColorStop(0.28, 'rgba(255, 115, 24, 0.72)');
      outerGlow.addColorStop(0.58, 'rgba(180, 45, 220, 0.34)');
      outerGlow.addColorStop(0.82, 'rgba(0, 229, 255, 0.16)');
      outerGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');

      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.5, 0, Math.PI * 2);
      ctx.fill();

      // 2. Swirling Flame Tongues (8 dynamic plasma ribbons)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = 'lighter';
      const flameCount = 8;
      for (let i = 0; i < flameCount; i++) {
        const baseAngle = (i / flameCount) * Math.PI * 2 + t * (i % 2 === 0 ? 0.75 : -0.58);
        const flameLen = coreR * (1.38 + 0.28 * Math.sin(t * 2.7 + i * 1.4)) * pulse;
        const spread = 0.42;

        ctx.save();
        ctx.rotate(baseAngle);

        const flameGrad = ctx.createRadialGradient(
          coreR * 0.2,
          0,
          coreR * 0.1,
          coreR * 0.45,
          0,
          flameLen,
        );
        if (i % 3 === 0) {
          flameGrad.addColorStop(0, 'rgba(255, 245, 215, 0.85)');
          flameGrad.addColorStop(0.45, 'rgba(255, 130, 28, 0.62)');
          flameGrad.addColorStop(1, 'rgba(234, 56, 12, 0)');
        } else if (i % 3 === 1) {
          flameGrad.addColorStop(0, 'rgba(255, 210, 140, 0.72)');
          flameGrad.addColorStop(0.5, 'rgba(249, 115, 22, 0.48)');
          flameGrad.addColorStop(1, 'rgba(124, 58, 237, 0)');
        } else {
          flameGrad.addColorStop(0, 'rgba(255, 220, 170, 0.65)');
          flameGrad.addColorStop(0.55, 'rgba(251, 146, 60, 0.42)');
          flameGrad.addColorStop(1, 'rgba(0, 229, 255, 0)');
        }

        ctx.fillStyle = flameGrad;
        ctx.beginPath();
        ctx.moveTo(0, -coreR * 0.45);
        ctx.quadraticCurveTo(
          flameLen * 0.68,
          -coreR * spread * (1 + 0.35 * Math.sin(t * 3 + i)),
          flameLen,
          Math.sin(t * 4 + i) * coreR * 0.16,
        );
        ctx.quadraticCurveTo(
          flameLen * 0.68,
          coreR * spread * (1 + 0.35 * Math.cos(t * 3 + i)),
          0,
          coreR * 0.45,
        );
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // 3. Gyroscopic Energy Rings (Fiery Gold + Electric Cyan)
      ctx.save();
      ctx.translate(cx, cy);
      for (let r = 0; r < 2; r++) {
        ctx.save();
        ctx.rotate(t * (r === 0 ? 0.9 : -0.72) + r * 0.95);
        ctx.scale(1, r === 0 ? 0.54 : 0.48);
        ctx.strokeStyle =
          r === 0 ? 'rgba(251, 146, 60, 0.75)' : 'rgba(0, 229, 255, 0.55)';
        ctx.lineWidth = Math.max(1.1, size * 0.022);
        ctx.beginPath();
        ctx.arc(0, 0, coreR * (1.34 + r * 0.14), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // 4. Incandescent Plasma Core Sphere
      const coreGrad = ctx.createRadialGradient(
        cx - coreR * 0.22,
        cy - coreR * 0.22,
        coreR * 0.08,
        cx,
        cy,
        coreR * pulse,
      );
      coreGrad.addColorStop(0, 'rgba(255, 255, 250, 1)');
      coreGrad.addColorStop(0.32, 'rgba(255, 214, 102, 0.98)');
      coreGrad.addColorStop(0.68, 'rgba(249, 115, 22, 0.95)');
      coreGrad.addColorStop(1, 'rgba(194, 45, 18, 0.75)');

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * pulse, 0, Math.PI * 2);
      ctx.fill();

      // 5. Orbiting & Swirling Fire Particles
      for (const p of embers) {
        p.angle += p.speed * (curState === 'thinking' ? 1.8 : 1);
        p.life = (p.life + 0.015) % 1;
        const r = size * (0.22 + p.life * 0.24);
        const px = cx + Math.cos(p.angle + Math.sin(t + p.life * 3) * 0.25) * r;
        const py = cy + Math.sin(p.angle) * r - p.life * size * 0.06;
        const alpha = Math.sin(p.life * Math.PI) * 0.95;

        ctx.fillStyle =
          p.hue === 192
            ? `rgba(0, 229, 255, ${alpha * 0.75})`
            : `hsla(${p.hue}, 100%, 66%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(px, py, p.size * (size / 64), 0, Math.PI * 2);
        ctx.fill();
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [size]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      style={{ width: size, height: size }}
      className={`relative flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400 transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer ${
        active
          ? 'ring-2 ring-orange-400/80 shadow-[0_0_28px_rgba(249,115,22,0.65),0_0_18px_rgba(0,229,255,0.45)]'
          : 'shadow-[0_0_24px_rgba(249,115,22,0.45),0_0_16px_rgba(124,58,237,0.35)]'
      } ${className}`}
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="pointer-events-none block rounded-full"
      />
    </button>
  );
};
