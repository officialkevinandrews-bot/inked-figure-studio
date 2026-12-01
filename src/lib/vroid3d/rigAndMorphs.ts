import * as THREE from "three";
import { canonicalBoneName } from "../rig";
import { findHeadBoneIndex } from "./modelInspector";
import type { BodySliderState, FaceMorphState } from "./projectState";

export type MorphKey = keyof FaceMorphState;

export const PROCEDURAL_MORPH_KEYS: MorphKey[] = [
  "jawWidth",
  "chinPointiness",
  "cheekFullness",
  "headWidth",
  "faceLength",
];

type AxisKey = "x" | "y" | "z";

interface BoneRestState {
  bone: THREE.Bone;
  restPosition: THREE.Vector3;
  restQuaternion: THREE.Quaternion;
  restScale: THREE.Vector3;
  /** Local primary axis along which this bone extends toward its primary child. */
  lengthAxis: AxisKey;
  /** Local lateral axis (for shoulders / clavicles). */
  lateralDir: THREE.Vector3;
}

export interface RigAndMorphController {
  root: THREE.Object3D;
  primaryMesh: THREE.Mesh | null;
  restRootPosition: THREE.Vector3;
  restRootScale: THREE.Vector3;
  bonesByCanonical: Map<string, BoneRestState>;
  restLowestFootY: number;
  installedMorphs: MorphKey[];
  headBoneName: string | null;
}

function getSkinComponent(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  index: number,
  comp: number,
): number {
  if (comp === 0) return attr.getX(index);
  if (comp === 1) return attr.getY(index);
  if (comp === 2) return attr.getZ(index);
  return attr.getW(index);
}

function detectLengthAxis(bone: THREE.Bone, preferredChild?: THREE.Bone): AxisKey {
  const child =
    preferredChild ??
    (bone.children.find((c) => (c as THREE.Bone).isBone) as THREE.Bone | undefined);
  if (!child) return "y";
  const ax = Math.abs(child.position.x);
  const ay = Math.abs(child.position.y);
  const az = Math.abs(child.position.z);
  if (ax >= ay && ax >= az && ax > 1e-4) return "x";
  if (az >= ax && az >= ay && az > 1e-4) return "z";
  return "y";
}

function makeAxisScale(
  lengthAxis: AxisKey,
  lengthScale: number,
  radialScale: number,
): THREE.Vector3 {
  if (lengthAxis === "x") return new THREE.Vector3(lengthScale, radialScale, radialScale);
  if (lengthAxis === "z") return new THREE.Vector3(radialScale, radialScale, lengthScale);
  return new THREE.Vector3(radialScale, lengthScale, radialScale);
}

