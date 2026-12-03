'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  eyePosition,
  forwardOf,
  fovForAspect,
  hallDepth,
  hallExtents,
  hallHalfWidth,
  povLook,
  rowsOf,
  screenCenter,
  stepSpans,
} from '@/lib/seat-view/camera-math';
import { HallRoom, type RoomControl } from '@/lib/seat-view/HallRoom';
import { palette } from '@/lib/seat-view/palette';
import { floorAt, type KitName, type RoomInput, washLights } from '@/lib/seat-view/room-kit-layout';
import { aisleCentres } from '@/lib/seat-view/room-layout';
import { armsOf } from '@/lib/seat-view/seat-arms';
import { seatYaws } from '@/lib/seat-view/seat-facing';
import { createSeatParts, MODEL_PITCH } from '@/lib/seat-view/seat-geometry';
import { avoidOrange, SCREEN_BOTTOM_M, type SeatKind } from '@/lib/shared';

export type PreviewSeat = {
  key: string;
  rowLabel: string;
  x_m: number;
  y_m: number;
  z_m: number;
  kind: SeatKind;
};

export type PreviewMode = 'overview' | 'seat';

type Props = {
  seats: PreviewSeat[];
  screenW: number;
  screenH: number;
  screenX: number;
  hallName: string;
  /** Painted in the app's selection blue (overview only). */
  selectedKey: string | null;
  /** Whose eyes the seat mode looks through. */
  eyeSeat: PreviewSeat | null;
  mode: PreviewMode;
  /** Plain scroll zooms (the view fills the window); inline it needs Ctrl/⌘ or a pinch. */
  freeWheel: boolean;
  ariaLabel: string;
};

// The app's seat-view lighting at the seat (dive = 1), see mobile Hall3D.
const AMBIENT = 1.5;
const SPILL = 150;
const SPILL_CONE = Math.PI * 0.45;
const FLOOR_SPILL = 40;
const TOP_LIGHT = 18;
const FILL = 1.1;
const SEAT_LIFT = 3.4;
const SELECTED_SCALE = 1.06;
/** Flat screen colour: a soft cool white. */
const SCREEN_TONE = '#C8D2F0';
/** Wheelchair seats: a teal-blue upholstery, distinct from red and indigo. */
const WHEELCHAIR_FABRIC = '#14646E';

const FABRIC: Record<SeatKind, string> = {
  standard: palette.seatFabric,
  premium: palette.seatFabricPremium,
  wheelchair: WHEELCHAIR_FABRIC,
  blocked: palette.seatFabric,
};

const OVERVIEW_FOV = 35;
/** How far inside a wall the cut runs: past its fixtures, short of the seats (1 m+ in). */
const CUT_M = 0.5;
/** Just outside the room's planes: the walls' own thickness. */
const EDGE_M = 0.05;
/** Orbit tilt: from nearly level to nearly straight down. */
const PITCH_MIN = 0.08;
const PITCH_MAX = 1.52;
/** From a seat: about 80 degrees to either side, 40 up or down. */
const LOOK_YAW = 1.4;
const LOOK_PITCH = 0.7;
/** Inside the hall the orbit camera stays at least this high over the steps under it. */
const OVER_FLOOR_M = 1;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function kitOfName(name: string): KitName {
  if (/imax/i.test(name)) return 'imax';
  if (/dolby/i.test(name)) return 'dolby';
  return 'standard';
}

const dummy = new THREE.Object3D();
const tint = new THREE.Color();

