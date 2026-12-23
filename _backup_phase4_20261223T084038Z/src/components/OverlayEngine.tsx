import { useEffect, useMemo, useRef, useState } from 'react';
import { OverlayLayerConfig, PolaroidPhoto, ThemeType } from '../types';
import { resolveActiveOverlays } from '../utils/overlayPresets';
import { getThemeStyles } from '../utils/themeStyles';
import { sound } from '../utils/audio';

interface OverlayEngineProps {
  theme: ThemeType;
  overlays?: OverlayLayerConfig[];
  polaroids?: PolaroidPhoto[];
  maxOverlays?: number;
  soundReactiveGlow?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  phase: number;
  alpha: number;
  color: string;
  kind:
    | 'heart'
    | 'petal'
    | 'flower'
    | 'goldDust'
    | 'fairyDust'
    | 'star'
    | 'firefly'
    | 'orb'
    | 'balloon'
    | 'confetti'
    | 'snow'
    | 'bokeh'
    | 'photo';
  photoIndex?: number;
  scaleY?: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
  maxLife: number;
}

interface FireworkSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

export function OverlayEngine({
  theme,
  overlays,
  polaroids = [],
  maxOverlays,
  soundReactiveGlow = true,
}: OverlayEngineProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isMusicPlaying, setIsMusicPlaying] = useState(() => sound.getIsPlaying());
  const loadedPhotosRef = useRef<HTMLImageElement[]>([]);

  const themeStyles = useMemo(() => getThemeStyles(theme), [theme]);
  const resolvedLayers = useMemo(
    () => resolveActiveOverlays(overlays, theme, maxOverlays),
    [overlays, theme, maxOverlays]
  );

  const activeMap = useMemo(() => {
    const m = new Map<string, OverlayLayerConfig>();
    for (const layer of resolvedLayers) {
      if (layer.enabled) m.set(layer.id, layer);
    }
    return m;
  }, [resolvedLayers]);

  useEffect(() => {
    setIsMusicPlaying(sound.getIsPlaying());
    return sound.addListener((playing) => setIsMusicPlaying(playing));
  }, []);

  // Preload up to 8 polaroid images for 'floating-memory-photos' overlay
  const hasPhotoOverlay = activeMap.has('floating-memory-photos');
  useEffect(() => {
    if (!hasPhotoOverlay || polaroids.length === 0) {
      loadedPhotosRef.current = [];
      return;
    }
    let cancelled = false;
    const imgs: HTMLImageElement[] = [];
    polaroids.slice(0, 8).forEach((p) => {
      if (!p.url) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!cancelled) imgs.push(img);
      };
      img.src = p.url;
    });
    loadedPhotosRef.current = imgs;
    return () => {
      cancelled = true;
    };
  }, [hasPhotoOverlay, polaroids]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || activeMap.size === 0) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const isMobile = width < 768;
    const mobileScale = isMobile ? 0.55 : 1.0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = themeStyles.celebrationPalette || ['#fb7185', '#fde047', '#f472b6', '#ffffff'];
    const particles: Particle[] = [];

    const spawnList = (
      id: string,
      kind: Particle['kind'],
      baseCount: number,
      factory: (cfg: OverlayLayerConfig, i: number) => Particle
    ) => {
      const cfg = activeMap.get(id);
      if (!cfg) return;
      const count = Math.max(2, Math.round(baseCount * cfg.density * mobileScale));
      for (let i = 0; i < count; i++) {
        particles.push(factory(cfg, i));
      }
    };

    // Build particles per enabled overlay
    spawnList('floating-3d-hearts', 'heart', 18, (cfg) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -(Math.random() * 0.6 + 0.35),
      size: (Math.random() * 14 + 12) * cfg.size,
      rot: (Math.random() - 0.5) * 0.5,
      vRot: (Math.random() - 0.5) * 0.012,
      phase: Math.random() * Math.PI * 2,
      alpha: (Math.random() * 0.4 + 0.4) * cfg.opacity,
      color: ['#f43f5e', '#fb7185', '#e11d48', '#fda4af'][Math.floor(Math.random() * 4)],
      kind: 'heart',
    }));

    spawnList('falling-rose-petals', 'petal', 24, (cfg) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.35) * 0.9,
      vy: Math.random() * 0.9 + 0.65,
      size: (Math.random() * 10 + 9) * cfg.size,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.035,
      phase: Math.random() * Math.PI * 2,
      alpha: (Math.random() * 0.45 + 0.4) * cfg.opacity,
      color: ['#e11d48', '#fb7185', '#be123c', '#fda4af'][Math.floor(Math.random() * 4)],
      kind: 'petal',
      scaleY: Math.random() * 0.5 + 0.5,
    }));

    spawnList('floating-flowers', 'flower', 16, (cfg) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.65,
      vy: Math.random() * 0.55 + 0.35,
      size: (Math.random() * 11 + 10) * cfg.size,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.018,
      phase: Math.random() * Math.PI * 2,
      alpha: (Math.random() * 0.45 + 0.35) * cfg.opacity,
      color: ['#f9a8d4', '#fbcfe8', '#fde68a', '#fda4af'][Math.floor(Math.random() * 4)],
      kind: 'flower',
    }));

    spawnList('golden-dust', 'goldDust', 40, (cfg) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.3,
      vy: -(Math.random() * 0.25 + 0.08),
      size: (Math.random() * 2.5 + 1.2) * cfg.size,
      rot: 0,
      vRot: 0,
      phase: Math.random() * Math.PI * 2,
      alpha: (Math.random() * 0.5 + 0.25) * cfg.opacity,
      color: '#fde047',
      kind: 'goldDust',
    }));

    spawnList('fairy-dust', 'fairyDust', 34, (cfg) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.45,
      vy: -(Math.random() * 0.35 + 0.1),
      size: (Math.random() * 3 + 1.5) * cfg.size,
      rot: 0,
      vRot: 0.02,
      phase: Math.random() * Math.PI * 2,
      alpha: (Math.random() * 0.6 + 0.25) * cfg.opacity,
      color: ['#f5d0fe', '#fbcfe8', '#bae6fd', '#fef08a'][Math.floor(Math.random() * 4)],
      kind: 'fairyDust',
    }));

    spawnList('sparkling-stars', 'star', 32, (cfg) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.08,
      vy: (Math.random() - 0.5) * 0.08,
      size: (Math.random() * 6 + 4) * cfg.size,
      rot: 0,
      vRot: 0.01,
      phase: Math.random() * Math.PI * 2,
      alpha: (Math.random() * 0.6 + 0.3) * cfg.opacity,
      color: themeStyles.isDark ? '#fef9c3' : '#f59e0b',
      kind: 'star',
    }));

    spawnList('fireflies', 'firefly', 24, (cfg) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.55,
      vy: (Math.random() - 0.5) * 0.45,
      size: (Math.random() * 3.5 + 2.5) * cfg.size,
      rot: 0,
      vRot: 0,
      phase: Math.random() * Math.PI * 2,
      alpha: (Math.random() * 0.55 + 0.35) * cfg.opacity,
      color: ['#bef264', '#fde047', '#5eead4'][Math.floor(Math.random() * 3)],
      kind: 'firefly',
    }));

    spawnList('glowing-particles', 'orb', 24, (cfg) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.3,
      vy: -(Math.random() * 0.45 + 0.15),
      size: (Math.random() * 7 + 4) * cfg.size,
      rot: 0,
      vRot: 0,
      phase: Math.random() * Math.PI * 2,
      alpha: (Math.random() * 0.35 + 0.2) * cfg.opacity,
      color: palette[Math.floor(Math.random() * palette.length)],
      kind: 'orb',
    }));

    spawnList('floating-balloons', 'balloon', 10, (cfg) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.35,
      vy: -(Math.random() * 0.65 + 0.45),
      size: (Math.random() * 14 + 16) * cfg.size,
      rot: (Math.random() - 0.5) * 0.18,
      vRot: 0,
      phase: Math.random() * Math.PI * 2,
      alpha: (Math.random() * 0.3 + 0.55) * cfg.opacity,
      color: ['#fb7185', '#f472b6', '#c084fc', '#fbbf24', '#38bdf8'][Math.floor(Math.random() * 5)],
      kind: 'balloon',
    }));

    spawnList('confetti-rain', 'confetti', 38, (cfg) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 1.1,
      vy: Math.random() * 1.4 + 0.85,
      size: (Math.random() * 6 + 5) * cfg.size,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.12,
      phase: Math.random() * Math.PI * 2,
      alpha: (Math.random() * 0.4 + 0.55) * cfg.opacity,
      color: palette[Math.floor(Math.random() * palette.length)],
      kind: 'confetti',
    }));

    spawnList('snowfall', 'snow', 40, (cfg) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.3) * 0.45,
      vy: Math.random() * 0.85 + 0.45,
      size: (Math.random() * 3 + 1.8) * cfg.size,
      rot: 0,
      vRot: 0,
      phase: Math.random() * Math.PI * 2,
      alpha: (Math.random() * 0.55 + 0.3) * cfg.opacity,
      color: '#f8fafc',
      kind: 'snow',
    }));

    spawnList('romantic-bokeh', 'bokeh', 14, (cfg) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.22,
      vy: (Math.random() - 0.5) * 0.22,
      size: (Math.random() * 38 + 26) * cfg.size,
      rot: 0,
      vRot: 0,
      phase: Math.random() * Math.PI * 2,
      alpha: (Math.random() * 0.14 + 0.08) * cfg.opacity,
      color: palette[Math.floor(Math.random() * palette.length)],
      kind: 'bokeh',
    }));

    spawnList('floating-memory-photos', 'photo', 7, (cfg, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -(Math.random() * 0.35 + 0.2),
      size: (Math.random() * 14 + 34) * cfg.size,
      rot: (Math.random() - 0.5) * 0.35,
      vRot: (Math.random() - 0.5) * 0.005,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.42 * cfg.opacity,
      color: '#ffffff',
      kind: 'photo',
      photoIndex: i,
    }));

    const shootingStars: ShootingStar[] = [];
    const fireworkSparks: FireworkSpark[] = [];
    let lastShootingStarAt = 0;
    let lastFireworkAt = 0;
    let animId = 0;
    let isPaused = document.hidden;
    let t = 0;

    const drawHeartPath = (c: CanvasRenderingContext2D, r: number) => {
      c.beginPath();
      c.moveTo(0, r * 0.35);
      c.bezierCurveTo(-r * 0.55, -r * 0.45, -r * 1.25, r * 0.2, 0, r * 1.05);
      c.bezierCurveTo(r * 1.25, r * 0.2, r * 0.55, -r * 0.45, 0, r * 0.35);
      c.closePath();
    };

    const drawFlower = (c: CanvasRenderingContext2D, r: number, color: string) => {
      c.fillStyle = color;
      for (let i = 0; i < 5; i++) {
        c.save();
        c.rotate((i * Math.PI * 2) / 5);
        c.beginPath();
        c.ellipse(0, -r * 0.52, r * 0.32, r * 0.52, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      c.fillStyle = '#fde047';
      c.beginPath();
      c.arc(0, 0, r * 0.2, 0, Math.PI * 2);
      c.fill();
    };

    const renderFrame = () => {
      if (isPaused) return;
      t += 0.016;
      ctx.clearRect(0, 0, width, height);

      // 1. Atmospheric Aurora Glow Canvas Layer
      const auroraCfg = activeMap.get('aurora-glow');
      if (auroraCfg) {
        const sp = auroraCfg.speed;
        const grad = ctx.createLinearGradient(0, 0, width, height * 0.55);
        grad.addColorStop(0, `rgba(16, 185, 129, ${0.14 * auroraCfg.opacity * auroraCfg.intensity})`);
        grad.addColorStop(0.5, `rgba(139, 92, 246, ${0.16 * auroraCfg.opacity * auroraCfg.intensity})`);
        grad.addColorStop(1, `rgba(56, 189, 248, ${0.12 * auroraCfg.opacity * auroraCfg.intensity})`);
        ctx.save();
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(width, 0);
        const waveY = height * 0.34 + Math.sin(t * 0.6 * sp) * 45;
        ctx.bezierCurveTo(
          width * 0.7,
          waveY + Math.cos(t * 0.8 * sp) * 55,
          width * 0.3,
          waveY - Math.sin(t * 0.7 * sp) * 55,
          0,
          height * 0.28
        );
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 2. Light Leaks & Soft Lens Flare
      const leakCfg = activeMap.get('light-leaks');
      if (leakCfg) {
        const lx = width * (0.15 + Math.sin(t * 0.25 * leakCfg.speed) * 0.08);
        const ly = height * (0.2 + Math.cos(t * 0.2 * leakCfg.speed) * 0.06);
        const rg = ctx.createRadialGradient(lx, ly, 10, lx, ly, Math.max(width, height) * 0.55);
        const a = 0.22 * leakCfg.opacity * leakCfg.intensity;
        rg.addColorStop(0, `rgba(251, 146, 60, ${a})`);
        rg.addColorStop(0.45, `rgba(244, 63, 94, ${a * 0.45})`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, width, height);
      }

      const flareCfg = activeMap.get('soft-lens-flare');
      if (flareCfg) {
        const fx = width * (0.82 + Math.sin(t * 0.18 * flareCfg.speed) * 0.05);
        const fy = height * 0.14;
        const a = 0.24 * flareCfg.opacity * flareCfg.intensity;
        const rg = ctx.createRadialGradient(fx, fy, 4, fx, fy, 260 * flareCfg.size);
        rg.addColorStop(0, `rgba(255, 251, 235, ${a})`);
        rg.addColorStop(0.35, `rgba(253, 224, 71, ${a * 0.55})`);
        rg.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(fx, fy, 260 * flareCfg.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Heartbeat Vignette Glow
      const hbCfg = activeMap.get('heartbeat-glow');
      if (hbCfg) {
        const beatRate = isMusicPlaying && soundReactiveGlow ? 4.2 : 2.8;
        const pulse = (Math.sin(t * beatRate * hbCfg.speed) + 1) * 0.5;
        const alpha = (0.06 + pulse * 0.14) * hbCfg.opacity * hbCfg.intensity;
        const rg = ctx.createRadialGradient(
          width / 2,
          height / 2,
          Math.min(width, height) * 0.22,
          width / 2,
          height / 2,
          Math.max(width, height) * 0.72
        );
        rg.addColorStop(0, 'rgba(0,0,0,0)');
        rg.addColorStop(1, `rgba(225, 29, 72, ${alpha})`);
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, width, height);
      }

      // 4. Particles Loop
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const cfgId =
          p.kind === 'heart'
            ? 'floating-3d-hearts'
            : p.kind === 'petal'
            ? 'falling-rose-petals'
            : p.kind === 'flower'
            ? 'floating-flowers'
            : p.kind === 'goldDust'
            ? 'golden-dust'
            : p.kind === 'fairyDust'
            ? 'fairy-dust'
            : p.kind === 'star'
            ? 'sparkling-stars'
            : p.kind === 'firefly'
            ? 'fireflies'
            : p.kind === 'orb'
            ? 'glowing-particles'
            : p.kind === 'balloon'
            ? 'floating-balloons'
            : p.kind === 'confetti'
            ? 'confetti-rain'
            : p.kind === 'snow'
            ? 'snowfall'
            : p.kind === 'bokeh'
            ? 'romantic-bokeh'
            : 'floating-memory-photos';

        const cfg = activeMap.get(cfgId);
        const speed = cfg ? cfg.speed : 1;

        p.x += (p.vx + Math.sin(t * 1.4 + p.phase) * 0.22) * speed;
        p.y += p.vy * speed;
        p.rot += p.vRot * speed;

        // Wrap screen bounds smoothly
        if (p.vy < 0 && p.y < -80) {
          p.y = height + 60;
          p.x = Math.random() * width;
        } else if (p.vy > 0 && p.y > height + 80) {
          p.y = -60;
          p.x = Math.random() * width;
        }
        if (p.x < -80) p.x = width + 60;
        if (p.x > width + 80) p.x = -60;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        const twinkle =
          p.kind === 'star' || p.kind === 'firefly' || p.kind === 'fairyDust'
            ? 0.45 + 0.55 * Math.abs(Math.sin(t * 2.4 + p.phase))
            : 1;
        ctx.globalAlpha = Math.min(1, p.alpha * twinkle);

        if (p.kind === 'heart') {
          const g = ctx.createRadialGradient(-p.size * 0.2, -p.size * 0.1, 1, 0, 0, p.size * 1.1);
          g.addColorStop(0, '#fda4af');
          g.addColorStop(0.55, p.color);
          g.addColorStop(1, '#881337');
          ctx.fillStyle = g;
          drawHeartPath(ctx, p.size * 0.65);
          ctx.fill();
        } else if (p.kind === 'petal') {
          ctx.scale(1, Math.max(0.35, Math.abs(Math.sin(t * 1.8 + p.phase))));
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 0.6);
          ctx.bezierCurveTo(p.size * 0.6, -p.size * 0.3, p.size * 0.5, p.size * 0.6, 0, p.size * 0.7);
          ctx.bezierCurveTo(-p.size * 0.5, p.size * 0.5, -p.size * 0.6, -p.size * 0.3, 0, -p.size * 0.6);
          ctx.fill();
        } else if (p.kind === 'flower') {
          drawFlower(ctx, p.size * 0.6, p.color);
        } else if (p.kind === 'goldDust' || p.kind === 'fairyDust' || p.kind === 'snow') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'firefly' || p.kind === 'orb' || p.kind === 'bokeh') {
          const rad = p.kind === 'firefly' ? p.size * 3.2 : p.size;
          const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
          rg.addColorStop(0, p.color);
          rg.addColorStop(0.45, p.color);
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'star') {
          ctx.fillStyle = p.color;
          const s = p.size;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.22, -s * 0.22);
          ctx.lineTo(s, 0);
          ctx.lineTo(s * 0.22, s * 0.22);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.22, s * 0.22);
          ctx.lineTo(-s, 0);
          ctx.lineTo(-s * 0.22, -s * 0.22);
          ctx.closePath();
          ctx.fill();
        } else if (p.kind === 'balloon') {
          // String
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, p.size * 1.05);
          ctx.quadraticCurveTo(4, p.size * 1.5, -2, p.size * 2.1);
          ctx.stroke();
          // Glossy balloon body
          const bg = ctx.createRadialGradient(-p.size * 0.3, -p.size * 0.3, 2, 0, 0, p.size * 1.15);
          bg.addColorStop(0, '#ffffff');
          bg.addColorStop(0.35, p.color);
          bg.addColorStop(1, p.color);
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 0.78, p.size, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'confetti') {
          ctx.scale(1, Math.cos(t * 4 + p.phase));
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 0.6, -p.size * 0.32, p.size * 1.2, p.size * 0.64);
        } else if (p.kind === 'photo') {
          const imgs = loadedPhotosRef.current;
          const img = imgs.length > 0 ? imgs[(p.photoIndex || 0) % imgs.length] : null;
          const w = p.size;
          const h = p.size * 1.18;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.fillRect(-w / 2, -h / 2, w, h);
          if (img && img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, -w / 2 + 3, -h / 2 + 3, w - 6, h - 11);
          } else {
            ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
            ctx.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 11);
          }
        }

        ctx.restore();
      }

      // 5. Shooting Stars
      const shootCfg = activeMap.get('shooting-stars');
      if (shootCfg) {
        if (t - lastShootingStarAt > 3.2 / shootCfg.density) {
          lastShootingStarAt = t;
          shootingStars.push({
            x: Math.random() * width * 0.8 + width * 0.1,
            y: Math.random() * height * 0.25,
            vx: -7 * shootCfg.speed,
            vy: 3.4 * shootCfg.speed,
            len: 90 * shootCfg.size,
            life: 0,
            maxLife: 45,
          });
        }
        for (let i = shootingStars.length - 1; i >= 0; i--) {
          const s = shootingStars[i];
          s.x += s.vx;
          s.y += s.vy;
          s.life += 1;
          const fade = 1 - s.life / s.maxLife;
          ctx.save();
          ctx.globalAlpha = fade * shootCfg.opacity;
          const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 8, s.y - s.vy * 8);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(1, 'rgba(253, 224, 71, 0)');
          ctx.strokeStyle = g;
          ctx.lineWidth = 2.2 * shootCfg.size;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x - s.vx * 8, s.y - s.vy * 8);
          ctx.stroke();
          ctx.restore();
          if (s.life >= s.maxLife) shootingStars.splice(i, 1);
        }
      }

      // 6. Fireworks
      const fwCfg = activeMap.get('fireworks');
      if (fwCfg) {
        if (t - lastFireworkAt > 2.2 / fwCfg.density) {
          lastFireworkAt = t;
          const cx = Math.random() * width * 0.7 + width * 0.15;
          const cy = Math.random() * height * 0.35 + height * 0.08;
          const color = palette[Math.floor(Math.random() * palette.length)];
          const count = isMobile ? 16 : 26;
          for (let k = 0; k < count; k++) {
            const ang = (k / count) * Math.PI * 2;
            const spd = (Math.random() * 2.2 + 1.4) * fwCfg.speed;
            fireworkSparks.push({
              x: cx,
              y: cy,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              color,
              life: 0,
              maxLife: 55,
              size: (Math.random() * 1.5 + 1.5) * fwCfg.size,
            });
          }
        }
        for (let i = fireworkSparks.length - 1; i >= 0; i--) {
          const sp = fireworkSparks[i];
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.vy += 0.035;
          sp.life += 1;
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - sp.life / sp.maxLife) * fwCfg.opacity;
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          if (sp.life >= sp.maxLife) fireworkSparks.splice(i, 1);
        }
      }

      // 7. Subtle Cinematic Film Grain Specks (cheap fast procedural dots)
      const grainCfg = activeMap.get('cinematic-film-grain');
      if (grainCfg) {
        ctx.save();
        ctx.globalAlpha = 0.08 * grainCfg.opacity * grainCfg.intensity;
        ctx.fillStyle = '#ffffff';
        const dots = isMobile ? 45 : 90;
        for (let g = 0; g < dots; g++) {
          ctx.fillRect(Math.random() * width, Math.random() * height, 1.5, 1.5);
        }
        ctx.restore();
      }

      animId = window.requestAnimationFrame(renderFrame);
    };

    const handleVisibility = () => {
      isPaused = document.hidden;
      if (!isPaused) {
        animId = window.requestAnimationFrame(renderFrame);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    if (!isPaused) {
      animId = window.requestAnimationFrame(renderFrame);
    }

    return () => {
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, [activeMap, themeStyles, isMusicPlaying, soundReactiveGlow]);

  if (activeMap.size === 0) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-20"
    />
  );
}
