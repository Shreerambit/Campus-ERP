import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei/core/RoundedBox';
import { useEffect, useMemo, useRef } from 'react';
import * as T from 'three';
import {
  CORE_UPLINK_FRAGMENT_SHADER,
  CORE_UPLINK_VERTEX_SHADER,
} from './dotMatrixShaders';
const blue = '#375aff',
  ice = '#79e8ff',
  violet = '#916dff',
  gold = '#ffb43c',
  ink = '#14257e';
type P = [number, number, number];
function Block({
  p,
  s,
  c = blue,
  r = 0,
}: {
  p: P;
  s: P;
  c?: string;
  r?: number;
}) {
  return (
    <RoundedBox
      position={p}
      args={s}
      radius={Math.min(0.065, ...s.map((n) => n * 0.42))}
      smoothness={2}
      rotation-y={r}
    >
      <meshStandardMaterial color={c} metalness={0.32} roughness={0.26} />
    </RoundedBox>
  );
}
function Band({
  radius,
  color,
  tube = 0.016,
  arc = Math.PI * 2,
}: {
  radius: number;
  color: string;
  tube?: number;
  arc?: number;
}) {
  return (
    <mesh>
      <torusGeometry args={[radius, tube, 8, 96, arc]} />
      <meshBasicMaterial color={color} />
    </mesh>
  );
}
function Ball({ p, r, c }: { p: P; r: number; c: string }) {
  return (
    <mesh position={p}>
      <sphereGeometry args={[r, 24, 16]} />
      <meshStandardMaterial
        color={c}
        roughness={0.21}
        metalness={0.32}
        emissive={c}
        emissiveIntensity={0.2}
      />
    </mesh>
  );
}
function Book({ c }: { c: string }) {
  return (
    <>
      <Block p={[0, 0, 0]} s={[2.3, 0.29, 1.5]} c="#dfebff" />
      {[-1, 1].map((n) => (
        <Block key={n} p={[0, 0.17 * n, 0]} s={[2.43, 0.078, 1.59]} c={c} />
      ))}
      <Block p={[-1.16, 0, 0]} s={[0.13, 0.39, 1.6]} c={c} />
      <Block p={[0.58, 0, 0.83]} s={[0.24, 0.05, 0.42]} c={gold} />
    </>
  );
}
function Cap() {
  return (
    <group rotation={[0.38, -0.22, -0.16]}>
      <mesh position-y={-0.24}>
        <cylinderGeometry args={[1.09, 0.97, 0.94, 64]} />
        <meshStandardMaterial color={ink} metalness={0.36} roughness={0.24} />
      </mesh>
      <group position-y={-0.67} rotation-x={Math.PI / 2}>
        <Band radius={0.981} color={blue} tube={0.037} />
      </group>
      <Block p={[0, 0.25, 0]} s={[2.84, 0.17, 2.84]} r={0.82} c={ink} />
      <Block p={[0, 0.34, 0]} s={[2.85, 0.045, 2.85]} r={0.82} c={ice} />
      <Block p={[0, 0.41, 0]} s={[2.86, 0.115, 2.86]} r={0.82} />
      <Ball p={[0, 0.48, 0]} r={0.115} c={gold} />
      <mesh>
        <tubeGeometry
          args={[
            new T.CatmullRomCurve3(
              [
                [0, 0.5, 0],
                [0.75, 0.51, 0.31],
                [1.38, 0.48, 0.7],
                [1.46, 0.25, 0.74],
                [1.46, -0.36, 0.74],
              ].map((v) => new T.Vector3(...v)),
            ),
            32,
            0.033,
            8,
            false,
          ]}
        />
        <meshStandardMaterial color={gold} />
      </mesh>
      <Ball p={[1.46, -0.36, 0.74]} r={0.1} c={gold} />
      <mesh position={[1.46, -0.71, 0.74]}>
        <cylinderGeometry args={[0.056, 0.14, 0.62, 22]} />
        <meshStandardMaterial color={gold} />
      </mesh>
      <group
        position={[-1.55, -1.11, 0.42]}
        rotation={[0.32, 0.31, -0.3]}
        scale={0.34}
      >
        <Book c={violet} />
      </group>
    </group>
  );
}
function Badge({ calendar = false }) {
  return (
    <group rotation={[0.08, -0.38, 0.09]}>
      <Block p={[0.19, 0.16, -0.24]} s={[3.2, 2, 0.12]} c={violet} />
      <Block p={[0, 0, 0]} s={[3.2, 2, 0.24]} c={blue} />
      {calendar ? (
        <>
          {[-1, 1].map((n) => (
            <Block
              key={n}
              p={[n, 0.97, 0.13]}
              s={[0.15, 0.42, 0.14]}
              c={gold}
            />
          ))}
          {Array.from({ length: 15 }, (_, i) => (
            <Block
              key={i}
              p={[((i % 5) - 2) * 0.54, 0.46 - Math.floor(i / 5) * 0.5, 0.137]}
              s={[0.39, 0.32, 0.05]}
              c={i === 8 ? gold : ice}
            />
          ))}
        </>
      ) : (
        <>
          <Ball p={[-0.85, 0.21, 0.17]} r={0.32} c={ice} />
          <Block p={[-0.85, -0.37, 0.15]} s={[0.92, 0.37, 0.14]} c={ice} />
          {[0, 1, 2].map((i) => (
            <Block
              key={i}
              p={[0.58, 0.36 - i * 0.39, 0.16]}
              s={[1.24 - i * 0.16, 0.1, 0.06]}
              c={i ? ice : gold}
            />
          ))}
        </>
      )}
    </group>
  );
}
function Models() {
  return (
    <>
      <group>
        <Cap />
      </group>
      <group>
        <Badge />
      </group>
      <group rotation={[0.1, 0.36, 0.18]}>
        <Band radius={1.27} color={ink} tube={0.18} />
        <Band radius={1.27} color={ice} tube={0.19} arc={4.97} />
        <group rotation-z={-0.78}>
          <Block p={[-0.25, -0.18, 0]} s={[0.68, 0.19, 0.16]} c={violet} />
          <Block p={[0.01, 0.3, 0]} s={[0.19, 1.1, 0.16]} c={violet} />
        </group>
      </group>
      <group rotation={[0.35, 0.25, -0.1]}>
        {[ink, violet, blue].map((c, i) => (
          <group
            key={c}
            position-y={(i - 1) * 0.46}
            rotation-y={0.32 * (i - 1)}
          >
            <Book c={c} />
          </group>
        ))}
        <group position={[0.84, 1, -0.5]} scale={0.42}>
          <Badge />
        </group>
      </group>
      <group>
        <Badge calendar />
      </group>
      <group rotation={[0.26, -0.31, 0]}>
        {[1.34, 2, 0.93].map((h, i) => (
          <Block
            key={i}
            p={[(i - 1) * 1.02, h / 2 - 1.15, 0]}
            s={[0.96, h, 1.1]}
            c={[violet, blue, ice][i]}
          />
        ))}
        <Ball p={[0, 1.38, 0]} r={0.39} c={gold} />
      </group>
      <group>
        <Ball p={[0, 0, 0]} r={1.04} c={violet} />
        <mesh>
          <icosahedronGeometry args={[1.24, 2]} />
          <meshBasicMaterial color={ice} wireframe transparent opacity={0.38} />
        </mesh>
        {Array.from({ length: 24 }, (_, i) => (
          <Ball
            key={i}
            p={[1.54 * Math.sin(i * 3), 1.42 * Math.cos(i * 3), Math.sin(i)]}
            r={0.036}
            c={ice}
          />
        ))}
      </group>
    </>
  );
}
function World({
  progress,
  story,
}: {
  progress: { current: number };
  story: boolean;
}) {
  const models = useRef<T.Group>(null),
    rings = useRef<T.Group>(null),
    light = useRef<T.PointLight>(null);
  const { gl } = useThree();
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uResolution: { value: new T.Vector2() },
      uMouse: { value: new T.Vector2() },
      uGridScale: { value: 32 },
      uMouseAmount: { value: 0.03 },
      uPulseSpeed: { value: 1 },
      uRadius: { value: 0.03 },
      uOpacity: { value: 0.33 },
    }),
    [],
  );
  useFrame(({ camera, pointer, clock }) => {
    const t = clock.elapsedTime,
      p = progress.current,
      k = story ? p : window.scrollY / Math.max(1, innerHeight);
    gl.getDrawingBufferSize(uniforms.uResolution.value);
    uniforms.uTime.value = t + k;
    uniforms.uMouse.value.lerp(pointer, 0.055);
    models.current.children.forEach((o, i) => {
      const d = i - p;
      o.visible = Math.abs(d) < 0.999;
      if (!o.visible) return;
      o.scale.setScalar(
        Math.max(0.001, Math.cos(Math.min(1, Math.abs(d)) * 1.57) ** 2),
      );
      o.rotation.y +=
        (d * 2 +
          Math.sin(t * 0.44 + k) * 0.14 +
          pointer.x * 0.34 -
          o.rotation.y) *
        0.09;
      o.position.y = 0.09 * Math.sin(t * 1.35) - d * 0.72;
    });
    rings.current.rotation.y = k * 0.34 + t * 0.09;
    camera.position.set(
      0.48 * Math.sin(k) + pointer.x * 0.25,
      0.32 * Math.cos(k) + pointer.y * 0.26,
      7.4 * Math.max(1, 1 / (camera as T.PerspectiveCamera).aspect) +
        0.48 * Math.sin(k * 2),
    );
    camera.lookAt(0, 0, 0);
    light.current.position.x = 3 * Math.cos(k + 0.3 * t);
  });
  return (
    <>
      {story && (
        <mesh renderOrder={-1} frustumCulled={false}>
          <planeGeometry args={[2, 2]} />
          <shaderMaterial
            depthWrite={false}
            depthTest={false}
            transparent
            uniforms={uniforms}
            vertexShader={CORE_UPLINK_VERTEX_SHADER}
            fragmentShader={CORE_UPLINK_FRAGMENT_SHADER}
          />
        </mesh>
      )}
      <hemisphereLight intensity={1.6} color="#dceeff" groundColor="#8183ff" />
      <directionalLight position={[-4, 6, 4]} intensity={3.1} />
      <pointLight
        ref={light}
        position={[3, 2, 3]}
        intensity={28}
        color="#a0deff"
      />
      <pointLight position={[-3, -2, 0]} intensity={19} color="#8666ff" />
      <group ref={models}>
        <Models />
      </group>
      <group rotation={[0.34, 0, 0.29]}>
        <group ref={rings}>
          {[2.3, 2.63].map((r, i) => (
            <group key={r} rotation-x={1.57 + i * 0.32}>
              <Band radius={r} tube={0.008} color={i ? violet : ice} />
              <Ball p={[r, 0, 0]} r={0.083} c={ice} />
              <Ball p={[-r, 0, 0]} r={0.12} c={violet} />
            </group>
          ))}
        </group>
      </group>
    </>
  );
}
function Lifecycle({ failed }: { failed: () => void }) {
  const el = useThree((s) => s.gl.domElement);
  useEffect(() => {
    el.addEventListener('webglcontextlost', failed);
    return () => el.removeEventListener('webglcontextlost', failed);
  }, [el, failed]);
  return null;
}
export default function Scene({
  active,
  story,
  progress,
  ready,
  failed,
}: {
  active: boolean;
  story: boolean;
  progress: { current: number };
  ready: () => void;
  failed: () => void;
}) {
  return (
    <Canvas
      frameloop={active ? 'always' : 'never'}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
      camera={{ fov: 43, position: [0, 0, 7.4] }}
      dpr={[1, innerWidth < 768 || navigator.hardwareConcurrency < 5 ? 1 : 1.5]}
      onCreated={ready}
    >
      <Lifecycle failed={failed} />
      <World story={story} progress={progress} />
    </Canvas>
  );
}