function Scene({
  seats,
  screenW,
  screenH,
  screenX,
  hallName,
  selectedKey,
  eyeSeat,
  mode,
  freeWheel,
}: Omit<Props, 'ariaLabel'>) {
  const invalidate = useThree((s) => s.invalidate);
  const hall = useMemo(
    () => ({ screen_width_m: screenW, screen_height_m: screenH, screen_x_m: screenX }),
    [screenW, screenH, screenX],
  );
  const ext = useMemo(() => hallExtents(seats), [seats]);
  const half = hallHalfWidth(ext, hall);
  const depth = hallDepth(ext);
  const wallH = ext.maxZ + 6;
  const screenY = SCREEN_BOTTOM_M + screenH / 2;
  const steps = useMemo(() => stepSpans(rowsOf(seats), depth), [seats, depth]);
  const drawable = useMemo(() => seats.filter((s) => s.kind !== 'blocked'), [seats]);
  const kit = kitOfName(hallName);
  const roomRef = useRef<RoomControl | null>(null);
  const screenRef = useRef<THREE.Group>(null);

  const wash = useMemo(() => {
    const input: RoomInput = {
      half,
      depth,
      wallH,
      screen: { width: screenW, height: screenH, x: screenX, bottom: SCREEN_BOTTOM_M },
      steps,
      aisleXs: aisleCentres(drawable.map((d) => d.x_m)),
      seats: drawable,
    };
    return washLights(kit, input);
  }, [kit, half, depth, wallH, screenW, screenH, screenX, steps, drawable]);

  // Seats turn to face along their row: on a curved hall the outer ones angle in toward the screen.
  const yawByKey = useMemo(() => {
    const yaws = seatYaws(drawable);
    return new Map(drawable.map((s, i) => [s.key, yaws[i] ?? 0]));
  }, [drawable]);
  const parts = useMemo(() => createSeatParts(), []);
  const { arms, pitch } = useMemo(() => armsOf(drawable), [drawable]);
  const widthScale = Math.min(1.2, Math.max(0.75, pitch / MODEL_PITCH));
  const fabricMat = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, toneMapped: false });
    m.color.setScalar(SEAT_LIFT);
    return m;
  }, []);
  const shellMat = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ color: palette.seatShell, toneMapped: false });
    m.color.multiplyScalar(1 + (SEAT_LIFT - 1) * 0.5);
    return m;
  }, []);
  const pickMat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({
      color: palette.chosen,
      toneMapped: false,
      vertexColors: true,
    });
    m.userData.keep = true; // a seat, never cut (see the cutaway in Rig)
    return m;
  }, []);
  useEffect(
    () => () => {
      for (const g of Object.values(parts)) g.dispose();
      fabricMat.dispose();
      shellMat.dispose();
      pickMat.dispose();
    },
    [parts, fabricMat, shellMat, pickMat],
  );

  const fabricRef = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      if (!mesh) return;
      drawable.forEach((seat, i) => {
        dummy.position.set(seat.x_m, seat.z_m, seat.y_m);
        dummy.rotation.y = yawByKey.get(seat.key) ?? 0;
        dummy.scale.set(widthScale, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.setColorAt(i, tint.set(FABRIC[seat.kind]));
      });
      mesh.count = drawable.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      invalidate();
    },
    [drawable, yawByKey, widthScale, invalidate],
  );
  const shellRef = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      if (!mesh) return;
      drawable.forEach((seat, i) => {
        dummy.position.set(seat.x_m, seat.z_m, seat.y_m);
        dummy.rotation.y = yawByKey.get(seat.key) ?? 0;
        dummy.scale.set(widthScale, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.count = drawable.length;
      mesh.instanceMatrix.needsUpdate = true;
      invalidate();
    },
    [drawable, yawByKey, widthScale, invalidate],
  );
  const armsRef = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      if (!mesh) return;
      arms.forEach((arm, i) => {
        dummy.position.set(arm.x, arm.y, arm.z);
        dummy.rotation.y = arm.yaw;
        dummy.scale.set(widthScale, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.count = arms.length;
      mesh.instanceMatrix.needsUpdate = true;
      invalidate();
    },
    [arms, widthScale, invalidate],
  );
  const picked = mode === 'overview' ? drawable.find((s) => s.key === selectedKey) : undefined;
  const pickRef = useCallback(
    (mesh: THREE.InstancedMesh | null) => {
      if (!mesh) return;
      if (picked) {
        dummy.position.set(picked.x_m, picked.z_m, picked.y_m);
        dummy.rotation.y = yawByKey.get(picked.key) ?? 0;
        dummy.scale.set(SELECTED_SCALE * widthScale, SELECTED_SCALE, SELECTED_SCALE);
        dummy.updateMatrix();
        mesh.setMatrixAt(0, dummy.matrix);
      }
      mesh.count = picked ? 1 : 0;
      mesh.instanceMatrix.needsUpdate = true;
      invalidate();
    },
    [picked, yawByKey, widthScale, invalidate],
  );

  // The screen's light on the room, softened toward white so the walls stay neutral.
  const spillTone = useMemo(
    () => new THREE.Color(avoidOrange(SCREEN_TONE)).lerp(new THREE.Color('#FFFFFF'), 0.5),
    [],
  );
  const spillRef = useRef<THREE.SpotLight>(null);
  useLayoutEffect(() => {
    const t = spillRef.current?.target;
    if (!t) return;
    t.position.set(screenX, 0, depth * 0.6);
    t.updateMatrixWorld();
  }, [screenX, depth]);

  return (
    <>
      <color attach="background" args={[palette.canvas]} />
      {/* Depth haze only from inside the hall: from above it would swallow the picture. */}
      <fog
        attach="fog"
        args={[palette.canvas, mode === 'seat' ? 9 : 1e4, mode === 'seat' ? 48 : 2e4]}
      />
      <ambientLight color={0xffffff} intensity={AMBIENT} />
      <spotLight
        ref={spillRef}
        position={[screenX, screenY + 0.3, 3.5]}
        color={spillTone}
        intensity={SPILL}
        decay={1.5}
        angle={SPILL_CONE}
        penumbra={0.4}
      />
      <pointLight
        position={[screenX, 0.9, 2]}
        color={spillTone}
        intensity={FLOOR_SPILL}
        decay={1.6}
      />
      <directionalLight position={[0, 6, depth + 8]} color="#9DB0E6" intensity={FILL} />
      <pointLight
        position={[0, wallH - 1, depth / 2]}
        color="#AEB8E0"
        intensity={TOP_LIGHT}
        decay={1.5}
      />
      {wash.map((w) => (
        <pointLight
          key={`${w.x}:${w.y}:${w.z}`}
          position={[w.x, w.y, w.z]}
          color={w.color}
          intensity={w.intensity}
          decay={1.6}
        />
      ))}

      <HallRoom
        screenRef={screenRef}
        roomRef={roomRef}
        kit={kit}
        hall={hall}
        drawable={drawable}
        tone={SCREEN_TONE}
        screen={{ kind: 'flat', color: SCREEN_TONE }}
        steps={steps}
        half={half}
        depth={depth}
        wallH={wallH}
      />

      <instancedMesh
        ref={fabricRef}
        args={[parts.fabric, fabricMat, Math.max(drawable.length, 1)]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={shellRef}
        args={[parts.shell, shellMat, Math.max(drawable.length, 1)]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={armsRef}
        args={[parts.arm, shellMat, Math.max(arms.length, 1)]}
        frustumCulled={false}
      />
      <instancedMesh ref={pickRef} args={[parts.whole, pickMat, 1]} frustumCulled={false} />

      <Rig
        roomRef={roomRef}
        mode={mode}
        freeWheel={freeWheel}
        eyeSeat={eyeSeat}
        hall={hall}
        half={half}
        depth={depth}
        wallH={wallH}
        steps={steps}
      />
    </>
  );
}

/** Pointer-driven camera: an orbit over the hall, or a small look-around from a seat. */
function Rig({
  roomRef,
  mode,
  freeWheel,
  eyeSeat,
  hall,
  half,
  depth,
  wallH,
  steps,
}: {
  roomRef: RefObject<RoomControl | null>;
  mode: PreviewMode;
  freeWheel: boolean;
  eyeSeat: PreviewSeat | null;
  hall: { screen_width_m: number; screen_height_m: number; screen_x_m: number };
  half: number;
  depth: number;
  wallH: number;
  steps: { from: number; to: number; height: number }[];
}) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const aspect = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const invalidate = useThree((s) => s.invalidate);

  const extent = Math.max(depth, half * 2) * 1.15;
  const homeDist = (extent * 0.95) / (2 * Math.tan((OVERVIEW_FOV * Math.PI) / 360));
  const distMin = 2.5;
  const distMax = homeDist * 2.5;
  // The orbit turns round (tx, ty, tz): the hall's middle until the admin pans it.
  const orbit = useRef({
    yaw: 0.35,
    pitch: 1.1,
    dist: homeDist,
    tx: 0,
    ty: 1,
    tz: depth * 0.5,
    touched: false,
  });
  const look = useRef({ yaw: 0, pitch: 0 });
  const live = useRef({ mode, freeWheel, distMin, distMax });
  live.current = { mode, freeWheel, distMin, distMax };

  const apply = useCallback(() => {
    if (mode === 'overview') {
      const o = orbit.current;
      o.dist = clamp(o.dist, live.current.distMin, live.current.distMax);
      // Panning stays over the hall, so the view cannot drift off into nothing.
      o.tx = clamp(o.tx, -half, half);
      o.ty = clamp(o.ty, 0, 10);
      o.tz = clamp(o.tz, -1, depth + 1);
      const cx = o.tx;
      const cy = o.ty;
      const cz = o.tz;
      const cp = Math.cos(o.pitch);
      camera.fov = OVERVIEW_FOV;
      camera.near = 0.2;
      camera.far = 600;
      const x = cx + o.dist * Math.sin(o.yaw) * cp;
      const z = cz + o.dist * Math.cos(o.yaw) * cp;
      let y = cy + o.dist * Math.sin(o.pitch);
      // Low and close, the orbit can pass over the stepped floor: never into it.
      if (Math.abs(x) < half && z > 0 && z < depth)
        y = Math.max(y, floorAt(steps, z) + OVER_FLOOR_M);
      camera.position.set(x, y, z);
      camera.lookAt(cx, cy, cz);
      // The ceiling would hide the hall from outside: always off in the overview.
      roomRef.current?.update(1, 1, 1e9);
    } else if (eyeSeat) {
      const eye = eyePosition(eyeSeat);
      const fov = fovForAspect(aspect);
      const base = povLook(eye, screenCenter(hall), fov);
      const yaw = base.yaw + look.current.yaw;
      const pitch = base.pitch + look.current.pitch;
      const f = forwardOf(yaw, pitch, [0, 0, 0]);
      camera.fov = fov;
      camera.near = 0.1;
      camera.far = 250;
      camera.position.set(eye[0], eye[1], eye[2]);
      camera.lookAt(eye[0] + f[0], eye[1] + f[1], eye[2] + f[2]);
      roomRef.current?.update(1, 1, eye[1]);
    }
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, roomRef, mode, depth, half, steps, eyeSeat, hall, aspect, invalidate]);

  // HallRoom registers its controls in its own layout effect: apply after it, and again when
  // anything the pose depends on changes. Untouched, the overview follows the hall's size.
  useLayoutEffect(() => {
    if (!orbit.current.touched) {
      orbit.current.dist = homeDist;
      orbit.current.tz = depth * 0.5;
    }
    look.current = { yaw: 0, pitch: 0 };
    apply();
  }, [apply, homeDist, depth]);

  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = 'none';
    el.style.cursor = 'grab';
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    // Shift, Ctrl or Cmd held, or the right button: the drag slides the view instead of turning it.
    const panning = (e: PointerEvent) =>
      e.shiftKey || e.ctrlKey || e.metaKey || e.button === 2 || (e.buttons & 2) !== 0;
    const right = new THREE.Vector3();
    const upward = new THREE.Vector3();
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      pinch = spread();
      el.style.cursor = live.current.mode === 'overview' && panning(e) ? 'move' : 'grabbing';
    };
    const menu = (e: MouseEvent) => e.preventDefault();
    const move = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (live.current.mode === 'overview') {
        const o = orbit.current;
        o.touched = true;
        if (pointers.size >= 2) {
          const s = spread();
          if (pinch > 0 && s > 0) o.dist *= pinch / s;
          pinch = s;
        } else if (panning(e)) {
          // Metres per pixel at the orbit's centre, along the screen's own right and up.
          const k = (2 * o.dist * Math.tan((OVERVIEW_FOV * Math.PI) / 360)) / el.clientHeight;
          camera.updateMatrixWorld();
          right.setFromMatrixColumn(camera.matrixWorld, 0);
          upward.setFromMatrixColumn(camera.matrixWorld, 1);
          o.tx += (-right.x * dx + upward.x * dy) * k;
          o.ty += (-right.y * dx + upward.y * dy) * k;
          o.tz += (-right.z * dx + upward.z * dy) * k;
        } else {
          o.yaw -= dx * 0.006;
          o.pitch = clamp(o.pitch + dy * 0.006, PITCH_MIN, PITCH_MAX);
        }
      } else {
        const l = look.current;
        l.yaw = clamp(l.yaw + dx * 0.004, -LOOK_YAW, LOOK_YAW);
        l.pitch = clamp(l.pitch + dy * 0.004, -LOOK_PITCH, LOOK_PITCH);
      }
      apply();
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      pinch = spread();
      if (pointers.size === 0) el.style.cursor = 'grab';
    };
    const wheel = (e: WheelEvent) => {
      // Inline, a plain wheel scrolls the page past the canvas instead of zooming it.
      if (live.current.mode !== 'overview') return;
      if (!live.current.freeWheel && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const o = orbit.current;
      o.touched = true;
      o.dist *= Math.exp(e.deltaY * 0.001);
      apply();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('contextmenu', menu);
    return () => {
      el.removeEventListener('contextmenu', menu);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl, apply, camera]);

  // A cutaway from outside: every wall the camera is outside of is cut away (with what hangs on
  // it), so nothing stands between the eye and the seats; the far walls stay. Nothing outside the
  // room is drawn either. The room's planes: side walls x = +-half, back wall z = depth, screen
  // wall z = 0 (room-kit-layout.ts). From a seat the room is whole, as in the app.
  // Cut: the room kit (vertex-coloured) and the screen's layers (unlit; its glow plane is wider
  // than the room). Never cut, since a cut leaves an open edge: the stepped floor (lit, plain) and
  // the seats (`keep` or lit, plain), so the floor reads solid. A ceiling plane keeps the glow
  // from showing over the walls.
  const planes = useMemo(
    () => [
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0),
      new THREE.Plane(new THREE.Vector3(1, 0, 0), 0),
      new THREE.Plane(new THREE.Vector3(0, 0, -1), 0),
      new THREE.Plane(new THREE.Vector3(0, 0, 1), 0),
      new THREE.Plane(new THREE.Vector3(0, -1, 0), 0),
    ],
    [],
  );
  useFrame(({ gl, scene, camera: cam }) => {
    const cut = mode === 'overview' ? planes : null;
    gl.localClippingEnabled = true;
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m || Array.isArray(m) || m.userData.keep) return;
      if (!m.vertexColors && m.type !== 'MeshBasicMaterial') return;
      if (m.clippingPlanes !== cut) {
        m.clippingPlanes = cut;
        m.needsUpdate = true;
      }
    });
    if (!cut) return;
    const { x, z } = cam.position;
    const [right, left, back, front, top] = planes as [
      THREE.Plane,
      THREE.Plane,
      THREE.Plane,
      THREE.Plane,
      THREE.Plane,
    ];
    // A plane keeps what is on its normal's side: n . p + constant >= 0.
    right.constant = x > half ? half - CUT_M : half + EDGE_M;
    left.constant = x < -half ? half - CUT_M : half + EDGE_M;
    back.constant = z > depth ? depth - CUT_M : depth + EDGE_M;
    front.constant = z < 0 ? -CUT_M : EDGE_M;
    top.constant = wallH + EDGE_M;
  });

  return null;
}

export default function HallPreview3D({ ariaLabel, ...scene }: Props) {
  return (
    <Canvas
      role="img"
      aria-label={ariaLabel}
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ fov: OVERVIEW_FOV, near: 0.5, far: 600, position: [0, 30, 30] }}
    >
      <Scene {...scene} />
    </Canvas>
  );
}
