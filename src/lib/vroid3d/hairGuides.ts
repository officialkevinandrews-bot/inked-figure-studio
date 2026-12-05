import * as THREE from "three";
import type { ModelDiagnostics } from "./modelInspector";

export type HairGroupId = "bangs" | "sides" | "back" | "ahoge";

export type SculptingCageParam = "crown" | "front" | "left" | "right" | "back" | "hem";

export interface SculptingCageConfig {
  /** Crown lift offset in normalized skull units (-0.30 .. +0.30). */
  heightOffset: number;
  /** Radial expansion away from scalp ellipsoid (0.04 .. 0.42). */
  radialOffset: number;
  /** Downward drape length multiplier below skull equator (0.4 .. 2.0). */
  length: number;
  /** Bottom hem outward flare (-0.25 .. +0.45). */
  flare: number;
  /** Inward curl near bottom hem (-0.30 .. +0.50). */
  curveInward: number;
}

export const DEFAULT_SCULPTING_CAGE: SculptingCageConfig = {
  heightOffset: 0,
  radialOffset: 0.13,
  length: 1.0,
  flare: 0.08,
  curveInward: 0.12,
};

export const HAIR_GROUP_LABELS: Record<HairGroupId, string> = {
  bangs: "Bangs",
  sides: "Sides",
  back: "Back",
  ahoge: "Ahoge / Extensions",
};

export const HAIR_GROUP_COLORS: Record<HairGroupId, string> = {
  bangs: "#22d3ee",
  sides: "#a78bfa",
  back: "#34d399",
  ahoge: "#fbbf24",
};

export interface HairGuideControlPoint {
  id: string;
  /** Position in normalized skull-local coordinates (radius ~ 1.0). */
  pos: [number, number, number];
}

export interface HairGuideConfig {
  id: string;
  name: string;
  group: HairGroupId;
  visible: boolean;
  mirrorX: boolean;
  /** Vertical root/crown lift offset (-0.35 .. +0.35). */
  height: number;
  /** Radial loft away from the scalp ellipsoid (0.01 .. 0.45). */
  radialOffset: number;
  /** How strongly mid/tip control points conform to the scalp curve (0 = straight/flared .. 1 = tight hug). */
  fitToHead: number;
  /** Overall longitudinal extension multiplier along the guide curve (0.4 .. 2.4). */
  length: number;
  /** Azimuth sweep in degrees around +Y (`0` = front +Z face, `90` = +X left ear, `180` = -Z back). */
  azimuthStartDeg: number;
  azimuthEndDeg: number;
  /** Base spine curve points before height/radial/fitToHead/length parameterization. */
  controlPoints: HairGuideControlPoint[];
}

export interface HeadScalpFrame {
  headBone: THREE.Bone | null;
  restHeadWorldPos: THREE.Vector3;
  restHeadWorldQuat: THREE.Quaternion;
  restHeadWorldQuatInv: THREE.Quaternion;
  restHeadWorldScale: THREE.Vector3;
  /** World-space vector from rest Head bone pivot to skull cranium center. */
  skullOffsetFromBoneWorld: THREE.Vector3;
  /** Average radius in metres mapping normalized skull units (r = 1) to meters. */
  unitRadius: number;
  /** Normalized semi-axes [rx, ry, rz] around 1.0 matching skull aspect ratio. */
  ellipsoid: [number, number, number];
}

const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _deltaQuat = new THREE.Quaternion();
const _relScale = new THREE.Vector3();
const _offset = new THREE.Vector3();

/**
 * Computes an anatomically fitted cranium scalp anchor frame relative to the character's Head bone
 * (handles both cm-scaled Mixamo FBX rigs and m-scaled GLB/VRM rigs consistently).
 */
