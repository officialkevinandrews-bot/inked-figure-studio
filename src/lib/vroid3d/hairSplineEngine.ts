import * as THREE from "three";
import {
  evaluateGuideSurfacePoint,
  projectPointOutsideScalp,
  type HairGroupId,
  type HairGuideConfig,
} from "./hairGuides";

export type HairCrossSection = "diamond" | "crescent" | "tube";

export interface HairStrandData {
  id: string;
  name: string;
  group: HairGroupId;
  /** Distinguishes generator-owned locks from hand-drawn / converted editable strands. */
  source: "procedural" | "drawn";
  visible: boolean;
  mirrorX: boolean;
  crossSection: HairCrossSection;
  /** Width across strand ribbon in normalized skull units (e.g. 0.06 .. 0.36). */
  width: number;
  /** Thickness depth perpendicular to scalp in normalized skull units (0.02 .. 0.2). */
  thickness: number;
  /** 0 = soft straight taper .. 1 = needle-sharp anime tip. */
  taper: number;
  /** Axial twist along length in degrees (-180 .. +180). */
  twistDeg: number;
  /** Centerline spline points in normalized skull-local coordinates. */
  points: [number, number, number][];
}

export interface ProceduralHairParams {
  strandCount: number;
  width: number;
  thickness: number;
  taper: number;
  curlAmplitude: number;
  curlFrequency: number;
  clumping: number;
  twistDeg: number;
  crossSection: HairCrossSection;
  seed: number;
}

export const DEFAULT_PROCEDURAL_HAIR_PARAMS: Record<HairGroupId, ProceduralHairParams> = {
  bangs: {
    strandCount: 15,
    width: 0.23,
    thickness: 0.085,
    taper: 0.9,
    curlAmplitude: 0.035,
    curlFrequency: 1.4,
    clumping: 0.32,
    twistDeg: 10,
    crossSection: "diamond",
    seed: 101,
  },
  sides: {
    strandCount: 7,
    width: 0.235,
    thickness: 0.09,
    taper: 0.86,
    curlAmplitude: 0.04,
    curlFrequency: 1.3,
    clumping: 0.25,
    twistDeg: 12,
    crossSection: "diamond",
    seed: 202,
  },
  back: {
    strandCount: 18,
    width: 0.29,
    thickness: 0.1,
    taper: 0.82,
    curlAmplitude: 0.035,
    curlFrequency: 1.2,
    clumping: 0.28,
    twistDeg: 8,
    crossSection: "crescent",
    seed: 303,
  },
  ahoge: {
    strandCount: 2,
    width: 0.095,
    thickness: 0.068,
    taper: 0.95,
    curlAmplitude: 0.03,
    curlFrequency: 1.2,
    clumping: 0.2,
    twistDeg: 15,
    crossSection: "diamond",
    seed: 404,
  },
};

function seededRandom(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Returns local cross-section polygon offsets `(uOffset in [-0.5..0.5], wOffset, uCoord in [0..1])` per ring. */
export function getCrossSectionProfile(
  kind: HairCrossSection,
): ReadonlyArray<{ x: number; z: number; u: number }> {
  if (kind === "tube") {
    // 6-sided rounded anime strand
    const pts: { x: number; z: number; u: number }[] = [];
    const sides = 6;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      pts.push({
        x: Math.cos(a) * 0.5,
        z: Math.sin(a) * 0.5,
        u: i / sides,
      });
    }
    return pts;
  }
  if (kind === "crescent") {
    // 6-vertex curved ribbon arched softly outward around the skull
    return [
      { x: -0.5, z: -0.18, u: 0.0 },
      { x: -0.25, z: 0.34, u: 0.22 },
      { x: 0.0, z: 0.52, u: 0.5 },
      { x: 0.25, z: 0.34, u: 0.78 },
      { x: 0.5, z: -0.18, u: 1.0 },
      { x: 0.0, z: -0.35, u: 0.5 },
      { x: -0.5, z: -0.18, u: 0.0 },
    ];
  }
  // "diamond": classic VRoid crisp 4-sided diamond prism with sharp front highlight ridge
  return [
    { x: -0.5, z: -0.05, u: 0.0 },
    { x: 0.0, z: 0.58, u: 0.5 },
    { x: 0.5, z: -0.05, u: 1.0 },
    { x: 0.0, z: -0.38, u: 0.5 },
    { x: -0.5, z: -0.05, u: 0.0 },
  ];
}

