import * as THREE from "three";
import type { HeadScalpFrame } from "./hairGuides";
import type { RigAndMorphController } from "./rigAndMorphs";

export type AccessorySocketBone =
  "Head" | "Neck" | "Spine2" | "Hips" | "LeftHand" | "RightHand" | "LeftShoulder" | "RightShoulder";

export const ACCESSORY_SOCKET_OPTIONS: { id: AccessorySocketBone; label: string }[] = [
  { id: "Head", label: "Head (Skull / Face)" },
  { id: "Neck", label: "Neck" },
  { id: "Spine2", label: "Upper Chest / Back" },
  { id: "Hips", label: "Hips / Waist" },
  { id: "LeftShoulder", label: "Left Shoulder" },
  { id: "RightShoulder", label: "Right Shoulder" },
  { id: "LeftHand", label: "Left Hand" },
  { id: "RightHand", label: "Right Hand" },
];

export interface AccessoryCatalogItem {
  id: string;
  name: string;
  defaultSocket: AccessorySocketBone;
  defaultPosition: [number, number, number];
  defaultRotationDeg: [number, number, number];
  defaultScale: number;
  defaultPrimaryColor: string;
  defaultSecondaryColor: string;
  defaultMetalness: number;
  defaultRoughness: number;
  description: string;
}

export interface AccessoryItemState {
  id: string;
  catalogId: string;
  name: string;
  visible: boolean;
  socket: AccessorySocketBone;
  position: [number, number, number];
  rotationDeg: [number, number, number];
  scale: number;
  mirrorX: boolean;
  primaryColor: string;
  secondaryColor: string;
  metalness: number;
  roughness: number;
  customGlbFileKey?: string;
}