export function computeHeadScalpFrame(
  diagnostics: ModelDiagnostics,
  headBone: THREE.Bone | null,
  root: THREE.Object3D,
): HeadScalpFrame {
  root.updateMatrixWorld(true);

  let [minX, minY, minZ] = diagnostics.faceUvAnalysis.headBboxMin;
  let [maxX, maxY, maxZ] = diagnostics.faceUvAnalysis.headBboxMax;

  const restHeadWorldPos = new THREE.Vector3();
  const restHeadWorldQuat = new THREE.Quaternion();
  const restHeadWorldScale = new THREE.Vector3(1, 1, 1);

  if (headBone) {
    headBone.updateWorldMatrix(true, false);
    headBone.getWorldPosition(restHeadWorldPos);
    headBone.getWorldQuaternion(restHeadWorldQuat);
    headBone.getWorldScale(restHeadWorldScale);
  } else {
    restHeadWorldPos.set((minX + maxX) * 0.5, minY, (minZ + maxZ) * 0.5);
  }

  // On multi-mesh VRMs where primaryMesh is "Body" excluding "Face", headBbox may fall below headBone!
  // Scan all child meshes for vertices at/above restHeadWorldPos.y - 0.04 to compute the true skull frame.
  if (headBone && maxY < restHeadWorldPos.y + 0.06) {
    let fMinX = Infinity;
    let fMaxX = -Infinity;
    let fMinY = Infinity;
    let fMaxY = -Infinity;
    let fMinZ = Infinity;
    let fMaxZ = -Infinity;
    let found = 0;
    const vTmp = new THREE.Vector3();
    root.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh || !m.geometry?.attributes?.position) return;
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        vTmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m.matrixWorld);
        if (
          vTmp.y >= restHeadWorldPos.y - 0.04 &&
          Math.abs(vTmp.x - restHeadWorldPos.x) < 0.16 &&
          Math.abs(vTmp.z - restHeadWorldPos.z) < 0.18
        ) {
          if (vTmp.x < fMinX) fMinX = vTmp.x;
          if (vTmp.x > fMaxX) fMaxX = vTmp.x;
          if (vTmp.y < fMinY) fMinY = vTmp.y;
          if (vTmp.y > fMaxY) fMaxY = vTmp.y;
          if (vTmp.z < fMinZ) fMinZ = vTmp.z;
          if (vTmp.z > fMaxZ) fMaxZ = vTmp.z;
          found++;
        }
      }
    });
    if (found >= 20 && fMaxX > fMinX + 0.05 && fMaxY > fMinY + 0.05) {
      minX = fMinX;
      maxX = fMaxX;
      minY = fMinY;
      maxY = fMaxY;
      minZ = fMinZ;
      maxZ = fMaxZ;
    } else {
      minX = restHeadWorldPos.x - 0.095;
      maxX = restHeadWorldPos.x + 0.095;
      minY = restHeadWorldPos.y - 0.02;
      maxY = restHeadWorldPos.y + 0.21;
      minZ = restHeadWorldPos.z - 0.1;
      maxZ = restHeadWorldPos.z + 0.1;
    }
  }

  const headW = Math.max(0.1, maxX - minX);
  const headH = Math.max(0.14, maxY - minY);
  const headD = Math.max(0.12, maxZ - minZ);

  // Cranium dome center sits slightly behind geometric head bbox center and below top crown
  const skullRx = Math.max(0.055, headW * 0.49);
  const skullRy = Math.max(0.068, headH * 0.44);
  const skullRz = Math.max(0.062, headD * 0.48);
  const unitRadius = (skullRx + skullRy + skullRz) / 3;

  const skullCenterWorld = new THREE.Vector3(
    (minX + maxX) * 0.5,
    maxY - skullRy * 0.98,
    (minZ + maxZ) * 0.5 - headD * 0.035,
  );

  // Guard tiny or zero scale components
  if (Math.abs(restHeadWorldScale.x) < 1e-5) restHeadWorldScale.x = 1;
  if (Math.abs(restHeadWorldScale.y) < 1e-5) restHeadWorldScale.y = 1;
  if (Math.abs(restHeadWorldScale.z) < 1e-5) restHeadWorldScale.z = 1;

  const restHeadWorldQuatInv = restHeadWorldQuat.clone().invert();
  const skullOffsetFromBoneWorld = skullCenterWorld.clone().sub(restHeadWorldPos);

  return {
    headBone,
    restHeadWorldPos,
    restHeadWorldQuat,
    restHeadWorldQuatInv,
    restHeadWorldScale,
    skullOffsetFromBoneWorld,
    unitRadius,
    ellipsoid: [
      Number((skullRx / unitRadius).toFixed(4)),
      Number((skullRy / unitRadius).toFixed(4)),
      Number((skullRz / unitRadius).toFixed(4)),
    ],
  };
}

/**
 * Synchronizes `hairGroup` to follow live `mixamorigHead` position, rotation, and scale
 * (Height, Head Scale, Head Width morph, and Head Motion Test) using relative bind-pose deltas.
 */
