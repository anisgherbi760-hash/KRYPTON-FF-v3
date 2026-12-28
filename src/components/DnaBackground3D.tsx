import { useEffect, useRef, useState } from 'react';

const DNA_FALLBACK_GRADIENT =
  'radial-gradient(ellipse at 75% 20%, rgba(147,51,234,0.22), transparent 52%), radial-gradient(ellipse at 20% 80%, rgba(0,229,255,0.16), transparent 50%), radial-gradient(ellipse at 85% 85%, rgba(255,61,154,0.11), transparent 45%), linear-gradient(180deg, #080B16 0%, #060913 100%)';

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function DnaBackground3D() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [canvasReady, setCanvasReady] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || detectSoftwareWebGL()) {
      setWebglUnavailable(true);
      return;
    }

    let renderer: import('three').WebGLRenderer | null = null;
    let disposed = false;
    let frameId = 0;
    let contextLost = false;
    let canvas: HTMLCanvasElement | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let cleanupResources: (() => void) | null = null;

    const initScene = async () => {
      if (disposed || !container) return;
      try {
        const [THREE, { RoomEnvironment }] = await Promise.all([
          import('three'),
          import('three/examples/jsm/environments/RoomEnvironment.js'),
        ]);
        if (disposed || !container) return;

        const _dummy = new THREE.Object3D();
        const _vecA = new THREE.Vector3();
        const _vecB = new THREE.Vector3();
        const _mid = new THREE.Vector3();
        const _dir = new THREE.Vector3();
        const _up = new THREE.Vector3(0, 1, 0);
        const _quat = new THREE.Quaternion();

        renderer = new THREE.WebGLRenderer({
          antialias: false,
          alpha: true,
          powerPreference: 'default',
        });

        const width = Math.max(1, container.clientWidth || window.innerWidth || 1);
        const height = Math.max(1, container.clientHeight || window.innerHeight || 1);

        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setSize(width, height);
        renderer.setClearColor(0x080b16, 1);

        canvas = renderer.domElement;
        canvas.style.display = 'block';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        container.appendChild(canvas);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0x080b16);
        scene.fog = new THREE.FogExp2(0x080b16, 0.045);

        let envTexture: import('three').Texture | null = null;
        try {
          const pmremGenerator = new THREE.PMREMGenerator(renderer);
          envTexture = pmremGenerator.fromScene(
            new RoomEnvironment(),
            0.04
          ).texture;
          scene.environment = envTexture;
          pmremGenerator.dispose();
        } catch {
          envTexture = null;
        }

        const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 80);
        camera.position.set(0, 0.5, 13.5);
        camera.lookAt(0, 0, 0);

        const hemiLight = new THREE.HemisphereLight(0x00e5ff, 0x080b16, 0.72);
        scene.add(hemiLight);

        const keyLight = new THREE.DirectionalLight(0x9333ea, 2.5);
        keyLight.position.set(6, 8, 7);
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0x00e5ff, 1.6);
        rimLight.position.set(-7, -4, -5);
        scene.add(rimLight);

        const dnaGroup = new THREE.Group();
        dnaGroup.position.set(3.2, 0, -1.5);
        dnaGroup.rotation.z = -0.32;
        scene.add(dnaGroup);

        const pairCount = 34;
        const nodeGeo = new THREE.SphereGeometry(0.16, 16, 16);
        const rungGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 10);

        const strandAMat = new THREE.MeshPhysicalMaterial({
          color: 0x9333ea,
          emissive: 0x581c87,
          emissiveIntensity: 0.78,
          metalness: 0.65,
          roughness: 0.2,
          clearcoat: 0.9,
        });

        const strandBMat = new THREE.MeshPhysicalMaterial({
          color: 0x00e5ff,
          emissive: 0x0e7490,
          emissiveIntensity: 0.72,
          metalness: 0.58,
          roughness: 0.22,
          clearcoat: 0.88,
        });

        const rungMat = new THREE.MeshStandardMaterial({
          color: 0x2563eb,
          emissive: 0x1e3a8a,
          emissiveIntensity: 0.55,
          metalness: 0.7,
          roughness: 0.28,
        });

        const strandAMesh = new THREE.InstancedMesh(nodeGeo, strandAMat, pairCount);
        const strandBMesh = new THREE.InstancedMesh(nodeGeo, strandBMat, pairCount);
        const rungsMesh = new THREE.InstancedMesh(rungGeo, rungMat, pairCount);

        strandAMesh.frustumCulled = false;
        strandBMesh.frustumCulled = false;
        rungsMesh.frustumCulled = false;

        const helixRadius = 1.65;
        const helixHeight = 14.5;

        for (let i = 0; i < pairCount; i++) {
          const t = i / (pairCount - 1);
          const y = (t - 0.5) * helixHeight;
          const angle = t * Math.PI * 4.4;

          const ax = Math.cos(angle) * helixRadius;
          const az = Math.sin(angle) * helixRadius;
          const bx = Math.cos(angle + Math.PI) * helixRadius;
          const bz = Math.sin(angle + Math.PI) * helixRadius;

          _vecA.set(ax, y, az);
          _vecB.set(bx, y, bz);

          _dummy.position.copy(_vecA);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.setScalar(1);
          _dummy.updateMatrix();
          strandAMesh.setMatrixAt(i, _dummy.matrix);

          _dummy.position.copy(_vecB);
          _dummy.updateMatrix();
          strandBMesh.setMatrixAt(i, _dummy.matrix);

          _mid.addVectors(_vecA, _vecB).multiplyScalar(0.5);
          _dir.subVectors(_vecB, _vecA);
          const dist = _dir.length();
          _dir.normalize();
          _quat.setFromUnitVectors(_up, _dir);

          _dummy.position.copy(_mid);
          _dummy.quaternion.copy(_quat);
          _dummy.scale.set(1, dist, 1);
          _dummy.updateMatrix();
          rungsMesh.setMatrixAt(i, _dummy.matrix);
        }

        strandAMesh.instanceMatrix.needsUpdate = true;
        strandBMesh.instanceMatrix.needsUpdate = true;
        rungsMesh.instanceMatrix.needsUpdate = true;
        strandAMesh.computeBoundingSphere();
        strandBMesh.computeBoundingSphere();
        rungsMesh.computeBoundingSphere();

        dnaGroup.add(strandAMesh, strandBMesh, rungsMesh);

        const particleCount = 110;
        const particleGeo = new THREE.OctahedronGeometry(0.055, 0);
        const particleMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.65,
        });
        const particlesMesh = new THREE.InstancedMesh(
          particleGeo,
          particleMat,
          particleCount
        );
        particlesMesh.frustumCulled = false;

        const palette = [
          new THREE.Color(0x9333ea),
          new THREE.Color(0x00e5ff),
          new THREE.Color(0x2563eb),
          new THREE.Color(0xff3d9a),
        ];

        const particleSeeds = Array.from({ length: particleCount }, (_, i) => ({
          x: (Math.sin(i * 19.3) * 0.5 + (Math.random() - 0.5) * 0.4) * 22,
          y: (Math.random() - 0.5) * 14,
          z: (Math.random() - 0.5) * 8 - 2,
          speed: 0.2 + Math.random() * 0.35,
          scale: 0.6 + Math.random() * 0.9,
        }));

        for (let i = 0; i < particleCount; i++) {
          const seed = particleSeeds[i];
          _dummy.position.set(seed.x, seed.y, seed.z);
          _dummy.rotation.set(i * 0.3, i * 0.5, 0);
          _dummy.scale.setScalar(seed.scale);
          _dummy.updateMatrix();
          particlesMesh.setMatrixAt(i, _dummy.matrix);
          particlesMesh.setColorAt(i, palette[i % palette.length]);
        }
        particlesMesh.instanceMatrix.needsUpdate = true;
        if (particlesMesh.instanceColor) {
          particlesMesh.instanceColor.needsUpdate = true;
        }
        scene.add(particlesMesh);

        renderer.compile(scene, camera);

        const clock = new THREE.Clock();

        const handleContextLost = (event: Event) => {
          event.preventDefault();
          contextLost = true;
          cancelAnimationFrame(frameId);
        };
        const handleContextRestored = () => {
          contextLost = false;
          if (!disposed && !document.hidden) {
            cancelAnimationFrame(frameId);
            frameId = requestAnimationFrame(tick);
          }
        };
        canvas.addEventListener('webglcontextlost', handleContextLost);
        canvas.addEventListener('webglcontextrestored', handleContextRestored);

        const handleResize = () => {
          if (!container || !renderer || disposed) return;
          const w = container.clientWidth;
          const h = container.clientHeight;
          if (w <= 0 || h <= 0) return;
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
          renderer.setSize(w, h);
        };
        window.addEventListener('resize', handleResize);
        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(handleResize);
          resizeObserver.observe(container);
        }

        let isTabVisible = typeof document !== 'undefined' ? !document.hidden : true;
        const handleVisibilityChange = () => {
          isTabVisible = !document.hidden;
          if (isTabVisible && !disposed && !contextLost) {
            cancelAnimationFrame(frameId);
            frameId = requestAnimationFrame(tick);
          }
        };
        if (typeof document !== 'undefined') {
          document.addEventListener('visibilitychange', handleVisibilityChange);
        }

        let markedReady = false;
        const tick = () => {
          if (disposed || contextLost || !renderer || !isTabVisible) return;
          try {
            const elapsed = clock.getElapsedTime();
            dnaGroup.rotation.y = elapsed * 0.28;
            dnaGroup.position.y = Math.sin(elapsed * 0.45) * 0.25;

            for (let i = 0; i < particleCount; i++) {
              const seed = particleSeeds[i];
              const py = ((seed.y + elapsed * seed.speed + 7) % 14) - 7;
              _dummy.position.set(
                seed.x + Math.sin(elapsed * 0.5 + i) * 0.15,
                py,
                seed.z
              );
              _dummy.rotation.set(elapsed * 0.4 + i, elapsed * 0.3, 0);
              _dummy.scale.setScalar(seed.scale);
              _dummy.updateMatrix();
              particlesMesh.setMatrixAt(i, _dummy.matrix);
            }
            particlesMesh.instanceMatrix.needsUpdate = true;

            renderer.render(scene, camera);
            if (!markedReady) {
              markedReady = true;
              setCanvasReady(true);
            }

            if (isTabVisible) {
              frameId = requestAnimationFrame(tick);
            }
          } catch {
            disposed = true;
            setWebglUnavailable(true);
          }
        };

        tick();

        cleanupResources = () => {
          resizeObserver?.disconnect();
          resizeObserver = null;
          window.removeEventListener('resize', handleResize);
          if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
          }
          if (canvas) {
            canvas.removeEventListener('webglcontextlost', handleContextLost);
            canvas.removeEventListener(
              'webglcontextrestored',
              handleContextRestored
            );
          }
          nodeGeo.dispose();
          rungGeo.dispose();
          particleGeo.dispose();
          strandAMat.dispose();
          strandBMat.dispose();
          rungMat.dispose();
          particleMat.dispose();
          envTexture?.dispose();
          renderer?.dispose();
          if (canvas && canvas.parentElement === container) {
            container.removeChild(canvas);
          }
        };
      } catch {
        if (canvas && canvas.parentElement === container) {
          container.removeChild(canvas);
        }
        renderer?.dispose();
        setWebglUnavailable(true);
      }
    };

    // Start immediately when mounted (App.tsx already defers mounting until after platform entry & idle)
    void initScene();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
      cleanupResources?.();
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{ background: DNA_FALLBACK_GRADIENT }}
    >
      {!webglUnavailable && (
        <div
          ref={mountRef}
          className={`h-full w-full transition-opacity duration-500 ease-out ${
            canvasReady ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
}