export const BUILTIN_ACCESSORY_CATALOG: AccessoryCatalogItem[] = [
  {
    id: "acc-glasses-round",
    name: "Round Glasses",
    defaultSocket: "Head",
    defaultPosition: [0, 0.008, 0.132],
    defaultRotationDeg: [0, 0, 0],
    defaultScale: 1.04,
    defaultPrimaryColor: "#1e293b",
    defaultSecondaryColor: "#7dd3fc",
    defaultMetalness: 0.72,
    defaultRoughness: 0.28,
    description: "Classic thin anime round wire-frame glasses with tinted lenses.",
  },
  {
    id: "acc-glasses-sharp",
    name: "Half-Rim Glasses",
    defaultSocket: "Head",
    defaultPosition: [0, 0.008, 0.133],
    defaultRotationDeg: [0, 0, 0],
    defaultScale: 1.04,
    defaultPrimaryColor: "#0f172a",
    defaultSecondaryColor: "#bae6fd",
    defaultMetalness: 0.65,
    defaultRoughness: 0.3,
    description: "Sharp rectangular intellectual half-rim anime glasses.",
  },
  {
    id: "acc-hat-cap",
    name: "Street Cap",
    defaultSocket: "Head",
    defaultPosition: [0, 0.078, 0.008],
    defaultRotationDeg: [-6, 0, 0],
    defaultScale: 1.06,
    defaultPrimaryColor: "#1e293b",
    defaultSecondaryColor: "#22d3ee",
    defaultMetalness: 0.05,
    defaultRoughness: 0.75,
    description: "Curved baseball crown with front visor & emblem stripe.",
  },
  {
    id: "acc-hat-beret",
    name: "Artist Beret",
    defaultSocket: "Head",
    defaultPosition: [0.015, 0.098, -0.005],
    defaultRotationDeg: [-8, 0, -14],
    defaultScale: 1.06,
    defaultPrimaryColor: "#881337",
    defaultSecondaryColor: "#fda4af",
    defaultMetalness: 0.04,
    defaultRoughness: 0.82,
    description: "Tilted manga beret with stem and soft trim band.",
  },
  {
    id: "acc-cat-ears",
    name: "Neko Ears Headband",
    defaultSocket: "Head",
    defaultPosition: [0, 0.108, 0.004],
    defaultRotationDeg: [0, 0, 0],
    defaultScale: 1.15,
    defaultPrimaryColor: "#1e293b",
    defaultSecondaryColor: "#fda4af",
    defaultMetalness: 0.05,
    defaultRoughness: 0.72,
    description: "Twin sculpted cat ears with inner blush cones on slim headband.",
  },
  {
    id: "acc-oni-horns",
    name: "Oni Horns",
    defaultSocket: "Head",
    defaultPosition: [0, 0.098, 0.068],
    defaultRotationDeg: [10, 0, 0],
    defaultScale: 1.08,
    defaultPrimaryColor: "#f8fafc",
    defaultSecondaryColor: "#b91c1c",
    defaultMetalness: 0.12,
    defaultRoughness: 0.42,
    description: "Curved ribbed twin oni horns mounted smoothly above forehead.",
  },
  {
    id: "acc-hair-clip",
    name: "Star Hair Clip",
    defaultSocket: "Head",
    defaultPosition: [0.092, 0.058, 0.092],
    defaultRotationDeg: [0, 32, -16],
    defaultScale: 1.06,
    defaultPrimaryColor: "#fbbf24",
    defaultSecondaryColor: "#fef08a",
    defaultMetalness: 0.78,
    defaultRoughness: 0.25,
    description: "Metallic star-and-barrette clip (toggle Mirror X for twin clips).",
  },
  {
    id: "acc-choker-necklace",
    name: "Pendant Choker",
    defaultSocket: "Neck",
    defaultPosition: [0, 0.025, 0.008],
    defaultRotationDeg: [6, 0, 0],
    defaultScale: 1,
    defaultPrimaryColor: "#0f172a",
    defaultSecondaryColor: "#38bdf8",
    defaultMetalness: 0.55,
    defaultRoughness: 0.32,
    description: "Fitted neckband with metallic central charm ring.",
  },
  {
    id: "acc-waist-belt",
    name: "Buckled Utility Belt",
    defaultSocket: "Hips",
    defaultPosition: [0, 0.055, 0],
    defaultRotationDeg: [0, 0, 0],
    defaultScale: 1,
    defaultPrimaryColor: "#18181b",
    defaultSecondaryColor: "#eab308",
    defaultMetalness: 0.45,
    defaultRoughness: 0.48,
    description: "Sculpted waist belt with gleaming metallic center buckle.",
  },
  {
    id: "acc-headphones",
    name: "Studio Headphones",
    defaultSocket: "Head",
    defaultPosition: [0, 0.015, -0.004],
    defaultRotationDeg: [0, 0, 0],
    defaultScale: 1,
    defaultPrimaryColor: "#1e293b",
    defaultSecondaryColor: "#22d3ee",
    defaultMetalness: 0.42,
    defaultRoughness: 0.38,
    description: "Over-ear cushioned gaming headphones with glowing LED rings.",
  },
];