export function syncHairGroupToHead(
  hairGroup: THREE.Group,
  frame: HeadScalpFrame,
  headWidthMorph = 0,
): void {
  const widthStretch = 1 + Math.max(-1, Math.min(1, headWidthMorph)) * 0.085;

  if (frame.headBone) {
    frame.headBone.updateWorldMatrix(true, false);
    frame.headBone.getWorldPosition(_tmpPos);
    frame.headBone.getWorldQuaternion(_tmpQuat);
    frame.headBone.getWorldScale(_tmpScale);

    _deltaQuat.copy(_tmpQuat).multiply(frame.restHeadWorldQuatInv);
    _relScale.set(
      (_tmpScale.x / frame.restHeadWorldScale.x) * widthStretch,
      _tmpScale.y / frame.restHeadWorldScale.y,
      _tmpScale.z / frame.restHeadWorldScale.z,
    );

    hairGroup.quaternion.copy(_deltaQuat);
    hairGroup.scale.set(
      _relScale.x * frame.unitRadius,
      _relScale.y * frame.unitRadius,
      _relScale.z * frame.unitRadius,
    );
    _offset.copy(frame.skullOffsetFromBoneWorld).multiply(_relScale).applyQuaternion(_deltaQuat);
    hairGroup.position.copy(_tmpPos).add(_offset);
  } else {
    hairGroup.quaternion.identity();
    hairGroup.scale.set(frame.unitRadius * widthStretch, frame.unitRadius, frame.unitRadius);
    hairGroup.position.copy(frame.restHeadWorldPos);
  }
  hairGroup.updateMatrixWorld(true);
}

/**
 * Ensures any point stays outside the normalized head ellipsoid inflated by `minOffset`.
 */
export function projectPointOutsideScalp(
  point: THREE.Vector3,
  ellipsoid: [number, number, number],
  minOffset = 0.03,
  out?: THREE.Vector3,
): THREE.Vector3 {
  const target = out ?? point.clone();
  if (out) target.copy(point);

  const rx = ellipsoid[0] * (1 + minOffset);
  const ry = ellipsoid[1] * (1 + minOffset);
  const rz = ellipsoid[2] * (1 + minOffset);

  const nx = target.x / rx;
  const ny = target.y / ry;
  const nz = target.z / rz;
  const q = Math.sqrt(nx * nx + ny * ny + nz * nz);
  if (q < 1 && q > 1e-6) {
    const push = 1 / q;
    target.set(target.x * push, target.y * push, target.z * push);
  }
  return target;
}

/** Rotates a vector around Y axis by angle in radians. */
function rotateAroundY(v: THREE.Vector3, rad: number): THREE.Vector3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return new THREE.Vector3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
}

/**
 * Computes the parameterized 3D centerline points of a `HairGuideConfig` in skull-local space.
 */
export function getParameterizedGuideSpinePoints(
  guide: HairGuideConfig,
  ellipsoid: [number, number, number],
): THREE.Vector3[] {
  const raw = guide.controlPoints;
  if (raw.length === 0) return [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.2, 0.9)];

  const rootSrc = new THREE.Vector3(...raw[0]!.pos);
  rootSrc.y += guide.height;

  // Compute reference azimuth from middle point or root
  const midSrc = new THREE.Vector3(...raw[Math.floor(raw.length / 2)]!.pos);
  const baseRad = Math.sqrt(midSrc.x * midSrc.x + midSrc.z * midSrc.z);
  const centerAz = baseRad > 0.04 ? Math.atan2(midSrc.x, midSrc.z) : 0;

  return raw.map((pt, idx) => {
    const t = raw.length > 1 ? idx / (raw.length - 1) : 0;
    const base = new THREE.Vector3(...pt.pos);
    base.y += guide.height * (1 - t * 0.45);

    // Apply longitudinal length multiplier relative to root (keep XZ drape cohesive, extend vertical hang cleanly)
    const rel = base.clone().sub(rootSrc);
    if (idx > 0) {
      const lenScale = guide.length;
      const horizBlend = Math.min(1.35, 0.72 + lenScale * 0.28);
      rel.x *= horizBlend;
      rel.z *= horizBlend;
      rel.y *= lenScale;
    } else {
      rel.set(0, 0, 0);
    }
    const p = rootSrc.clone().add(rel);

    // Subtle radial loft + scalp-hugging tension
    const scalpSurfacePt = p.clone();
    const horizLen = Math.hypot(p.x / ellipsoid[0], p.z / ellipsoid[2]);
    if (guide.fitToHead > 0.01 && guide.group !== "ahoge") {
      const targetShell = projectPointOutsideScalp(
        p.clone(),
        ellipsoid,
        Math.max(0.03, guide.radialOffset),
      );
      if (p.y < -ellipsoid[1] * 0.5 && horizLen > 0.3) {
        // Below skull equator, pull gently inward toward neck/shoulder cylinder instead of ballooning out
        targetShell.y = p.y;
        targetShell.x = p.x * (1 - guide.fitToHead * 0.18);
        targetShell.z = p.z * (1 - guide.fitToHead * 0.14);
      }
      scalpSurfacePt.lerp(targetShell, guide.fitToHead * (0.3 + 0.55 * t));
    }

    // Gentle outward loft proportional to radialOffset - baseline(0.08)
    const extraOffset = guide.radialOffset - 0.08;
    if (Math.abs(extraOffset) > 1e-4) {
      const radialOut = new THREE.Vector3(scalpSurfacePt.x, 0, scalpSurfacePt.z);
      if (radialOut.lengthSq() > 1e-6) {
        radialOut.normalize();
        scalpSurfacePt.addScaledVector(radialOut, extraOffset * (0.45 + 0.55 * t));
      }
    }

    if (guide.group !== "ahoge") {
      projectPointOutsideScalp(
        scalpSurfacePt,
        ellipsoid,
        Math.max(0.035, guide.radialOffset * 0.65),
        scalpSurfacePt,
      );
    }

    void centerAz;
    return scalpSurfacePt;
  });
}

