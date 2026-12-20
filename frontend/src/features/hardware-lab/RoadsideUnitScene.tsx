import { memo, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';

export type HardwarePartKey =
  | 'pole'
  | 'solar'
  | 'enclosure'
  | 'led_board'
  | 'strobe'
  | 'gates'
  | 'response_check'
  | 'sensors'
  | 'crossing';

export type CameraPresetKey = 'hero' | 'unit' | 'gates' | 'overhead';

export interface SceneProps {
  boardMessage: string;
  alertLevel: number;
  strobeActive: boolean;
  buzzerActive: boolean;
  sensorFault: boolean;
  driverResponse?: 'slows' | 'ignores';
  exploded: boolean;
  nightMode: boolean;
  showLabels: boolean;
  showBeams: boolean;
  vehicleTrigger: number;
  reducedMotion: boolean;
  selectedPart: HardwarePartKey;
  onSelectPart: (part: HardwarePartKey) => void;
  cameraPreset: CameraPresetKey;
  resetCameraSignal: number;
}

const CAMERA_PRESETS: Record<CameraPresetKey, { pos: [number, number, number]; target: [number, number, number] }> = {
  hero: { pos: [10.2, 5.9, 16.8], target: [-0.7, 1.45, 0.2] },
  unit: { pos: [4.6, 3.4, 8.4], target: [0.15, 2.9, -1.5] },
  gates: { pos: [-9.8, 3.6, 9.2], target: [-3.2, 0.9, 0.6] },
  overhead: { pos: [0.6, 18.2, 8.8], target: [0.0, 0.2, 0.8] },
};

/* ---------- Procedural Offline Canvas Textures ---------- */

function createAsphaltTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#333b48';
    ctx.fillRect(0, 0, 512, 512);
    // Fine aggregate mineral grain (deterministic pseudo-random)
    let seed = 42;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 18000; i++) {
      const x = Math.floor(rand() * 512);
      const y = Math.floor(rand() * 512);
      const lum = Math.floor(38 + rand() * 44);
      ctx.fillStyle = `rgb(${lum},${lum + 4},${lum + 10})`;
      ctx.fillRect(x, y, rand() > 0.7 ? 2 : 1, rand() > 0.7 ? 2 : 1);
    }
    // Subtle dark tyre wear tracks
    const grad1 = ctx.createLinearGradient(0, 120, 0, 210);
    grad1.addColorStop(0, 'rgba(15,20,28,0)');
    grad1.addColorStop(0.5, 'rgba(15,20,28,0.28)');
    grad1.addColorStop(1, 'rgba(15,20,28,0)');
    ctx.fillStyle = grad1;
    ctx.fillRect(0, 120, 512, 90);

    const grad2 = ctx.createLinearGradient(0, 300, 0, 390);
    grad2.addColorStop(0, 'rgba(15,20,28,0)');
    grad2.addColorStop(0.5, 'rgba(15,20,28,0.28)');
    grad2.addColorStop(1, 'rgba(15,20,28,0)');
    ctx.fillStyle = grad2;
    ctx.fillRect(0, 300, 512, 90);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSolarTexture(): THREE.CanvasTexture {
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
        g.addColorStop(0.5, '#193b82');
        g.addColorStop(1, '#0e2352');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, cw, ch);

        // Micro busbars
        ctx.strokeStyle = 'rgba(203,213,225,0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x + cw * 0.3, y);
        ctx.lineTo(x + cw * 0.3, y + ch);
        ctx.moveTo(x + cw * 0.7, y);
        ctx.lineTo(x + cw * 0.7, y + ch);
        ctx.stroke();

        // Fine silver collector lines
        ctx.strokeStyle = 'rgba(148,163,184,0.18)';
        ctx.lineWidth = 0.8;
        for (let fy = y + 6; fy < y + ch; fy += 8) {
          ctx.beginPath();
          ctx.moveTo(x, fy);
          ctx.lineTo(x + cw, fy);
          ctx.stroke();
        }
      }
    }
    // Cell seam diamonds
    ctx.fillStyle = '#e2e8f0';
    for (let r = 1; r < rows; r++) {
      for (let c = 1; c < cols; c++) {
        const cx = pad + c * (cw + pad) - pad / 2;
        const cy = pad + r * (ch + pad) - pad / 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 3);
        ctx.lineTo(cx + 3, cy);
        ctx.lineTo(cx, cy + 3);
        ctx.lineTo(cx - 3, cy);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEspPcbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f5132';
    ctx.fillRect(0, 0, 256, 192);
    // Copper traces
    ctx.strokeStyle = '#198754';
    ctx.lineWidth = 2;
    for (let i = 20; i < 240; i += 18) {
      ctx.beginPath();
      ctx.moveTo(i, 12);
      ctx.lineTo(i, 180);
      ctx.stroke();
    }
    // Silver RF Shield
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(72, 42, 112, 92);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.strokeRect(72, 42, 112, 92);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ESP32', 128, 86);
    ctx.font = '14px monospace';
    ctx.fillText('EDGE-POC', 128, 110);
    // Gold header pins
    ctx.fillStyle = '#eab308';
    for (let x = 22; x < 236; x += 14) {
      ctx.fillRect(x, 12, 6, 10);
      ctx.fillRect(x, 170, 6, 10);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBatteryLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(0, 0, 256, 28);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('LiFePO4  12.8V', 128, 20);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '15px sans-serif';
    ctx.fillText('DEMO BATTERY PACK', 128, 68);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('OFF-GRID SOLAR', 128, 98);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSpeedSignTexture(limitText = '40'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(128, 128, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(128, 128, 90, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 98px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(limitText, 128, 134);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------- Pure WebGL Sprite Label (zero DOM overlay bleed) ---------- */

function SceneLabel({
  text,
  position,
  bg = '#0f1f38',
  fg = '#ffffff',
  scale = 3.1,
}: {
  text: string;
  position: [number, number, number];
  bg?: string;
  fg?: string;
  scale?: number;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 68;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.font = '600 25px sans-serif';
      const w = Math.min(504, Math.max(130, Math.ceil(ctx.measureText(text).width) + 44));
      const x0 = (512 - w) / 2;
      ctx.fillStyle = bg;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.roundRect(x0, 9, w, 50, 12);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 256, 35);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [text, bg, fg]);

  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <sprite position={position} scale={[scale, scale * 0.133, 1]}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  );
}

/* ---------- Smooth Damped Camera Controller ---------- */

function CameraController({
  preset,
  resetSignal,
}: {
  preset: CameraPresetKey;
  resetSignal: number;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const animGoal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  useEffect(() => {
    const p = CAMERA_PRESETS[preset] ?? CAMERA_PRESETS.hero;
    animGoal.current = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
    };
  }, [preset, resetSignal]);

  useFrame((_state, delta) => {
    if (!animGoal.current || !controlsRef.current) return;
    const t = Math.min(1, delta * 4.5);
    camera.position.lerp(animGoal.current.pos, t);
    controlsRef.current.target.lerp(animGoal.current.target, t);
    controlsRef.current.update();
    if (
      camera.position.distanceTo(animGoal.current.pos) < 0.05 &&
      controlsRef.current.target.distanceTo(animGoal.current.target) < 0.05
    ) {
      animGoal.current = null;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      maxPolarAngle={Math.PI / 2.04}
      minDistance={3.2}
      maxDistance={30}
      onStart={() => {
        animGoal.current = null;
      }}
    />
  );
}

/* ---------- Night Starfield ---------- */

function NightStars({ visible }: { visible: boolean }) {
  const geo = useMemo(() => {
    const positions = new Float32Array(180 * 3);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 180; i++) {
      positions[i * 3] = (rand() - 0.5) * 60;
      positions[i * 3 + 1] = 10 + rand() * 18;
      positions[i * 3 + 2] = -14 - rand() * 20;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, []);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <points geometry={geo} visible={visible}>
      <pointsMaterial color="#e2e8f0" size={0.14} transparent opacity={0.85} />
    </points>
  );
}

/* ---------- Stylized Low-Poly Rural Trees ---------- */

function RuralTree({
  position,
  scale = 1,
  nightMode,
}: {
  position: [number, number, number];
  scale?: number;
  nightMode: boolean;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.9, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.22, 1.8, 8]} />
        <meshStandardMaterial color={nightMode ? '#2c221b' : '#5c4033'} roughness={0.95} />
      </mesh>
      <mesh position={[0, 2.35, 0]} castShadow>
        <icosahedronGeometry args={[1.05, 1]} />
        <meshStandardMaterial color={nightMode ? '#14332a' : '#2f6f44'} roughness={0.9} />
      </mesh>
      <mesh position={[0.45, 2.85, 0.2]} castShadow>
        <icosahedronGeometry args={[0.65, 1]} />
        <meshStandardMaterial color={nightMode ? '#193d32' : '#3d8b52'} roughness={0.88} />
      </mesh>
    </group>
  );
}

/* ---------- Articulated Rural Pedestrian ---------- */

function PedestrianFigure({ position, reducedMotion }: { position: [number, number, number]; reducedMotion: boolean }) {
  const grpRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!grpRef.current || reducedMotion) return;
    grpRef.current.position.y = Math.sin(state.clock.elapsedTime * 2.2) * 0.02;
  });

  return (
    <group ref={grpRef} position={position}>
      {/* Legs */}
      <mesh position={[-0.09, 0.36, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.055, 0.72, 10]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>
      <mesh position={[0.09, 0.36, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.055, 0.72, 10]} />
        <meshStandardMaterial color="#1e293b" roughness={0.8} />
      </mesh>
      {/* Torso with hi-vis safety jacket */}
      <mesh position={[0, 0.96, 0]} castShadow>
        <capsuleGeometry args={[0.17, 0.34, 8, 14]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.6} />
      </mesh>
      {/* Reflective vest stripes */}
      <mesh position={[0, 0.95, 0]}>
        <cylinderGeometry args={[0.178, 0.178, 0.07, 14]} />
        <meshStandardMaterial color="#e2e8f0" emissive="#f8fafc" emissiveIntensity={0.25} />
      </mesh>
      {/* Head */}
      <mesh position={[0, 1.44, 0]} castShadow>
        <sphereGeometry args={[0.15, 16, 16]} />
        <meshStandardMaterial color="#d6a57a" roughness={0.65} />
      </mesh>
      {/* Hair/cap */}
      <mesh position={[0, 1.5, -0.02]}>
        <sphereGeometry args={[0.155, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
        <meshStandardMaterial color="#0f172a" roughness={0.85} />
      </mesh>
    </group>
  );
}

/* ---------- Articulated SUV / Rural Utility Vehicle ---------- */

function DemoVehicle({
  trigger,
  reducedMotion,
  nightMode,
  driverResponse,
  vehicleXRef,
}: {
  trigger: number;
  reducedMotion: boolean;
  nightMode: boolean;
  driverResponse: 'slows' | 'ignores';
  vehicleXRef: MutableRefObject<number>;
}) {
  const ref = useRef<THREE.Group>(null);
  const wheelRefs = useRef<Array<THREE.Group | null>>([]);
  const brakeMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const progressRef = useRef(0);
  const runningRef = useRef(false);

  useEffect(() => {
    if (trigger > 0) {
      progressRef.current = 0;
      runningRef.current = true;
    }
  }, [trigger]);

  useFrame((_state, delta) => {
    if (!ref.current) return;
    if (!runningRef.current) {
      const restX = -7.6;
      ref.current.position.x = restX;
      vehicleXRef.current = restX;
      if (brakeMatRef.current) brakeMatRef.current.emissiveIntensity = 0.25;
      return;
    }
    const baseSpeed = reducedMotion ? 2.4 : 0.34;
    const isBraking = driverResponse === 'slows' && progressRef.current > 0.36 && progressRef.current < 0.85;
    const curSpeed = isBraking ? baseSpeed * 0.52 : baseSpeed;
    const prevX = ref.current.position.x;
    progressRef.current = Math.min(1, progressRef.current + delta * curSpeed);
    const x = -8.4 + progressRef.current * 18.6;
    const dx = x - prevX;
    ref.current.position.x = x;
    vehicleXRef.current = x;

    // Physically roll each wheel around its horizontal Z axle (zero slip, radius = 0.29)
    const rollAngle = -dx / 0.29;
    wheelRefs.current.forEach((w) => {
      if (w) w.rotation.z += rollAngle;
    });

    if (brakeMatRef.current) {
      brakeMatRef.current.emissiveIntensity = isBraking ? 3.2 : 0.35;
    }

    if (progressRef.current >= 1) {
      runningRef.current = false;
    }
  });

  return (
    <group ref={ref} position={[-8.6, 0.38, 1.4]}>
      {/* Lower body shell */}
      <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.75, 0.54, 1.24]} />
        <meshStandardMaterial color="#0369a1" metalness={0.55} roughness={0.28} />
      </mesh>
      {/* Front bumper & grille */}
      <mesh position={[1.4, -0.02, 0]} castShadow>
        <boxGeometry args={[0.14, 0.24, 1.18]} />
        <meshStandardMaterial color="#0f172a" roughness={0.65} />
      </mesh>
      {/* Rear bumper */}
      <mesh position={[-1.4, -0.02, 0]} castShadow>
        <boxGeometry args={[0.12, 0.24, 1.18]} />
        <meshStandardMaterial color="#0f172a" roughness={0.65} />
      </mesh>
      {/* Hood bevel */}
      <mesh position={[0.92, 0.41, 0]} rotation={[0, 0, -0.14]} castShadow>
        <boxGeometry args={[0.9, 0.14, 1.16]} />
        <meshStandardMaterial color="#0284c7" metalness={0.55} roughness={0.26} />
      </mesh>
      {/* Cabin greenhouse */}
      <mesh position={[-0.22, 0.65, 0]} castShadow>
        <boxGeometry args={[1.55, 0.52, 1.08]} />
        <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.18} />
      </mesh>
      {/* Roof cap */}
      <mesh position={[-0.26, 0.92, 0]} castShadow>
        <boxGeometry args={[1.45, 0.08, 1.04]} />
        <meshStandardMaterial color="#0369a1" metalness={0.5} roughness={0.3} />
      </mesh>
      {/* Roof rails */}
      <mesh position={[-0.26, 0.99, 0.42]}>
        <boxGeometry args={[1.22, 0.05, 0.05]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[-0.26, 0.99, -0.42]}>
        <boxGeometry args={[1.22, 0.05, 0.05]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Headlights */}
      {[0.4, -0.4].map((z) => (
        <group key={`hl-${z}`}>
          <mesh position={[1.4, 0.22, z]}>
            <boxGeometry args={[0.06, 0.12, 0.24]} />
            <meshStandardMaterial color="#fefce8" emissive="#fef08a" emissiveIntensity={nightMode ? 3.5 : 1.4} />
          </mesh>
          <mesh position={[3.35, -0.02, z]} rotation={[0, 0, Math.PI / 2]} visible={nightMode}>
            <coneGeometry args={[0.72, 3.8, 18, 1, true]} />
            <meshBasicMaterial color="#fef9c3" transparent opacity={0.13} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        </group>
      ))}

      {/* Tail / Brake lights */}
      {[0.42, -0.42].map((z, idx) => (
        <mesh key={`tl-${z}`} position={[-1.4, 0.22, z]}>
          <boxGeometry args={[0.06, 0.13, 0.22]} />
          <meshStandardMaterial
            ref={idx === 0 ? brakeMatRef : undefined}
            color="#dc2626"
            emissive="#ef4444"
            emissiveIntensity={0.35}
          />
        </mesh>
      ))}

      {/* Wheels with proper Z-axle rolling group + metallic alloy spokes */}
      {[
        [-0.86, -0.14, 0.64],
        [0.86, -0.14, 0.64],
        [-0.86, -0.14, -0.64],
        [0.86, -0.14, -0.64],
      ].map((pos, i) => (
        <group
          key={i}
          position={pos as [number, number, number]}
          ref={(el) => {
            wheelRefs.current[i] = el;
          }}
        >
          {/* Rubber tire oriented along Z axle */}
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.29, 0.29, 0.18, 24]} />
            <meshStandardMaterial color="#111827" roughness={0.85} />
          </mesh>
          {/* Rim hub */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.175, 0.175, 0.19, 16]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.25} />
          </mesh>
          {/* Crossed alloy spokes so true rolling motion reads clearly */}
          <mesh position={[0, 0, 0]}>
            <boxGeometry args={[0.31, 0.045, 0.205]} />
            <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.3} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <boxGeometry args={[0.31, 0.045, 0.205]} />
            <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.3} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ---------- Optical Break-Beam Gate with Live Trip Flash ---------- */

