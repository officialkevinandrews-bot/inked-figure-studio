import * as THREE from "three";
import type { RigAndMorphController } from "./rigAndMorphs";

export type PosePresetId =
  | "t-pose"
  | "a-pose"
  | "idle-breathe"
  | "hero-stance"
  | "action-ready"
  | "greeting-wave"
  | "casual-hip";

export type VisemeId = "neutral" | "A" | "I" | "U" | "E" | "O";

export interface JointAdjustmentState {
  headPitchDeg: number;
  headYawDeg: number;
  headRollDeg: number;
  spineLeanDeg: number;
  leftShoulderRaiseDeg: number;
  rightShoulderRaiseDeg: number;
}

export interface AnimationPreviewState {
  posePreset: PosePresetId;
  playing: boolean;
  speed: number;
  autoBlink: boolean;
  viseme: VisemeId;
  lookAtCamera: boolean;
  jointAdjustments: JointAdjustmentState;
}

export interface PerformanceMetrics {
  fps: number;
  drawCalls: number;
  triangles: number;
}

export interface PosePresetSpec {
  id: PosePresetId;
  label: string;
  description: string;
}

export const POSE_PRESETS: PosePresetSpec[] = [
  { id: "t-pose", label: "T-Pose", description: "Mixamo bind rest pose" },
  { id: "a-pose", label: "A-Pose", description: "Relaxed VRoid/character neutral" },
  { id: "idle-breathe", label: "Idle Breathe", description: "Natural subtle chest & sway loop" },
  { id: "hero-stance", label: "Hero Stance", description: "Confident diagonal chest & arms" },
  { id: "action-ready", label: "Action Ready", description: "Guarded combat crouch & twist" },
  { id: "greeting-wave", label: "Wave", description: "Friendly raised right-hand wave" },
  { id: "casual-hip", label: "Hip Rest", description: "Weight shifted with hand on hip" },
];

export const VISEME_OPTIONS: Array<{ id: VisemeId; label: string }> = [
  { id: "neutral", label: "Off" },
  { id: "A", label: "A" },
  { id: "I", label: "I" },
  { id: "U", label: "U" },
  { id: "E", label: "E" },
  { id: "O", label: "O" },
];

export function createDefaultJointAdjustments(): JointAdjustmentState {
  return {
    headPitchDeg: 0,
    headYawDeg: 0,
    headRollDeg: 0,
    spineLeanDeg: 0,
    leftShoulderRaiseDeg: 0,
    rightShoulderRaiseDeg: 0,
  };
}

export function createDefaultAnimationState(): AnimationPreviewState {
  return {
    posePreset: "a-pose",
    playing: true,
    speed: 1.0,
    autoBlink: true,
    viseme: "neutral",
    lookAtCamera: false,
    jointAdjustments: createDefaultJointAdjustments(),
  };
}

const DEG2RAD = Math.PI / 180;
const _eulerTmp = new THREE.Euler(0, 0, 0, "XYZ");
const _quatDelta = new THREE.Quaternion();
const _pA = new THREE.Vector3();
const _pB = new THREE.Vector3();
const _curDir = new THREE.Vector3();
const _targetDir = new THREE.Vector3();
const _worldDelta = new THREE.Quaternion();
const _parentWorldQ = new THREE.Quaternion();
const _parentInvQ = new THREE.Quaternion();
const _localDelta = new THREE.Quaternion();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _raiseAxis = new THREE.Vector3();

function addBoneEulerOffset(
  rigCtrl: RigAndMorphController,
  canonical: string,
  rxDeg: number,
  ryDeg: number,
  rzDeg: number,
): void {
  const entry = rigCtrl.bonesByCanonical.get(canonical);
  if (!entry) return;
  _eulerTmp.set(rxDeg * DEG2RAD, ryDeg * DEG2RAD, rzDeg * DEG2RAD, "XYZ");
  _quatDelta.setFromEuler(_eulerTmp);
  entry.bone.quaternion.multiply(_quatDelta);
}

/**
 * Rotates `canonical` so the vector pointing to `childCanonical` aligns with `targetWorldDir`
 * in character world space, working identically across Mixamo GLB & FBX bone roll conventions.
 */