/**
 * Evaluates a point `(uFrac in [0..1], vFrac in [0..1])` across a parameterized 3D Hair Guide surface,
 * sweeping azimuth across `[azimuthStartDeg..azimuthEndDeg]` and curve length root->tip `vFrac`.
 */
export function evaluateGuideSurfacePoint(
  guide: HairGuideConfig,
  uFrac: number,
  vFrac: number,
  ellipsoid: [number, number, number],
  sideSign: 1 | -1 = 1,
): THREE.Vector3 {
  const spinePts = getParameterizedGuideSpinePoints(guide, ellipsoid);
  const curve = new THREE.CatmullRomCurve3(
    spinePts.length >= 2
      ? spinePts
      : [spinePts[0]!, spinePts[0]!.clone().add(new THREE.Vector3(0, -0.5, 0.2))],
    false,
    "centripetal",
  );
  const basePt = curve.getPoint(Math.max(0, Math.min(1, vFrac)));

  const mid = spinePts[Math.min(spinePts.length - 1, Math.floor(spinePts.length * 0.65))]!;
  const spineAzRad = Math.atan2(mid.x, mid.z);

  const azDeg =
    guide.azimuthStartDeg +
    (guide.azimuthEndDeg - guide.azimuthStartDeg) * Math.max(0, Math.min(1, uFrac));
  const targetAzRad = (azDeg * Math.PI) / 180;
  const deltaAz = targetAzRad - spineAzRad;

  const swept = rotateAroundY(basePt, deltaAz);
  if (sideSign < 0) {
    swept.x = -swept.x;
  }

  // Ensure swept surface point clears scalp ellipsoid outside face/cranium
  if (guide.group !== "ahoge") {
    projectPointOutsideScalp(swept, ellipsoid, Math.max(0.02, guide.radialOffset * 0.55), swept);
  }
  return swept;
}

/**
 * Inversely solves the raw `controlPoints[pointIndex].pos` for a guide handle dragged to
 * `targetLocal` in skull-local space so direct 3D handle dragging tracks 1:1 under the cursor
 * regardless of `length`, `height`, `fitToHead`, or `radialOffset`.
 */
export function solveGuideControlPointForTarget(
  guide: HairGuideConfig,
  pointIndex: number,
  targetLocal: THREE.Vector3,
  ellipsoid: [number, number, number],
): [number, number, number] {
  const safeTarget = targetLocal.clone();
  if (guide.group !== "ahoge") {
    projectPointOutsideScalp(
      safeTarget,
      ellipsoid,
      Math.max(0.03, guide.radialOffset * 0.55),
      safeTarget,
    );
  }

  const orig = guide.controlPoints[pointIndex]?.pos ?? [0, 0, 0];
  let cx = orig[0];
  let cy = orig[1];
  let cz = orig[2];

  // Damped fixed-point refinement over getParameterizedGuideSpinePoints
  for (let iter = 0; iter < 5; iter++) {
    const trialGuide: HairGuideConfig = {
      ...guide,
      controlPoints: guide.controlPoints.map((cp, idx) =>
        idx === pointIndex ? { ...cp, pos: [cx, cy, cz] } : cp,
      ),
    };
    const evaluated = getParameterizedGuideSpinePoints(trialGuide, ellipsoid)[pointIndex];
    if (!evaluated) break;
    const dx = safeTarget.x - evaluated.x;
    const dy = safeTarget.y - evaluated.y;
    const dz = safeTarget.z - evaluated.z;
    if (dx * dx + dy * dy + dz * dz < 1e-6) break;
    cx += dx * 0.85;
    cy += dy * 0.85;
    cz += dz * 0.85;
  }

  return [Number(cx.toFixed(4)), Number(cy.toFixed(4)), Number(cz.toFixed(4))];
}

