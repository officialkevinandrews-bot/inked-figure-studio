import * as THREE from "three";
import {
  DEFAULT_SCULPTING_CAGE,
  evaluateGuideSurfacePoint,
  projectPointOutsideScalp,
  type HairGroupId,
  type HairGuideConfig,
  type SculptingCageConfig,
} from "./hairGuides";

export type HairCrossSection = "diamond" | "crescent" | "tube" | "flat";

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
  if (kind === "flat") {
    // Slim feather-light ribbon strip for delicate wispy locks & anime bangs
    return [
      { x: -0.5, z: 0.0, u: 0.0 },
      { x: 0.0, z: 0.22, u: 0.5 },
      { x: 0.5, z: 0.0, u: 1.0 },
      { x: 0.0, z: -0.18, u: 0.5 },
      { x: -0.5, z: 0.0, u: 0.0 },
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

/** Computes smooth root-to-tip width & thickness envelope staying lush over crown/forehead before crisp V-tips. */
function computeTaperScale(t: number, taper: number): { wMul: number; dMul: number } {
  const rootBlend = t < 0.18 ? 1.2 - (t / 0.18) * 0.14 : 1.06;
  const tipT = Math.max(0, (t - 0.5) / 0.5);
  const wMul = Math.max(0.0, rootBlend * Math.pow(1 - tipT, 0.62 + taper * 0.68));
  const dMul = Math.max(0.0, Math.pow(1 - Math.max(0, (t - 0.32) / 0.68), 0.68 + taper * 0.62));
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
 * Generates procedural multi-strand hair locks distributed across a VRoid 3D Hair Guide
 * with 2-tier VRoid depth layering (full inner volume + sculpted outer framing locks).
 * Deterministic via seeded PRNG; supports skipping `excludedIds` without shifting remaining seeds.
 */
export function generateProceduralStrandsForGuide(
  guide: HairGuideConfig,
  params: ProceduralHairParams,
  ellipsoid: [number, number, number],
  excludedIds?: ReadonlySet<string>,
  sculptingCage?: SculptingCageConfig,
): HairStrandData[] {
  if (!guide.visible || params.strandCount <= 0) return [];
  const cage = sculptingCage ?? DEFAULT_SCULPTING_CAGE;
  const cageHeightDelta = cage.heightOffset - DEFAULT_SCULPTING_CAGE.heightOffset;
  const cageRadialDelta = cage.radialOffset - DEFAULT_SCULPTING_CAGE.radialOffset;
  const cageLenScale = Math.max(0.35, cage.length / Math.max(0.2, DEFAULT_SCULPTING_CAGE.length));
  const cageFlareDelta = cage.flare - DEFAULT_SCULPTING_CAGE.flare;
  const cageInwardDelta = cage.curveInward - DEFAULT_SCULPTING_CAGE.curveInward;
  const applyCageToGuide = guide.group !== "ahoge";

  const rand = seededRandom(params.seed);
  const count = Math.max(1, Math.min(36, Math.round(params.strandCount)));
  const out: HairStrandData[] = [];

  for (let s = 0; s < count; s++) {
    const baseFrac = count === 1 ? 0.5 : s / (count - 1);
    const jitterU = (rand() - 0.5) * (1 / Math.max(2, count)) * (1 - params.clumping * 0.65);
    const uFrac = Math.max(0.03, Math.min(0.97, baseFrac + jitterU));

    // Advance PRNG deterministically BEFORE exclusion check so popped-out locks never shift siblings
    const isOuterTier = s % 2 === 1 && count > 2 && guide.group !== "ahoge";
    const lenJitter = isOuterTier ? 0.86 + rand() * 0.26 : 0.88 + rand() * 0.18;
    const widthJitter = isOuterTier ? 0.78 + rand() * 0.28 : 1.12 + rand() * 0.22;
    const wavePhase = rand() * Math.PI * 2;
    const layerJitter = (rand() - 0.5) * 0.016;
    const twistJitter = (rand() - 0.5) * 14;

    const strandId = `proc-${guide.id}-${s}`;
    if (excludedIds?.has(strandId)) {
      continue;
    }

    const layerRadialLift = (isOuterTier ? 0.04 : 0.014) + layerJitter;
    const fanDir = (uFrac - 0.5) * 2; // -1..+1 lateral crown-part radiation

    const ptCount = 7;
    const pts: [number, number, number][] = [];
    let rootAnchorY = 0;
    for (let k = 0; k < ptCount; k++) {
      const t = k / (ptCount - 1);
      const vEval = Math.min(1, t * lenJitter);
      // Slight crown-part clumping near root & subtle separation toward tips
      const clumpedU = uFrac + (0.5 - uFrac) * params.clumping * 0.16 * (1 - t);
      const p = evaluateGuideSurfacePoint(guide, clumpedU, vEval, ellipsoid, 1);
      if (k === 0) rootAnchorY = p.y;

      const az = Math.atan2(p.x, p.z);
      const tanX = Math.cos(az);
      const tanZ = -Math.sin(az);
      const wave =
        Math.sin(t * Math.PI * params.curlFrequency + wavePhase) * params.curlAmplitude * t;
      const partSpread =
        fanDir * (guide.group === "bangs" ? 0.022 : 0.014) * t * (1 - params.clumping * 0.5);

      p.x += tanX * (wave + partSpread);
      p.z += tanZ * (wave + partSpread);

      const radDir = new THREE.Vector3(p.x, Math.max(0, p.y) * 0.45, p.z);
      if (radDir.lengthSq() > 1e-6) {
        radDir.normalize();
        p.addScaledVector(radDir, layerRadialLift * (0.28 + 0.72 * t));
      }

      if (applyCageToGuide) {
        p.y += cageHeightDelta * (1 - 0.35 * t);
        if (Math.abs(cageLenScale - 1) > 1e-3 && t > 0) {
          p.y = rootAnchorY + (p.y - rootAnchorY) * cageLenScale;
        }
        const horizLen = Math.hypot(p.x, p.z);
        if (horizLen > 1e-5) {
          const hx = p.x / horizLen;
          const hz = p.z / horizLen;
          const shiftR =
            cageRadialDelta * (0.35 + 0.65 * t) +
            cageFlareDelta * Math.pow(t, 1.45) -
            cageInwardDelta * Math.pow(t, 2.0) * 0.72;
          p.x += hx * shiftR;
          p.z += hz * shiftR;
        }
      }

      if (guide.group !== "ahoge") {
        projectPointOutsideScalp(p, ellipsoid, Math.max(0.052, guide.radialOffset * 0.78), p);
      }

      pts.push([Number(p.x.toFixed(4)), Number(p.y.toFixed(4)), Number(p.z.toFixed(4))]);
    }

    out.push({
      id: strandId,
      name: `${guide.group.toUpperCase()} Lock ${s + 1}`,
      group: guide.group,
      source: "procedural",
      visible: true,
      mirrorX: guide.mirrorX,
      crossSection:
        guide.group === "ahoge"
          ? params.crossSection
          : isOuterTier
            ? params.crossSection === "crescent" || params.crossSection === "flat"
              ? "diamond"
              : params.crossSection
            : "crescent",
      width: Number((params.width * widthJitter).toFixed(4)),
      thickness: isOuterTier ? Number((params.thickness * 0.92).toFixed(4)) : params.thickness,
      taper: isOuterTier ? Math.min(1, params.taper + 0.04) : params.taper,
      twistDeg: params.twistDeg + twistJitter,
      points: pts,
    });
  }

  return out;
}

/**
 * Inserts a smooth Catmull-Rom midpoint into an editable strand's spline (up to 14 points).
 */
export function insertStrandControlPoint(
  strand: HairStrandData,
  afterIndex?: number,
): HairStrandData {
  if (strand.points.length >= 14 || strand.points.length < 2) return strand;
  const vecs = strand.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));

  let splitIdx =
    typeof afterIndex === "number" && afterIndex >= 0 && afterIndex < vecs.length - 1
      ? afterIndex
      : -1;
  if (splitIdx < 0) {
    let bestLen = -1;
    for (let i = 0; i < vecs.length - 1; i++) {
      const len = vecs[i]!.distanceToSquared(vecs[i + 1]!);
      if (len > bestLen) {
        bestLen = len;
        splitIdx = i;
      }
    }
  }
  if (splitIdx < 0) splitIdx = 0;

  const curve = new THREE.CatmullRomCurve3(vecs, false, "centripetal");
  const uMid = (splitIdx + 0.5) / Math.max(1, vecs.length - 1);
  const midPt = curve.getPoint(Math.max(0.01, Math.min(0.99, uMid)));

  const nextPts = strand.points.map((p) => [...p] as [number, number, number]);
  nextPts.splice(splitIdx + 1, 0, [
    Number(midPt.x.toFixed(4)),
    Number(midPt.y.toFixed(4)),
    Number(midPt.z.toFixed(4)),
  ]);
  return { ...strand, points: nextPts };
}

/**
 * Removes an interior control point from an editable strand while preserving root, tip, and at least 3 points.
 */
export function removeStrandControlPoint(
  strand: HairStrandData,
  pointIndex?: number,
): HairStrandData {
  if (strand.points.length <= 3) return strand;
  let targetIdx =
    typeof pointIndex === "number" ? pointIndex : Math.floor(strand.points.length / 2);
  targetIdx = Math.max(1, Math.min(strand.points.length - 2, targetIdx));
  const nextPts = strand.points.filter((_, idx) => idx !== targetIdx);
  return { ...strand, points: nextPts };
}

/**
 * Applies a Laplacian smoothing pass across interior spline control points while keeping the scalp root anchored.
 */
export function smoothStrandPoints(
  strand: HairStrandData,
  ellipsoid: [number, number, number],
  strength = 0.45,
): HairStrandData {
  if (strand.points.length <= 2) return strand;
  const k = Math.max(0.05, Math.min(0.95, strength));
  const nextPts: [number, number, number][] = strand.points.map((p, idx) => {
    if (idx === 0 || idx === strand.points.length - 1) {
      return [p[0], p[1], p[2]];
    }
    const prev = strand.points[idx - 1]!;
    const next = strand.points[idx + 1]!;
    const avgX = (prev[0] + next[0]) * 0.5;
    const avgY = (prev[1] + next[1]) * 0.5;
    const avgZ = (prev[2] + next[2]) * 0.5;
    const v = new THREE.Vector3(
      p[0] + (avgX - p[0]) * k,
      p[1] + (avgY - p[1]) * k,
      p[2] + (avgZ - p[2]) * k,
    );
    if (strand.group !== "ahoge") {
      projectPointOutsideScalp(v, ellipsoid, 0.03, v);
    }
    return [Number(v.x.toFixed(4)), Number(v.y.toFixed(4)), Number(v.z.toFixed(4))];
  });
  return { ...strand, points: nextPts };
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