function OpticalGate({
  xPos,
  gateLabel,
  vehicleXRef,
  showBeams,
  showLabels,
  highlightColor,
  onClick,
}: {
  xPos: number;
  gateLabel: string;
  vehicleXRef: MutableRefObject<number>;
  showBeams: boolean;
  showLabels: boolean;
  highlightColor?: string;
  onClick: () => void;
}) {
  const beamMatRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(() => {
    if (!beamMatRef.current) return;
    const tripped = Math.abs(vehicleXRef.current - xPos) < 1.35;
    beamMatRef.current.color.set(tripped ? '#fb923c' : '#38bdf8');
    beamMatRef.current.opacity = tripped ? 0.98 : 0.65;
  });

  return (
    <group position={[xPos, 0, -1.22]} onClick={onClick}>
      {/* Near transmitter bollard */}
      <mesh position={[0, 0.05, 0]} castShadow>
        <boxGeometry args={[0.38, 0.1, 0.38]} />
        <meshStandardMaterial color="#475569" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow>
        <boxGeometry args={[0.2, 1.08, 0.2]} />
        <meshStandardMaterial color={highlightColor ?? '#1d4ed8'} metalness={0.45} roughness={0.35} />
      </mesh>
      {/* Safety stripe */}
      <mesh position={[0, 0.98, 0]}>
        <boxGeometry args={[0.21, 0.12, 0.21]} />
        <meshStandardMaterial color="#facc15" roughness={0.4} />
      </mesh>
      {/* Emitter lens hood */}
      <mesh position={[0, 0.72, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.06, 0.075, 0.12, 14]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>

      {/* Far receiver bollard */}
      <mesh position={[0, 0.05, 5.25]} castShadow>
        <boxGeometry args={[0.38, 0.1, 0.38]} />
        <meshStandardMaterial color="#475569" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.62, 5.25]} castShadow>
        <boxGeometry args={[0.2, 1.08, 0.2]} />
        <meshStandardMaterial color={highlightColor ?? '#1e40af'} metalness={0.45} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.98, 5.25]}>
        <boxGeometry args={[0.21, 0.12, 0.21]} />
        <meshStandardMaterial color="#facc15" roughness={0.4} />
      </mesh>

      {/* Optical IR Beam */}
      {showBeams && (
        <mesh position={[0, 0.72, 2.62]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.028, 0.028, 5.2, 10]} />
          <meshBasicMaterial ref={beamMatRef} color="#38bdf8" transparent opacity={0.65} />
        </mesh>
      )}
      {showLabels && (
        <SceneLabel text={gateLabel} position={[0, 1.56, 0]} bg="#1d4ed8" scale={2.55} />
      )}
    </group>
  );
}