/**
 * Evaluates a point `(azRad in [-PI..PI], vFrac in [0..1])` on the 360-degree translucent
 * VRoid Sculpting Guide Cage wrapping smoothly around crown, temples, cheeks, nape, and shoulders.
 */
export function evaluateSculptingCagePoint(
  cage: SculptingCageConfig,
  ellipsoid: [number, number, number],
  azRad: number,
  vFrac: number,
  out?: THREE.Vector3,
): THREE.Vector3 {
  const [rx, ry, rz] = ellipsoid;
  const v = Math.max(0, Math.min(1, vFrac));
  const sinA = Math.sin(azRad);
  const cosA = Math.cos(azRad);

  // Upper dome (0..0.46) transitions smoothly into lower drape skirt (0.46..1.0)
  const domeSplit = 0.46;
  const rScale = 1 + Math.max(0.03, cage.radialOffset);

  let x = 0;
  let y = 0;
  let z = 0;

  if (v <= domeSplit) {
    const u = v / domeSplit;
    const polar = u * (Math.PI * 0.52);
    const sinP = Math.sin(polar);
    const cosP = Math.cos(polar);
    const crownBoost = cage.heightOffset * (1 - u * 0.55);

    x = rx * rScale * sinP * sinA;
    y = ry * rScale * cosP + crownBoost;
    z = rz * rScale * sinP * cosA;
  } else {
    const t = (v - domeSplit) / (1 - domeSplit);
    const eqPolar = Math.PI * 0.52;
    const eqSin = Math.sin(eqPolar);
    const eqCos = Math.cos(eqPolar);

    const eqY = ry * rScale * eqCos + cage.heightOffset * 0.45;
    const hemDrop = ry * (0.32 + 1.08 * cage.length);
    y = eqY - hemDrop * t;

    // Smooth radial flare at mid-drape followed by subtle inward hem curve near tips
    const flareOffset = cage.flare * Math.sin(t * Math.PI * 0.85) * (0.4 + 0.6 * t);
    const inwardPull = cage.curveInward * Math.pow(t, 1.8) * 0.48;
    // Slight front clearance bulge over forehead/cheeks
    const frontClearance = cosA > 0 ? cosA * 0.05 * (1 - t * 0.5) : 0;
    const radMul = Math.max(0.55, rScale * eqSin + flareOffset - inwardPull + frontClearance);

    x = rx * radMul * sinA;
    z = rz * radMul * cosA;
  }

  const target = out ?? new THREE.Vector3();
  target.set(x, y, z);
  projectPointOutsideScalp(target, ellipsoid, Math.max(0.03, cage.radialOffset * 0.45), target);
  return target;
}

const CAGE_SEG_AZ = 36;
const CAGE_SEG_V = 16;

function writeSculptingCagePositions(
  positions: Float32Array,
  cage: SculptingCageConfig,
  ellipsoid: [number, number, number],
): void {
  const tmp = new THREE.Vector3();
  for (let iv = 0; iv <= CAGE_SEG_V; iv++) {
    const vFrac = iv / CAGE_SEG_V;
    for (let ia = 0; ia <= CAGE_SEG_AZ; ia++) {
      const az = (ia / CAGE_SEG_AZ) * Math.PI * 2;
      evaluateSculptingCagePoint(cage, ellipsoid, az, vFrac, tmp);
      const idx = (iv * (CAGE_SEG_AZ + 1) + ia) * 3;
      positions[idx] = tmp.x;
      positions[idx + 1] = tmp.y;
      positions[idx + 2] = tmp.z;
    }
  }
}

function getCageHandleDefinitions(
  cage: SculptingCageConfig,
  ellipsoid: [number, number, number],
): { param: SculptingCageParam; pos: THREE.Vector3; color: number }[] {
  return [
    {
      param: "crown",
      pos: evaluateSculptingCagePoint(cage, ellipsoid, 0, 0.02),
      color: 0xffffff,
    },
    {
      param: "front",
      pos: evaluateSculptingCagePoint(cage, ellipsoid, 0, 0.52),
      color: 0x22d3ee,
    },
    {
      param: "left",
      pos: evaluateSculptingCagePoint(cage, ellipsoid, Math.PI * 0.5, 0.56),
      color: 0xa78bfa,
    },
    {
      param: "right",
      pos: evaluateSculptingCagePoint(cage, ellipsoid, -Math.PI * 0.5, 0.56),
      color: 0xa78bfa,
    },
    {
      param: "back",
      pos: evaluateSculptingCagePoint(cage, ellipsoid, Math.PI, 0.56),
      color: 0x34d399,
    },
    {
      param: "hem",
      pos: evaluateSculptingCagePoint(cage, ellipsoid, Math.PI, 1.0),
      color: 0xfbbf24,
    },
  ];
}

