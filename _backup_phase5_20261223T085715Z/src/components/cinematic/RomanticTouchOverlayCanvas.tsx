import React, { useEffect, useRef } from 'react';
import { CanonicalOccasionSlug } from '../../types';

export interface RomanticTouchOverlayCanvasProps {
  category: CanonicalOccasionSlug;
  enabled?: boolean;
  ambientEnabled?: boolean;
  className?: string;
}

type ParticleKind = 'heart' | 'petal' | 'spark' | 'star' | 'confetti';

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  alpha: number;
  color: string;
  kind: ParticleKind;
  phase: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  rot: number;
  vRot: number;
  color: string;
  kind: ParticleKind;
}

interface TrailNode {
  x: number;
  y: number;
  alpha: number;
  radius: number;
  color: string;
}

interface RippleRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  alpha: number;
}

const PALETTES: Record<CanonicalOccasionSlug, string[]> = {
  birthday: ['#f43f5e', '#fb7185', '#f59e0b', '#ec4899', '#fbbf24'],
  valentine: ['#9f1239', '#e11d48', '#fb7185', '#d97706', '#be123c'],
  'marriage-anniversary': ['#d4af37', '#b45309', '#f59e0b', '#fde68a', '#e2b665'],
  proposal: ['#fcd34d', '#f59e0b', '#c4b5fd', '#bae6fd', '#fde68a'],
};

const AMBIENT_KINDS: Record<CanonicalOccasionSlug, ParticleKind[]> = {
  birthday: ['confetti', 'spark', 'heart'],
  valentine: ['petal', 'heart', 'spark'],
  'marriage-anniversary': ['petal', 'spark', 'spark'],
  proposal: ['star', 'spark', 'star'],
};

function drawHeart(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  ctx.moveTo(0, r * 0.35);
  ctx.bezierCurveTo(-r, -r * 0.45, -r * 0.5, -r * 1.15, 0, -r * 0.45);
  ctx.bezierCurveTo(r * 0.5, -r * 1.15, r, -r * 0.45, 0, r * 0.35);
  ctx.closePath();
  ctx.fill();
}

function drawPetal(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.55, r * 1.05, 0.25, 0, Math.PI * 2);
  ctx.fill();
}

function drawSparkStar(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const outerX = Math.cos(angle) * r;
    const outerY = Math.sin(angle) * r;
    const innerAngle = angle + Math.PI / 4;
    const innerX = Math.cos(innerAngle) * (r * 0.28);
    const innerY = Math.sin(innerAngle) * (r * 0.28);
    if (i === 0) ctx.moveTo(outerX, outerY);
    else ctx.lineTo(outerX, outerY);
    ctx.lineTo(innerX, innerY);
  }
  ctx.closePath();
  ctx.fill();
}

