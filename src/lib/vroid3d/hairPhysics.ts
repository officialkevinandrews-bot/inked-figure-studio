import * as THREE from "three";
import { projectPointOutsideScalp, type HairGroupId } from "./hairGuides";
import { updateStrandGeometryPositions, type HairStrandData } from "./hairSplineEngine";

export type HeadMotionTestMode = "still" | "turn" | "nod" | "shake";

export interface HairPhysicsState {
  enabled: boolean;
  paused: boolean;
  gravity: number;
  stiffness: number;
  damping: number;
  windStrength: number;
  windDirectionDeg: number;
  headResponsiveness: number;
  headMotionMode: HeadMotionTestMode;
  manualHeadYawDeg: number;
  manualHeadPitchDeg: number;
}

export const DEFAULT_HAIR_PHYSICS: HairPhysicsState = {
  enabled: true,
  paused: false,
  gravity: 0.42,
  stiffness: 0.72,
  damping: 0.86,
  windStrength: 0.14,
  windDirectionDeg: 35,
  headResponsiveness: 0.8,
  headMotionMode: "still",
  manualHeadYawDeg: 0,
  manualHeadPitchDeg: 0,
};

export interface HairPhysicsChainTarget {
  mesh: THREE.Mesh;
  strand: HairStrandData;
  mirrorSign: 1 | -1;
}

interface StrandSpringChain {
  mesh: THREE.Mesh;
  strand: HairStrandData;
  mirrorSign: 1 | -1;
  restLocal: THREE.Vector3[];
  posLocal: THREE.Vector3[];
  velLocal: THREE.Vector3[];
  segLengths: number[];
  phase: number;
  mobilityScale: number;
}

const GROUP_MOBILITY: Record<HairGroupId, number> = {
  bangs: 0.48,
  sides: 0.85,
  back: 1.0,
  ahoge: 1.25,
};

const _invHeadQuat = new THREE.Quaternion();
const _worldForce = new THREE.Vector3();
const _localForce = new THREE.Vector3();
const _headVelWorld = new THREE.Vector3();
const _headVelLocal = new THREE.Vector3();
const _prevToCurrQuat = new THREE.Quaternion();
const _dHeadAxis = new THREE.Vector3();
const _relNode = new THREE.Vector3();
const _swirl = new THREE.Vector3();
const _segDir = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, "YXZ");

/**
 * Computes head test rotation quaternion combining manual Yaw/Pitch sliders and Head Motion Test loop
 * (`Still` / `Turn` / `Nod` / `Shake`) so head-movement physics responsiveness can be previewed cleanly.
 */
export function computeHeadTestRotation(
  physics: HairPhysicsState,
  elapsedSec: number,
  out?: THREE.Quaternion,
): THREE.Quaternion {
  const q = out ?? new THREE.Quaternion();
  let yawDeg = physics.manualHeadYawDeg;
  let pitchDeg = physics.manualHeadPitchDeg;
  let rollDeg = 0;

  if (physics.headMotionMode === "turn") {
    yawDeg += Math.sin(elapsedSec * 2.4) * 32;
  } else if (physics.headMotionMode === "nod") {
    pitchDeg += Math.sin(elapsedSec * 3.1) * 18;
  } else if (physics.headMotionMode === "shake") {
    yawDeg += Math.sin(elapsedSec * 5.2) * 24;
    rollDeg += Math.cos(elapsedSec * 5.2) * 8;
  }

  _euler.set(
    THREE.MathUtils.degToRad(pitchDeg),
    THREE.MathUtils.degToRad(yawDeg),
    THREE.MathUtils.degToRad(rollDeg),
    "YXZ",
  );
  return q.setFromEuler(_euler);
}

/**
 * Lightweight real-time spring/wind hair physics simulator running on head-local control chains.
 * Supports gravity, turbulent wind, head linear/angular inertia, scalp collision push-out, pause,
 * and instant lossless reset back to sculpted rest splines.
 */
export class HairPhysicsSimulator {
  private chains: StrandSpringChain[] = [];
  private prevHeadWorldPos = new THREE.Vector3();
  private prevHeadWorldQuat = new THREE.Quaternion();
  private hasPrevHead = false;

  public syncChains(targets: HairPhysicsChainTarget[]): void {
    this.chains = targets.map((t, idx) => {
      const restLocal = t.strand.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const posLocal = restLocal.map((p) => p.clone());
      const velLocal = restLocal.map(() => new THREE.Vector3());
      const segLengths: number[] = [];
      for (let i = 1; i < restLocal.length; i++) {
        segLengths.push(restLocal[i]!.distanceTo(restLocal[i - 1]!));
      }
      return {
        mesh: t.mesh,
        strand: t.strand,
        mirrorSign: t.mirrorSign,
        restLocal,
        posLocal,
        velLocal,
        segLengths,
        phase: idx * 0.73,
        mobilityScale: GROUP_MOBILITY[t.strand.group] ?? 0.9,
      };
    });
  }