/**
 * Builds the 360-degree VRoid Sculpting Guide Cage group:
 * - Always includes an invisible FrontSide raycast hit proxy for reliable Freehand Brush drawing from any angle.
 * - Optionally displays translucent cyan VRoid wireframe cage & draggable cage handles.
 */
export function buildSculptingCageGroup(
  cage: SculptingCageConfig,
  ellipsoid: [number, number, number],
  showVisual: boolean,
  showHandles: boolean,
): THREE.Group {
  const group = new THREE.Group();
  group.name = "sculptingCageGroup";

  const vertCount = (CAGE_SEG_AZ + 1) * (CAGE_SEG_V + 1);
  const positions = new Float32Array(vertCount * 3);
  writeSculptingCagePositions(positions, cage, ellipsoid);

  const indices: number[] = [];
  for (let iv = 0; iv < CAGE_SEG_V; iv++) {
    for (let ia = 0; ia < CAGE_SEG_AZ; ia++) {
      const a = iv * (CAGE_SEG_AZ + 1) + ia;
      const b = a + 1;
      const c = a + (CAGE_SEG_AZ + 1);
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const sharedGeo = new THREE.BufferGeometry();
  sharedGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  sharedGeo.setIndex(indices);
  sharedGeo.computeVertexNormals();

  // 1. Always-active invisible FrontSide raycast proxy (enables 360-deg brush strokes from any view)
  const hitProxyMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
    side: THREE.FrontSide,
  });
  const hitProxy = new THREE.Mesh(sharedGeo, hitProxyMat);
  hitProxy.frustumCulled = false;
  hitProxy.renderOrder = 1;
  hitProxy.userData = { kind: "sculpting-cage-hit" };
  group.add(hitProxy);

  if (showVisual) {
    // 2. Subtle cyan translucent shell + crisp VRoid wireframe grid
    const shellMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const shellMesh = new THREE.Mesh(sharedGeo, shellMat);
    shellMesh.frustumCulled = false;
    shellMesh.renderOrder = 11;
    shellMesh.userData = { kind: "sculpting-cage-visual" };
    group.add(shellMesh);

    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const wireMesh = new THREE.Mesh(sharedGeo, wireMat);
    wireMesh.frustumCulled = false;
    wireMesh.renderOrder = 12;
    wireMesh.userData = { kind: "sculpting-cage-wire" };
    group.add(wireMesh);
  }

  if (showHandles) {
    const defs = getCageHandleDefinitions(cage, ellipsoid);
    const visGeo = new THREE.SphereGeometry(0.05, 14, 12);
    const hitGeo = new THREE.SphereGeometry(0.135, 10, 8);
    for (const def of defs) {
      const hitMat = new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
      });
      const collider = new THREE.Mesh(hitGeo, hitMat);
      collider.position.copy(def.pos);
      collider.frustumCulled = false;
      collider.renderOrder = 34;

      const visMat = new THREE.MeshBasicMaterial({
        color: def.color,
        depthTest: false,
      });
      const visSphere = new THREE.Mesh(visGeo, visMat);
      visSphere.frustumCulled = false;
      visSphere.renderOrder = 35;
      visSphere.userData = { kind: "handle-visual" };
      collider.add(visSphere);

      collider.userData = {
        kind: "cage-handle",
        cageParam: def.param,
        visualMesh: visSphere,
        baseColor: def.color,
      };
      group.add(collider);
    }
  }

  return group;
}

/**
 * Updates the 360-degree Sculpting Guide Cage geometry and handle positions in-place at 60fps
 * during handle drags (zero object teardown!).
 */
export function updateSculptingCageGroupGeometry(
  cageGroup: THREE.Group,
  cage: SculptingCageConfig,
  ellipsoid: [number, number, number],
): void {
  let updatedGeo = false;
  const defs = getCageHandleDefinitions(cage, ellipsoid);

  cageGroup.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.userData?.kind === "sculpting-cage-hit" && !updatedGeo) {
      const posAttr = m.geometry.attributes.position as THREE.BufferAttribute | undefined;
      if (posAttr) {
        writeSculptingCagePositions(posAttr.array as Float32Array, cage, ellipsoid);
        posAttr.needsUpdate = true;
        m.geometry.computeVertexNormals();
        updatedGeo = true;
      }
    } else if (m.userData?.kind === "cage-handle") {
      const match = defs.find((d) => d.param === m.userData?.cageParam);
      if (match) m.position.copy(match.pos);
    }
  });
}

/**
 * Builds interactive 3D Guide wireframes, draggable handle spheres, and guide surface meshes.
 */