function measureLowestFootWorldY(
  root: THREE.Object3D,
  bonesByCanonical: Map<string, BoneRestState>,
): number {
  root.updateMatrixWorld(true);
  const footKeys = ["LeftToeBase", "RightToeBase", "LeftFoot", "RightFoot"];
  let minY = Infinity;
  const v = new THREE.Vector3();
  for (const k of footKeys) {
    const entry = bonesByCanonical.get(k);
    if (entry) {
      entry.bone.getWorldPosition(v);
      if (v.y < minY) minY = v.y;
    }
  }
  if (Number.isFinite(minY)) return minY;
  const box = new THREE.Box3().setFromObject(root);
  return box.min.y;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Installs additive procedural GPU morph targets scoped strictly to head-weighted vertices:
 * `jawWidth`, `chinPointiness`, `cheekFullness`, `headWidth`, and `faceLength`.
 * Computes anatomical displacements in normalized model space (metres), then maps deltas back
 * into mesh-local bind space so both cm-scaled FBX and m-scaled GLB models deform identically.
 */
export function installProceduralFaceMorphs(
  mesh: THREE.Mesh,
  root: THREE.Object3D,
): { installed: MorphKey[]; headBoneName: string | null } {
  root.updateMatrixWorld(true);
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  if (!pos || pos.count === 0) {
    return { installed: [], headBoneName: null };
  }

  const skinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh ? (mesh as THREE.SkinnedMesh) : null;
  const headInfo = skinned ? findHeadBoneIndex(skinned) : { index: -1, name: null, bone: null };
  const neckIdx = skinned?.skeleton
    ? skinned.skeleton.bones.findIndex((b) => canonicalBoneName(b.name) === "Neck")
    : -1;

  const si = geo.attributes.skinIndex;
  const sw = geo.attributes.skinWeight;
  const rootBox = new THREE.Box3().setFromObject(root);
  const rootHeight = Math.max(0.1, rootBox.max.y - rootBox.min.y);

  const vertCount = pos.count;
  const worldPos = new Float32Array(vertCount * 3);
  const headBlend = new Float32Array(vertCount);
  const vTmp = new THREE.Vector3();

  let minHX = Infinity;
  let maxHX = -Infinity;
  let minHY = Infinity;
  let maxHY = -Infinity;
  let minHZ = Infinity;
  let maxHZ = -Infinity;
  let headCount = 0;

  const headBoneWorldY = headInfo.bone
    ? headInfo.bone.getWorldPosition(new THREE.Vector3()).y
    : rootBox.max.y - rootHeight * 0.14;

  for (let i = 0; i < vertCount; i++) {
    vTmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(mesh.matrixWorld);
    worldPos[i * 3] = vTmp.x;
    worldPos[i * 3 + 1] = vTmp.y;
    worldPos[i * 3 + 2] = vTmp.z;

    let blend = 0;
    if (headInfo.index >= 0 && si && sw) {
      let hw = 0;
      let nw = 0;
      for (let k = 0; k < 4; k++) {
        const bi = getSkinComponent(si, i, k);
        const w = getSkinComponent(sw, i, k);
        if (bi === headInfo.index) hw += w;
        else if (bi === neckIdx) nw += w;
      }
      // Strictly fade out along the neck/jaw transition so throat vertices never deform
      const yFade = smoothstep(headBoneWorldY - 0.005, headBoneWorldY + 0.032, vTmp.y);
      blend = smoothstep(0.42, 0.92, hw - nw * 0.2) * yFade;
      if (hw < 0.35) blend = 0;
    } else {
      const yFrac = (vTmp.y - (rootBox.max.y - rootHeight * 0.14)) / (rootHeight * 0.14);
      blend = smoothstep(0.08, 0.38, yFrac);
    }

    headBlend[i] = blend;
    if (blend > 0.35) {
      headCount++;
      if (vTmp.x < minHX) minHX = vTmp.x;
      if (vTmp.x > maxHX) maxHX = vTmp.x;
      if (vTmp.y < minHY) minHY = vTmp.y;
      if (vTmp.y > maxHY) maxHY = vTmp.y;
      if (vTmp.z < minHZ) minHZ = vTmp.z;
      if (vTmp.z > maxHZ) maxHZ = vTmp.z;
    }
  }

  if (headCount < 12) {
    return { installed: [], headBoneName: headInfo.name };
  }

  const cx = (minHX + maxHX) * 0.5;
  const cy = (minHY + maxHY) * 0.5;
  const cz = (minHZ + maxHZ) * 0.5;
  const halfX = Math.max(0.03, (maxHX - minHX) * 0.5);
  const halfY = Math.max(0.04, (maxHY - minHY) * 0.5);
  const halfZ = Math.max(0.03, (maxHZ - minHZ) * 0.5);

  // Inverse 3x3 linear transform from normalized model-space delta -> mesh-local bind delta
  const invWorldMat4 = mesh.matrixWorld.clone().invert();
  const invLinear = new THREE.Matrix3().setFromMatrix4(invWorldMat4);
  const deltaLocal = new THREE.Vector3();

  const buffers: Record<MorphKey, Float32Array> = {
    jawWidth: new Float32Array(vertCount * 3),
    chinPointiness: new Float32Array(vertCount * 3),
    cheekFullness: new Float32Array(vertCount * 3),
    headWidth: new Float32Array(vertCount * 3),
    faceLength: new Float32Array(vertCount * 3),
  };

  for (let i = 0; i < vertCount; i++) {
    const hb = headBlend[i]!;
    if (hb <= 1e-4) continue;

    const wx = worldPos[i * 3]!;
    const wy = worldPos[i * 3 + 1]!;
    const wz = worldPos[i * 3 + 2]!;

    // Normalized head-local coordinates in roughly [-1..+1]
    const rx = (wx - cx) / halfX;
    const ry = (wy - cy) / halfY;
    const rz = (wz - cz) / halfZ;
    const absRx = Math.abs(rx);
    const signX = rx >= 0 ? 1 : -1;

    // Proportional radial envelope prevents narrow chin/mouth areas from ever collapsing or crossing X=0
    const radialScale = Math.min(1, absRx);

    // 1. Jaw Width: subtly widens/narrows lower jawline (sculpted VRoid range ±8mm per side)
    {
      const yBell = Math.exp(-Math.pow((ry + 0.56) / 0.32, 2));
      const zMask = smoothstep(-0.45, 0.2, rz);
      const xMask = smoothstep(0.18, 0.6, absRx);
      const weight = hb * yBell * zMask * xMask * radialScale;
      if (weight > 1e-4) {
        deltaLocal.set(signX * 0.009 * weight, 0, 0.0015 * weight).applyMatrix3(invLinear);
        buffers.jawWidth[i * 3] = deltaLocal.x;
        buffers.jawWidth[i * 3 + 1] = deltaLocal.y;
        buffers.jawWidth[i * 3 + 2] = deltaLocal.z;
      }
    }

    // 2. Chin Pointiness: clean anime V-chin taper (subtle ±6.5mm vertical/forward + gentle side taper)
    {
      const yChin = Math.exp(-Math.pow((ry + 0.84) / 0.25, 2));
      const zFront = smoothstep(0.05, 0.58, rz);
      const centerPeak = Math.exp(-Math.pow(absRx / 0.3, 2));
      const sideTaper = smoothstep(0.2, 0.52, absRx) * (1 - smoothstep(0.62, 0.95, absRx));
      const wTip = hb * yChin * zFront * centerPeak;
      const wSide = hb * yChin * zFront * sideTaper * radialScale;
      if (wTip > 1e-4 || wSide > 1e-4) {
        const dx = -signX * 0.0045 * wSide;
        const dy = -0.0065 * wTip;
        const dz = 0.005 * wTip;
        deltaLocal.set(dx, dy, dz).applyMatrix3(invLinear);
        buffers.chinPointiness[i * 3] = deltaLocal.x;
        buffers.chinPointiness[i * 3 + 1] = deltaLocal.y;
        buffers.chinPointiness[i * 3 + 2] = deltaLocal.z;
      }
    }

    // 3. Cheek Fullness: natural sculpted-to-soft mid-cheek volume (±7mm)
    {
      const yCheek = Math.exp(-Math.pow((ry + 0.2) / 0.28, 2));
      const xCheek = Math.exp(-Math.pow((absRx - 0.58) / 0.3, 2));
      const zCheek = smoothstep(-0.15, 0.38, rz);
      const weight = hb * yCheek * xCheek * zCheek * radialScale;
      if (weight > 1e-4) {
        deltaLocal
          .set(signX * 0.007 * weight, -0.001 * weight, 0.005 * weight)
          .applyMatrix3(invLinear);
        buffers.cheekFullness[i * 3] = deltaLocal.x;
        buffers.cheekFullness[i * 3 + 1] = deltaLocal.y;
        buffers.cheekFullness[i * 3 + 2] = deltaLocal.z;
      }
    }

    // 4. Head Width: clean horizontal cranial/facial breadth (±9mm)
    {
      const yFade = smoothstep(-0.98, -0.45, ry);
      const weight = hb * yFade;
      if (weight > 1e-4) {
        deltaLocal.set(rx * 0.0095 * weight, 0, 0).applyMatrix3(invLinear);
        buffers.headWidth[i * 3] = deltaLocal.x;
        buffers.headWidth[i * 3 + 1] = deltaLocal.y;
        buffers.headWidth[i * 3 + 2] = deltaLocal.z;
      }
    }

    // 5. Face Length: smooth vertical elongation of lower face (±8mm)
    {
      const lowerMask = 1 - smoothstep(-0.12, 0.42, ry);
      const neckSafe = smoothstep(-1.02, -0.6, ry);
      const zMask = smoothstep(-0.35, 0.25, rz);
      const weight = hb * lowerMask * neckSafe * zMask;
      if (weight > 1e-4) {
        deltaLocal.set(0, -0.008 * weight, 0).applyMatrix3(invLinear);
        buffers.faceLength[i * 3] = deltaLocal.x;
        buffers.faceLength[i * 3 + 1] = deltaLocal.y;
        buffers.faceLength[i * 3 + 2] = deltaLocal.z;
      }
    }
  }

  // Append cleanly to existing morphAttributes (or initialize new array) using relative additive offsets
  geo.morphTargetsRelative = true;
  const existingPos = geo.morphAttributes.position ? [...geo.morphAttributes.position] : [];
  const existingNames = new Set(existingPos.map((a) => a.name));

  for (const key of PROCEDURAL_MORPH_KEYS) {
    const attr = new THREE.Float32BufferAttribute(buffers[key], 3);
    attr.name = key;
    if (existingNames.has(key)) {
      const idx = existingPos.findIndex((a) => a.name === key);
      existingPos[idx] = attr;
    } else {
      existingPos.push(attr);
    }
  }

  geo.morphAttributes.position = existingPos;
  mesh.updateMorphTargets();

  return { installed: [...PROCEDURAL_MORPH_KEYS], headBoneName: headInfo.name };
}

/**
 * Captures the rest-pose snapshot of the Mixamo skeleton and installs runtime procedural head morphs.
 */
export function createRigAndMorphController(
  root: THREE.Object3D,
  primaryMesh: THREE.Mesh | null,
): RigAndMorphController {
  root.updateMatrixWorld(true);

  const bonesByCanonical = new Map<string, BoneRestState>();
  const allBonesByCanonRaw = new Map<string, THREE.Bone>();

  root.traverse((o) => {
    if ((o as THREE.Bone).isBone) {
      const bone = o as THREE.Bone;
      const canon = canonicalBoneName(bone.name);
      if (canon && !allBonesByCanonRaw.has(canon)) {
        allBonesByCanonRaw.set(canon, bone);
      }
    }
  });

  const childPreference: Record<string, string> = {
    LeftArm: "LeftForeArm",
    LeftForeArm: "LeftHand",
    RightArm: "RightForeArm",
    RightForeArm: "RightHand",
    LeftUpLeg: "LeftLeg",
    LeftLeg: "LeftFoot",
    RightUpLeg: "RightLeg",
    RightLeg: "RightFoot",
    LeftShoulder: "LeftArm",
    RightShoulder: "RightArm",
    Spine: "Spine1",
    Spine1: "Spine2",
    Spine2: "Neck",
    Neck: "Head",
  };

  allBonesByCanonRaw.forEach((bone, canon) => {
    const prefName = childPreference[canon];
    const prefChild = prefName ? allBonesByCanonRaw.get(prefName) : undefined;
    const lengthAxis = detectLengthAxis(bone, prefChild);

    // Compute bone-local lateral unit vector toward child arm for clean clavicle width adjustment
    const lateralDir = new THREE.Vector3(canon.startsWith("Left") ? 1 : -1, 0, 0);
    if (prefChild && prefChild.position.lengthSq() > 1e-6) {
      lateralDir.copy(prefChild.position).normalize();
    }

    bonesByCanonical.set(canon, {
      bone,
      restPosition: bone.position.clone(),
      restQuaternion: bone.quaternion.clone(),
      restScale: bone.scale.clone(),
      lengthAxis,
      lateralDir,
    });
  });

  const restLowestFootY = measureLowestFootWorldY(root, bonesByCanonical);

  let installedMorphs: MorphKey[] = [];
  let headBoneName: string | null = null;
  if (primaryMesh) {
    const morphRes = installProceduralFaceMorphs(primaryMesh, root);
    installedMorphs = morphRes.installed;
    headBoneName = morphRes.headBoneName;
  }

  return {
    root,
    primaryMesh,
    restRootPosition: root.position.clone(),
    restRootScale: root.scale.clone(),
    bonesByCanonical,
    restLowestFootY,
    installedMorphs,
    headBoneName,
  };
}

function resetBoneToRest(entry: BoneRestState | undefined): void {
  if (!entry) return;
  entry.bone.position.copy(entry.restPosition);
  entry.bone.scale.copy(entry.restScale);
}

/**
 * Applies body proportion sliders via Mixamo skeleton bones using child counter-scaling so
 * hands, feet, and head stay cleanly proportioned and feet remain anchored on Y = 0.
 */
export function applyBodySliders(
  controller: RigAndMorphController,
  sliders: BodySliderState,
): void {
  const { root, restRootPosition, restRootScale, bonesByCanonical } = controller;

  // 1. Restore all controlled bones & root transforms to exact bind rest state first (100% lossless!)
  root.scale.copy(restRootScale).multiplyScalar(sliders.height);
  root.position.copy(restRootPosition);
  bonesByCanonical.forEach((entry) => resetBoneToRest(entry));

  const get = (canon: string) => bonesByCanonical.get(canon);

  // 2. Chest / Torso Scale (smoothly distributed across Spine -> Spine1 -> Spine2 for organic taper)
  const chest = sliders.chestScale;
  const shoulderW = sliders.shoulderWidth;

  const spine0X = 1 + (chest - 1) * 0.3;
  const spine0Z = 1 + (chest - 1) * 0.32;
  const cum1X = 1 + (chest - 1) * 0.62;
  const cum1Z = 1 + (chest - 1) * 0.65;
  const cumChestX = (1 + (chest - 1) * 0.85) * (1 + (shoulderW - 1) * 0.32);
  const cumChestZ = 1 + (chest - 1) * 0.82;

  const spine0 = get("Spine");
  if (spine0) {
    spine0.bone.scale.set(
      spine0.restScale.x * spine0X,
      spine0.restScale.y,
      spine0.restScale.z * spine0Z,
    );
  }

  const spine1 = get("Spine1");
  if (spine1) {
    const s1x = cum1X / (spine0 ? spine0X : 1);
    const s1z = cum1Z / (spine0 ? spine0Z : 1);
    spine1.bone.scale.set(spine1.restScale.x * s1x, spine1.restScale.y, spine1.restScale.z * s1z);
  }

  const spine2 = get("Spine2");
  if (spine2) {
    const parentX = spine1 ? cum1X : spine0 ? spine0X : 1;
    const parentZ = spine1 ? cum1Z : spine0 ? spine0Z : 1;
    spine2.bone.scale.set(
      spine2.restScale.x * (cumChestX / parentX),
      spine2.restScale.y,
      spine2.restScale.z * (cumChestZ / parentZ),
    );
  }

  // 3. Neck & Head (counter-scale torso expansion on Neck, apply pure uniform Head Scale on Head)
  const invChestX = 1 / Math.max(0.35, cumChestX);
  const invChestZ = 1 / Math.max(0.35, cumChestZ);

  const neck = get("Neck");
  if (neck) {
    neck.bone.scale.set(
      neck.restScale.x * invChestX,
      neck.restScale.y,
      neck.restScale.z * invChestZ,
    );
  }

  const head = get("Head");
  if (head) {
    // If Neck was missing on a custom rig, apply torso counter-scale directly on Head
    const hs = sliders.headScale;
    const cx = neck ? hs : hs * invChestX;
    const cz = neck ? hs : hs * invChestZ;
    head.bone.scale.set(head.restScale.x * cx, head.restScale.y * hs, head.restScale.z * cz);
  }

  // 4. Shoulders + Arms (Shoulder width shifts clavicle cleanly without pinching deltoids;
  //    Arm length/thickness scales UpperArm, inherited cleanly by ForeArm, counter-scaled on Hand!)
  const armL = sliders.armLength;
  const armT = sliders.armThickness;
  const shoulderSpan = 1 + (shoulderW - 1) * 0.35;

  for (const side of ["Left", "Right"] as const) {
    const sh = get(`${side}Shoulder`);
    const arm = get(`${side}Arm`);
    const fore = get(`${side}ForeArm`);
    const hand = get(`${side}Hand`);

    let armParentInv = new THREE.Vector3(invChestX, 1, invChestZ);

    if (sh) {
      const shLenScale = makeAxisScale(sh.lengthAxis, shoulderSpan, 1);
      // Counter-scale inherited chest width while gently extending clavicle breadth
      sh.bone.scale.set(
        sh.restScale.x * invChestX * shLenScale.x,
        sh.restScale.y * shLenScale.y,
        sh.restScale.z * invChestZ * shLenScale.z,
      );
      const shiftMag = sh.restPosition.length() * (shoulderW - 1) * 0.18;
      if (shiftMag !== 0) {
        sh.bone.position.copy(sh.restPosition).addScaledVector(sh.lateralDir, shiftMag);
      }
      armParentInv = new THREE.Vector3(
        1 / Math.max(0.35, shLenScale.x),
        1 / Math.max(0.35, shLenScale.y),
        1 / Math.max(0.35, shLenScale.z),
      );
    }

    if (arm) {
      const armScale = makeAxisScale(arm.lengthAxis, armL, armT);
      arm.bone.scale.set(
        arm.restScale.x * armParentInv.x * armScale.x,
        arm.restScale.y * armParentInv.y * armScale.y,
        arm.restScale.z * armParentInv.z * armScale.z,
      );

      // ForeArm inherits exact (armL, armT) from Arm -> stays at restScale to avoid squared distortion!
      if (fore) {
        fore.bone.scale.copy(fore.restScale);
      }

      // Hand counter-scales back to exact 1:1 natural proportion!
      if (hand) {
        const invArm = makeAxisScale(
          arm.lengthAxis,
          1 / Math.max(0.35, armL),
          1 / Math.max(0.35, armT),
        );
        hand.bone.scale.set(
          hand.restScale.x * invArm.x,
          hand.restScale.y * invArm.y,
          hand.restScale.z * invArm.z,
        );
      }
    }
  }

  // 5. Legs (Leg length/thickness scales UpLeg, inherited cleanly by Shin, counter-scaled on Foot!)
  const legL = sliders.legLength;
  const legT = sliders.legThickness;

  for (const side of ["Left", "Right"] as const) {
    const upLeg = get(`${side}UpLeg`);
    const leg = get(`${side}Leg`);
    const foot = get(`${side}Foot`);

    if (upLeg) {
      const legScale = makeAxisScale(upLeg.lengthAxis, legL, legT);
      upLeg.bone.scale.set(
        upLeg.restScale.x * legScale.x,
        upLeg.restScale.y * legScale.y,
        upLeg.restScale.z * legScale.z,
      );

      if (leg) {
        leg.bone.scale.copy(leg.restScale);
      }

      if (foot) {
        const invLeg = makeAxisScale(
          upLeg.lengthAxis,
          1 / Math.max(0.35, legL),
          1 / Math.max(0.35, legT),
        );
        foot.bone.scale.set(
          foot.restScale.x * invLeg.x,
          foot.restScale.y * invLeg.y,
          foot.restScale.z * invLeg.z,
        );
      }
    }
  }

  // 6. Re-anchor character feet cleanly to studio ground Y = 0
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const sm = o as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh && sm.skeleton) sm.skeleton.update();
  });

  const currentFootY = measureLowestFootWorldY(root, bonesByCanonical);
  // Foot sole clearance below the ankle/toe joint scales with overall height
  const targetFootY = controller.restLowestFootY * sliders.height;
  const deltaY = currentFootY - targetFootY;
  if (Math.abs(deltaY) > 1e-5) {
    root.position.y -= deltaY;
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh && sm.skeleton) sm.skeleton.update();
    });
  }
}