const _segPts: THREE.Vector3[] = [];
const _tangent = new THREE.Vector3();
const _prevTangent = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _binormal = new THREE.Vector3();
const _radialOut = new THREE.Vector3();
const _posOut = new THREE.Vector3();
const _rotQuat = new THREE.Quaternion();

/** Computes smooth root-to-tip width & thickness envelope tapering cleanly to a sharp tip point. */
function computeTaperScale(t: number, taper: number): { wMul: number; dMul: number } {
  // Keep strand body full across the upper forehead/crown (t <= 0.35), then taper sharply to a clean anime tip
  const rootBlend = t < 0.16 ? 1.12 - (t / 0.16) * 0.12 : 1.0;
  const tipT = Math.max(0, (t - 0.35) / 0.65);
  const wMul = Math.max(0.0, rootBlend * Math.pow(1 - tipT, 0.72 + taper * 0.78));
  const dMul = Math.max(0.0, Math.pow(1 - Math.max(0, (t - 0.25) / 0.75), 0.7 + taper * 0.65));
  return { wMul, dMul };
}

/**
 * Samples Catmull-Rom curve points & computes outward-oriented Parallel Transport frames,
 * then writes vertices directly into `positions` Float32Array (zero allocation inside animation loop!).
 */
function writeExtrudedVertices(
  strand: HairStrandData,
  controlPoints: THREE.Vector3[],
  segments: number,
  positions: Float32Array,
  uvs: Float32Array | null,
  mirrorSign: 1 | -1,
): void {
  const safePts =
    controlPoints.length >= 2
      ? controlPoints
      : [controlPoints[0] ?? new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.3, 0.9)];

  const curve = new THREE.CatmullRomCurve3(safePts, false, "centripetal");
  const profile = getCrossSectionProfile(strand.crossSection);
  const ringVerts = profile.length;

  _segPts.length = 0;
  for (let i = 0; i <= segments; i++) {
    const pt = curve.getPoint(i / segments);
    if (mirrorSign < 0) pt.x = -pt.x;
    _segPts.push(pt);
  }

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const curr = _segPts[i]!;

    // Compute smooth tangent along sampled polyline
    if (i === 0) {
      _tangent.copy(_segPts[1]!).sub(curr);
    } else if (i === segments) {
      _tangent.copy(curr).sub(_segPts[segments - 1]!);
    } else {
      _tangent.copy(_segPts[i + 1]!).sub(_segPts[i - 1]!);
    }
    if (_tangent.lengthSq() < 1e-10) _tangent.set(0, -1, 0);
    _tangent.normalize();

    if (i === 0) {
      // Root normal biases outward away from skull origin so ribbon faces outward!
      _radialOut.copy(curr);
      if (_radialOut.lengthSq() < 1e-5) _radialOut.set(0, 0.4, 1);
      _radialOut.normalize();

      // Project outward direction perpendicular to tangent
      const dot = _radialOut.dot(_tangent);
      _normal.copy(_radialOut).addScaledVector(_tangent, -dot);
      if (_normal.lengthSq() < 1e-6) {
        _normal.set(0, 0, 1).cross(_tangent);
        if (_normal.lengthSq() < 1e-6) _normal.set(1, 0, 0);
      }
      _normal.normalize();
    } else {
      // Parallel transport previous normal to avoid twist flips
      _rotQuat.setFromUnitVectors(_prevTangent, _tangent);
      _normal.applyQuaternion(_rotQuat).normalize();
      // Gently pull 15% toward local outward skull vector so wrapping curls still face viewer cleanly
      _radialOut.copy(curr).normalize();
      _radialOut.addScaledVector(_tangent, -_radialOut.dot(_tangent));
      if (_radialOut.lengthSq() > 1e-4) {
        _radialOut.normalize();
        if (_normal.dot(_radialOut) < 0) _normal.negate();
        _normal.lerp(_radialOut, 0.14).normalize();
      }
    }
    _prevTangent.copy(_tangent);

    _binormal.crossVectors(_tangent, _normal).normalize();

    // Apply per-strand twist along length
    const twistRad = (strand.twistDeg * mirrorSign * t * Math.PI) / 180;
    const cosTw = Math.cos(twistRad);
    const sinTw = Math.sin(twistRad);

    const { wMul, dMul } = computeTaperScale(t, strand.taper);
    const halfW = strand.width * wMul;
    const halfD = strand.thickness * dMul;

    const ringOffset = i * ringVerts;
    for (let j = 0; j < ringVerts; j++) {
      const p = profile[j]!;
      const lx = p.x * halfW;
      const lz = p.z * halfD;

      const rx = lx * cosTw - lz * sinTw;
      const rz = lx * sinTw + lz * cosTw;

      _posOut.copy(curr).addScaledVector(_binormal, rx).addScaledVector(_normal, rz);

      const vIdx = (ringOffset + j) * 3;
      positions[vIdx] = _posOut.x;
      positions[vIdx + 1] = _posOut.y;
      positions[vIdx + 2] = _posOut.z;

      if (uvs) {
        const uvIdx = (ringOffset + j) * 2;
        uvs[uvIdx] = p.u;
        uvs[uvIdx + 1] = 1 - t; // V = 1 at root -> 0 at tip (matches CanvasTexture flipY = true)
      }
    }
  }
}