export function buildGuideVisualGroup(
  guides: HairGuideConfig[],
  activeGuideId: string | null,
  ellipsoid: [number, number, number],
  showGuides: boolean,
  showHandles: boolean,
): THREE.Group {
  const group = new THREE.Group();
  group.name = "hairGuidesVisual";

  for (const guide of guides) {
    if (!guide.visible) continue;
    const isActive = guide.id === activeGuideId;
    const colorHex = HAIR_GROUP_COLORS[guide.group];
    const color = new THREE.Color(colorHex);

    const sides: (1 | -1)[] = guide.mirrorX ? [1, -1] : [1];

    for (const side of sides) {
      // 1. Wireframe surface guide mesh for active or visible guides
      const uSteps = 8;
      const vSteps = 10;
      const positions = new Float32Array((uSteps + 1) * (vSteps + 1) * 3);
      const indices: number[] = [];

      for (let iv = 0; iv <= vSteps; iv++) {
        const vFrac = iv / vSteps;
        for (let iu = 0; iu <= uSteps; iu++) {
          const uFrac = iu / uSteps;
          const pt = evaluateGuideSurfacePoint(guide, uFrac, vFrac, ellipsoid, side);
          const idx = (iv * (uSteps + 1) + iu) * 3;
          positions[idx] = pt.x;
          positions[idx + 1] = pt.y;
          positions[idx + 2] = pt.z;
        }
      }
      for (let iv = 0; iv < vSteps; iv++) {
        for (let iu = 0; iu < uSteps; iu++) {
          const a = iv * (uSteps + 1) + iu;
          const b = a + 1;
          const c = a + (uSteps + 1);
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }

      const surfGeo = new THREE.BufferGeometry();
      surfGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      surfGeo.setIndex(indices);
      surfGeo.computeVertexNormals();

      const surfMat = new THREE.MeshBasicMaterial({
        color,
        wireframe: true,
        transparent: true,
        opacity: showGuides ? (isActive ? 0.3 : 0.1) : isActive && showHandles ? 0.14 : 0.0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const surfMesh = new THREE.Mesh(surfGeo, surfMat);
      surfMesh.visible = showGuides || (showHandles && isActive);
      surfMesh.frustumCulled = false;
      surfMesh.userData = { kind: "guide-surface", guideId: guide.id, side };
      group.add(surfMesh);

      if (showGuides || (isActive && showHandles)) {
        // 2. Center spline curve line
        const linePts: THREE.Vector3[] = [];
        for (let iv = 0; iv <= 16; iv++) {
          linePts.push(evaluateGuideSurfacePoint(guide, 0.5, iv / 16, ellipsoid, side));
        }
        const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
        const lineMat = new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: isActive ? 0.98 : 0.45,
          depthTest: false,
        });
        const line = new THREE.Line(lineGeo, lineMat);
        line.frustumCulled = false;
        line.renderOrder = 20;
        if (isActive && side === 1) {
          line.userData = { kind: "guide-center-line", guideId: guide.id };
        }
        group.add(line);
      }
    }

    // 3. Generous double-layered draggable control handles (visual sphere + large hit collider)
    if ((showGuides || showHandles) && isActive) {
      const spinePts = getParameterizedGuideSpinePoints(guide, ellipsoid);
      const visGeo = new THREE.SphereGeometry(0.046, 14, 12);
      const hitGeo = new THREE.SphereGeometry(0.128, 10, 8);
      spinePts.forEach((pt, pointIndex) => {
        const isRoot = pointIndex === 0;
        const isTip = pointIndex === spinePts.length - 1;
        const baseColorNum = isRoot ? 0xffffff : isTip ? 0xfbbf24 : color.getHex();

        const hitMat = new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
          depthTest: false,
        });
        const collider = new THREE.Mesh(hitGeo, hitMat);
        collider.position.copy(pt);
        collider.frustumCulled = false;
        collider.renderOrder = 32;

        const handleMat = new THREE.MeshBasicMaterial({
          color: baseColorNum,
          depthTest: false,
        });
        const visSphere = new THREE.Mesh(visGeo, handleMat);
        visSphere.frustumCulled = false;
        visSphere.renderOrder = 33;
        visSphere.userData = { kind: "handle-visual" };
        collider.add(visSphere);

        collider.userData = {
          kind: "guide-handle",
          guideId: guide.id,
          pointIndex,
          visualMesh: visSphere,
          baseColor: baseColorNum,
        };
        group.add(collider);
      });
    }
  }

  return group;
}

/**
 * Generates a fitted VRoid-style Scalp Base Cap geometry over the cranium dome, temples, and upper nape,
 * carved cleanly above the eyebrows (`+Z`) and around ear centers so skin & face features never clip.
 */
