import * as THREE from "three";
import type { ModelDiagnostics } from "./modelInspector";

export type HairGroupId = "bangs" | "sides" | "back" | "ahoge";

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

  const [minX, minY, minZ] = diagnostics.faceUvAnalysis.headBboxMin;
  const [maxX, maxY, maxZ] = diagnostics.faceUvAnalysis.headBboxMax;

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

  const restHeadWorldPos = new THREE.Vector3();
  const restHeadWorldQuat = new THREE.Quaternion();
  const restHeadWorldScale = new THREE.Vector3(1, 1, 1);

  if (headBone) {
    headBone.updateWorldMatrix(true, false);
    headBone.getWorldPosition(restHeadWorldPos);
    headBone.getWorldQuaternion(restHeadWorldQuat);
    headBone.getWorldScale(restHeadWorldScale);
  } else {
    restHeadWorldPos.copy(skullCenterWorld);
  }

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
 * Builds interactive 3D Guide wireframes, draggable handle spheres, and invisible raycast cage meshes.
 */
export function buildGuideVisualGroup(
  guides: HairGuideConfig[],
  activeGuideId: string | null,
  ellipsoid: [number, number, number],
  showGuides: boolean,
  editMode: boolean,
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
      // 1. Invisible (or faint wireframe on active guide) raycast cage surface for 3D Draw Stroke mode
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
        opacity: showGuides ? (isActive ? 0.22 : 0.08) : 0.0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const surfMesh = new THREE.Mesh(surfGeo, surfMat);
      surfMesh.visible = showGuides || isActive;
      surfMesh.userData = { kind: "guide-surface", guideId: guide.id, side };
      group.add(surfMesh);

      if (showGuides) {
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
        line.renderOrder = 20;
        group.add(line);
      }
    }

    // 3. Draggable control handles (primary side) when guides are visible or editing points
    if ((showGuides || editMode) && isActive) {
      const spinePts = getParameterizedGuideSpinePoints(guide, ellipsoid);
      const handleGeo = new THREE.SphereGeometry(0.055, 12, 10);
      spinePts.forEach((pt, pointIndex) => {
        const handleMat = new THREE.MeshBasicMaterial({
          color: pointIndex === 0 ? 0xffffff : color,
          depthTest: false,
        });
        const handle = new THREE.Mesh(handleGeo, handleMat);
        handle.position.copy(pt);
        handle.renderOrder = 30;
        handle.userData = {
          kind: "guide-handle",
          guideId: guide.id,
          pointIndex,
        };
        group.add(handle);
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