  public getChainCount(): number {
    return this.chains.length;
  }

  /** Returns live dynamic node positions for testing or inspection. */
  public getChainPositions(index: number): ReadonlyArray<THREE.Vector3> | null {
    return this.chains[index]?.posLocal ?? null;
  }

  /** Snaps all simulated hair chains back to their exact rest spline positions. */
  public resetToRest(): void {
    for (const chain of this.chains) {
      for (let i = 0; i < chain.restLocal.length; i++) {
        chain.posLocal[i]!.copy(chain.restLocal[i]!);
        chain.velLocal[i]!.set(0, 0, 0);
      }
      updateStrandGeometryPositions(
        chain.mesh.geometry,
        chain.strand,
        chain.restLocal,
        chain.mirrorSign,
      );
    }
    this.hasPrevHead = false;
  }

  /** Updates rest spline points in-place for an editable strand while dragging so physics stays in sync. */
  public updateChainRestPoints(strandId: string, points: THREE.Vector3[]): void {
    for (const chain of this.chains) {
      if (chain.strand.id !== strandId) continue;
      if (chain.restLocal.length === points.length) {
        for (let i = 0; i < points.length; i++) {
          chain.restLocal[i]!.copy(points[i]!);
          chain.posLocal[i]!.copy(points[i]!);
          chain.velLocal[i]!.set(0, 0, 0);
          if (i > 0) {
            chain.segLengths[i - 1] = chain.restLocal[i]!.distanceTo(chain.restLocal[i - 1]!);
          }
        }
      }
    }
  }