export function createFittedScalpCapGeometry(
  ellipsoid: [number, number, number],
): THREE.BufferGeometry {
  const [rx, ry, rz] = ellipsoid;
  const segAz = 48;
  const segV = 18;
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 crown -> 1 hairline edge
    for (let ia = 0; ia <= segAz; ia++) {
      const u = ia / segAz;
      const az = (u - 0.5) * Math.PI * 2; // 0 = +Z front, +-PI = -Z back
      const cosA = Math.cos(az);
      const sinA = Math.sin(az);

      // Azimuth-dependent hairline polar angle from top crown (+Y):
      // Front forehead stops high (~58 deg), sides dip past temples (~86 deg) with slight ear arch, back descends to upper nape (~124 deg)
      const backWeight = Math.max(0, -cosA); // 0 front .. 1 back
      const frontWeight = Math.max(0, cosA); // 1 front .. 0 back
      const earArch = Math.exp(-Math.pow((Math.abs(sinA) - 0.94) / 0.22, 2)) * 0.22;
      const maxPolar = Math.PI * (0.39 + 0.16 * (1 - frontWeight) + 0.34 * backWeight - earArch);

      const polar = v * maxPolar;
      const sinP = Math.sin(polar);
      const cosP = Math.cos(polar);

      // Slight feather near hairline rim so scalp cap clears cranium cleanly with zero poke-through
      const scale = 1.055 - Math.pow(v, 2) * 0.025;
      verts.push(rx * scale * sinP * sinA, ry * scale * cosP, rz * scale * sinP * cosA);
      uvs.push(u, 1 - v);
    }
  }

  const stride = segAz + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let ia = 0; ia < segAz; ia++) {
      const a = iv * stride + ia;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates the default 4 VRoid-style Hair Guides (Bangs, Sides, Back, Ahoge) cleanly sculpted around normalized skull.
 */
export function createDefaultHairGuides(): HairGuideConfig[] {
  return [
    {
      id: "guide-bangs",
      name: "Front Bangs Guide",
      group: "bangs",
      visible: true,
      mirrorX: false,
      height: 0,
      radialOffset: 0.08,
      fitToHead: 0.72,
      length: 1.0,
      azimuthStartDeg: -66,
      azimuthEndDeg: 66,
      controlPoints: [
        { id: "bg-0", pos: [0, 0.98, 0.32] },
        { id: "bg-1", pos: [0, 0.68, 0.98] },
        { id: "bg-2", pos: [0, 0.24, 1.12] },
        { id: "bg-3", pos: [0, -0.14, 1.09] },
      ],
    },
    {
      id: "guide-sides",
      name: "Side Locks Guide",
      group: "sides",
      visible: true,
      mirrorX: true,
      height: 0,
      radialOffset: 0.075,
      fitToHead: 0.74,
      length: 1.0,
      azimuthStartDeg: 46,
      azimuthEndDeg: 114,
      controlPoints: [
        { id: "sd-0", pos: [0.54, 0.86, 0.18] },
        { id: "sd-1", pos: [0.96, 0.34, 0.36] },
        { id: "sd-2", pos: [0.94, -0.22, 0.4] },
        { id: "sd-3", pos: [0.74, -0.76, 0.42] },
      ],
    },
    {
      id: "guide-back",
      name: "Back Hair Guide",
      group: "back",
      visible: true,
      mirrorX: false,
      height: 0,
      radialOffset: 0.08,
      fitToHead: 0.8,
      length: 1.0,
      // Center back is 180 deg (-Z); sweeping [104..256] wraps purely around the rear cranium!
      azimuthStartDeg: 104,
      azimuthEndDeg: 256,
      controlPoints: [
        { id: "bk-0", pos: [0, 1.0, -0.18] },
        { id: "bk-1", pos: [0, 0.56, -1.04] },
        { id: "bk-2", pos: [0, -0.14, -1.12] },
        { id: "bk-3", pos: [0, -0.82, -0.96] },
      ],
    },
    {
      id: "guide-ahoge",
      name: "Ahoge / Crown Extensions",
      group: "ahoge",
      visible: true,
      mirrorX: false,
      height: 0,
      radialOffset: 0.05,
      fitToHead: 0.15,
      length: 1.0,
      azimuthStartDeg: -22,
      azimuthEndDeg: 22,
      controlPoints: [
        { id: "ah-0", pos: [0.02, 1.02, 0.08] },
        { id: "ah-1", pos: [0.16, 1.48, 0.18] },
        { id: "ah-2", pos: [0.42, 1.72, 0.12] },
      ],
    },
  ];
}