export function createAccessoryFromCatalog(catalogId: string): AccessoryItemState | null {
  const def = BUILTIN_ACCESSORY_CATALOG.find((c) => c.id === catalogId);
  if (!def) return null;
  return {
    id: `acc-${def.id}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    catalogId: def.id,
    name: def.name,
    visible: true,
    socket: def.defaultSocket,
    position: [...def.defaultPosition],
    rotationDeg: [...def.defaultRotationDeg],
    scale: def.defaultScale,
    mirrorX: false,
    primaryColor: def.defaultPrimaryColor,
    secondaryColor: def.defaultSecondaryColor,
    metalness: def.defaultMetalness,
    roughness: def.defaultRoughness,
  };
}

function makeMat(
  color: string,
  metalness: number,
  roughness: number,
  extra?: Partial<THREE.MeshStandardMaterialParameters>,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    metalness,
    roughness,
    ...extra,
  });
}

function buildAccessoryMeshHierarchy(
  item: AccessoryItemState,
  headRadius: number,
  customGlbCache?: Map<string, THREE.Object3D>,
): THREE.Group {
  const grp = new THREE.Group();
  grp.name = `acc-${item.catalogId}`;

  if (item.customGlbFileKey && customGlbCache?.has(item.customGlbFileKey)) {
    const src = customGlbCache.get(item.customGlbFileKey)!.clone(true);
    const box = new THREE.Box3().setFromObject(src);
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(0.01, Math.max(size.x, size.y, size.z));
    const normScale = (headRadius * 1.4) / maxDim;
    src.scale.multiplyScalar(normScale);
    const center = box.getCenter(new THREE.Vector3()).multiplyScalar(normScale);
    src.position.sub(center);
    src.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.material = makeMat(item.primaryColor, item.metalness, item.roughness);
      }
    });
    grp.add(src);
    return grp;
  }

  const r = Math.max(0.06, headRadius);
  const pMat = makeMat(item.primaryColor, item.metalness, item.roughness);
  const sMat = makeMat(
    item.secondaryColor,
    Math.min(1, item.metalness + 0.15),
    item.roughness * 0.9,
  );
  const lensMat = makeMat(item.secondaryColor, 0.1, 0.08, {
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
  });

  switch (item.catalogId) {
    case "acc-glasses-round": {
      const eyeX = r * 0.34;
      const lensR = r * 0.23;
      for (const sx of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(lensR, r * 0.032, 10, 24), pMat);
        rim.position.set(sx * eyeX, 0, 0);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(lensR * 0.94, 24), lensMat);
        lens.position.set(sx * eyeX, 0, 0);
        const temple = new THREE.Mesh(new THREE.BoxGeometry(r * 0.024, r * 0.024, r * 1.15), pMat);
        temple.position.set(sx * (eyeX + lensR * 0.98), 0.002, -r * 0.56);
        grp.add(rim, lens, temple);
      }
      const bridge = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.018, r * 0.018, eyeX * 0.72, 8),
        pMat,
      );
      bridge.rotation.z = Math.PI * 0.5;
      grp.add(bridge);
      break;
    }

    case "acc-glasses-sharp": {
      const eyeX = r * 0.36;
      const w = r * 0.44;
      const h = r * 0.25;
      for (const sx of [-1, 1]) {
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(w, r * 0.035, r * 0.03), pMat);
        topBar.position.set(sx * eyeX, h * 0.45, 0);
        const sideBar = new THREE.Mesh(new THREE.BoxGeometry(r * 0.028, h, r * 0.03), pMat);
        sideBar.position.set(sx * (eyeX + w * 0.48), 0, 0);
        const lens = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, h * 0.88), lensMat);
        lens.position.set(sx * eyeX, 0, 0);
        const temple = new THREE.Mesh(new THREE.BoxGeometry(r * 0.024, r * 0.028, r * 1.15), pMat);
        temple.position.set(sx * (eyeX + w * 0.48), h * 0.32, -r * 0.56);
        grp.add(topBar, sideBar, lens, temple);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(eyeX * 0.65, r * 0.032, r * 0.025), pMat);
      bridge.position.set(0, h * 0.38, 0);
      grp.add(bridge);
      break;
    }

    case "acc-hat-cap": {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(r * 1.07, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        pMat,
      );
      dome.scale.set(1.0, 0.82, 1.06);
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(
          r * 1.04,
          r * 1.18,
          r * 0.04,
          24,
          1,
          false,
          -Math.PI * 0.36,
          Math.PI * 0.72,
        ),
        sMat,
      );
      brim.position.set(0, 0.002, r * 0.44);
      brim.rotation.x = 0.08;
      const topBtn = new THREE.Mesh(new THREE.SphereGeometry(r * 0.08, 12, 8), sMat);
      topBtn.position.set(0, r * 0.88, 0);
      grp.add(dome, brim, topBtn);
      break;
    }

    case "acc-hat-beret": {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r * 1.18, 24, 14), pMat);
      puff.scale.set(1.08, 0.36, 1.08);
      puff.position.set(0, r * 0.12, 0);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.96, r * 0.06, 10, 28), sMat);
      rim.rotation.x = Math.PI * 0.5;
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.035, r * 0.045, r * 0.22, 8),
        pMat,
      );
      stem.position.set(0, r * 0.52, 0);
      grp.add(puff, rim, stem);
      break;
    }

    case "acc-cat-ears": {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(r * 1.02, r * 0.035, 8, 28, Math.PI * 1.08),
        pMat,
      );
      band.rotation.z = -Math.PI * 0.04;
      band.position.y = -r * 0.28;
      grp.add(band);
      for (const sx of [-1, 1]) {
        const earOuter = new THREE.Mesh(new THREE.ConeGeometry(r * 0.32, r * 0.74, 4), pMat);
        earOuter.position.set(sx * r * 0.64, r * 0.68, 0);
        earOuter.rotation.z = -sx * 0.36;
        earOuter.rotation.y = sx * 0.25;
        const earInner = new THREE.Mesh(new THREE.ConeGeometry(r * 0.18, r * 0.48, 4), sMat);
        earInner.position.set(sx * r * 0.64, r * 0.64, r * 0.09);
        earInner.rotation.copy(earOuter.rotation);
        grp.add(earOuter, earInner);
      }
      break;
    }

    case "acc-oni-horns": {
      for (const sx of [-1, 1]) {
        const seg1 = new THREE.Mesh(new THREE.ConeGeometry(r * 0.13, r * 0.58, 12), pMat);
        seg1.position.set(sx * r * 0.4, r * 0.24, r * 0.06);
        seg1.rotation.z = -sx * 0.28;
        seg1.rotation.x = -0.22;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.125, r * 0.025, 8, 16), sMat);
        ring.rotation.x = Math.PI * 0.42;
        ring.position.set(sx * r * 0.36, r * 0.03, r * 0.1);
        grp.add(seg1, ring);
      }
      break;
    }

    case "acc-hair-clip": {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(r * 0.34, r * 0.065, r * 0.045), pMat);
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.095, 0), sMat);
      gem.position.set(r * 0.08, 0, r * 0.03);
      grp.add(bar, gem);
      break;
    }

    case "acc-choker-necklace": {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(r * 0.56, r * 0.055, 10, 28), pMat);
      collar.rotation.x = Math.PI * 0.5;
      const charm = new THREE.Mesh(new THREE.TorusGeometry(r * 0.11, r * 0.024, 8, 16), sMat);
      charm.position.set(0, -r * 0.1, r * 0.58);
      grp.add(collar, charm);
      break;
    }

    case "acc-waist-belt": {
      const strap = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 1.24, r * 1.32, r * 0.32, 28, 1, true),
        pMat,
      );
      strap.scale.set(1.08, 1, 0.88);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(r * 0.46, r * 0.36, r * 0.08), sMat);
      buckle.position.set(0, 0, r * 1.15);
      grp.add(strap, buckle);
      break;
    }

    case "acc-headphones": {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(r * 1.08, r * 0.055, 10, 28, Math.PI * 1.1),
        pMat,
      );
      arch.rotation.z = -Math.PI * 0.05;
      grp.add(arch);
      for (const sx of [-1, 1]) {
        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.34, r * 0.34, r * 0.22, 18),
          pMat,
        );
        cup.rotation.z = Math.PI * 0.5;
        cup.position.set(sx * r * 1.06, -r * 0.08, 0);
        const led = new THREE.Mesh(new THREE.TorusGeometry(r * 0.24, r * 0.025, 8, 18), sMat);
        led.rotation.y = Math.PI * 0.5;
        led.position.set(sx * (r * 1.17), -r * 0.08, 0);
        grp.add(cup, led);
      }
      break;
    }

    default: {
      const box = new THREE.Mesh(new THREE.OctahedronGeometry(r * 0.25, 0), pMat);
      grp.add(box);
      break;
    }
  }

  grp.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData = {
        kind: "accessory-mesh",
        accessoryId: item.id,
        catalogId: item.catalogId,
      };
    }
  });
  return grp;
}

/**
 * Rebuilds all equipped accessories inside `accessoryGroup`, supporting symmetry mirroring and custom GLB uploads.
 */
export function buildAccessoryGroupObjects(
  accessoryGroup: THREE.Group,
  items: ReadonlyArray<AccessoryItemState>,
  scalpFrame: HeadScalpFrame | null,
  rigCtrl: RigAndMorphController | null,
  customGlbCache?: Map<string, THREE.Object3D>,
): void {
  while (accessoryGroup.children.length > 0) {
    const ch = accessoryGroup.children[0]!;
    accessoryGroup.remove(ch);
    ch.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) mat.dispose();
      }
    });
  }

  const headRadius = scalpFrame?.unitRadius ?? 0.105;
  for (const item of items) {
    if (!item.visible) continue;
    const sides: (1 | -1)[] = item.mirrorX ? [1, -1] : [1];
    for (const side of sides) {
      const holder = buildAccessoryMeshHierarchy(item, headRadius, customGlbCache);
      holder.userData = {
        kind: "accessory-root",
        accessoryId: item.id,
        socket: item.socket,
        mirrorSign: side,
        item,
      };
      accessoryGroup.add(holder);
    }
  }

  syncAccessoriesToBones(accessoryGroup, rigCtrl, scalpFrame);
}

const _bonePos = new THREE.Vector3();
const _boneQuat = new THREE.Quaternion();
const _boneScale = new THREE.Vector3();
const _skullDelta = new THREE.Vector3();
const _localPos = new THREE.Vector3();
const _eulerRot = new THREE.Euler(0, 0, 0, "XYZ");
const _rotQuat = new THREE.Quaternion();

/**
 * Synchronizes every mounted accessory to its Mixamo socket bone's live world position,
 * orientation, and head/body scale each frame.
 */
export function syncAccessoriesToBones(
  accessoryGroup: THREE.Group,
  rigCtrl: RigAndMorphController | null,
  scalpFrame: HeadScalpFrame | null,
): void {
  if (!rigCtrl) return;

  for (const child of accessoryGroup.children) {
    const item = child.userData?.item as AccessoryItemState | undefined;
    const socket = (child.userData?.socket as AccessorySocketBone | undefined) ?? "Head";
    const side = (child.userData?.mirrorSign as 1 | -1 | undefined) ?? 1;
    if (!item) continue;

    const entry = rigCtrl.bonesByCanonical.get(socket) ?? rigCtrl.bonesByCanonical.get("Head");
    if (!entry) continue;

    entry.bone.updateWorldMatrix(true, false);
    entry.bone.getWorldPosition(_bonePos);
    entry.bone.getWorldQuaternion(_boneQuat);
    entry.bone.getWorldScale(_boneScale);

    // Compute world scale factor relative to bind pose (handles cm-FBX vs m-GLB identically!)
    const relSx = _boneScale.x / (entry.restScale.x || 1);
    const relSy = _boneScale.y / (entry.restScale.y || 1);
    const relSz = _boneScale.z / (entry.restScale.z || 1);

    // Compute bone rotation delta from bind pose
    const deltaQuat = _boneQuat
      .clone()
      .multiply(
        entry.bone === scalpFrame?.headBone && scalpFrame
          ? scalpFrame.restHeadWorldQuatInv
          : entry.restQuaternion.clone().invert(),
      );

    // Anchor Head accessories to cranium center so glasses/hats align naturally out of the box
    const anchorPos = _bonePos.clone();
    if (socket === "Head" && scalpFrame) {
      _skullDelta
        .copy(scalpFrame.skullOffsetFromBoneWorld)
        .multiply(new THREE.Vector3(relSx, relSy, relSz))
        .applyQuaternion(deltaQuat);
      anchorPos.add(_skullDelta);
    }

    const px = side < 0 ? -item.position[0] : item.position[0];
    const py = item.position[1];
    const pz = item.position[2];
    _localPos.set(px * relSx, py * relSy, pz * relSz).applyQuaternion(deltaQuat);

    child.position.copy(anchorPos).add(_localPos);

    const rx = THREE.MathUtils.degToRad(item.rotationDeg[0]);
    const ry = THREE.MathUtils.degToRad(side < 0 ? -item.rotationDeg[1] : item.rotationDeg[1]);
    const rz = THREE.MathUtils.degToRad(side < 0 ? -item.rotationDeg[2] : item.rotationDeg[2]);
    _eulerRot.set(rx, ry, rz, "XYZ");
    _rotQuat.setFromEuler(_eulerRot);
    child.quaternion.copy(deltaQuat).multiply(_rotQuat);

    const uniformRel = (relSx + relSy + relSz) / 3;
    const sc = Math.max(0.2, item.scale) * uniformRel;
    child.scale.set(sc * side, sc, sc);
    child.updateMatrixWorld(true);
  }
}
