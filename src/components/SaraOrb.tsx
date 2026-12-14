import React, { useEffect, useRef } from 'react';
import { OrbColorPreset, OrbState } from '../types/sara';
import { voiceEngine } from '../services/voiceEngine';

interface SaraOrbProps {
  state: OrbState;
  size?: number;
  colorPreset?: OrbColorPreset;
  glowIntensity?: number;
  animationSpeed?: number;
  listeningAnim?: boolean;
  thinkingAnim?: boolean;
  speakingAnim?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

interface SpherePoint {
  x: number;
  y: number;
  z: number;
  phase: number;
}

function createFibonacciSphere(count: number): SpherePoint[] {
  const pts: SpherePoint[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radius = Math.sqrt(1 - y * y);
    const theta = goldenAngle * i;
    pts.push({
      x: Math.cos(theta) * radius,
      y,
      z: Math.sin(theta) * radius,
      phase: (i * 0.37) % (Math.PI * 2),
    });
  }
  return pts;
}

export const SaraOrb: React.FC<SaraOrbProps> = ({
  state,
  size = 240,
  colorPreset = 'blue-energy',
  glowIntensity = 1.0,
  animationSpeed = 1.0,
  listeningAnim = true,
  thinkingAnim = true,
  speakingAnim = true,
  onClick,
  ariaLabel = 'SARA AI Energy Orb',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({
    state,
    colorPreset,
    glowIntensity,
    animationSpeed,
    listeningAnim,
    thinkingAnim,
    speakingAnim,
  });
  propsRef.current = {
    state,
    colorPreset,
    glowIntensity,
    animationSpeed,
    listeningAnim,
    thinkingAnim,
    speakingAnim,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const points = createFibonacciSphere(150);
    const freqBuffer = new Uint8Array(64);
    let animId = 0;
    let t = 0;
    let smoothLevel = 0.08;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const getPresetColors = (preset: OrbColorPreset, time: number) => {
      if (preset === 'purple-galaxy') {
        return {
          core0: 'rgba(245, 232, 255, 0.94)',
          core1: 'rgba(167, 139, 250, 0.68)',
          core2: 'rgba(124, 58, 237, 0.5)',
          core3: 'rgba(236, 72, 153, 0.16)',
          ring0: 'rgba(192, 132, 252, 0.45)',
          ring1: 'rgba(244, 114, 182, 0.35)',
          particle: '192, 132, 252',
          aura0: 'rgba(139, 92, 246, 0.38)',
          aura1: 'rgba(236, 72, 153, 0.16)',
        };
      }
      if (preset === 'white-plasma') {
        return {
          core0: 'rgba(255, 255, 255, 0.98)',
          core1: 'rgba(226, 232, 240, 0.72)',
          core2: 'rgba(148, 163, 184, 0.42)',
          core3: 'rgba(56, 189, 248, 0.14)',
          ring0: 'rgba(241, 245, 249, 0.48)',
          ring1: 'rgba(148, 163, 184, 0.35)',
          particle: '226, 232, 240',
          aura0: 'rgba(241, 245, 249, 0.34)',
          aura1: 'rgba(148, 163, 184, 0.14)',
        };
      }
      if (preset === 'fire-energy') {
        return {
          core0: 'rgba(255, 251, 235, 0.98)',
          core1: 'rgba(251, 146, 60, 0.85)',
          core2: 'rgba(234, 88, 12, 0.65)',
          core3: 'rgba(124, 58, 237, 0.24)',
          ring0: 'rgba(251, 146, 60, 0.56)',
          ring1: 'rgba(0, 229, 255, 0.44)',
          particle: '251, 146, 60',
          aura0: 'rgba(249, 115, 22, 0.44)',
          aura1: 'rgba(124, 58, 237, 0.2)',
        };
      }
      if (preset === 'rgb-rainbow') {
        const hue = Math.round((time * 48) % 360);
        return {
          core0: 'rgba(248, 250, 252, 0.95)',
          core1: `hsla(${hue}, 92%, 62%, 0.68)`,
          core2: `hsla(${(hue + 110) % 360}, 90%, 55%, 0.48)`,
          core3: `hsla(${(hue + 220) % 360}, 85%, 52%, 0.18)`,
          ring0: `hsla(${hue}, 95%, 65%, 0.48)`,
          ring1: `hsla(${(hue + 150) % 360}, 92%, 62%, 0.38)`,
          particle: '56, 189, 248',
          aura0: `hsla(${hue}, 90%, 58%, 0.34)`,
          aura1: `hsla(${(hue + 140) % 360}, 88%, 55%, 0.16)`,
        };
      }
      return {
        core0: 'rgba(224, 248, 255, 0.94)',
        core1: 'rgba(0, 229, 255, 0.68)',
        core2: 'rgba(37, 99, 235, 0.5)',
        core3: 'rgba(124, 58, 237, 0.22)',
        ring0: 'rgba(0, 229, 255, 0.44)',
        ring1: 'rgba(249, 115, 22, 0.32)',
        particle: '56, 189, 248',
        aura0: 'rgba(0, 229, 255, 0.36)',
        aura1: 'rgba(124, 58, 237, 0.18)',
      };
    };

    const render = () => {
      const {
        state: curState,
        colorPreset: preset,
        glowIntensity: glow,
        animationSpeed: speedMult,
        listeningAnim: lAnim,
        thinkingAnim: tAnim,
        speakingAnim: sAnim,
      } = propsRef.current;

      const activeState: OrbState =
        curState === 'listening' && !lAnim
          ? 'idle'
          : curState === 'thinking' && !tAnim
            ? 'idle'
            : curState === 'speaking' && !sAnim
              ? 'idle'
              : curState;

      const baseStep = prefersReducedMotion
        ? 0.003
        : activeState === 'error'
          ? 0.048
          : activeState === 'thinking'
            ? 0.042
            : activeState === 'speaking'
              ? 0.032
              : activeState === 'listening'
                ? 0.028
                : 0.014;
      t += baseStep * speedMult;

      let rawAudio = 0;
      if (activeState === 'listening' || activeState === 'speaking') {
        const hasAudio = voiceEngine.getFrequencyData(freqBuffer);
        if (hasAudio) {
          let sum = 0;
          for (let i = 0; i < 32; i++) sum += freqBuffer[i];
          rawAudio = sum / (32 * 255);
        }
      }

      const syntheticPulse =
        activeState === 'speaking'
          ? 0.25 + 0.22 * Math.abs(Math.sin(t * 2.8)) + 0.14 * Math.sin(t * 6.3)
          : activeState === 'listening'
            ? 0.18 + 0.12 * Math.sin(t * 3.1)
            : activeState === 'thinking'
              ? 0.22 + 0.1 * Math.cos(t * 4.5)
              : 0.08 + 0.04 * Math.sin(t * 1.4);

      const targetLevel = Math.max(rawAudio * 1.35, syntheticPulse);
      smoothLevel += (targetLevel - smoothLevel) * 0.18;

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const baseRadius = size * 0.27;
      const pulseRadius = baseRadius * (1 + smoothLevel * 0.18);
      const colors = getPresetColors(preset, t);

      // Ambient outer radial aura scaled by glowIntensity
      ctx.save();
      ctx.globalAlpha = Math.min(1, Math.max(0.2, glow * 0.82));
      const auraGrad = ctx.createRadialGradient(cx, cy, baseRadius * 0.3, cx, cy, size * 0.48);
      auraGrad.addColorStop(
        0,
        activeState === 'error'
          ? 'rgba(244, 63, 94, 0.45)'
          : activeState === 'thinking'
            ? 'rgba(124, 58, 237, 0.36)'
            : colors.aura0,
      );
      auraGrad.addColorStop(
        0.55,
        activeState === 'error' ? 'rgba(251, 146, 60, 0.24)' : colors.aura1,
      );
      auraGrad.addColorStop(1, 'rgba(4, 7, 17, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Circular frequency waveform
      const barCount = 56;
      const waveInnerR = baseRadius * 1.24;
      for (let i = 0; i < barCount; i++) {
        const angle = (i / barCount) * Math.PI * 2 - Math.PI / 2;
        const bin = freqBuffer[i % 32] / 255;
        const harmonic =
          activeState === 'idle'
            ? 0.08 + 0.05 * Math.sin(angle * 3 + t * 2)
            : activeState === 'thinking'
              ? 0.18 + 0.15 * Math.sin(angle * 5 - t * 4)
              : Math.max(bin * 0.9, 0.14 + 0.22 * Math.abs(Math.sin(angle * 4 + t * 3.5)) * smoothLevel * 2);

        const barLen = baseRadius * (0.08 + harmonic * 0.36);
        const x1 = cx + Math.cos(angle) * waveInnerR;
        const y1 = cy + Math.sin(angle) * waveInnerR;
        const x2 = cx + Math.cos(angle) * (waveInnerR + barLen);
        const y2 = cy + Math.sin(angle) * (waveInnerR + barLen);

        if (activeState === 'error') {
          ctx.strokeStyle = `rgba(244, 63, 94, ${0.52 + harmonic * 0.45})`;
        } else if (preset === 'rgb-rainbow') {
          ctx.strokeStyle = `hsla(${(i * 6 + t * 80) % 360}, 95%, 64%, 0.78)`;
        } else if (preset === 'purple-galaxy') {
          ctx.strokeStyle = `rgba(192, 132, 252, ${0.42 + harmonic * 0.5})`;
        } else if (preset === 'white-plasma') {
          ctx.strokeStyle = `rgba(226, 232, 240, ${0.45 + harmonic * 0.5})`;
        } else {
          ctx.strokeStyle =
            activeState === 'speaking'
              ? `hsla(${188 + Math.sin(i + t) * 38}, 96%, 64%, 0.78)`
              : activeState === 'thinking'
                ? 'rgba(167, 139, 250, 0.75)'
                : `rgba(0, 229, 255, ${0.4 + harmonic * 0.5})`;
        }
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Dual gyroscopic orbital rings
      ctx.save();
      ctx.translate(cx, cy);
      for (let rIdx = 0; rIdx < 2; rIdx++) {
        ctx.save();
        const tilt = rIdx === 0 ? 0.58 : -0.62;
        ctx.rotate(t * (rIdx === 0 ? 0.55 : -0.45) + rIdx * 1.1);
        ctx.scale(1, Math.cos(tilt));
        ctx.strokeStyle = rIdx === 0 ? colors.ring0 : colors.ring1;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(0, 0, baseRadius * (1.14 + rIdx * 0.08), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // Core plasma sphere
      const coreGrad = ctx.createRadialGradient(
        cx - pulseRadius * 0.25,
        cy - pulseRadius * 0.25,
        pulseRadius * 0.08,
        cx,
        cy,
        pulseRadius,
      );
      coreGrad.addColorStop(0, colors.core0);
      coreGrad.addColorStop(0.35, colors.core1);
      coreGrad.addColorStop(0.75, colors.core2);
      coreGrad.addColorStop(1, colors.core3);

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, pulseRadius * 0.88, 0, Math.PI * 2);
      ctx.fill();

      // 3D particle lattice
      const rotY = t * 0.72;
      const rotX = Math.sin(t * 0.4) * 0.45;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      for (const p of points) {
        const waveDisp =
          1 +
          smoothLevel *
            0.22 *
            Math.sin(p.phase + t * (activeState === 'speaking' ? 5 : 2.5));

        const px = p.x * waveDisp;
        const py = p.y * waveDisp;
        const pz = p.z * waveDisp;

        const x1 = px * cosY - pz * sinY;
        const z1 = px * sinY + pz * cosY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = py * sinX + z1 * cosX;

        const depth = (z2 + 1.6) / 2.6;
        const screenX = cx + x1 * pulseRadius;
        const screenY = cy + y2 * pulseRadius;
        const dotR = 0.9 + depth * 1.9;
        const alpha = 0.22 + depth * 0.75;

        ctx.fillStyle =
          z2 > 0.2
            ? `rgba(241, 245, 249, ${alpha})`
            : `rgba(${colors.particle}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(screenX, screenY, dotR, 0, Math.PI * 2);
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
      className="relative flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400 transition-transform duration-200 active:scale-[0.98] cursor-pointer"
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size }}
        className="pointer-events-none block"
      />
    </button>
  );
};