  /**
   * Advances spring & wind simulation by `dt` seconds and updates extruded hair meshes in-place.
   * When `excludedStrandId` is supplied, that strand stays pinned to its exact rest spline so
   * interactive 3D control handles remain 100% aligned during editing.
   */
  public step(
    dt: number,
    elapsedSec: number,
    physics: HairPhysicsState,
    headWorldPos: THREE.Vector3,
    headWorldQuat: THREE.Quaternion,
    ellipsoid: [number, number, number],
    excludedStrandId?: string | null,
  ): void {
    if (!physics.enabled || physics.paused || this.chains.length === 0) {
      this.prevHeadWorldPos.copy(headWorldPos);
      this.prevHeadWorldQuat.copy(headWorldQuat);
      this.hasPrevHead = true;
      return;
    }

    const safeDt = Math.max(0.001, Math.min(0.033, dt));
    _invHeadQuat.copy(headWorldQuat).invert();

    // Linear + angular head velocity kick (inertial sway when character/head turns or nods!)
    _headVelLocal.set(0, 0, 0);
    let angVelAngle = 0;
    _dHeadAxis.set(0, 1, 0);

    if (this.hasPrevHead) {
      _headVelWorld.copy(headWorldPos).sub(this.prevHeadWorldPos).divideScalar(safeDt);
      _headVelLocal.copy(_headVelWorld).applyQuaternion(_invHeadQuat);

      // Delta rotation prev -> curr in head-local frame
      _prevToCurrQuat.copy(this.prevHeadWorldQuat).invert().multiply(headWorldQuat);
      if (_prevToCurrQuat.w < 0) {
        _prevToCurrQuat.set(
          -_prevToCurrQuat.x,
          -_prevToCurrQuat.y,
          -_prevToCurrQuat.z,
          -_prevToCurrQuat.w,
        );
      }
      const wClamped = Math.max(-1, Math.min(1, _prevToCurrQuat.w));
      const fullAngle = 2 * Math.acos(wClamped);
      const s = Math.sqrt(Math.max(0, 1 - wClamped * wClamped));
      if (s > 1e-4 && fullAngle > 1e-5) {
        _dHeadAxis
          .set(_prevToCurrQuat.x / s, _prevToCurrQuat.y / s, _prevToCurrQuat.z / s)
          .normalize();
        angVelAngle = (fullAngle / safeDt) * Math.max(0, Math.min(2, physics.headResponsiveness));
      }
    }
    this.prevHeadWorldPos.copy(headWorldPos);
    this.prevHeadWorldQuat.copy(headWorldQuat);
    this.hasPrevHead = true;

    // World wind vector in X/Z plane
    const windRad = THREE.MathUtils.degToRad(physics.windDirectionDeg);
    const windBaseX = Math.sin(windRad);
    const windBaseZ = Math.cos(windRad);

    const springGain = 8 + physics.stiffness * 74;
    const dampMul = Math.pow(Math.max(0.1, Math.min(0.985, physics.damping)), safeDt * 60);

    for (const chain of this.chains) {
      const nCount = chain.posLocal.length;
      if (nCount < 2) continue;

      // Pin the actively edited strand cleanly to its exact sculpted rest curve
      if (excludedStrandId && chain.strand.id === excludedStrandId) {
        let displaced = false;
        for (let i = 0; i < nCount; i++) {
          if (chain.posLocal[i]!.distanceToSquared(chain.restLocal[i]!) > 1e-8) {
            displaced = true;
          }
          chain.posLocal[i]!.copy(chain.restLocal[i]!);
          chain.velLocal[i]!.set(0, 0, 0);
        }
        if (displaced) {
          updateStrandGeometryPositions(
            chain.mesh.geometry,
            chain.strand,
            chain.restLocal,
            chain.mirrorSign,
          );
        }
        continue;
      }

      // Mirror wind X into local mirrored coordinate when strand is mirrored across X=0
      const gust =
        1 +
        0.42 * Math.sin(elapsedSec * 2.9 + chain.phase) +
        0.22 * Math.cos(elapsedSec * 5.7 + chain.phase * 1.4);
      const windMag = physics.windStrength * 1.65 * gust;

      _worldForce.set(windBaseX * windMag, -physics.gravity * 1.45, windBaseZ * windMag);
      _localForce.copy(_worldForce).applyQuaternion(_invHeadQuat);
      if (chain.mirrorSign < 0) {
        _localForce.x = -_localForce.x;
      }

      const resp = physics.headResponsiveness;

      // Node 0 is anchored strictly to the scalp root; iterate free nodes 1..n-1
      for (let i = 1; i < nCount; i++) {
        const frac = i / (nCount - 1);
        const freedom = Math.pow(frac, 1.2) * chain.mobilityScale;
        const pos = chain.posLocal[i]!;
        const rest = chain.restLocal[i]!;
        const vel = chain.velLocal[i]!;

        // Spring pull back toward rest pose
        const ax = (rest.x - pos.x) * springGain + _localForce.x * freedom;
        const ay = (rest.y - pos.y) * springGain + _localForce.y * freedom;
        const az = (rest.z - pos.z) * springGain + _localForce.z * freedom;

        vel.x = (vel.x + ax * safeDt) * dampMul;
        vel.y = (vel.y + ay * safeDt) * dampMul;
        vel.z = (vel.z + az * safeDt) * dampMul;

        // Inertial head linear + rotational lag impulse
        if (resp > 0.01) {
          const linKickX =
            (chain.mirrorSign < 0 ? 1 : -1) * _headVelLocal.x * resp * 0.08 * freedom;
          const linKickY = -_headVelLocal.y * resp * 0.08 * freedom;
          const linKickZ = -_headVelLocal.z * resp * 0.08 * freedom;
          vel.x += linKickX;
          vel.y += linKickY;
          vel.z += linKickZ;

          if (angVelAngle > 1e-4) {
            _relNode.copy(pos);
            if (chain.mirrorSign < 0) _relNode.x = -_relNode.x;
            _swirl.crossVectors(_dHeadAxis, _relNode).multiplyScalar(-angVelAngle * 0.11 * freedom);
            if (chain.mirrorSign < 0) _swirl.x = -_swirl.x;
            vel.add(_swirl);
          }
        }

        pos.addScaledVector(vel, safeDt);
      }

      // Segment-length constraint + scalp collision push-out (2 iterations for crisp lock stability)
      for (let iter = 0; iter < 2; iter++) {
        for (let i = 1; i < nCount; i++) {
          const prev = chain.posLocal[i - 1]!;
          const curr = chain.posLocal[i]!;
          const targetLen = chain.segLengths[i - 1]!;
          _segDir.copy(curr).sub(prev);
          const curLen = _segDir.length();
          if (curLen > 1e-5 && targetLen > 1e-5) {
            _segDir.multiplyScalar(targetLen / curLen);
            curr.copy(prev).add(_segDir);
          }
          if (chain.strand.group !== "ahoge") {
            projectPointOutsideScalp(curr, ellipsoid, 0.035, curr);
          }
        }
      }

      updateStrandGeometryPositions(
        chain.mesh.geometry,
        chain.strand,
        chain.posLocal,
        chain.mirrorSign,
      );
    }
  }
}