/**
 * Drives the installed GPU morph target weights cleanly in [-1 .. +1].
 */
export function applyFaceMorphs(controller: RigAndMorphController, morphs: FaceMorphState): void {
  const mesh = controller.primaryMesh;
  if (!mesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
  for (const key of PROCEDURAL_MORPH_KEYS) {
    const idx = mesh.morphTargetDictionary[key];
    if (typeof idx === "number" && idx >= 0 && idx < mesh.morphTargetInfluences.length) {
      mesh.morphTargetInfluences[idx] = Math.max(-1, Math.min(1, morphs[key]));
    }
  }
}

/**
 * Applies a temporary Head Motion Test rotation relative to the Head bone's bind quaternion
 * so Phase 2 spring/wind hair physics responsiveness can be previewed cleanly.
 */
export function applyHeadTestRotation(
  controller: RigAndMorphController,
  deltaQuat: THREE.Quaternion,
): void {
  const headEntry = controller.bonesByCanonical.get("Head");
  if (!headEntry) return;
  headEntry.bone.quaternion.copy(headEntry.restQuaternion).multiply(deltaQuat);
  controller.root.updateMatrixWorld(true);
  controller.root.traverse((o) => {
    const sm = o as THREE.SkinnedMesh;
    if (sm.isSkinnedMesh && sm.skeleton) sm.skeleton.update();
  });
}
