import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';

function createSolarCanvasTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0c1f4a';
    ctx.fillRect(0, 0, 512, 320);
    const cols = 6;
    const rows = 4;
    const pad = 6;
    const cw = (512 - pad * (cols + 1)) / cols;
    const ch = (320 - pad * (rows + 1)) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = pad + c * (cw + pad);
        const y = pad + r * (ch + pad);
        const g = ctx.createLinearGradient(x, y, x + cw, y + ch);
        g.addColorStop(0, '#102a63');
        g.addColorStop(0.5, '#1e4294');
        g.addColorStop(1, '#0e2352');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, cw, ch);
        ctx.strokeStyle = 'rgba(226,232,240,0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + cw * 0.3, y);
        ctx.lineTo(x + cw * 0.3, y + ch);
        ctx.moveTo(x + cw * 0.7, y);
        ctx.lineTo(x + cw * 0.7, y + ch);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMiniBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#070b12';
    ctx.fillRect(0, 0, 640, 240);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let x = 10; x < 640; x += 14) {
      for (let y = 10; y < 240; y += 14) {
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(14, 14, 612, 34);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DEMO UNIT  ·  SYNTHETIC SCORE 82.0', 320, 32);

    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#fb923c';
    ctx.font = 'bold 46px monospace';
    ctx.fillText('SLOW DOWN', 320, 114);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 34px monospace';
    ctx.fillText('78 KM/H  |  LIMIT 40', 320, 178);
    ctx.shadowBlur = 0;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function CursorTrackedUnit({
  pointerRef,
  reducedMotion,
}: {
  pointerRef: MutableRefObject<{ x: number; y: number }>;
  reducedMotion: boolean;
}) {
  const heroRef = useRef<THREE.Group>(null);
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const beaconMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const followLightRef = useRef<THREE.PointLight>(null);

  const solarTex = useMemo(() => createSolarCanvasTexture(), []);
  const boardTex = useMemo(() => createMiniBoardTexture(), []);

  useEffect(() => {
    return () => {
      solarTex.dispose();
      boardTex.dispose();
    };
  }, [solarTex, boardTex]);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const px = pointerRef.current.x; // -1..1
    const py = pointerRef.current.y; // -1..1

    if (heroRef.current) {
      const targetRotY = -0.35 + px * 0.55;
      const targetRotX = 0.08 - py * 0.28;
      const lerpAmt = Math.min(1, delta * (reducedMotion ? 1.5 : 5));
      heroRef.current.rotation.y += (targetRotY - heroRef.current.rotation.y) * lerpAmt;
      heroRef.current.rotation.x += (targetRotX - heroRef.current.rotation.x) * lerpAmt;
      if (!reducedMotion) {
        heroRef.current.position.y = Math.sin(t * 1.4) * 0.14 - 0.18;
      }
      heroRef.current.position.x += (px * 0.28 - heroRef.current.position.x) * lerpAmt;
    }

    if (followLightRef.current) {
      followLightRef.current.position.x = px * 4.5;
      followLightRef.current.position.y = 1.8 + py * 3.0;
    }

    if (ring1Ref.current && !reducedMotion) {
      ring1Ref.current.rotation.z = t * 0.22;
      ring1Ref.current.rotation.x = 1.18 + py * 0.18;
    }
    if (ring2Ref.current && !reducedMotion) {
      ring2Ref.current.rotation.z = -t * 0.18;
      ring2Ref.current.rotation.y = t * 0.1 + px * 0.25;
    }
    if (beaconMatRef.current) {
      beaconMatRef.current.emissiveIntensity = reducedMotion
        ? 2.2
        : 1.4 + Math.sin(t * 5.2) * 1.1;
    }
  });

  return (
    <>
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={1.8} color="#fde68a" position={[6, 8, 6]} scale={[12, 8, 1]} target={[0, 0, 0]} />
        <Lightformer intensity={1.4} color="#60a5fa" position={[-6, 4, -5]} scale={[14, 8, 1]} target={[0, 0, 0]} />
      </Environment>

      <ambientLight intensity={0.45} />
      <directionalLight position={[6, 9, 7]} intensity={1.2} color="#fff7ed" />
      <pointLight ref={followLightRef} position={[0, 2, 4]} color="#f59e0b" intensity={3.2} distance={14} />
      <pointLight position={[-4, -2, -3]} color="#38bdf8" intensity={2.2} distance={12} />

      <group ref={heroRef} position={[0, -0.18, 0]}>
        {/* Pedestal Disc Base */}
        <mesh position={[0, -1.78, 0]}>
          <cylinderGeometry args={[0.92, 1.06, 0.22, 32]} />
          <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.35} />
        </mesh>
        <mesh position={[0, -1.62, 0]}>
          <cylinderGeometry args={[0.56, 0.62, 0.12, 24]} />
          <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.3} />
        </mesh>

        {/* Galvanized Mast */}
        <mesh position={[0, -0.1, 0]}>
          <cylinderGeometry args={[0.13, 0.16, 3.0, 28]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.82} roughness={0.22} />
        </mesh>

        {/* IP66 Controller Enclosure */}
        <group position={[0, -0.58, 0.26]}>
          <mesh>
            <boxGeometry args={[0.94, 1.02, 0.44]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.4} roughness={0.34} />
          </mesh>
          {/* Green status strip */}
          <mesh position={[-0.22, 0.25, 0.225]}>
            <sphereGeometry args={[0.045, 12, 12]} />
            <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={2.4} />
          </mesh>
          {/* Small badge bar */}
          <mesh position={[0.06, 0.25, 0.223]}>
            <boxGeometry args={[0.42, 0.08, 0.01]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        </group>

        {/* Hero P10 LED Advisory Sign */}
        <group position={[0, 0.56, 0.34]}>
          <mesh>
            <boxGeometry args={[2.55, 1.04, 0.24]} />
            <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.3} />
          </mesh>
          {/* Anti-glare hood */}
          <mesh position={[0, 0.53, 0.16]} rotation={[0.12, 0, 0]}>
            <boxGeometry args={[2.6, 0.05, 0.22]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0, 0.126]}>
            <planeGeometry args={[2.36, 0.88]} />
            <meshBasicMaterial map={boardTex} />
          </mesh>
        </group>

        {/* Amber Warning Strobe Dome */}
        <group position={[0, 1.18, 0.34]}>
          <mesh position={[0, 0, 0]}>
            <cylinderGeometry args={[0.2, 0.23, 0.14, 24]} />
            <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.22, 0]}>
            <capsuleGeometry args={[0.15, 0.14, 8, 20]} />
            <meshStandardMaterial
              ref={beaconMatRef}
              color="#fb923c"
              emissive="#f59e0b"
              emissiveIntensity={2.0}
              transparent
              opacity={0.88}
              roughness={0.18}
            />
          </mesh>
        </group>

        {/* Tilted Monocrystalline Solar Panel */}
        <group position={[0, 1.9, -0.05]} rotation={[0.38, 0, 0]}>
          <mesh position={[0, -0.18, 0]}>
            <boxGeometry args={[0.38, 0.24, 0.3]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh>
            <boxGeometry args={[2.55, 0.08, 1.48]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.048, 0]}>
            <boxGeometry args={[2.42, 0.015, 1.35]} />
            <meshStandardMaterial map={solarTex} metalness={0.55} roughness={0.15} />
          </mesh>
        </group>

        {/* Orbital Sensor Telemetry Rings */}
        <mesh ref={ring1Ref} position={[0, 0.3, 0]} rotation={[1.18, 0.2, 0]}>
          <torusGeometry args={[2.35, 0.016, 12, 96]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} />
        </mesh>
        <mesh ref={ring2Ref} position={[0, 0.3, 0]} rotation={[0.55, -0.4, 0.6]}>
          <torusGeometry args={[2.72, 0.012, 12, 96]} />
          <meshBasicMaterial color="#f59e0b" transparent opacity={0.42} />
        </mesh>

        {/* Orbiting Gate A / Gate B marker spheres */}
        <mesh position={[-2.15, 0.2, 0.9]}>
          <sphereGeometry args={[0.1, 16, 16]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={2.0} />
        </mesh>
        <mesh position={[2.25, 0.85, -0.7]}>
          <sphereGeometry args={[0.1, 16, 16]} />
          <meshStandardMaterial color="#10b981" emissive="#10b981" emissiveIntensity={2.0} />
        </mesh>
      </group>
    </>
  );
}

export function HeroScene3D({
  pointerRef,
  reducedMotion,
}: {
  pointerRef: MutableRefObject<{ x: number; y: number }>;
  reducedMotion: boolean;
}) {
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [0, 0.35, 9.0], fov: 38 }}
      gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping }}
      className="h-full w-full"
    >
      <CursorTrackedUnit pointerRef={pointerRef} reducedMotion={reducedMotion} />
    </Canvas>
  );
}
