import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sparkles, RotateCw } from 'lucide-react';
import { BirthdayConfig } from '../types';
import { getThemeStyles } from '../utils/themeStyles';
import { sound } from '../utils/audio';

interface ThreeDRomanticStageProps {
  config: BirthdayConfig;
}

export function ThreeDRomanticStage({ config }: ThreeDRomanticStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const themeStyles = getThemeStyles(config.theme);
  const mode = config.experience?.threeDMode || 'crystal-heart';
  const dedication =
    config.experience?.threeDHeartDedication ||
    `Forever yours, ${config.recipientName}`;

  const [pulseCount, setPulseCount] = useState(0);
  const pulseRef = useRef(0);

  useEffect(() => {
    pulseRef.current = pulseCount;
  }, [pulseCount]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || mode === 'none') return;

    const width = container.clientWidth || 360;
    const height = container.clientHeight || 360;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const gl = renderer.getContext();
    const debugInfo = gl?.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software|WARP/i.test(rendererStr);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.2, 6.2);

    // Environment reflection via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Three-point warm romantic lighting
    scene.add(new THREE.AmbientLight(0xffffff, 0.45));
    const keyLight = new THREE.DirectionalLight(0xfff1f2, 2.2);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0xfde047, 2.5, 16);
    rimLight.position.set(-4, 2, -2);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xf43f5e, 1.8, 14);
    fillLight.position.set(3, -3, 3);
    scene.add(fillLight);

    // Composite Assembly Group (never a bare primitive!)
    const assembly = new THREE.Group();
    scene.add(assembly);

    const disposables: Array<{ dispose: () => void }> = [envTarget];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposables.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposables.push(m);
      return m;
    };

    const goldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xeab308,
        metalness: 0.88,
        roughness: 0.2,
      })
    );
    const rubyCrystalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: themeStyles.isDark ? 0xf43f5e : 0xe11d48,
        emissive: 0x4c0519,
        emissiveIntensity: 0.45,
        metalness: 0.1,
        roughness: 0.12,
        transmission: 0.42,
        thickness: 1.2,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      })
    );
    const glassDomeMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        metalness: 0.05,
        roughness: 0.08,
        transmission: 0.72,
        transparent: true,
        opacity: 0.48,
        clearcoat: 1.0,
      })
    );

    // Build Heart Shape helper
    const makeHeartShape = (s: number) => {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.25 * s);
      shape.bezierCurveTo(0, 0.25 * s, -0.1 * s, 0.75 * s, -0.55 * s, 0.75 * s);
      shape.bezierCurveTo(-1.1 * s, 0.75 * s, -1.1 * s, 0.05 * s, -1.1 * s, 0.05 * s);
      shape.bezierCurveTo(-1.1 * s, -0.35 * s, -0.65 * s, -0.82 * s, 0, -1.15 * s);
      shape.bezierCurveTo(0.65 * s, -0.82 * s, 1.1 * s, -0.35 * s, 1.1 * s, 0.05 * s);
      shape.bezierCurveTo(1.1 * s, 0.05 * s, 1.1 * s, 0.75 * s, 0.55 * s, 0.75 * s);
      shape.bezierCurveTo(0.1 * s, 0.75 * s, 0, 0.25 * s, 0, 0.25 * s);
      return shape;
    };

    const haloRings: THREE.Mesh[] = [];

    if (mode === 'starlight-globe') {
      // Pedestal Base (3 stacked lathe/cylinder parts)
      const baseFoot = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.15, 1.35, 0.28, 36)), goldMat);
      baseFoot.position.y = -1.65;
      assembly.add(baseFoot);

      const baseCollar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.92, 1.05, 0.24, 36)), goldMat);
      baseCollar.position.y = -1.42;
      assembly.add(baseCollar);

      const jewelBand = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.95, 0.05, 16, 48)), rubyCrystalMat);
      jewelBand.rotation.x = Math.PI / 2;
      jewelBand.position.y = -1.3;
      assembly.add(jewelBand);

      // Crystal Snowglobe Sphere
      const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.38, 36, 36)), glassDomeMat);
      dome.position.y = 0.05;
      assembly.add(dome);

      // Brass Meridian Rings
      for (let i = 0; i < 2; i++) {
        const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.52 + i * 0.14, 0.035, 12, 64)), goldMat);
        ring.rotation.x = i === 0 ? Math.PI / 3 : -Math.PI / 4;
        ring.position.y = 0.05;
        assembly.add(ring);
        haloRings.push(ring);
      }

      // Inner Sculpted Floating Heart inside the Globe
      const innerHeartGeo = trackGeo(
        new THREE.ExtrudeGeometry(makeHeartShape(0.55), {
          depth: 0.26,
          bevelEnabled: true,
          bevelThickness: 0.12,
          bevelSize: 0.09,
          bevelSegments: 4,
        })
      );
      innerHeartGeo.center();
      const innerHeart = new THREE.Mesh(innerHeartGeo, rubyCrystalMat);
      innerHeart.position.y = 0.08;
      assembly.add(innerHeart);
    } else {
      // Crystal Heart Sculpture + Halo Rings + Pedestal Stand
      const heartGeo = trackGeo(
        new THREE.ExtrudeGeometry(makeHeartShape(1.12), {
          depth: 0.42,
          bevelEnabled: true,
          bevelThickness: 0.22,
          bevelSize: 0.16,
          bevelSegments: 6,
        })
      );
      heartGeo.center();
      const mainHeart = new THREE.Mesh(heartGeo, rubyCrystalMat);
      mainHeart.position.y = 0.25;
      assembly.add(mainHeart);

      // Golden Crown Ring above heart
      const crownRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.45, 0.04, 14, 36)), goldMat);
      crownRing.rotation.x = Math.PI / 2;
      crownRing.position.y = 1.48;
      assembly.add(crownRing);

      // Orbiting Halos
      const haloConfigs = [
        { r: 1.75, rx: Math.PI / 2.6, rz: 0.25 },
        { r: 1.98, rx: -Math.PI / 3, rz: -0.35 },
        { r: 2.18, rx: Math.PI / 2.1, rz: 0.55 },
      ];
      haloConfigs.forEach((h) => {
        const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(h.r, 0.028, 12, 72)), goldMat);
        ring.rotation.x = h.rx;
        ring.rotation.z = h.rz;
        ring.position.y = 0.2;
        assembly.add(ring);
        haloRings.push(ring);
      });

      // Pedestal
      const standBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.75, 1.05, 0.22, 32)), goldMat);
      standBase.position.y = -1.65;
      assembly.add(standBase);

      const standStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 0.5, 24)), goldMat);
      standStem.position.y = -1.32;
      assembly.add(standStem);
    }

    // Orbiting Starlight Pearls around sculpture
    const gemGeo = trackGeo(new THREE.OctahedronGeometry(0.08, 1));
    const gemMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfde047,
        emissiveIntensity: 0.65,
        metalness: 0.6,
        roughness: 0.2,
      })
    );
    const orbitGroup = new THREE.Group();
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const gem = new THREE.Mesh(gemGeo, gemMat);
      gem.position.set(
        Math.cos(ang) * 2.25,
        Math.sin(i * 1.3) * 0.9,
        Math.sin(ang) * 2.25
      );
      orbitGroup.add(gem);
    }
    assembly.add(orbitGroup);

    // Interactive Drag Rotation
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let targetRotY = 0;
    let targetRotX = 0;

    const dom = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      targetRotY += dx * 0.01;
      targetRotX = Math.max(-0.6, Math.min(0.6, targetRotX + dy * 0.008));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let isVisible = true;
    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          isVisible = entries[0]?.isIntersecting ?? true;
        },
        { threshold: 0.05 }
      );
      observer.observe(container);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const clock = new THREE.Clock();
    let rafId = 0;
    let timerId = 0;
    let disposed = false;

    const tick = () => {
      if (disposed) return;
      const t = clock.getElapsedTime();

      if (isVisible && !document.hidden) {
        if (!isDragging) {
          targetRotY += 0.008;
        }
        assembly.rotation.y += (targetRotY - assembly.rotation.y) * 0.1;
        assembly.rotation.x += (targetRotX - assembly.rotation.x) * 0.1;
        assembly.position.y = Math.sin(t * 1.4) * 0.08;

        const beat = 1 + Math.sin(t * 2.6 + pulseRef.current) * 0.035;
        assembly.scale.setScalar(beat);

        orbitGroup.rotation.y = -t * 0.35;
        haloRings.forEach((ring, idx) => {
          ring.rotation.z += 0.004 * (idx % 2 === 0 ? 1 : -1);
        });

        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        timerId = window.setTimeout(() => {
          rafId = requestAnimationFrame(tick);
        }, 16);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      observer?.disconnect();
      window.removeEventListener('resize', handleResize);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      disposables.forEach((d) => {
        try {
          d.dispose();
        } catch {}
      });
      renderer.dispose();
    };
  }, [mode, themeStyles.isDark]);

  if (mode === 'none') return null;

  return (
    <section id="three-d-heart" className="py-12 px-4 max-w-4xl mx-auto text-center">
      <div className={`${themeStyles.cardBg} border ${themeStyles.cardBorder} ${themeStyles.cardRadiusClass} p-6 sm:p-8 overflow-hidden`}>
        <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${themeStyles.badgeBg} ${themeStyles.badgeBorder} ${themeStyles.badgeText} mb-3`}>
          <Sparkles className="w-3.5 h-3.5" />
          <span>Interactive 3D Keepsake</span>
        </div>

        <h3 className={`text-2xl sm:text-3xl font-bold ${themeStyles.displayFontClass} ${themeStyles.cardTitleColor}`}>
          {mode === 'starlight-globe' ? 'Crystal Starlight Keepsake' : 'Glowing 3D Heart Sculpture'}
        </h3>
        <p className={`text-xs sm:text-sm mt-1 ${themeStyles.cardMutedColor}`}>
          Drag to rotate 360° • Tap to send a golden pulse
        </p>

        {/* WebGL Canvas Container — zero backdrop-filter inside */}
        <div
          ref={mountRef}
          onClick={() => {
            setPulseCount((c) => c + 1);
            sound.playSparkleChime();
          }}
          className="w-full h-[290px] sm:h-[360px] mx-auto cursor-grab active:cursor-grabbing touch-pan-y select-none"
        />

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <p className={`font-handwriting text-2xl sm:text-3xl font-bold ${themeStyles.letterSignatureColor}`}>
            {dedication}
          </p>
          <button
            type="button"
            onClick={() => {
              setPulseCount((c) => c + 1);
              sound.playSparkleChime();
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 ${themeStyles.buttonShapeClass} bg-gradient-to-r ${themeStyles.accentBtnGradient} text-white text-xs font-semibold shadow-md cursor-pointer min-h-[40px]`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Send Golden Sparkle</span>
          </button>
        </div>
      </div>
    </section>
  );
}