function aimBoneTowardWorldDirection(
  rigCtrl: RigAndMorphController,
  canonical: string,
  childCanonical: string,
  dirX: number,
  dirY: number,
  dirZ: number,
): void {
  const entry = rigCtrl.bonesByCanonical.get(canonical);
  const child = rigCtrl.bonesByCanonical.get(childCanonical);
  if (!entry || !child || !entry.bone.parent) return;

  entry.bone.parent.updateWorldMatrix(true, true);
  entry.bone.getWorldPosition(_pA);
  child.bone.getWorldPosition(_pB);
  _curDir.subVectors(_pB, _pA);
  if (_curDir.lengthSq() < 1e-8) return;
  _curDir.normalize();

  _targetDir.set(dirX, dirY, dirZ).normalize();
  _worldDelta.setFromUnitVectors(_curDir, _targetDir);

  entry.bone.parent.getWorldQuaternion(_parentWorldQ);
  _parentInvQ.copy(_parentWorldQ).invert();
  _localDelta.copy(_parentInvQ).multiply(_worldDelta).multiply(_parentWorldQ);

  entry.bone.quaternion.premultiply(_localDelta);
  entry.bone.updateWorldMatrix(true, true);
}

/**
 * Raises or lowers an upper arm smoothly in world space around the meridian orthogonal
 * to the shoulder-to-elbow vector and world-up, preserving child forearm/hand bend angles.
 */
function applyShoulderRaise(
  rigCtrl: RigAndMorphController,
  armCanonical: "LeftArm" | "RightArm",
  foreArmCanonical: "LeftForeArm" | "RightForeArm",
  isLeft: boolean,
  angleDeg: number,
): void {
  if (Math.abs(angleDeg) < 0.01) return;
  const entry = rigCtrl.bonesByCanonical.get(armCanonical);
  const child = rigCtrl.bonesByCanonical.get(foreArmCanonical);
  if (!entry || !child || !entry.bone.parent) return;

  entry.bone.parent.updateWorldMatrix(true, true);
  entry.bone.getWorldPosition(_pA);
  child.bone.getWorldPosition(_pB);
  _curDir.subVectors(_pB, _pA);
  if (_curDir.lengthSq() < 1e-8) return;
  _curDir.normalize();

  _raiseAxis.crossVectors(_curDir, _worldUp);
  if (_raiseAxis.lengthSq() < 0.01) {
    _raiseAxis.set(0, 0, isLeft ? 1 : -1);
  } else {
    _raiseAxis.normalize();
  }

  _worldDelta.setFromAxisAngle(_raiseAxis, angleDeg * DEG2RAD);
  entry.bone.parent.getWorldQuaternion(_parentWorldQ);
  _parentInvQ.copy(_parentWorldQ).invert();
  _localDelta.copy(_parentInvQ).multiply(_worldDelta).multiply(_parentWorldQ);

  entry.bone.quaternion.premultiply(_localDelta);
  entry.bone.updateWorldMatrix(true, true);
}

/**
 * Evaluates Mixamo-safe base pose, animated idle/wave cycle, manual joint sliders,
 * and optional subtle camera look-at without overwriting body slider bone scales/positions.
 */