/**
 * Builds an extruded 3D BufferGeometry for a hair strand (supports `diamond`, `crescent`, `tube`)
 * with closed root/tip ends and normalized `[0..1]` UVs along strand length & width.
 */
export function buildStrandGeometry(
  strand: HairStrandData,
  mirrorSign: 1 | -1 = 1,
  overridePoints?: THREE.Vector3[],
  segments = 16,
): THREE.BufferGeometry {
  const profile = getCrossSectionProfile(strand.crossSection);
  const ringVerts = profile.length;
  const totalVerts = (segments + 1) * ringVerts;

  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  const pts = overridePoints ?? strand.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));

  writeExtrudedVertices(strand, pts, segments, positions, uvs, mirrorSign);

  const indices: number[] = [];
  for (let i = 0; i < segments; i++) {
    const r0 = i * ringVerts;
    const r1 = (i + 1) * ringVerts;
    for (let j = 0; j < ringVerts - 1; j++) {
      const a = r0 + j;
      const b = r0 + j + 1;
      const c = r1 + j;
      const d = r1 + j + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Updates an existing extruded strand BufferGeometry in-place with zero buffer allocations
 * (used every frame by real-time Verlet spring/wind physics).
 */
export function updateStrandGeometryPositions(
  geo: THREE.BufferGeometry,
  strand: HairStrandData,
  controlPoints: THREE.Vector3[],
  mirrorSign: 1 | -1 = 1,
  segments = 16,
): void {
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr) return;
  const profile = getCrossSectionProfile(strand.crossSection);
  const expectedVerts = (segments + 1) * profile.length;
  if (posAttr.count !== expectedVerts) return;

  writeExtrudedVertices(
    strand,
    controlPoints,
    segments,
    posAttr.array as Float32Array,
    null,
    mirrorSign,
  );
  posAttr.needsUpdate = true;
  geo.computeVertexNormals();
}

/**
 * Generates procedural multi-strand hair locks distributed across a VRoid 3D Hair Guide.
 * Deterministic via seeded PRNG so parameter tweaks are smooth and repeatable.
 */
export function generateProceduralStrandsForGuide(
  guide: HairGuideConfig,
  params: ProceduralHairParams,
  ellipsoid: [number, number, number],
): HairStrandData[] {
  if (!guide.visible || params.strandCount <= 0) return [];
  const rand = seededRandom(params.seed);
  const count = Math.max(1, Math.min(36, Math.round(params.strandCount)));
  const out: HairStrandData[] = [];

  for (let s = 0; s < count; s++) {
    const baseFrac = count === 1 ? 0.5 : s / (count - 1);
    const jitterU = (rand() - 0.5) * (1 / Math.max(2, count)) * (1 - params.clumping * 0.7);
    const uFrac = Math.max(0.03, Math.min(0.97, baseFrac + jitterU));

    // Stagger length & width subtly for organic spiky/layered anime silhouettes
    const lenJitter = 0.84 + rand() * 0.28;
    const widthJitter = 0.82 + rand() * 0.34;
    const wavePhase = rand() * Math.PI * 2;
    const layerRadialLift = (s % 2 === 0 ? 0.018 : 0.0) + (rand() - 0.5) * 0.015;

    const ptCount = 7;
    const pts: [number, number, number][] = [];
    for (let k = 0; k < ptCount; k++) {
      const t = k / (ptCount - 1);
      // Scale tip length variation slightly
      const vEval = Math.min(1, t * lenJitter);
      // Clump nearby roots gently around center uFrac when clumping > 0
      const clumpedU = uFrac + (0.5 - uFrac) * params.clumping * 0.14 * (1 - t);
      const p = evaluateGuideSurfacePoint(guide, clumpedU, vEval, ellipsoid, 1);

      // Apply radial layering + smooth sine wave/curl laterally
      const az = Math.atan2(p.x, p.z);
      const tanX = Math.cos(az);
      const tanZ = -Math.sin(az);
      const wave =
        Math.sin(t * Math.PI * params.curlFrequency + wavePhase) * params.curlAmplitude * t;

      p.x += tanX * wave;
      p.z += tanZ * wave;

      const radDir = new THREE.Vector3(p.x, Math.max(0, p.y) * 0.5, p.z).normalize();
      p.addScaledVector(radDir, layerRadialLift * (0.3 + 0.7 * t));

      if (guide.group !== "ahoge") {
        projectPointOutsideScalp(p, ellipsoid, Math.max(0.025, guide.radialOffset * 0.6), p);
      }

      pts.push([Number(p.x.toFixed(4)), Number(p.y.toFixed(4)), Number(p.z.toFixed(4))]);
    }

    out.push({
      id: `proc-${guide.id}-${s}`,
      name: `${guide.group.toUpperCase()} Lock ${s + 1}`,
      group: guide.group,
      source: "procedural",
      visible: true,
      mirrorX: guide.mirrorX,
      crossSection: params.crossSection,
      width: Number((params.width * widthJitter).toFixed(4)),
      thickness: params.thickness,
      taper: params.taper,
      twistDeg: params.twistDeg + (rand() - 0.5) * 14,
      points: pts,
    });
  }

  return out;
}

/**
 * Converts procedural strands into independent editable spline strands (`source: "drawn"`)
 * so artists can drag individual control points or adjust width/twist per lock.
 */
export function convertProceduralToEditableStrands(
  procedural: HairStrandData[],
  suffix = Date.now(),
): HairStrandData[] {
  return procedural.map((s, idx) => ({
    ...s,
    id: `conv-${s.group}-${suffix}-${idx}`,
    source: "drawn",
    points: s.points.map((p) => [p[0], p[1], p[2]]),
  }));
}

/**
 * Resamples raw pointer-drawn 3D points along arc length into a clean 7-point Catmull-Rom
 * editable hair strand pressed gently above the scalp ellipsoid.
 */
export function refineDrawnStrokeToStrand(
  rawPoints: THREE.Vector3[],
  group: HairGroupId,
  ellipsoid: [number, number, number],
  options?: {
    mirrorX?: boolean;
    width?: number;
    thickness?: number;
    taper?: number;
    crossSection?: HairCrossSection;
    radialOffset?: number;
    name?: string;
  },
): HairStrandData | null {
  if (rawPoints.length < 2) return null;

  // Deduplicate closely spaced points
  const filtered: THREE.Vector3[] = [rawPoints[0]!.clone()];
  for (let i = 1; i < rawPoints.length; i++) {
    if (rawPoints[i]!.distanceTo(filtered[filtered.length - 1]!) > 0.025) {
      filtered.push(rawPoints[i]!.clone());
    }
  }
  if (filtered.length < 2) return null;

  // Ensure stroke starts at highest-Y point if artist drew bottom-to-top on bangs/back (except ahoge!)
  if (group !== "ahoge" && filtered[filtered.length - 1]!.y > filtered[0]!.y + 0.15) {
    filtered.reverse();
  }

  const curve = new THREE.CatmullRomCurve3(filtered, false, "centripetal");
  const sampleCount = 7;
  const minScalpOffset = Math.max(0.03, options?.radialOffset ?? 0.05);
  const refined: [number, number, number][] = [];

  for (let i = 0; i < sampleCount; i++) {
    const t = i / (sampleCount - 1);
    const p = curve.getPoint(t);
    if (group !== "ahoge") {
      projectPointOutsideScalp(p, ellipsoid, minScalpOffset, p);
    }
    refined.push([Number(p.x.toFixed(4)), Number(p.y.toFixed(4)), Number(p.z.toFixed(4))]);
  }

  return {
    id: `drawn-${group}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: options?.name ?? `Drawn ${group.charAt(0).toUpperCase() + group.slice(1)}`,
    group,
    source: "drawn",
    visible: true,
    mirrorX: options?.mirrorX ?? false,
    crossSection: options?.crossSection ?? "diamond",
    width: options?.width ?? 0.16,
    thickness: options?.thickness ?? 0.075,
    taper: options?.taper ?? 0.88,
    twistDeg: 6,
    points: refined,
  };
}