export const RomanticTouchOverlayCanvas: React.FC<RomanticTouchOverlayCanvasProps> = ({
  category,
  enabled = true,
  ambientEnabled = true,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = PALETTES[category] || PALETTES.valentine;
    const kinds = AMBIENT_KINDS[category] || AMBIENT_KINDS.valentine;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const isLowPower =
      width < 768 ||
      ((navigator as Navigator & { deviceMemory?: number }).deviceMemory !== undefined &&
        ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4) <= 2);

    const ambientCap = ambientEnabled ? (isLowPower ? 14 : 26) : 0;
    const ambient: AmbientParticle[] = Array.from({ length: ambientCap }).map((_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.45,
      vy:
        category === 'proposal'
          ? (Math.random() - 0.5) * 0.16
          : category === 'birthday'
          ? -(0.28 + Math.random() * 0.48)
          : 0.35 + Math.random() * 0.55,
      size: category === 'proposal' ? 2.5 + Math.random() * 3.5 : 4.5 + Math.random() * 5.5,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.025,
      alpha: 0.35 + Math.random() * 0.45,
      color: palette[i % palette.length],
      kind: kinds[i % kinds.length],
      phase: Math.random() * Math.PI * 2,
    }));

    const bursts: BurstParticle[] = [];
    const trails: TrailNode[] = [];
    const ripples: RippleRing[] = [];
    let meteor: Meteor | null = null;
    let nextMeteorAt = performance.now() + 3400;
    let lastTrailAt = 0;

    const spawnTapBurst = (x: number, y: number, count: number) => {
      const color = palette[Math.floor(Math.random() * palette.length)];
      ripples.push({
        x,
        y,
        radius: 4,
        maxRadius: isLowPower ? 46 : 64,
        alpha: 0.65,
        color,
      });

      const capped = Math.min(count, isLowPower ? 9 : 14);
      for (let i = 0; i < capped; i++) {
        if (bursts.length > 110) bursts.shift();
        const angle = (i / capped) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        const speed = 1.4 + Math.random() * 2.8;
        bursts.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.7,
          size: 4 + Math.random() * 5,
          alpha: 0.95,
          decay: 0.017 + Math.random() * 0.012,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.12,
          color: palette[i % palette.length],
          kind: i % 3 === 0 ? 'heart' : i % 3 === 1 ? 'spark' : kinds[0],
        });
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastTrailAt < 24) return;
      lastTrailAt = now;
      if (trails.length > (isLowPower ? 20 : 34)) trails.shift();
      trails.push({
        x: e.clientX,
        y: e.clientY,
        alpha: 0.72,
        radius: e.pointerType === 'touch' ? 4.2 : 3.2,
        color: palette[Math.floor(Math.random() * palette.length)],
      });
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('input, textarea, select')) return;
      spawnTapBurst(e.clientX, e.clientY, 12);
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    let rafId = 0;
    let isPaused = document.hidden;

    const onVisibility = () => {
      isPaused = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibility);

    const drawShape = (kind: ParticleKind, size: number) => {
      if (kind === 'heart') drawHeart(ctx, size);
      else if (kind === 'petal') drawPetal(ctx, size);
      else if (kind === 'confetti') {
        ctx.fillRect(-size * 0.65, -size * 0.35, size * 1.3, size * 0.7);
      } else {
        drawSparkStar(ctx, size);
      }
    };

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      if (isPaused) return;

      ctx.clearRect(0, 0, width, height);

      // Layer 3: Continuous Category Particles
      for (let i = 0; i < ambient.length; i++) {
        const p = ambient[i];
        p.phase += 0.025;
        p.x += p.vx + Math.sin(p.phase) * 0.25;
        p.y += p.vy;
        p.rot += p.vRot;

        if (p.vy > 0 && p.y > height + 24) {
          p.y = -20;
          p.x = Math.random() * width;
        } else if (p.vy < 0 && p.y < -24) {
          p.y = height + 20;
          p.x = Math.random() * width;
        } else if (p.x < -24) p.x = width + 20;
        else if (p.x > width + 24) p.x = -20;

        ctx.save();
        const twinkle =
          category === 'proposal' ? 0.5 + 0.5 * Math.sin(p.phase * 1.6) : 1;
        ctx.globalAlpha = p.alpha * twinkle;
        ctx.fillStyle = p.color;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        drawShape(p.kind, p.size);
        ctx.restore();
      }

      // Proposal Shooting Meteor
      if (category === 'proposal' && ambientEnabled) {
        if (!meteor && now >= nextMeteorAt) {
          meteor = {
            x: width * (0.2 + Math.random() * 0.6),
            y: height * (0.06 + Math.random() * 0.24),
            vx: 6.5,
            vy: 3.1,
            len: 92,
            alpha: 0.9,
          };
          nextMeteorAt = now + 5200 + Math.random() * 4800;
        }
        if (meteor) {
          ctx.save();
          const grad = ctx.createLinearGradient(
            meteor.x,
            meteor.y,
            meteor.x - meteor.len,
            meteor.y - meteor.len * 0.48
          );
          grad.addColorStop(0, `rgba(253, 230, 138, ${meteor.alpha})`);
          grad.addColorStop(1, 'rgba(253, 230, 138, 0)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(meteor.x, meteor.y);
          ctx.lineTo(meteor.x - meteor.len, meteor.y - meteor.len * 0.48);
          ctx.stroke();
          ctx.restore();

          meteor.x += meteor.vx;
          meteor.y += meteor.vy;
          meteor.alpha -= 0.018;
          if (meteor.alpha <= 0 || meteor.x > width + 100) {
            meteor = null;
          }
        }
      }

      // Layer 5A: Pointer Glow Trails
      for (let i = trails.length - 1; i >= 0; i--) {
        const t = trails[i];
        t.alpha -= 0.032;
        t.radius *= 0.965;
        if (t.alpha <= 0.02) {
          trails.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = t.alpha;
        ctx.fillStyle = t.color;
        ctx.beginPath();
        ctx.arc(t.x, t.y, Math.max(0.8, t.radius), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Layer 5B: Touch Ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.radius += 2.2;
        r.alpha -= 0.024;
        if (r.alpha <= 0.02 || r.radius >= r.maxRadius) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = r.alpha;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Layer 5C: Tap / Click Romantic Burst Particles
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.x += b.vx;
        b.y += b.vy;
        b.vy += 0.045;
        b.rot += b.vRot;
        b.alpha -= b.decay;
        if (b.alpha <= 0.02) {
          bursts.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = b.alpha;
        ctx.fillStyle = b.color;
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        drawShape(b.kind, b.size);
        ctx.restore();
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [category, enabled, ambientEnabled]);

  if (!enabled) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`fixed inset-0 z-20 pointer-events-none select-none ${className}`}
    />
  );
};