/* ---------- Strobe Beacon with Rotating Reflector & Buzzer Sound Rings ---------- */

function StrobeAndBuzzer({
  strobeActive,
  buzzerActive,
  nightMode,
  reducedMotion,
  position,
  onClick,
}: {
  strobeActive: boolean;
  buzzerActive: boolean;
  nightMode: boolean;
  reducedMotion: boolean;
  position: [number, number, number];
  onClick: () => void;
}) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const reflectorRef = useRef<THREE.Group>(null);
  const wave1Ref = useRef<THREE.Mesh>(null);
  const wave2Ref = useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    if (matRef.current) {
      if (!strobeActive) {
        matRef.current.emissiveIntensity = nightMode ? 0.18 : 0.05;
      } else {
        matRef.current.emissiveIntensity = reducedMotion ? 2.4 : 1.15 + Math.sin(t * 10) * 1.55;
      }
    }
    if (reflectorRef.current && strobeActive && !reducedMotion) {
      reflectorRef.current.rotation.y += delta * 12;
    }
    [wave1Ref.current, wave2Ref.current].forEach((mesh, idx) => {
      if (!mesh) return;
      mesh.visible = buzzerActive && !reducedMotion;
      if (!mesh.visible) return;
      const phase = ((t * 1.4 + idx * 0.5) % 1);
      const s = 0.6 + phase * 1.8;
      mesh.scale.set(s, s, 1);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - phase) * 0.7;
    });
  });

  return (
    <group position={position} onClick={onClick}>
      {/* Mounting bar */}
      <mesh position={[0.2, 0.04, 0]} castShadow>
        <boxGeometry args={[0.85, 0.08, 0.28]} />
        <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.35} />
      </mesh>
      {/* Beacon collar */}
      <mesh position={[0, 0.14, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.23, 0.14, 24]} />
        <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.35} />
      </mesh>
      {/* Rotating reflector core */}
      <group ref={reflectorRef} position={[0, 0.34, 0]}>
        <mesh position={[0.04, 0, 0]}>
          <boxGeometry args={[0.08, 0.22, 0.12]} />
          <meshStandardMaterial color="#fef08a" emissive="#fb923c" emissiveIntensity={strobeActive ? 3 : 0.1} />
        </mesh>
      </group>
      {/* Polycarbonate amber dome */}
      <mesh position={[0, 0.36, 0]} castShadow>
        <capsuleGeometry args={[0.16, 0.16, 8, 20]} />
        <meshStandardMaterial
          ref={matRef}
          color={strobeActive ? '#fb923c' : '#fdba74'}
          emissive="#f97316"
          emissiveIntensity={strobeActive ? 2.2 : 0.1}
          transparent
          opacity={0.78}
          roughness={0.18}
        />
      </mesh>
      <pointLight
        position={[0, 0.45, 0.2]}
        color="#f97316"
        intensity={strobeActive ? (nightMode ? 3.5 : 1.5) : 0}
        distance={9}
      />

      {/* Slatted piezo horn buzzer */}
      <group position={[0.48, 0.22, 0]}>
        <mesh rotation={[0, 0, -Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.15, 0.11, 0.18, 20]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.45} />
        </mesh>
        <mesh position={[0.095, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <ringGeometry args={[0.05, 0.12, 16]} />
          <meshStandardMaterial color="#0f172a" side={THREE.DoubleSide} />
        </mesh>
        {/* Expanding sound-wave rings */}
        <mesh ref={wave1Ref} position={[0.18, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <ringGeometry args={[0.14, 0.175, 24]} />
          <meshBasicMaterial color="#fb923c" transparent opacity={0.6} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={wave2Ref} position={[0.26, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <ringGeometry args={[0.14, 0.175, 24]} />
          <meshBasicMaterial color="#fdba74" transparent opacity={0.5} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}

/* ---------- LED Board Canvas Redraw Helper ---------- */

function drawLedBoardCanvas(
  canvas: HTMLCanvasElement,
  message: string,
  alertLevel: number,
  sensorFault: boolean,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#070b12';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = 14; x < canvas.width; x += 16) {
    for (let y = 14; y < canvas.height; y += 16) {
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const fg = sensorFault
    ? '#fbbf24'
    : alertLevel >= 2
      ? '#ff7a28'
      : alertLevel === 1
        ? '#facc15'
        : '#34d399';

  ctx.fillStyle = sensorFault
    ? '#78350f'
    : alertLevel >= 3
      ? '#7f1d1d'
      : alertLevel === 2
        ? '#7c2d12'
        : alertLevel === 1
          ? '#713f12'
          : '#064e3b';
  ctx.fillRect(16, 16, canvas.width - 32, 46);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const header = sensorFault
    ? 'FAIL-SAFE DIAGNOSTIC MODE'
    : alertLevel >= 3
      ? 'LEVEL 3 ESCALATION  |  L2 ALARM ACTIVE'
      : alertLevel === 2
        ? 'LEVEL 2 HIGH-RISK ALARM'
        : alertLevel === 1
          ? 'LEVEL 1 SPEED ADVISORY'
          : 'ROADGUARD AI — RURAL SAFETY POC';
  ctx.fillText(header, canvas.width / 2, 40);

  ctx.shadowColor = fg;
  ctx.shadowBlur = 18;
  ctx.fillStyle = fg;

  const parts = message.split('|').map((s) => s.trim());
  if (parts.length >= 2) {
    ctx.font = 'bold 74px monospace';
    ctx.fillText(parts.slice(0, 2).join('  '), canvas.width / 2, 166);
    ctx.font = 'bold 96px monospace';
    ctx.fillText(parts.slice(2).join(' ') || 'ACTIVE', canvas.width / 2, 286);
  } else {
    ctx.font = 'bold 88px monospace';
    ctx.fillText(message || 'READY', canvas.width / 2, 224);
  }
  ctx.shadowBlur = 0;

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
}

function RoadsideSceneContent(props: SceneProps) {
  const { scene, gl } = useThree();
  const exp = props.exploded ? 1 : 0;
  const vehicleXRef = useRef(-7.6);
  const hemiRef = useRef<THREE.HemisphereLight>(null);

  // Update background, fog, and hemisphere light IN PLACE — NEVER pass dynamic args=[]!
  useEffect(() => {
    const bgHex = props.nightMode ? '#061120' : '#bfd9f2';
    const fogHex = props.nightMode ? '#061120' : '#cfe2f5';
    if (!(scene.background instanceof THREE.Color)) {
      scene.background = new THREE.Color(bgHex);
    } else {
      scene.background.set(bgHex);
    }
    if (!(scene.fog instanceof THREE.Fog)) {
      scene.fog = new THREE.Fog(fogHex, 24, 52);
    } else {
      scene.fog.color.set(fogHex);
    }
    gl.setClearColor(bgHex, 1);

    if (hemiRef.current) {
      hemiRef.current.color.set(props.nightMode ? '#334e7a' : '#e0f2fe');
      hemiRef.current.groundColor.set(props.nightMode ? '#142138' : '#6b7280');
      hemiRef.current.intensity = props.nightMode ? 0.85 : 1.15;
    }
  }, [props.nightMode, scene, gl]);

  const asphaltTex = useMemo(() => createAsphaltTexture(), []);
  const solarTex = useMemo(() => createSolarTexture(), []);
  const espTex = useMemo(() => createEspPcbTexture(), []);
  const battTex = useMemo(() => createBatteryLabelTexture(), []);
  const speedSignTex = useMemo(() => createSpeedSignTexture('40'), []);

  // Single persistent CanvasTexture redrawn in place — ZERO GPU alloc/dispose churn!
  const { ledCanvas, ledTex } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 384;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { ledCanvas: canvas, ledTex: tex };
  }, []);

  useEffect(() => {
    drawLedBoardCanvas(ledCanvas, props.boardMessage, props.alertLevel, props.sensorFault);
    ledTex.needsUpdate = true;
  }, [ledCanvas, ledTex, props.boardMessage, props.alertLevel, props.sensorFault]);

  useEffect(() => {
    return () => {
      asphaltTex.dispose();
      solarTex.dispose();
      espTex.dispose();
      battTex.dispose();
      speedSignTex.dispose();
      ledTex.dispose();
    };
  }, [asphaltTex, solarTex, espTex, battTex, speedSignTex, ledTex]);

  const highlight = (part: HardwarePartKey) =>
    props.selectedPart === part ? '#38bdf8' : undefined;

  return (
    <>
      <NightStars visible={props.nightMode} />

      {/* Permanent zero-recreation 4-light studio rig (works reliably on every GPU/browser) */}
      <hemisphereLight ref={hemiRef} />
      <ambientLight intensity={props.nightMode ? 0.35 : 0.4} />
      <directionalLight
        position={[10, 14, 9]}
        intensity={props.nightMode ? 0.72 : 1.85}
        color={props.nightMode ? '#93c5fd' : '#fffbeb'}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
      />
      {/* Cool rim light for metallic edge definition */}
      <directionalLight position={[-9, 6, -8]} intensity={props.nightMode ? 0.38 : 0.65} color="#7dd3fc" />
      {/* Subtle front fill so enclosure & solar panel stay crisp without Environment PMREM */}
      <directionalLight position={[0, 4, 12]} intensity={props.nightMode ? 0.2 : 0.55} color="#f8fafc" />

      {/* Emissive bounce light cast by the LED board onto the crossing road */}
      <pointLight
        position={[0.35, 3.0, -0.3]}
        color={
          props.sensorFault
            ? '#fbbf24'
            : props.alertLevel >= 2
              ? '#fb923c'
              : props.alertLevel === 1
                ? '#facc15'
                : '#34d399'
        }
        intensity={props.nightMode ? 2.4 : 0.5}
        distance={8.5}
      />

      <CameraController preset={props.cameraPreset} resetSignal={props.resetCameraSignal} />

      {/* Outer Rural Grass Terrain */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} receiveShadow>
        <planeGeometry args={[76, 62]} />
        <meshStandardMaterial color={props.nightMode ? '#14261f' : '#6c8d5e'} roughness={0.98} />
      </mesh>
      {/* Compacted Gravel Shoulder Strip */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 1.35]} receiveShadow>
        <planeGeometry args={[34, 8.2]} />
        <meshStandardMaterial color={props.nightMode ? '#27303c' : '#b7ad9a'} roughness={0.96} />
      </mesh>

      {/* Main Asphalt Road with Procedural Aggregate Texture */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1.4]} receiveShadow>
        <planeGeometry args={[34, 5.4]} />
        <meshStandardMaterial
          map={asphaltTex}
          color={props.nightMode ? '#8a94a6' : '#ffffff'}
          roughness={0.86}
        />
      </mesh>

      {/* Dashed Center Lane Markings + Edge Lines */}
      {[-13, -10, -7, -4, -1, 2, 5, 8, 11, 14].map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.012, 1.4]}>
          <planeGeometry args={[1.35, 0.13]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.6} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, -1.06]}>
        <planeGeometry args={[34, 0.11]} />
        <meshStandardMaterial color="#eab308" roughness={0.55} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 3.86]}>
        <planeGeometry args={[34, 0.11]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.55} />
      </mesh>

      {/* Retro-Reflective Cat's-Eye Road Studs (glow beautifully at night) */}
      {[-10, -6.5, -3, 0.5, 4, 7.5, 11].map((x) => (
        <mesh key={`stud-${x}`} position={[x, 0.025, -1.06]}>
          <boxGeometry args={[0.16, 0.03, 0.12]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#facc15"
            emissiveIntensity={props.nightMode ? 2.4 : 0.3}
          />
        </mesh>
      ))}

      {/* Rumble strip bars ahead of village crossing */}
      {[1.55, 1.9, 2.25].map((x) => (
        <mesh key={`rs-${x}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.018, 1.4]}>
          <planeGeometry args={[0.16, 4.9]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.7} />
        </mesh>
      ))}

      {/* Roadside Rural Trees & Background Depth */}
      <RuralTree position={[-8.8, -0.05, -5.6]} scale={1.15} nightMode={props.nightMode} />
      <RuralTree position={[-3.2, -0.05, -6.8]} scale={1.4} nightMode={props.nightMode} />
      <RuralTree position={[5.6, -0.05, -6.1]} scale={1.25} nightMode={props.nightMode} />
      <RuralTree position={[10.8, -0.05, -5.2]} scale={0.95} nightMode={props.nightMode} />
      <RuralTree position={[-11.8, -0.05, 6.2]} scale={1.1} nightMode={props.nightMode} />

      {/* Traditional Speed Limit Sign Post near Gate B */}
      <group position={[-1.95, 0, -2.0]}>
        <mesh position={[0, 1.05, 0]} castShadow>
          <cylinderGeometry args={[0.045, 0.05, 2.1, 10]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[0, 2.0, 0.04]} castShadow>
          <circleGeometry args={[0.42, 32]} />
          <meshStandardMaterial map={speedSignTex} transparent roughness={0.35} />
        </mesh>
      </group>

      {/* Pedestrian / Conflict Crossing Zone */}
      <group position={[3.9, 0.014, 1.4]} onClick={() => props.onSelectPart('crossing')}>
        {[-1.7, -0.85, 0, 0.85, 1.7].map((z) => (
          <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, z]}>
            <planeGeometry args={[1.65, 0.44]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.65} />
          </mesh>
        ))}
        <PedestrianFigure position={[0.15, 0, -2.6]} reducedMotion={props.reducedMotion} />
        {props.showLabels && (
          <SceneLabel text="Conflict / Crossing Zone" position={[0.15, 2.05, -2.6]} scale={3.1} />
        )}
      </group>

      {/* Mounting Pole, Reinforced Baseplate & Anchor Bolts */}
      <group position={[0, 0, -1.95]} onClick={() => props.onSelectPart('pole')}>
        {/* Concrete plinth */}
        <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.1, 0.44, 1.1]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.88} />
        </mesh>
        {/* Steel flange plate */}
        <mesh position={[0, 0.46, 0]} castShadow>
          <boxGeometry args={[0.58, 0.06, 0.58]} />
          <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.32} />
        </mesh>
        {/* 4 Anchor bolts */}
        {[
          [-0.2, 0.5, -0.2],
          [0.2, 0.5, -0.2],
          [-0.2, 0.5, 0.2],
          [0.2, 0.5, 0.2],
        ].map((bp, i) => (
          <mesh key={i} position={bp as [number, number, number]}>
            <cylinderGeometry args={[0.035, 0.035, 0.07, 6]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.25} />
          </mesh>
        ))}
        {/* Main galvanized steel mast */}
        <mesh position={[0, 2.46, 0]} castShadow>
          <cylinderGeometry args={[0.115, 0.14, 4.05, 28]} />
          <meshStandardMaterial
            color={highlight('pole') ?? '#7d8ca3'}
            metalness={0.78}
            roughness={0.28}
          />
        </mesh>
        {/* Side cable conduit */}
        <mesh position={[-0.145, 2.8, 0.02]}>
          <cylinderGeometry args={[0.022, 0.022, 3.1, 10]} />
          <meshStandardMaterial color="#1e293b" roughness={0.5} />
        </mesh>
        {props.showLabels && (
          <SceneLabel text="Mounting Pole & Base" position={[-1.35, 0.65, 0.25]} scale={2.65} />
        )}
      </group>

      {/* Tilted Solar Panel Array + Aluminum Frame & Strut */}
      <group
        position={[0, 4.72 + exp * 1.15, -1.95]}
        rotation={[0.36, 0, 0]}
        onClick={() => props.onSelectPart('solar')}
      >
        {/* Mounting pivot bracket */}
        <mesh position={[0, -0.18, 0]} castShadow>
          <boxGeometry args={[0.42, 0.28, 0.36]} />
          <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.35} />
        </mesh>
        {/* Anodized aluminum outer frame */}
        <mesh castShadow>
          <boxGeometry args={[2.55, 0.085, 1.52]} />
          <meshStandardMaterial
            color={highlight('solar') ?? '#cbd5e1'}
            metalness={0.8}
            roughness={0.25}
          />
        </mesh>
        {/* Photovoltaic glass face */}
        <mesh position={[0, 0.048, 0]}>
          <boxGeometry args={[2.42, 0.014, 1.39]} />
          <meshStandardMaterial map={solarTex} metalness={0.55} roughness={0.14} />
        </mesh>
        {props.showLabels && (
          <SceneLabel text="Solar Panel & Bracket" position={[0, 0.72, 0]} scale={2.95} />
        )}
      </group>

      {/* Weatherproof IP66 Enclosure with Detailed ESP32 & LiFePO4 Interior */}
      <group
        position={[-0.25 - exp * 0.95, 2.02, -1.56 + exp * 0.55]}
        onClick={() => props.onSelectPart('enclosure')}
      >
        {/* Cabinet body */}
        <mesh castShadow>
          <boxGeometry args={[0.88, 1.02, 0.46]} />
          <meshStandardMaterial color={highlight('enclosure') ?? '#cbd5e1'} metalness={0.28} roughness={0.42} />
        </mesh>
        {/* Gasket lip */}
        <mesh position={[0, 0, 0.232]}>
          <boxGeometry args={[0.82, 0.96, 0.02]} />
          <meshStandardMaterial color="#1e293b" roughness={0.8} />
        </mesh>
        {/* Cable glands underneath */}
        {[-0.22, 0, 0.22].map((gx) => (
          <mesh key={gx} position={[gx, -0.55, 0]}>
            <cylinderGeometry args={[0.035, 0.04, 0.1, 10]} />
            <meshStandardMaterial color="#334155" />
          </mesh>
        ))}

        {/* Interior: ESP32 PCB + LiFePO4 Battery (visible in Exploded view!) */}
        <mesh position={[0, 0.17, 0.245]}>
          <planeGeometry args={[0.56, 0.4]} />
          <meshStandardMaterial map={espTex} roughness={0.35} />
        </mesh>
        <mesh position={[0, -0.25, 0.245]}>
          <planeGeometry args={[0.6, 0.28]} />
          <meshStandardMaterial map={battTex} roughness={0.45} />
        </mesh>

        {/* Front door slides outward when exploded so interior is showcased */}
        <group position={[0, 0, 0.26 + exp * 0.9]}>
          <mesh castShadow>
            <boxGeometry args={[0.86, 1.0, 0.04]} />
            <meshStandardMaterial
              color="#e2e8f0"
              metalness={0.3}
              roughness={0.35}
              transparent={props.exploded}
              opacity={props.exploded ? 0.35 : 1}
            />
          </mesh>
          {/* Lock latch */}
          <mesh position={[0.32, 0, 0.03]}>
            <boxGeometry args={[0.08, 0.18, 0.04]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
          </mesh>
        </group>

        {props.showLabels && (
          <SceneLabel text="IP66 Enclosure / ESP32" position={[-1.65, 0.48, 0.35]} scale={2.95} />
        )}
      </group>

      {/* P10 LED Matrix Warning Board with Anti-Glare Sun Hood */}
      <group
        position={[0.32 + exp * 0.3, 3.24 + exp * 0.35, -1.42 + exp * 0.95]}
        onClick={() => props.onSelectPart('led_board')}
      >
        {/* Cabinet housing */}
        <mesh castShadow>
          <boxGeometry args={[2.75, 1.06, 0.24]} />
          <meshStandardMaterial
            color={highlight('led_board') ?? '#1e293b'}
            metalness={0.62}
            roughness={0.38}
          />
        </mesh>
        {/* Sun-glare visor hood over the top */}
        <mesh position={[0, 0.54, 0.2]} rotation={[0.12, 0, 0]} castShadow>
          <boxGeometry args={[2.8, 0.05, 0.28]} />
          <meshStandardMaterial color="#0f172a" metalness={0.5} roughness={0.4} />
        </mesh>
        {/* Live high-res P10 LED face */}
        <mesh position={[0, 0, 0.125]}>
          <planeGeometry args={[2.56, 0.92]} />
          <meshBasicMaterial map={ledTex} />
        </mesh>
        {props.showLabels && (
          <SceneLabel text="P10 LED Board" position={[-1.55, 0.15, 0.25]} scale={2.45} />
        )}
      </group>

      {/* Strobe Beacon & Piezo Buzzer */}
      <StrobeAndBuzzer
        strobeActive={props.strobeActive}
        buzzerActive={props.buzzerActive}
        nightMode={props.nightMode}
        reducedMotion={props.reducedMotion}
        position={[0.32, 3.8 + exp * 0.78, -1.42 + exp * 0.95]}
        onClick={() => props.onSelectPart('strobe')}
      />
      {props.showLabels && (
        <SceneLabel text="Strobe & Buzzer" position={[2.25, 4.25 + exp * 0.78, -1.42 + exp * 0.95]} scale={2.5} />
      )}

      {/* LDR Light Sensor & PIR/Thermal Pod */}
      <group
        position={[1.0 + exp * 0.9, 2.34, -1.55 + exp * 0.55]}
        onClick={() => props.onSelectPart('sensors')}
      >
        <mesh castShadow>
          <boxGeometry args={[0.36, 0.36, 0.28]} />
          <meshStandardMaterial color={highlight('sensors') ?? '#e2e8f0'} roughness={0.35} />
        </mesh>
        {/* PIR Fresnel dome */}
        <mesh position={[0, 0, 0.16]}>
          <sphereGeometry args={[0.115, 18, 18]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.18} />
        </mesh>
        {/* LDR amber photocell window */}
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[0.065, 0.065, 0.09, 14]} />
          <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={0.4} />
        </mesh>
        {props.showBeams && (
          <mesh position={[0.45, -0.45, 2.1]} rotation={[-Math.PI / 2.22, 0, 0]}>
            <coneGeometry args={[2.1, 3.8, 28, 1, true]} />
            <meshBasicMaterial color="#fbbf24" transparent opacity={0.07} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        )}
        {props.showLabels && (
          <SceneLabel text="LDR & PIR/Thermal" position={[1.45, 0.25, 0.25]} scale={2.55} />
        )}
      </group>

      {/* Close Speed-Measurement Optical Pair (Gate A & Gate B) */}
      <OpticalGate
        xPos={-5.4}
        gateLabel="Gate A (Pair)"
        vehicleXRef={vehicleXRef}
        showBeams={props.showBeams}
        showLabels={props.showLabels}
        highlightColor={highlight('gates')}
        onClick={() => props.onSelectPart('gates')}
      />
      <OpticalGate
        xPos={-3.2}
        gateLabel="Gate B (Pair)"
        vehicleXRef={vehicleXRef}
        showBeams={props.showBeams}
        showLabels={props.showLabels}
        highlightColor={highlight('gates')}
        onClick={() => props.onSelectPart('gates')}
      />

      {/* Road-level dimension marker ribbon between Gate A & Gate B */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-4.3, 0.015, -1.45]}>
        <planeGeometry args={[2.1, 0.08]} />
        <meshBasicMaterial color="#38bdf8" />
      </mesh>

      {/* Separate Downstream Response-Check Sensor (+100–150 m compressed conceptual scale) */}
      <group position={[7.4, 0, -1.22]} onClick={() => props.onSelectPart('response_check')}>
        <mesh position={[0, 0.05, 0]} castShadow>
          <boxGeometry args={[0.44, 0.1, 0.44]} />
          <meshStandardMaterial color="#475569" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.72, 0]} castShadow>
          <boxGeometry args={[0.24, 1.32, 0.24]} />
          <meshStandardMaterial
            color={highlight('response_check') ?? '#15803d'}
            metalness={0.45}
            roughness={0.35}
          />
        </mesh>
        {/* Micro solar cap */}
        <mesh position={[0, 1.46, 0]} rotation={[0.3, 0, 0]}>
          <boxGeometry args={[0.56, 0.05, 0.42]} />
          <meshStandardMaterial map={solarTex} metalness={0.5} roughness={0.2} />
        </mesh>
        {props.showBeams && (
          <mesh position={[0, 0.72, 2.62]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.032, 0.032, 5.2, 10]} />
            <meshBasicMaterial color="#34d399" transparent opacity={0.75} />
          </mesh>
        )}
        {props.showLabels && (
          <SceneLabel text="Check (+100-150 m*)" position={[-0.35, 1.98, 0]} bg="#15803d" scale={3.1} />
        )}
      </group>

      {/* Animated SUV / Rural Utility Vehicle */}
      <DemoVehicle
        trigger={props.vehicleTrigger}
        reducedMotion={props.reducedMotion}
        nightMode={props.nightMode}
        driverResponse={props.driverResponse ?? 'ignores'}
        vehicleXRef={vehicleXRef}
      />
    </>
  );
}

export const RoadsideUnitScene = memo(function RoadsideUnitScene(props: SceneProps) {
  const [ctxVersion, setCtxVersion] = useState(0);

  return (
    <Canvas
      key={ctxVersion}
      shadows
      dpr={[1, 1.5]}
      camera={{ position: CAMERA_PRESETS.hero.pos, fov: 40 }}
      gl={{
        antialias: true,
        powerPreference: 'default',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.08,
      }}
      onCreated={({ gl }) => {
        const handleLost = (e: Event) => {
          e.preventDefault();
          // Self-heal automatically if OS/GPU ever reclaims WebGL context
          window.setTimeout(() => setCtxVersion((v) => v + 1), 150);
        };
        gl.domElement.addEventListener('webglcontextlost', handleLost, { once: true });
      }}
      className="h-full w-full"
    >
      <RoadsideSceneContent {...props} />
    </Canvas>
  );
});