export function evaluatePoseAndAnimation(
  rigCtrl: RigAndMorphController,
  state: AnimationPreviewState,
  elapsedSec: number,
  cameraWorldPos?: THREE.Vector3 | null,
): void {
  // 1. Reset every canonical bone back to its exact rest orientation before applying deltas.
  for (const entry of rigCtrl.bonesByCanonical.values()) {
    entry.bone.quaternion.copy(entry.restQuaternion);
  }

  const t = state.playing ? elapsedSec * state.speed : 0;
  const breathe = Math.sin(t * 2.1);
  const sway = Math.sin(t * 1.05);
  const j = state.jointAdjustments;

  // 2. Apply torso, leg & world-aimed arm pose presets.
  switch (state.posePreset) {
    case "t-pose":
      if (state.playing) {
        addBoneEulerOffset(rigCtrl, "Spine2", breathe * 1.1, 0, 0);
      }
      break;

    case "a-pose":
      aimBoneTowardWorldDirection(
        rigCtrl,
        "LeftArm",
        "LeftForeArm",
        0.34,
        -0.94 + breathe * 0.02,
        0.04,
      );
      aimBoneTowardWorldDirection(rigCtrl, "LeftForeArm", "LeftHand", 0.24, -0.95, 0.14);
      aimBoneTowardWorldDirection(
        rigCtrl,
        "RightArm",
        "RightForeArm",
        -0.34,
        -0.94 + breathe * 0.02,
        0.04,
      );
      aimBoneTowardWorldDirection(rigCtrl, "RightForeArm", "RightHand", -0.24, -0.95, 0.14);
      break;

    case "idle-breathe":
      addBoneEulerOffset(rigCtrl, "Hips", 0, sway * 2.4, sway * 1.0);
      addBoneEulerOffset(rigCtrl, "Spine", 1.2 + breathe * 1.1, -sway * 1.4, 0);
      addBoneEulerOffset(rigCtrl, "Spine2", -1.2 + breathe * 1.8, 0, 0);
      addBoneEulerOffset(rigCtrl, "Neck", -breathe * 1.0, sway * 1.6, 0);
      aimBoneTowardWorldDirection(
        rigCtrl,
        "LeftArm",
        "LeftForeArm",
        0.28,
        -0.95 + breathe * 0.03,
        0.06,
      );
      aimBoneTowardWorldDirection(rigCtrl, "LeftForeArm", "LeftHand", 0.18, -0.93, 0.24);
      aimBoneTowardWorldDirection(
        rigCtrl,
        "RightArm",
        "RightForeArm",
        -0.28,
        -0.95 + breathe * 0.03,
        0.06,
      );
      aimBoneTowardWorldDirection(rigCtrl, "RightForeArm", "RightHand", -0.18, -0.93, 0.24);
      break;

    case "hero-stance":
      addBoneEulerOffset(rigCtrl, "Hips", 0, -10, 0);
      addBoneEulerOffset(rigCtrl, "Spine", 1.5 + breathe * 1.2, 6, 0);
      addBoneEulerOffset(rigCtrl, "Spine2", -3 + breathe * 1.5, 6, 0);
      addBoneEulerOffset(rigCtrl, "Head", 1, -4, -2);
      aimBoneTowardWorldDirection(rigCtrl, "LeftUpLeg", "LeftLeg", 0.14, -0.98, 0.08);
      aimBoneTowardWorldDirection(rigCtrl, "RightUpLeg", "RightLeg", -0.16, -0.98, -0.06);
      aimBoneTowardWorldDirection(rigCtrl, "LeftArm", "LeftForeArm", 0.38, -0.91, 0.08);
      aimBoneTowardWorldDirection(rigCtrl, "LeftForeArm", "LeftHand", 0.22, -0.82, 0.42);
      aimBoneTowardWorldDirection(rigCtrl, "RightArm", "RightForeArm", -0.38, -0.91, -0.06);
      aimBoneTowardWorldDirection(rigCtrl, "RightForeArm", "RightHand", -0.24, -0.86, 0.34);
      break;

    case "action-ready":
      addBoneEulerOffset(rigCtrl, "Hips", 6, -18, 0);
      addBoneEulerOffset(rigCtrl, "Spine", 10 + breathe * 1.5, 10, 0);
      addBoneEulerOffset(rigCtrl, "Spine2", 6 + breathe * 1.4, 8, 0);
      addBoneEulerOffset(rigCtrl, "Neck", -6, -4, 0);
      addBoneEulerOffset(rigCtrl, "Head", -6, 6, 2);
      aimBoneTowardWorldDirection(rigCtrl, "LeftUpLeg", "LeftLeg", 0.22, -0.88, 0.36);
      aimBoneTowardWorldDirection(rigCtrl, "LeftLeg", "LeftFoot", 0.12, -0.94, -0.28);
      aimBoneTowardWorldDirection(rigCtrl, "RightUpLeg", "RightLeg", -0.24, -0.91, -0.26);
      aimBoneTowardWorldDirection(rigCtrl, "RightLeg", "RightFoot", -0.14, -0.91, -0.35);
      aimBoneTowardWorldDirection(rigCtrl, "LeftArm", "LeftForeArm", 0.36, -0.78, 0.48);
      aimBoneTowardWorldDirection(rigCtrl, "LeftForeArm", "LeftHand", 0.12, 0.38, 0.91);
      aimBoneTowardWorldDirection(rigCtrl, "RightArm", "RightForeArm", -0.44, -0.8, 0.34);
      aimBoneTowardWorldDirection(rigCtrl, "RightForeArm", "RightHand", -0.16, 0.22, 0.96);
      break;

    case "greeting-wave": {
      const waveOsc = Math.sin(t * 5.2) * 0.28;
      addBoneEulerOffset(rigCtrl, "Hips", 0, 6, 0);
      addBoneEulerOffset(rigCtrl, "Spine2", -2 + breathe * 1.4, -4, 0);
      addBoneEulerOffset(rigCtrl, "Head", -2, -5, -4);
      aimBoneTowardWorldDirection(rigCtrl, "LeftArm", "LeftForeArm", 0.32, -0.94, 0.06);
      aimBoneTowardWorldDirection(rigCtrl, "LeftForeArm", "LeftHand", 0.2, -0.94, 0.18);
      aimBoneTowardWorldDirection(rigCtrl, "RightArm", "RightForeArm", -0.84, 0.48, 0.22);
      aimBoneTowardWorldDirection(rigCtrl, "RightForeArm", "RightHand", -0.15 + waveOsc, 0.95, 0.2);
      break;
    }

    case "casual-hip":
      addBoneEulerOffset(rigCtrl, "Hips", 0, 8, 4);
      addBoneEulerOffset(rigCtrl, "Spine", 1 + breathe * 1.2, -5, -3);
      addBoneEulerOffset(rigCtrl, "Spine2", -2 + breathe * 1.4, -4, -2);
      addBoneEulerOffset(rigCtrl, "Head", 2, 4, 4);
      aimBoneTowardWorldDirection(rigCtrl, "LeftUpLeg", "LeftLeg", 0.08, -0.99, 0.04);
      aimBoneTowardWorldDirection(rigCtrl, "RightUpLeg", "RightLeg", -0.18, -0.97, 0.08);
      aimBoneTowardWorldDirection(rigCtrl, "LeftArm", "LeftForeArm", 0.32, -0.94, 0.06);
      aimBoneTowardWorldDirection(rigCtrl, "LeftForeArm", "LeftHand", 0.22, -0.94, 0.16);
      aimBoneTowardWorldDirection(rigCtrl, "RightArm", "RightForeArm", -0.66, -0.74, 0.04);
      aimBoneTowardWorldDirection(rigCtrl, "RightForeArm", "RightHand", 0.56, -0.78, 0.24);
      break;
  }

  // 2b. Apply smooth world-elevation shoulder raise adjustments uniformly across all presets.
  applyShoulderRaise(rigCtrl, "LeftArm", "LeftForeArm", true, j.leftShoulderRaiseDeg);
  applyShoulderRaise(rigCtrl, "RightArm", "RightForeArm", false, j.rightShoulderRaiseDeg);

  // 3. Apply explicit torso lean manual slider.
  if (Math.abs(j.spineLeanDeg) > 0.01) {
    addBoneEulerOffset(rigCtrl, "Spine", j.spineLeanDeg * 0.55, 0, 0);
    addBoneEulerOffset(rigCtrl, "Spine2", j.spineLeanDeg * 0.45, 0, 0);
  }

  // 4. Head adjustments + optional subtle camera look-at tracking.
  let lookYaw = 0;
  let lookPitch = 0;
  if (state.lookAtCamera && cameraWorldPos) {
    const headEntry = rigCtrl.bonesByCanonical.get("Head");
    if (headEntry) {
      const headWorld = new THREE.Vector3();
      headEntry.bone.getWorldPosition(headWorld);
      const dx = cameraWorldPos.x - headWorld.x;
      const dy = cameraWorldPos.y - headWorld.y;
      const dz = Math.max(0.15, cameraWorldPos.z - headWorld.z);
      lookYaw = THREE.MathUtils.clamp(Math.atan2(dx, dz) / DEG2RAD, -32, 32);
      lookPitch = THREE.MathUtils.clamp((-Math.atan2(dy, dz) / DEG2RAD) * 0.55, -18, 18);
    }
  }

  addBoneEulerOffset(
    rigCtrl,
    "Head",
    j.headPitchDeg + lookPitch,
    j.headYawDeg + lookYaw,
    j.headRollDeg,
  );
}

/**
 * Computes periodic natural anime blink phase (roughly every 3.8s, 0.16s blink duration).
 */
export function evaluateFacialMotion(
  autoBlink: boolean,
  elapsedSec: number,
): "open" | "half" | "closed" {
  if (!autoBlink) return "open";
  const cycle = elapsedSec % 3.8;
  if (cycle > 3.64 && cycle <= 3.68) return "half";
  if (cycle > 3.68 && cycle <= 3.76) return "closed";
  if (cycle > 3.76 && cycle <= 3.8) return "half";
  return "open";
}
