import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  ArrowDown,
  ArrowUp,
  Bone,
  Camera,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Grid2x2,
  ImagePlus,
  Info,
  Layers,
  MousePointer2,
  Move,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Sliders,
  Smile,
  Sparkles,
  Trash2,
  Upload,
  User,
  Wand2,
} from "lucide-react";
import {
  BUILTIN_MODELS,
  loadBaseModels,
  saveBaseModels,
  upsertBaseModel,
  type CustomBaseModel,
} from "@/lib/base-models";
import { getFile, putFile } from "@/lib/file-store";
import {
  applyUvMappingMode,
  findHeadBoneIndex,
  loadAndInspectModel,
  renderUvWireframePreview,
  type BoneTreeNode,
  type InspectedModelHandle,
} from "@/lib/vroid3d/modelInspector";
import {
  applyBodySliders,
  applyFaceMorphs,
  applyHeadTestRotation,
  createRigAndMorphController,
  type RigAndMorphController,
} from "@/lib/vroid3d/rigAndMorphs";
import { FaceDecalCompositor, presetsForCategory } from "@/lib/vroid3d/faceDecalCompositor";
import {
  applyExpressionPresetToDecals,
  createDefaultBodySliders,
  createDefaultFaceMorphs,
  createDefaultProjectState,
  createDefaultSkinColor,
  EXPRESSION_PRESET_RECIPES,
  hexToRgb,
  rgbToHex,
  VROID_SKIN_SWATCHES,
  type BodySliderState,
  type CameraPresetId,
  type CharacterProjectState,
  type CompositorLayer,
  type DecalCategory,
  type ExpressionPresetId,
  type FaceDecalItem,
  type FaceMorphState,
  type LayerBlendMode,
  type ModelSourceDescriptor,
  type SkinColorState,
  type UvCalibrationState,
  type UvMappingMode,
} from "@/lib/vroid3d/projectState";
import { VroidViewportController, type ViewportInteractionMode } from "@/lib/vroid3d/viewport";
import {
  buildGuideVisualGroup,
  computeHeadScalpFrame,
  createFittedScalpCapGeometry,
  HAIR_GROUP_COLORS,
  projectPointOutsideScalp,
  syncHairGroupToHead,
  type HairGroupId,
  type HeadScalpFrame,
} from "@/lib/vroid3d/hairGuides";
import {
  buildStrandGeometry,
  convertProceduralToEditableStrands,
  generateProceduralStrandsForGuide,
  refineDrawnStrokeToStrand,
  type HairCrossSection,
  type HairStrandData,
} from "@/lib/vroid3d/hairSplineEngine";
import { HairMaterialController } from "@/lib/vroid3d/hairMaterials";
import {
  computeHeadTestRotation,
  HairPhysicsSimulator,
  type HairPhysicsChainTarget,
} from "@/lib/vroid3d/hairPhysics";
import {
  applyHairPresetToState,
  BUILTIN_HAIR_PRESETS,
  createUserPresetFromState,
  deleteSavedHairPreset,
  exportHairPresetJson,
  loadSavedHairPresets,
  parseHairPresetJson,
  renameSavedHairPreset,
  saveHairPresets,
  type HairProjectState,
  type HairShapePreset,
} from "@/lib/vroid3d/hairPresets";
import { HairLeftSidebar, HairRightSidebar, type HairLeftTab } from "./hairUi";

export interface Character3DStudioProps {
  elementCount?: number;
  onGoTab: (tab: "panels" | "create" | "scenes" | "pose") => void;
  onSwitchTo2D: () => void;
}

type LeftTab = "decals" | "layers" | "inspector";

const DEFAULT_SHONEN_MODEL: ModelSourceDescriptor = (() => {
  const shonen = BUILTIN_MODELS.find((m) => m.key === "builtin:shonen-base") ?? BUILTIN_MODELS[0]!;
  return {
    key: shonen.key,
    name: shonen.name,
    url: shonen.url,
    fallbackUrl: shonen.fallbackUrl,
    ext: shonen.ext,
    isCustom: false,
  };
})();

const BLEND_MODE_OPTIONS: { value: LayerBlendMode; label: string }[] = [
  { value: "source-over", label: "Normal" },
  { value: "multiply", label: "Multiply" },
  { value: "screen", label: "Screen" },
  { value: "overlay", label: "Overlay" },
  { value: "soft-light", label: "Soft Light" },
];

const BODY_SLIDER_META: {
  key: keyof BodySliderState;
  label: string;
  min: number;
  max: number;
  step: number;
}[] = [
  { key: "height", label: "Height / Overall Scale", min: 0.75, max: 1.25, step: 0.01 },
  { key: "shoulderWidth", label: "Shoulder Width", min: 0.75, max: 1.3, step: 0.01 },
  { key: "chestScale", label: "Chest / Torso Scale", min: 0.75, max: 1.3, step: 0.01 },
  { key: "armLength", label: "Arm Length", min: 0.8, max: 1.25, step: 0.01 },
  { key: "armThickness", label: "Arm Thickness", min: 0.7, max: 1.35, step: 0.01 },
  { key: "legLength", label: "Leg Length", min: 0.8, max: 1.25, step: 0.01 },
  { key: "legThickness", label: "Leg Thickness", min: 0.7, max: 1.35, step: 0.01 },
  { key: "headScale", label: "Head Scale", min: 0.75, max: 1.3, step: 0.01 },
];

const FACE_MORPH_META: {
  key: keyof FaceMorphState;
  label: string;
  minLabel: string;
  maxLabel: string;
}[] = [
  { key: "jawWidth", label: "Jaw Width", minLabel: "Slim", maxLabel: "Broad" },
  { key: "chinPointiness", label: "Chin Pointiness", minLabel: "Soft", maxLabel: "Sharp V" },
  { key: "cheekFullness", label: "Cheek Fullness", minLabel: "Sculpted", maxLabel: "Full" },
  { key: "headWidth", label: "Head Width", minLabel: "Narrow", maxLabel: "Wide" },
  { key: "faceLength", label: "Face Length", minLabel: "Short", maxLabel: "Long" },
];

const DECAL_CATEGORY_LABELS: Record<DecalCategory, string> = {
  eyes: "Eyes",
  eyebrows: "Eyebrows",
  highlights: "Highlights",
  mouth: "Mouth",
  nose: "Nose",
  blush: "Blush",
  marks: "Marks",
  custom: "Custom PNG",
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue?: string;
  accentClass?: string;
  testId?: string;
  onChange: (value: number) => void;
}

function StudioSlider({
  label,
  value,
  min,
  max,
  step,
  displayValue,
  accentClass = "accent-cyan-400",
  testId,
  onChange,
}: SliderRowProps) {
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-300 font-medium">{label}</span>
        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
          {displayValue ?? value.toFixed(2)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        data-testid={testId}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className={`w-full h-1.5 rounded-lg appearance-none bg-slate-800 cursor-pointer ${accentClass}`}
      />
    </label>
  );
}

function BoneTreeList({ nodes }: { nodes: BoneTreeNode[] }) {
  return (
    <div className="space-y-0.5 font-mono text-[10px]">
      {nodes.map((node) => (
        <div key={`${node.depth}-${node.name}`}>
          <div
            className="flex items-center gap-1.5 py-0.5 rounded hover:bg-slate-800/60 px-1"
            style={{ paddingLeft: `${Math.min(node.depth, 6) * 10 + 4}px` }}
          >
            <span className="text-slate-500">{node.children.length > 0 ? "▸" : "•"}</span>
            <span className="text-slate-200 truncate">{node.name}</span>
            {node.canonicalName && (
              <span className="ml-auto shrink-0 rounded bg-cyan-500/15 px-1 text-[9px] text-cyan-300">
                {node.canonicalName}
              </span>
            )}
          </div>
          {node.children.length > 0 && <BoneTreeList nodes={node.children} />}
        </div>
      ))}
    </div>
  );
}

function vpSetWireframeOnHair(group: THREE.Group, enabled: boolean) {
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.material) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats) {
      if ("wireframe" in mat) {
        (mat as THREE.MeshStandardMaterial).wireframe = enabled;
      }
    }
  });
}

export function Character3DStudio({
  elementCount = 0,
  onGoTab,
  onSwitchTo2D,
}: Character3DStudioProps) {
  const [project, setProject] = useState<CharacterProjectState>(() =>
    createDefaultProjectState(DEFAULT_SHONEN_MODEL),
  );
  const [workspaceMode, setWorkspaceMode] = useState<"body-face" | "hair">("body-face");
  const [customModels, setCustomModels] = useState<CustomBaseModel[]>(() => loadBaseModels());
  const [leftTab, setLeftTab] = useState<LeftTab>("decals");
  const [hairLeftTab, setHairLeftTab] = useState<HairLeftTab>("strands");
  const [interactionMode, setInteractionMode] = useState<ViewportInteractionMode>("orbit");
  const [selectedDecalId, setSelectedDecalId] = useState<string>("decal-eyes");
  const [selectedStrandId, setSelectedStrandId] = useState<string | null>(null);
  const [userHairPresets, setUserHairPresets] = useState<HairShapePreset[]>(() =>
    loadSavedHairPresets(),
  );
  const [drawBrush, setDrawBrush] = useState<{
    width: number;
    thickness: number;
    mirrorX: boolean;
    crossSection: HairCrossSection;
  }>({
    width: 0.16,
    thickness: 0.075,
    mirrorX: true,
    crossSection: "diamond",
  });
  const [showUvOverlay, setShowUvOverlay] = useState<boolean>(false);
  const [uvOverlayTexture, setUvOverlayTexture] = useState<boolean>(true);
  const [uvOverlayWire, setUvOverlayWire] = useState<boolean>(true);
  const [uvOverlayHighlight, setUvOverlayHighlight] = useState<boolean>(true);
  const [showWireframe, setShowWireframe] = useState<boolean>(false);
  const [showSkeleton, setShowSkeleton] = useState<boolean>(false);
  const [loadingStatus, setLoadingStatus] = useState<string | null>("Loading Shonen Hero Base…");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modelVersion, setModelVersion] = useState<number>(0);

  // Right sidebar collapsible sections
  const [openSections, setOpenSections] = useState({
    body: true,
    morphs: true,
    skin: true,
    uv: true,
  });
  const [showBoneTree, setShowBoneTree] = useState<boolean>(false);

  // Refs to imperative Three.js & Canvas controllers
  const viewportHostRef = useRef<HTMLDivElement | null>(null);
  const viewportCtrlRef = useRef<VroidViewportController | null>(null);
  const compositorRef = useRef<FaceDecalCompositor | null>(null);
  const hairMatCtrlRef = useRef<HairMaterialController | null>(null);
  const hairPhysicsRef = useRef<HairPhysicsSimulator>(new HairPhysicsSimulator());
  const scalpFrameRef = useRef<HeadScalpFrame | null>(null);
  const scalpCapMeshRef = useRef<THREE.Mesh | null>(null);
  const hairStrandsGroupRef = useRef<THREE.Group | null>(null);
  const hairGuidesGroupRef = useRef<THREE.Group | null>(null);
  const strandHandlesGroupRef = useRef<THREE.Group | null>(null);
  const drawPreviewLineRef = useRef<THREE.Line | null>(null);
  const dragSessionRef = useRef<
    | { kind: "draw"; points: THREE.Vector3[] }
    | {
        kind: "guide-handle";
        guideId: string;
        pointIndex: number;
        plane: THREE.Plane;
      }
    | {
        kind: "strand-handle";
        strandId: string;
        pointIndex: number;
        plane: THREE.Plane;
      }
    | null
  >(null);

  const inspectedRef = useRef<InspectedModelHandle | null>(null);
  const rigCtrlRef = useRef<RigAndMorphController | null>(null);
  const miniUvCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayUvCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const modelFileInputRef = useRef<HTMLInputElement | null>(null);
  const layerPngInputRef = useRef<HTMLInputElement | null>(null);
  const decalPngInputRef = useRef<HTMLInputElement | null>(null);

  const projectRef = useRef<CharacterProjectState>(project);
  projectRef.current = project;
  const workspaceModeRef = useRef<"body-face" | "hair">(workspaceMode);
  workspaceModeRef.current = workspaceMode;
  const selectedStrandIdRef = useRef<string | null>(selectedStrandId);
  selectedStrandIdRef.current = selectedStrandId;
  const drawBrushRef = useRef(drawBrush);
  drawBrushRef.current = drawBrush;

  const redrawUvPreviews = useCallback(() => {
    const handle = inspectedRef.current;
    const comp = compositorRef.current;
    const calib = projectRef.current.uvCalibration;

    if (miniUvCanvasRef.current) {
      renderUvWireframePreview(miniUvCanvasRef.current, handle, calib, comp?.decalCanvas ?? null, {
        showTexture: true,
        showWireframe: true,
        highlightFrontFace: true,
      });
    }
    if (overlayUvCanvasRef.current) {
      renderUvWireframePreview(
        overlayUvCanvasRef.current,
        handle,
        calib,
        comp?.decalCanvas ?? null,
        {
          showTexture: uvOverlayTexture,
          showWireframe: uvOverlayWire,
          highlightFrontFace: uvOverlayHighlight,
        },
      );
    }
  }, [uvOverlayTexture, uvOverlayWire, uvOverlayHighlight]);

  const recompositeTexture = useCallback(
    (state: Pick<CharacterProjectState, "skinColor" | "uvCalibration" | "layers" | "decals">) => {
      const comp = compositorRef.current;
      if (!comp) return;
      comp.composite({
        skinColor: state.skinColor,
        uvCalibration: state.uvCalibration,
        layers: state.layers,
        decals: state.decals,
      });
      redrawUvPreviews();
    },
    [redrawUvPreviews],
  );

  // 1. Mount Three.js Viewport + 2048x2048 Compositor + Phase 2 Hair Controllers once
  useEffect(() => {
    const host = viewportHostRef.current;
    if (!host) return;
    const vp = new VroidViewportController(host);
    const comp = new FaceDecalCompositor(vp.getMaxAnisotropy());
    const hairMat = new HairMaterialController(vp.getMaxAnisotropy());
    comp.setOnImageLoaded(() => {
      recompositeTexture(projectRef.current);
    });
    hairMat.setOnImageLoaded(() => {
      hairMat.updateCalibration(projectRef.current.hair.calibration);
    });

    const strandsGroup = new THREE.Group();
    strandsGroup.name = "hairStrands";
    const guidesGroup = new THREE.Group();
    guidesGroup.name = "hairGuidesRoot";
    const handlesGroup = new THREE.Group();
    handlesGroup.name = "strandHandlesRoot";

    const drawGeo = new THREE.BufferGeometry();
    const drawMat = new THREE.LineBasicMaterial({
      color: 0x22d3ee,
      depthTest: false,
    });
    const drawLine = new THREE.Line(drawGeo, drawMat);
    drawLine.visible = false;
    drawLine.renderOrder = 40;

    vp.hairGroup.add(strandsGroup, guidesGroup, handlesGroup, drawLine);

    hairStrandsGroupRef.current = strandsGroup;
    hairGuidesGroupRef.current = guidesGroup;
    strandHandlesGroupRef.current = handlesGroup;
    drawPreviewLineRef.current = drawLine;
    viewportCtrlRef.current = vp;
    compositorRef.current = comp;
    hairMatCtrlRef.current = hairMat;

    const testDeltaQuat = new THREE.Quaternion();
    const identityQuat = new THREE.Quaternion();
    const raycaster = new THREE.Raycaster();
    const worldPt = new THREE.Vector3();
    const localPt = new THREE.Vector3();

    const disposeObjectTree = (obj: THREE.Object3D) => {
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (
          m.material &&
          m.material !== hairMat.strandMaterial &&
          m.material !== hairMat.scalpCapMaterial
        ) {
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    };

    const raycastDrawPointLocal = (ndc: THREE.Vector2): THREE.Vector3 | null => {
      const frame = scalpFrameRef.current;
      if (!frame) return null;
      raycaster.setFromCamera(ndc, vp.camera);

      // Priority 1: Visible/active Guide Cage surfaces for the active hair group
      const activeGroup = projectRef.current.hair.activeGroup;
      const guideTargets: THREE.Object3D[] = [];
      guidesGroup.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.userData?.kind === "guide-surface") {
          guideTargets.push(o);
        }
      });
      const prioritized = guideTargets.filter((o) => {
        const g = projectRef.current.hair.guides.find((gd) => gd.id === o.userData?.guideId);
        return g?.group === activeGroup;
      });
      const hitsGuide = raycaster.intersectObjects(
        prioritized.length > 0 ? prioritized : guideTargets,
        false,
      );
      if (hitsGuide[0]) {
        worldPt.copy(hitsGuide[0].point);
        return vp.hairGroup.worldToLocal(localPt.copy(worldPt)).clone();
      }

      // Priority 2: Character mesh head fallback or mathematical scalp sphere around head
      const primMesh = inspectedRef.current?.primaryMesh;
      if (primMesh) {
        const meshHits = raycaster.intersectObject(primMesh, false);
        if (meshHits[0]) {
          worldPt.copy(meshHits[0].point);
          const lp = vp.hairGroup.worldToLocal(localPt.copy(worldPt)).clone();
          projectPointOutsideScalp(lp, frame.ellipsoid, 0.06, lp);
          return lp;
        }
      }

      // Priority 3: Mathematical sphere at hairGroup origin with radius 1.15 * unitRadius
      const worldCenter = new THREE.Vector3();
      vp.hairGroup.getWorldPosition(worldCenter);
      const sphere = new THREE.Sphere(worldCenter, frame.unitRadius * 1.18);
      if (raycaster.ray.intersectSphere(sphere, worldPt)) {
        const lp = vp.hairGroup.worldToLocal(localPt.copy(worldPt)).clone();
        projectPointOutsideScalp(lp, frame.ellipsoid, 0.06, lp);
        return lp;
      }
      return null;
    };

    vp.setPointerHandlers({
      onPointerDown: (ndc) => {
        const mode =
          workspaceModeRef.current === "hair" ? vp.renderer.domElement.style.cursor : "grab";
        raycaster.setFromCamera(ndc, vp.camera);

        if (mode === "pointer") {
          // Check Strand Handles & Guide Handles in Edit Points mode
          const handleObjs: THREE.Object3D[] = [];
          handlesGroup.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) handleObjs.push(o);
          });
          guidesGroup.traverse((o) => {
            if ((o as THREE.Mesh).isMesh && o.userData?.kind === "guide-handle") {
              handleObjs.push(o);
            }
          });
          const hits = raycaster.intersectObjects(handleObjs, false);
          if (hits[0]) {
            const hit = hits[0];
            const camDir = new THREE.Vector3();
            vp.camera.getWorldDirection(camDir);
            const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, hit.point);
            const ud = hit.object.userData;
            if (ud?.kind === "guide-handle") {
              dragSessionRef.current = {
                kind: "guide-handle",
                guideId: ud.guideId as string,
                pointIndex: ud.pointIndex as number,
                plane,
              };
              return true;
            }
            if (ud?.kind === "strand-handle") {
              dragSessionRef.current = {
                kind: "strand-handle",
                strandId: ud.strandId as string,
                pointIndex: ud.pointIndex as number,
                plane,
              };
              return true;
            }
          }
          return false;
        }

        if (mode === "crosshair") {
          const pt = raycastDrawPointLocal(ndc);
          if (!pt) return false;
          dragSessionRef.current = { kind: "draw", points: [pt] };
          drawLine.geometry.setFromPoints([pt, pt.clone().addScalar(0.001)]);
          drawLine.visible = true;
          return true;
        }
        return false;
      },

      onPointerMove: (ndc) => {
        const session = dragSessionRef.current;
        if (!session) return;

        if (session.kind === "draw") {
          const pt = raycastDrawPointLocal(ndc);
          if (!pt) return;
          const last = session.points[session.points.length - 1];
          if (!last || pt.distanceTo(last) > 0.03) {
            session.points.push(pt);
            drawLine.geometry.setFromPoints(session.points);
          }
          return;
        }

        raycaster.setFromCamera(ndc, vp.camera);
        if (!raycaster.ray.intersectPlane(session.plane, worldPt)) return;
        const nextLocal = vp.hairGroup.worldToLocal(localPt.copy(worldPt)).clone();
        const frame = scalpFrameRef.current;
        if (frame && projectRef.current.hair.activeGroup !== "ahoge") {
          projectPointOutsideScalp(nextLocal, frame.ellipsoid, 0.03, nextLocal);
        }

        if (session.kind === "guide-handle") {
          setProject((prev) => ({
            ...prev,
            hair: {
              ...prev.hair,
              guides: prev.hair.guides.map((g) => {
                if (g.id !== session.guideId) return g;
                const nextPts = g.controlPoints.map((cp, idx) =>
                  idx === session.pointIndex
                    ? {
                        ...cp,
                        pos: [
                          Number(nextLocal.x.toFixed(4)),
                          Number(nextLocal.y.toFixed(4)),
                          Number(nextLocal.z.toFixed(4)),
                        ] as [number, number, number],
                      }
                    : cp,
                );
                return { ...g, controlPoints: nextPts };
              }),
            },
          }));
        } else if (session.kind === "strand-handle") {
          setProject((prev) => ({
            ...prev,
            hair: {
              ...prev.hair,
              editableStrands: prev.hair.editableStrands.map((st) => {
                if (st.id !== session.strandId) return st;
                const nextPts = st.points.map((p, idx) =>
                  idx === session.pointIndex
                    ? ([
                        Number(nextLocal.x.toFixed(4)),
                        Number(nextLocal.y.toFixed(4)),
                        Number(nextLocal.z.toFixed(4)),
                      ] as [number, number, number])
                    : p,
                );
                return { ...st, points: nextPts };
              }),
            },
          }));
        }
      },

      onPointerUp: () => {
        const session = dragSessionRef.current;
        dragSessionRef.current = null;
        if (!session) return;

        if (session.kind === "draw") {
          drawLine.visible = false;
          const frame = scalpFrameRef.current;
          if (!frame || session.points.length < 2) return;
          const curHair = projectRef.current.hair;
          const guide = curHair.guides.find((g) => g.group === curHair.activeGroup);
          const brush = drawBrushRef.current;
          const newStrand = refineDrawnStrokeToStrand(
            session.points,
            curHair.activeGroup,
            frame.ellipsoid,
            {
              mirrorX: brush.mirrorX,
              width: brush.width,
              thickness: brush.thickness,
              crossSection: brush.crossSection,
              radialOffset: guide?.radialOffset ?? 0.06,
            },
          );
          if (newStrand) {
            setProject((prev) => ({
              ...prev,
              hair: {
                ...prev.hair,
                editableStrands: [...prev.hair.editableStrands, newStrand],
              },
            }));
            setSelectedStrandId(newStrand.id);
          }
        }
      },
    });

    vp.setFrameCallback((dt, elapsedSec) => {
      const frame = scalpFrameRef.current;
      const rigCtrl = rigCtrlRef.current;
      const st = projectRef.current;
      if (!frame || !rigCtrl) return;

      // Apply manual Yaw/Pitch + Head Motion Test loop relative to bind pose
      const phys = st.hair.physics;
      const hasHeadTest =
        phys.headMotionMode !== "still" ||
        Math.abs(phys.manualHeadYawDeg) > 0.1 ||
        Math.abs(phys.manualHeadPitchDeg) > 0.1;

      if (hasHeadTest) {
        computeHeadTestRotation(phys, elapsedSec, testDeltaQuat);
        applyHeadTestRotation(rigCtrl, testDeltaQuat);
      } else {
        applyHeadTestRotation(rigCtrl, identityQuat);
      }

      // Sync hairGroup to head bone live world transform
      syncHairGroupToHead(vp.hairGroup, frame, st.faceMorphs.headWidth);

      // Step real-time Verlet spring/wind physics when not editing drag handles
      if (!dragSessionRef.current) {
        hairPhysicsRef.current.step(
          dt,
          elapsedSec,
          phys,
          vp.hairGroup.position,
          vp.hairGroup.quaternion,
          frame.ellipsoid,
        );
      }
    });

    const physSim = hairPhysicsRef.current;

    return () => {
      vp.setFrameCallback(null);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      disposeObjectTree(vp.hairGroup);
      physSim.syncChains([]);
      comp.dispose();
      hairMat.dispose();
      drawGeo.dispose();
      drawMat.dispose();
      vp.dispose();
      compositorRef.current = null;
      hairMatCtrlRef.current = null;
      viewportCtrlRef.current = null;
      inspectedRef.current = null;
      rigCtrlRef.current = null;
      scalpFrameRef.current = null;
    };
  }, [recompositeTexture]);

  // 2. Load & inspect the active 3D model whenever modelSource changes
  useEffect(() => {
    let cancelled = false;
    const src = project.modelSource;

    const runLoad = async () => {
      setLoadingStatus(`Loading ${src.name}…`);
      setLoadError(null);
      try {
        let resolvedUrl = src.url;
        if (src.key.startsWith("file:")) {
          const stored = await getFile(src.key);
          if (!stored) {
            throw new Error(`Uploaded model "${src.name}" not found in local file storage.`);
          }
          if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
          resolvedUrl = URL.createObjectURL(stored.blob);
          objectUrlRef.current = resolvedUrl;
        }

        const handle = await loadAndInspectModel(resolvedUrl, src.ext, src.name, src.fallbackUrl);
        if (cancelled) return;

        const rigCtrl = createRigAndMorphController(handle.root, handle.primaryMesh);
        inspectedRef.current = handle;
        rigCtrlRef.current = rigCtrl;

        // Build head-anchored scalp frame for Phase 2 Hair Studio
        const headBone =
          handle.primaryMesh && (handle.primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
            ? findHeadBoneIndex(handle.primaryMesh as THREE.SkinnedMesh).bone
            : null;
        const scalpFrame = computeHeadScalpFrame(handle.diagnostics, headBone, handle.root);
        scalpFrameRef.current = scalpFrame;

        const vp = viewportCtrlRef.current;
        const comp = compositorRef.current;
        const hairMat = hairMatCtrlRef.current;
        if (vp && comp) {
          comp.attachToModel(handle);
          vp.setCharacterModel(handle.root);
          applyBodySliders(rigCtrl, projectRef.current.bodySliders);
          applyFaceMorphs(rigCtrl, projectRef.current.faceMorphs);
          syncHairGroupToHead(vp.hairGroup, scalpFrame, projectRef.current.faceMorphs.headWidth);
          vp.setCameraPreset(projectRef.current.cameraPreset, true);

          if (hairMat && scalpCapMeshRef.current) {
            vp.hairGroup.remove(scalpCapMeshRef.current);
            scalpCapMeshRef.current.geometry.dispose();
            scalpCapMeshRef.current = null;
          }
          if (hairMat) {
            const capGeo = createFittedScalpCapGeometry(scalpFrame.ellipsoid);
            const capMesh = new THREE.Mesh(capGeo, hairMat.scalpCapMaterial);
            capMesh.name = "hairScalpCap";
            capMesh.visible = projectRef.current.hair.showScalpCap;
            vp.hairGroup.add(capMesh);
            scalpCapMeshRef.current = capMesh;
          }
        }

        // Auto-apply recommended UV calibration (Face Atlas for fragmented AI meshes, Original for clean UVs)
        const autoCalib =
          handle.diagnostics.faceUvAnalysis.recommendedUvMode === "face-atlas"
            ? handle.diagnostics.faceUvAnalysis.atlasCalibration
            : handle.diagnostics.faceUvAnalysis.originalCalibration;

        setProject((prev) => {
          const next = { ...prev, uvCalibration: { ...autoCalib } };
          projectRef.current = next;
          return next;
        });
        setModelVersion((v) => v + 1);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Failed to load 3D model.");
        }
      } finally {
        if (!cancelled) {
          setLoadingStatus(null);
        }
      }
    };

    void runLoad();
    return () => {
      cancelled = true;
    };
  }, [project.modelSource]);

  // 3. Apply body proportion sliders to Mixamo rig
  useEffect(() => {
    const rigCtrl = rigCtrlRef.current;
    if (!rigCtrl) return;
    applyBodySliders(rigCtrl, project.bodySliders);
  }, [project.bodySliders, modelVersion]);

  // 4. Apply procedural head morph targets
  useEffect(() => {
    const rigCtrl = rigCtrlRef.current;
    if (!rigCtrl) return;
    applyFaceMorphs(rigCtrl, project.faceMorphs);
  }, [project.faceMorphs, modelVersion]);

  // 5. Sync UV mapping mode & recomposite 2048x2048 CanvasTexture
  useEffect(() => {
    const handle = inspectedRef.current;
    if (handle && handle.activeUvMode !== project.uvCalibration.uvMode) {
      applyUvMappingMode(handle, project.uvCalibration.uvMode);
    }
    recompositeTexture({
      skinColor: project.skinColor,
      uvCalibration: project.uvCalibration,
      layers: project.layers,
      decals: project.decals,
    });
  }, [
    project.skinColor,
    project.uvCalibration,
    project.layers,
    project.decals,
    modelVersion,
    recompositeTexture,
  ]);

  // 6. Redraw UV preview canvas whenever overlay toggles or collapses change
  useEffect(() => {
    redrawUvPreviews();
  }, [
    showUvOverlay,
    openSections.uv,
    uvOverlayTexture,
    uvOverlayWire,
    uvOverlayHighlight,
    redrawUvPreviews,
  ]);

  // 7. Wireframe & Skeleton diagnostic toggles
  useEffect(() => {
    viewportCtrlRef.current?.setWireframe(showWireframe);
  }, [showWireframe, modelVersion]);

  useEffect(() => {
    viewportCtrlRef.current?.setShowSkeleton(showSkeleton);
  }, [showSkeleton, modelVersion]);

  // 8. Phase 2: Sync Hair Material Textures + Color Calibration
  useEffect(() => {
    hairMatCtrlRef.current?.updateCalibration(project.hair.calibration);
  }, [project.hair.calibration, modelVersion]);

  // 9. Phase 2: Sync Hair Interaction Mode cleanly with OrbitControls
  useEffect(() => {
    const vp = viewportCtrlRef.current;
    if (!vp) return;
    vp.setInteractionMode(workspaceMode === "hair" ? interactionMode : "orbit");
  }, [workspaceMode, interactionMode]);

  // 10. Phase 2: Rebuild 3D Hair Strands, Scalp Cap, Guide Wireframes, & Edit Handles
  useEffect(() => {
    const strandsGroup = hairStrandsGroupRef.current;
    const guidesGroup = hairGuidesGroupRef.current;
    const handlesGroup = strandHandlesGroupRef.current;
    const hairMat = hairMatCtrlRef.current;
    const frame = scalpFrameRef.current;
    if (!strandsGroup || !guidesGroup || !handlesGroup || !hairMat || !frame) return;

    const clearGroup = (g: THREE.Group) => {
      while (g.children.length > 0) {
        const ch = g.children[0]!;
        g.remove(ch);
        ch.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry) m.geometry.dispose();
          if (
            m.material &&
            m.material !== hairMat.strandMaterial &&
            m.material !== hairMat.scalpCapMaterial
          ) {
            if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
            else m.material.dispose();
          }
        });
      }
    };

    clearGroup(strandsGroup);
    clearGroup(guidesGroup);
    clearGroup(handlesGroup);

    if (scalpCapMeshRef.current) {
      scalpCapMeshRef.current.visible = project.hair.showScalpCap;
    }

    // Collect Procedural Strands + Editable/Drawn Strands across visible guides
    const allStrands: HairStrandData[] = [];
    for (const guide of project.hair.guides) {
      if (!guide.visible) continue;
      const procParams = project.hair.proceduralByGroup[guide.group];
      const generated = generateProceduralStrandsForGuide(guide, procParams, frame.ellipsoid);
      allStrands.push(...generated);
    }
    for (const custom of project.hair.editableStrands) {
      if (custom.visible) allStrands.push(custom);
    }

    const physicsTargets: HairPhysicsChainTarget[] = [];
    for (const strand of allStrands) {
      const sides: (1 | -1)[] = strand.mirrorX ? [1, -1] : [1];
      for (const side of sides) {
        const geo = buildStrandGeometry(strand, side, undefined, 16);
        const mesh = new THREE.Mesh(geo, hairMat.strandMaterial);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = {
          kind: "hair-strand",
          strandId: strand.id,
          group: strand.group,
          mirrorSign: side,
        };
        strandsGroup.add(mesh);
        physicsTargets.push({ mesh, strand, mirrorSign: side });
      }
    }

    hairPhysicsRef.current.syncChains(physicsTargets);

    // Build Guide Visuals + Guide Cage Surfaces (for Draw Stroke projection & Edit Points)
    const activeGuide =
      project.hair.guides.find((g) => g.group === project.hair.activeGroup) ??
      project.hair.guides[0] ??
      null;
    const isEditMode = workspaceMode === "hair" && interactionMode === "edit-hair";
    const showVisualGuides = workspaceMode === "hair" && project.hair.showGuides;

    const visualGuides = buildGuideVisualGroup(
      project.hair.guides,
      activeGuide?.id ?? null,
      frame.ellipsoid,
      showVisualGuides,
      isEditMode,
    );
    guidesGroup.add(visualGuides);

    // Build Draggable Control Handles for the selected editable strand in Edit Points mode
    if (isEditMode && selectedStrandId) {
      const sel = project.hair.editableStrands.find((s) => s.id === selectedStrandId);
      if (sel) {
        const hGeo = new THREE.SphereGeometry(0.052, 10, 8);
        const color = new THREE.Color(HAIR_GROUP_COLORS[sel.group]);
        sel.points.forEach((pt, pointIndex) => {
          const hMat = new THREE.MeshBasicMaterial({
            color: pointIndex === 0 ? 0xffffff : color,
            depthTest: false,
          });
          const sphere = new THREE.Mesh(hGeo, hMat);
          sphere.position.set(pt[0], pt[1], pt[2]);
          sphere.renderOrder = 35;
          sphere.userData = {
            kind: "strand-handle",
            strandId: sel.id,
            pointIndex,
          };
          handlesGroup.add(sphere);
        });
      }
    }

    // Re-sync wireframe state onto newly built hair meshes if Wire is active
    vpSetWireframeOnHair(strandsGroup, showWireframe);
  }, [
    project.hair.guides,
    project.hair.proceduralByGroup,
    project.hair.editableStrands,
    project.hair.showGuides,
    project.hair.showScalpCap,
    project.hair.activeGroup,
    workspaceMode,
    interactionMode,
    selectedStrandId,
    showWireframe,
    modelVersion,
  ]);

  const diagnostics = inspectedRef.current?.diagnostics ?? null;

  const selectedDecal = useMemo(
    () => project.decals.find((d) => d.id === selectedDecalId) ?? project.decals[0] ?? null,
    [project.decals, selectedDecalId],
  );

  // Handlers
  const handleCameraPreset = (preset: CameraPresetId) => {
    setProject((prev) => ({ ...prev, cameraPreset: preset }));
    viewportCtrlRef.current?.setCameraPreset(preset, false);
  };

  const handleSelectModelKey = (key: string) => {
    const builtin = BUILTIN_MODELS.find((m) => m.key === key);
    if (builtin) {
      setProject((prev) => ({
        ...prev,
        modelSource: {
          key: builtin.key,
          name: builtin.name,
          url: builtin.url,
          fallbackUrl: builtin.fallbackUrl,
          ext: builtin.ext,
          isCustom: false,
        },
      }));
      return;
    }
    const custom = customModels.find((m) => m.key === key);
    if (custom) {
      setProject((prev) => ({
        ...prev,
        modelSource: {
          key: custom.key,
          name: custom.name,
          url: custom.key,
          ext: custom.ext,
          isCustom: true,
        },
      }));
    }
  };

  const handleUploadModelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "glb";
    if (!["glb", "gltf", "fbx", "vrm"].includes(ext)) {
      setLoadError("Unsupported 3D format. Please upload a .glb, .gltf, .fbx, or .vrm file.");
      return;
    }
    const id = `file:vroid3d-${Date.now()}`;
    const displayName = file.name.replace(/\.[^.]+$/, "");
    await putFile(id, file, file.name, "base-model");
    const entry: CustomBaseModel = {
      id,
      key: id,
      name: displayName,
      ext,
      addedAt: Date.now(),
    };
    const nextList = upsertBaseModel(customModels, entry);
    setCustomModels(nextList);
    saveBaseModels(nextList);

    setProject((prev) => ({
      ...prev,
      modelSource: {
        key: id,
        name: displayName,
        url: id,
        ext,
        isCustom: true,
      },
    }));
  };

  const handleResetAllSliders = () => {
    setProject((prev) => ({
      ...prev,
      bodySliders: createDefaultBodySliders(),
      faceMorphs: createDefaultFaceMorphs(),
      skinColor: createDefaultSkinColor(),
    }));
  };

  const handleUpdateBody = (key: keyof BodySliderState, value: number) => {
    setProject((prev) => ({
      ...prev,
      bodySliders: { ...prev.bodySliders, [key]: value },
    }));
  };

  const handleUpdateMorph = (key: keyof FaceMorphState, value: number) => {
    setProject((prev) => ({
      ...prev,
      faceMorphs: { ...prev.faceMorphs, [key]: value },
    }));
  };

  const handleUpdateSkin = (patch: Partial<SkinColorState>) => {
    setProject((prev) => ({
      ...prev,
      skinColor: { ...prev.skinColor, ...patch },
    }));
  };

  const handleUpdateUv = (patch: Partial<UvCalibrationState>) => {
    setProject((prev) => ({
      ...prev,
      uvCalibration: { ...prev.uvCalibration, ...patch },
    }));
  };

  const handleSwitchUvMode = (mode: UvMappingMode) => {
    const analysis = inspectedRef.current?.diagnostics.faceUvAnalysis;
    if (analysis) {
      const targetCalib =
        mode === "face-atlas" ? analysis.atlasCalibration : analysis.originalCalibration;
      setProject((prev) => ({ ...prev, uvCalibration: { ...targetCalib } }));
    } else {
      handleUpdateUv({ uvMode: mode });
    }
  };

  const handleAutoDetectFaceUvs = () => {
    const analysis = inspectedRef.current?.diagnostics.faceUvAnalysis;
    if (!analysis) return;
    const mode = project.uvCalibration.uvMode;
    const detected =
      mode === "face-atlas" ? analysis.atlasCalibration : analysis.originalCalibration;
    setProject((prev) => ({ ...prev, uvCalibration: { ...detected } }));
  };

  const handleExpressionPreset = (presetId: ExpressionPresetId) => {
    setProject((prev) => ({
      ...prev,
      activeExpression: presetId,
      decals: applyExpressionPresetToDecals(prev.decals, presetId),
    }));
  };

  const handleUpdateDecal = (id: string, patch: Partial<FaceDecalItem>) => {
    setProject((prev) => ({
      ...prev,
      decals: prev.decals.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    }));
  };

  const handleToggleDecalMirror = (decal: FaceDecalItem) => {
    const nextMirror = !decal.mirrorX;
    // Convert cleanly between absolute X (0..1) and distance from centerline (0..0.44)
    const nextX = nextMirror
      ? Math.max(0.06, Math.min(0.38, Math.abs(decal.x - 0.5) || 0.16))
      : Math.max(0.1, Math.min(0.9, 0.5 + decal.x));
    handleUpdateDecal(decal.id, { mirrorX: nextMirror, x: Number(nextX.toFixed(3)) });
  };

  const handleAddDecalPreset = (category: DecalCategory) => {
    const first = presetsForCategory(category)[0];
    const id = `decal-${category}-${Date.now()}`;
    const newDecal: FaceDecalItem = {
      id,
      name: `${DECAL_CATEGORY_LABELS[category]}`,
      category,
      presetId: first?.id ?? "mark-beauty-mole",
      visible: true,
      x: first?.defaultMirrorX ? 0.18 : 0.5,
      y: category === "marks" ? 0.56 : 0.5,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      color: category === "marks" ? "#b91c1c" : "#3b82f6",
      opacity: 0.95,
      mirrorX: first?.defaultMirrorX ?? false,
    };
    setProject((prev) => ({ ...prev, decals: [...prev.decals, newDecal] }));
    setSelectedDecalId(id);
  };

  const handleUploadCustomDecalPng = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : null;
      if (!dataUrl) return;
      const id = `decal-custom-${Date.now()}`;
      const newDecal: FaceDecalItem = {
        id,
        name: file.name.replace(/\.[^.]+$/, "").slice(0, 22) || "Custom Decal",
        category: "custom",
        presetId: "custom-png",
        visible: true,
        x: 0.5,
        y: 0.5,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        color: "#ffffff",
        opacity: 1,
        mirrorX: false,
        customImageDataUrl: dataUrl,
      };
      setProject((prev) => ({ ...prev, decals: [...prev.decals, newDecal] }));
      setSelectedDecalId(id);
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteDecal = (id: string) => {
    setProject((prev) => {
      const next = prev.decals.filter((d) => d.id !== id);
      if (selectedDecalId === id && next[0]) {
        setSelectedDecalId(next[0].id);
      }
      return { ...prev, decals: next };
    });
  };

  // Layer Stack handlers (stored bottom-to-top in project.layers; rendered top-to-bottom in UI!)
  const handleUpdateLayer = (id: string, patch: Partial<CompositorLayer>) => {
    setProject((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  };

  const handleMoveLayer = (id: string, direction: "up" | "down") => {
    setProject((prev) => {
      const idx = prev.layers.findIndex((l) => l.id === id);
      if (idx < 0) return prev;
      // Moving "up" in visual stack = higher array index (drawn later / on top)
      const targetIdx = direction === "up" ? idx + 1 : idx - 1;
      if (targetIdx < 0 || targetIdx >= prev.layers.length) return prev;
      const next = [...prev.layers];
      const [item] = next.splice(idx, 1);
      next.splice(targetIdx, 0, item!);
      return { ...prev, layers: next };
    });
  };

  const handleDeleteLayer = (id: string) => {
    setProject((prev) => ({
      ...prev,
      layers: prev.layers.filter((l) => l.id !== id || l.locked),
    }));
  };

  const handleAddColorWashLayer = () => {
    const newLayer: CompositorLayer = {
      id: `layer-wash-${Date.now()}`,
      name: `Tint Wash ${project.layers.length}`,
      kind: "color-wash",
      visible: true,
      opacity: 0.22,
      blendMode: "soft-light",
      color: "#fda4af",
      region: "face",
    };
    setProject((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
  };

  const handleUploadLayerPng = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : null;
      if (!dataUrl) return;
      const newLayer: CompositorLayer = {
        id: `layer-png-${Date.now()}`,
        name: file.name.replace(/\.[^.]+$/, "").slice(0, 22) || "PNG Layer",
        kind: "png-overlay",
        visible: true,
        opacity: 1,
        blendMode: "source-over",
        imageDataUrl: dataUrl,
        region: "face",
      };
      setProject((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
    };
    reader.readAsDataURL(file);
  };

  // Phase 2 Hair Studio handlers
  const allHairPresets = useMemo(
    () => [...BUILTIN_HAIR_PRESETS, ...userHairPresets],
    [userHairPresets],
  );

  const handleUpdateHair = useCallback((updater: (prev: HairProjectState) => HairProjectState) => {
    setProject((prev) => ({ ...prev, hair: updater(prev.hair) }));
  }, []);

  const handleConvertProceduralToEditable = (group: HairGroupId) => {
    const frame = scalpFrameRef.current;
    if (!frame) return;
    const guide = project.hair.guides.find((g) => g.group === group);
    if (!guide) return;
    const procParams = project.hair.proceduralByGroup[group];
    const generated = generateProceduralStrandsForGuide(guide, procParams, frame.ellipsoid);
    const converted = convertProceduralToEditableStrands(generated);
    setProject((prev) => ({
      ...prev,
      hair: {
        ...prev.hair,
        proceduralByGroup: {
          ...prev.hair.proceduralByGroup,
          [group]: { ...prev.hair.proceduralByGroup[group], strandCount: 0 },
        },
        editableStrands: [...prev.hair.editableStrands, ...converted],
      },
    }));
    if (converted[0]) setSelectedStrandId(converted[0].id);
  };

  const handleDuplicateStrand = (id: string) => {
    const src = project.hair.editableStrands.find((s) => s.id === id);
    if (!src) return;
    const copyId = `copy-${src.group}-${Date.now()}`;
    const copy: HairStrandData = {
      ...src,
      id: copyId,
      name: `${src.name} Copy`,
      points: src.points.map((p) => [p[0] + 0.05, p[1], p[2]]),
    };
    setProject((prev) => ({
      ...prev,
      hair: { ...prev.hair, editableStrands: [...prev.hair.editableStrands, copy] },
    }));
    setSelectedStrandId(copyId);
  };

  const handleDeleteStrand = (id: string) => {
    setProject((prev) => ({
      ...prev,
      hair: {
        ...prev.hair,
        editableStrands: prev.hair.editableStrands.filter((s) => s.id !== id),
      },
    }));
    if (selectedStrandId === id) setSelectedStrandId(null);
  };

  const handleUndoLastDrawn = () => {
    setProject((prev) => ({
      ...prev,
      hair: {
        ...prev.hair,
        editableStrands: prev.hair.editableStrands.slice(0, -1),
      },
    }));
  };

  const handleApplyHairPreset = (preset: HairShapePreset) => {
    setSelectedStrandId(null);
    setProject((prev) => ({
      ...prev,
      hair: applyHairPresetToState(preset, prev.hair.physics),
    }));
  };

  const handleSaveUserHairPreset = (name: string) => {
    const entry = createUserPresetFromState(name, project.hair);
    const next = [entry, ...userHairPresets];
    setUserHairPresets(next);
    saveHairPresets(next);
    setProject((prev) => ({
      ...prev,
      hair: { ...prev.hair, activePresetId: entry.id },
    }));
  };

  const handleRenameUserHairPreset = (id: string, newName: string) => {
    const next = renameSavedHairPreset(userHairPresets, id, newName);
    setUserHairPresets(next);
    saveHairPresets(next);
  };

  const handleDeleteUserHairPreset = (id: string) => {
    const next = deleteSavedHairPreset(userHairPresets, id);
    setUserHairPresets(next);
    saveHairPresets(next);
  };

  const handleExportHairPresetJson = (preset: HairShapePreset) => {
    const json = exportHairPresetJson(preset);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${preset.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "hair-preset"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportHairPresetJson = (raw: string) => {
    const parsed = parseHairPresetJson(raw);
    const next = [parsed, ...userHairPresets];
    setUserHairPresets(next);
    saveHairPresets(next);
    handleApplyHairPreset(parsed);
  };

  const skinHex = rgbToHex(project.skinColor.r, project.skinColor.g, project.skinColor.b);
  const visualLayersTopDown = useMemo(() => [...project.layers].reverse(), [project.layers]);

  return (
    <div
      className="flex h-dvh flex-col bg-[#0d111a] text-slate-100 select-none overflow-hidden"
      data-testid="vroid3d-studio"
    >
      {/* Hidden File Inputs */}
      <input
        ref={modelFileInputRef}
        type="file"
        accept=".glb,.gltf,.fbx,.vrm"
        className="hidden"
        onChange={handleUploadModelFile}
      />
      <input
        ref={layerPngInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        className="hidden"
        onChange={handleUploadLayerPng}
      />
      <input
        ref={decalPngInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        className="hidden"
        onChange={handleUploadCustomDecalPng}
      />

      {/* Top Studio Bar */}
      <header className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 border-b border-slate-800 bg-[#121723] px-3 py-1.5 shrink-0">
        <div className="flex items-center gap-2 shrink-0">
          <h1 className="font-display text-base sm:text-lg tracking-wide text-white">
            MANGAKA<span className="text-cyan-400">DESK</span>
          </h1>
          <span className="hidden md:inline-flex items-center gap-1 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
            <Sparkles className="h-3 w-3" />
            3D Studio · Phase 1–2
          </span>
        </div>

        {/* MangakaDesk Workspace Navigation */}
        <nav
          aria-label="Workspace views"
          className="flex items-center gap-1 text-xs overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => onGoTab("panels")}
            className="whitespace-nowrap rounded px-2.5 py-1 font-semibold text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors"
          >
            Manga Panels {elementCount > 0 ? `(${elementCount})` : ""}
          </button>
          <button
            type="button"
            onClick={() => onGoTab("create")}
            aria-pressed="true"
            className="whitespace-nowrap rounded px-2.5 py-1 font-semibold bg-slate-100 text-slate-950"
          >
            Create Character
          </button>
          <button
            type="button"
            onClick={() => onGoTab("scenes")}
            className="whitespace-nowrap rounded px-2.5 py-1 font-semibold text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors"
          >
            Scenes
          </button>
          <button
            type="button"
            onClick={() => onGoTab("pose")}
            className="whitespace-nowrap rounded px-2.5 py-1 font-semibold text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors"
          >
            Pose & Stage
          </button>
        </nav>

        {/* 2D Studio / 3D Studio Toggle */}
        <div className="flex items-center rounded border border-slate-700 bg-[#0b0f17] p-0.5 text-[11px] font-semibold shrink-0">
          <button
            type="button"
            onClick={onSwitchTo2D}
            data-testid="switch-to-2d-studio-btn"
            className="rounded-xs px-2 py-0.5 text-slate-400 hover:text-white transition-colors"
          >
            2D Studio
          </button>
          <span className="rounded-xs bg-cyan-500 px-2 py-0.5 text-slate-950">3D Studio</span>
        </div>

        {/* Workspace Switcher: Body & Face vs Hair Studio */}
        <div
          className="flex items-center rounded border border-slate-700 bg-[#0b0f17] p-0.5 text-[11px] font-semibold shrink-0"
          role="group"
          aria-label="3D Studio Workspace"
        >
          <button
            type="button"
            data-testid="workspace-mode-body"
            onClick={() => {
              setWorkspaceMode("body-face");
              setInteractionMode("orbit");
            }}
            className={`inline-flex items-center gap-1 rounded-xs px-2.5 py-0.5 transition-colors ${
              workspaceMode === "body-face"
                ? "bg-slate-200 text-slate-950"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <User className="h-3 w-3" />
            Body & Face
          </button>
          <button
            type="button"
            data-testid="workspace-mode-hair"
            onClick={() => {
              setWorkspaceMode("hair");
              if (project.cameraPreset === "full-body") {
                handleCameraPreset("head-hair");
              }
            }}
            className={`inline-flex items-center gap-1 rounded-xs px-2.5 py-0.5 transition-colors ${
              workspaceMode === "hair"
                ? "bg-indigo-500 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Scissors className="h-3 w-3" />
            Hair Studio
          </button>
        </div>

        {/* Model Selector + Upload + Reset */}
        <div className="ml-auto flex items-center gap-2 shrink-0">
          <select
            aria-label="Base 3D Model"
            data-testid="vroid3d-model-select"
            value={project.modelSource.key}
            onChange={(e) => handleSelectModelKey(e.target.value)}
            className="max-w-[175px] rounded border border-slate-700 bg-[#0b0f17] px-2 py-1 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
          >
            <optgroup label="Built-in Mixamo Bases">
              {BUILTIN_MODELS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.name}
                </option>
              ))}
            </optgroup>
            {customModels.length > 0 && (
              <optgroup label="Uploaded Custom Models">
                {customModels.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.name} (.{m.ext})
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          <button
            type="button"
            onClick={() => modelFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-cyan-400/60 hover:text-white transition-colors"
          >
            <Upload className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Load GLB/FBX</span>
          </button>

          <button
            type="button"
            onClick={handleResetAllSliders}
            data-testid="vroid3d-reset-all-btn"
            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800/60 px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-amber-400/60 hover:text-amber-200 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Reset Sliders</span>
          </button>
        </div>
      </header>

      {/* Main 3-Pane Studio Workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* ================= LEFT SIDEBAR: Body/Face OR Hair Studio ================= */}
        {workspaceMode === "hair" ? (
          <HairLeftSidebar
            hair={project.hair}
            leftTab={hairLeftTab}
            onChangeLeftTab={setHairLeftTab}
            selectedStrandId={selectedStrandId}
            onSelectStrand={setSelectedStrandId}
            interactionMode={interactionMode}
            onChangeInteractionMode={setInteractionMode}
            drawBrush={drawBrush}
            onChangeDrawBrush={(patch) => setDrawBrush((b) => ({ ...b, ...patch }))}
            onUpdateHair={handleUpdateHair}
            onConvertProceduralToEditable={handleConvertProceduralToEditable}
            onDuplicateStrand={handleDuplicateStrand}
            onDeleteStrand={handleDeleteStrand}
            onUndoLastDrawn={handleUndoLastDrawn}
            allPresets={allHairPresets}
            onApplyPreset={handleApplyHairPreset}
            onSaveUserPreset={handleSaveUserHairPreset}
            onRenameUserPreset={handleRenameUserHairPreset}
            onDeleteUserPreset={handleDeleteUserHairPreset}
            onExportPresetJson={handleExportHairPresetJson}
            onImportPresetJson={handleImportHairPresetJson}
          />
        ) : (
          <aside className="w-[300px] xl:w-[325px] shrink-0 border-r border-slate-800 bg-[#121622] flex flex-col min-h-0">
            {/* Left Tab Switcher */}
            <div className="grid grid-cols-3 border-b border-slate-800 bg-[#0e121b] p-1 gap-1 shrink-0">
              {(
                [
                  { id: "decals", label: "Face Decals", icon: Smile },
                  { id: "layers", label: "Layers", icon: Layers },
                  { id: "inspector", label: "Inspector", icon: Info },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`left-tab-${id}`}
                  onClick={() => setLeftTab(id)}
                  className={`flex items-center justify-center gap-1 rounded px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                    leftTab === id
                      ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {/* ---------- TAB 1: FACE DECALS & EXPRESSIONS ---------- */}
              {leftTab === "decals" && (
                <>
                  {/* Expression Presets */}
                  <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Expression Presets
                      </span>
                      <span className="text-[10px] text-cyan-300 font-mono">
                        {EXPRESSION_PRESET_RECIPES[project.activeExpression].label}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {(Object.keys(EXPRESSION_PRESET_RECIPES) as ExpressionPresetId[]).map(
                        (id) => {
                          const active = project.activeExpression === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              data-testid={`expr-preset-${id}`}
                              onClick={() => handleExpressionPreset(id)}
                              className={`rounded px-1 py-1.5 text-[10px] font-semibold transition-colors ${
                                active
                                  ? "bg-cyan-500 text-slate-950"
                                  : "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
                              }`}
                            >
                              {EXPRESSION_PRESET_RECIPES[id].label}
                            </button>
                          );
                        },
                      )}
                    </div>
                  </section>

                  {/* Active Decal Items List */}
                  <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Face Decals ({project.decals.length})
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleAddDecalPreset("marks")}
                          title="Add procedural mark decal"
                          className="inline-flex items-center gap-0.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-slate-700"
                        >
                          <Plus className="h-3 w-3" />
                          Mark
                        </button>
                        <button
                          type="button"
                          onClick={() => decalPngInputRef.current?.click()}
                          title="Upload custom PNG face decal"
                          className="inline-flex items-center gap-1 rounded bg-cyan-500/20 border border-cyan-500/40 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300 hover:bg-cyan-500/30"
                        >
                          <ImagePlus className="h-3 w-3" />
                          PNG
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1 max-h-[195px] overflow-y-auto pr-0.5">
                      {project.decals.map((decal) => {
                        const isSel = selectedDecal?.id === decal.id;
                        return (
                          <div
                            key={decal.id}
                            onClick={() => setSelectedDecalId(decal.id)}
                            data-testid={`decal-row-${decal.id}`}
                            className={`flex items-center gap-1.5 rounded px-2 py-1.5 cursor-pointer border text-xs transition-colors ${
                              isSel
                                ? "border-cyan-500/60 bg-cyan-500/15 text-white"
                                : "border-slate-800/80 bg-[#141926] text-slate-300 hover:border-slate-700"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleUpdateDecal(decal.id, { visible: !decal.visible });
                              }}
                              title={decal.visible ? "Hide decal" : "Show decal"}
                              className="text-slate-400 hover:text-white"
                            >
                              {decal.visible ? (
                                <Eye className="h-3.5 w-3.5 text-cyan-400" />
                              ) : (
                                <EyeOff className="h-3.5 w-3.5 text-slate-600" />
                              )}
                            </button>

                            <span
                              className="h-3 w-3 rounded-full border border-white/20 shrink-0"
                              style={{ backgroundColor: decal.color }}
                            />

                            <span className="truncate font-medium text-[11px] flex-1">
                              {decal.name}
                            </span>

                            {decal.mirrorX && (
                              <span
                                title="X-Symmetry Mirror Enabled"
                                className="rounded bg-indigo-500/20 px-1 text-[9px] font-semibold text-indigo-300"
                              >
                                2×
                              </span>
                            )}

                            {decal.category === "custom" || decal.id.startsWith("decal-marks-") ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteDecal(decal.id);
                                }}
                                title="Delete decal"
                                className="text-slate-500 hover:text-rose-400"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Selected Decal Detailed Controls */}
                  {selectedDecal && (
                    <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-white">
                            {selectedDecal.name}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {DECAL_CATEGORY_LABELS[selectedDecal.category]}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleDecalMirror(selectedDecal)}
                          data-testid="decal-mirror-toggle"
                          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-semibold border transition-colors ${
                            selectedDecal.mirrorX
                              ? "border-indigo-400/60 bg-indigo-500/20 text-indigo-200"
                              : "border-slate-700 bg-slate-800 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          <FlipHorizontal2 className="h-3 w-3" />
                          {selectedDecal.mirrorX ? "Mirror X: ON" : "Mirror X: OFF"}
                        </button>
                      </div>

                      {/* Preset Style Picker (for built-in vector categories) */}
                      {selectedDecal.category !== "custom" && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Built-in Vector Style
                          </div>
                          <div className="grid grid-cols-2 gap-1">
                            {presetsForCategory(selectedDecal.category).map((p) => {
                              const active = selectedDecal.presetId === p.id;
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateDecal(selectedDecal.id, {
                                      presetId: p.id,
                                      visible: true,
                                      customImageDataUrl: undefined,
                                    })
                                  }
                                  className={`rounded px-2 py-1 text-left text-[10px] font-medium truncate border transition-colors ${
                                    active
                                      ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
                                      : "border-slate-800 bg-[#141926] text-slate-300 hover:border-slate-700"
                                  }`}
                                >
                                  {p.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Position / Scale / Rotation / Opacity */}
                      <div className="space-y-2 pt-1 border-t border-slate-800/80">
                        <StudioSlider
                          label={selectedDecal.mirrorX ? "X Spacing (from Center)" : "X Position"}
                          value={selectedDecal.x}
                          min={selectedDecal.mirrorX ? 0.02 : 0.05}
                          max={selectedDecal.mirrorX ? 0.42 : 0.95}
                          step={0.005}
                          displayValue={`${Math.round(selectedDecal.x * 100)}%`}
                          onChange={(v) => handleUpdateDecal(selectedDecal.id, { x: v })}
                        />
                        <StudioSlider
                          label="Y Position"
                          value={selectedDecal.y}
                          min={0.05}
                          max={0.95}
                          step={0.005}
                          displayValue={`${Math.round(selectedDecal.y * 100)}%`}
                          onChange={(v) => handleUpdateDecal(selectedDecal.id, { y: v })}
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <StudioSlider
                            label="Scale X"
                            value={selectedDecal.scaleX}
                            min={0.25}
                            max={2.4}
                            step={0.02}
                            displayValue={`${selectedDecal.scaleX.toFixed(2)}×`}
                            onChange={(v) => handleUpdateDecal(selectedDecal.id, { scaleX: v })}
                          />
                          <StudioSlider
                            label="Scale Y"
                            value={selectedDecal.scaleY}
                            min={0.25}
                            max={2.4}
                            step={0.02}
                            displayValue={`${selectedDecal.scaleY.toFixed(2)}×`}
                            onChange={(v) => handleUpdateDecal(selectedDecal.id, { scaleY: v })}
                          />
                        </div>
                        <StudioSlider
                          label="Rotation"
                          value={selectedDecal.rotation}
                          min={-90}
                          max={90}
                          step={1}
                          displayValue={`${Math.round(selectedDecal.rotation)}°`}
                          onChange={(v) => handleUpdateDecal(selectedDecal.id, { rotation: v })}
                        />
                        <StudioSlider
                          label="Opacity"
                          value={selectedDecal.opacity}
                          min={0}
                          max={1}
                          step={0.02}
                          displayValue={`${Math.round(selectedDecal.opacity * 100)}%`}
                          onChange={(v) => handleUpdateDecal(selectedDecal.id, { opacity: v })}
                        />

                        {/* Color / Tint Controls */}
                        <div className="flex items-center gap-2 pt-1">
                          <label className="flex-1 flex items-center justify-between rounded border border-slate-800 bg-[#141926] px-2 py-1 text-[11px]">
                            <span className="text-slate-300">Primary Tint</span>
                            <input
                              type="color"
                              value={selectedDecal.color}
                              onChange={(e) =>
                                handleUpdateDecal(selectedDecal.id, { color: e.target.value })
                              }
                              className="h-5 w-7 cursor-pointer rounded bg-transparent border-0"
                            />
                          </label>
                          {(selectedDecal.category === "eyes" ||
                            selectedDecal.category === "mouth") && (
                            <label className="flex-1 flex items-center justify-between rounded border border-slate-800 bg-[#141926] px-2 py-1 text-[11px]">
                              <span className="text-slate-300">Line Ink</span>
                              <input
                                type="color"
                                value={selectedDecal.secondaryColor ?? "#18141c"}
                                onChange={(e) =>
                                  handleUpdateDecal(selectedDecal.id, {
                                    secondaryColor: e.target.value,
                                  })
                                }
                                className="h-5 w-7 cursor-pointer rounded bg-transparent border-0"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </section>
                  )}
                </>
              )}

              {/* ---------- TAB 2: 2048x2048 LAYER STACK ---------- */}
              {leftTab === "layers" && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      2048×2048 Layer Stack
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">Top → Bottom</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => layerPngInputRef.current?.click()}
                      data-testid="add-png-layer-btn"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded border border-cyan-500/40 bg-cyan-500/15 px-2 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      Upload PNG Layer
                    </button>
                    <button
                      type="button"
                      onClick={handleAddColorWashLayer}
                      data-testid="add-wash-layer-btn"
                      className="inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Wash
                    </button>
                  </div>

                  <div className="space-y-2">
                    {visualLayersTopDown.map((layer, visualIdx) => (
                      <div
                        key={layer.id}
                        data-testid={`layer-card-${layer.id}`}
                        className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2"
                      >
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleUpdateLayer(layer.id, { visible: !layer.visible })}
                            className="text-slate-400 hover:text-white"
                            title={layer.visible ? "Hide layer" : "Show layer"}
                          >
                            {layer.visible ? (
                              <Eye className="h-3.5 w-3.5 text-cyan-400" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5 text-slate-600" />
                            )}
                          </button>
                          <span className="text-xs font-semibold text-slate-100 truncate flex-1">
                            {layer.name}
                          </span>
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-mono uppercase text-slate-400">
                            {layer.kind.replace("-", " ")}
                          </span>

                          <button
                            type="button"
                            disabled={visualIdx === 0}
                            onClick={() => handleMoveLayer(layer.id, "up")}
                            title="Move layer up"
                            className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={visualIdx === visualLayersTopDown.length - 1}
                            onClick={() => handleMoveLayer(layer.id, "down")}
                            title="Move layer down"
                            className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          {!layer.locked && (
                            <button
                              type="button"
                              onClick={() => handleDeleteLayer(layer.id)}
                              title="Delete layer"
                              className="p-0.5 text-slate-500 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 items-center">
                          <select
                            aria-label={`Blend mode for ${layer.name}`}
                            value={layer.blendMode}
                            onChange={(e) =>
                              handleUpdateLayer(layer.id, {
                                blendMode: e.target.value as LayerBlendMode,
                              })
                            }
                            className="rounded border border-slate-700 bg-[#151b2a] px-2 py-1 text-[11px] text-slate-200 focus:border-cyan-400 focus:outline-none"
                          >
                            {BLEND_MODE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>

                          <StudioSlider
                            label="Opacity"
                            value={layer.opacity}
                            min={0}
                            max={1}
                            step={0.02}
                            displayValue={`${Math.round(layer.opacity * 100)}%`}
                            onChange={(v) => handleUpdateLayer(layer.id, { opacity: v })}
                          />
                        </div>

                        {(layer.kind === "png-overlay" || layer.kind === "color-wash") && (
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80 text-[10px]">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleUpdateLayer(layer.id, { region: "face" })}
                                className={`rounded px-1.5 py-0.5 font-semibold ${
                                  layer.region !== "full"
                                    ? "bg-cyan-500/20 text-cyan-300"
                                    : "bg-slate-800 text-slate-400"
                                }`}
                              >
                                Face Region
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateLayer(layer.id, { region: "full" })}
                                className={`rounded px-1.5 py-0.5 font-semibold ${
                                  layer.region === "full"
                                    ? "bg-cyan-500/20 text-cyan-300"
                                    : "bg-slate-800 text-slate-400"
                                }`}
                              >
                                Full UV
                              </button>
                            </div>
                            {layer.kind === "color-wash" && (
                              <input
                                type="color"
                                value={layer.color ?? "#fda4af"}
                                onChange={(e) =>
                                  handleUpdateLayer(layer.id, { color: e.target.value })
                                }
                                className="h-5 w-7 cursor-pointer rounded bg-transparent border-0"
                              />
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ---------- TAB 3: MODEL INSPECTOR DIAGNOSTICS ---------- */}
              {leftTab === "inspector" && (
                <div className="space-y-3" data-testid="model-inspector-panel">
                  {diagnostics ? (
                    <>
                      {/* Summary KPIs */}
                      <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-white truncate">
                            {diagnostics.modelName}
                          </span>
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-cyan-300">
                            {diagnostics.format}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                          <div className="rounded bg-[#151b2a] p-1.5">
                            <div className="text-[10px] text-slate-400">Triangles</div>
                            <div className="font-mono font-semibold text-slate-100">
                              {diagnostics.totalTriangles.toLocaleString()}
                            </div>
                          </div>
                          <div className="rounded bg-[#151b2a] p-1.5">
                            <div className="text-[10px] text-slate-400">Vertices</div>
                            <div className="font-mono font-semibold text-slate-100">
                              {diagnostics.totalVertices.toLocaleString()}
                            </div>
                          </div>
                          <div className="rounded bg-[#151b2a] p-1.5">
                            <div className="text-[10px] text-slate-400">Mixamo Bones</div>
                            <div className="font-mono font-semibold text-emerald-300">
                              {diagnostics.mixamoMappedCount} / {diagnostics.boneCount}
                            </div>
                          </div>
                          <div className="rounded bg-[#151b2a] p-1.5">
                            <div className="text-[10px] text-slate-400">Dimensions (m)</div>
                            <div className="font-mono font-semibold text-slate-100">
                              {diagnostics.boundingBox.width}×{diagnostics.boundingBox.height}×
                              {diagnostics.boundingBox.depth}
                            </div>
                          </div>
                        </div>

                        {/* UV Bounds & Face UV Diagnostics */}
                        <div className="rounded bg-[#151b2a] p-2 space-y-1 text-[10px] font-mono">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Full UV U:</span>
                            <span className="text-slate-200">
                              {diagnostics.uvBounds
                                ? `${diagnostics.uvBounds.minU} .. ${diagnostics.uvBounds.maxU}`
                                : "None"}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Full UV V:</span>
                            <span className="text-slate-200">
                              {diagnostics.uvBounds
                                ? `${diagnostics.uvBounds.minV} .. ${diagnostics.uvBounds.maxV}`
                                : "None"}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Head Bone:</span>
                            <span className="text-cyan-300">
                              {diagnostics.faceUvAnalysis.headBoneName ?? "None"}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Front-Face Tris:</span>
                            <span className="text-cyan-300">
                              {diagnostics.faceUvAnalysis.frontFaceTriangleCount.toLocaleString()}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Native UV Contiguity:</span>
                            <span
                              className={
                                diagnostics.faceUvAnalysis.isFragmentedOrOverlapping
                                  ? "text-amber-300"
                                  : "text-emerald-300"
                              }
                            >
                              {Math.round(diagnostics.faceUvAnalysis.uvContiguityScore * 100)}% (
                              {diagnostics.faceUvAnalysis.isFragmentedOrOverlapping
                                ? "Auto Face Atlas"
                                : "Clean Island"}
                              )
                            </span>
                          </div>
                        </div>
                      </section>

                      {/* Mesh & Material Details */}
                      <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Meshes & Morph Targets ({diagnostics.meshCount})
                        </div>
                        {diagnostics.meshes.map((m, idx) => (
                          <div
                            key={`${m.name}-${idx}`}
                            className="rounded border border-slate-800/80 bg-[#151b2a] p-2 space-y-1 text-[10px]"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-semibold text-slate-100 truncate">
                                {m.name}
                              </span>
                              {m.isPrimarySkinMesh && (
                                <span className="shrink-0 rounded bg-emerald-500/20 px-1 text-[9px] text-emerald-300">
                                  Skin Target
                                </span>
                              )}
                            </div>
                            <div className="text-slate-400 font-mono">
                              {m.triangleCount.toLocaleString()} tris ·{" "}
                              {m.vertexCount.toLocaleString()} verts ·{" "}
                              {m.isSkinned ? "SkinnedMesh" : "Mesh"}
                            </div>
                            {m.textures.map((tex, tIdx) => (
                              <div key={tIdx} className="text-slate-400 font-mono">
                                Mat: {tex.materialName} ·{" "}
                                {tex.hasDiffuseMap && tex.width
                                  ? `Map ${tex.width}×${tex.height} (flipY=${String(tex.flipY)})`
                                  : `Solid ${tex.baseColorHex}`}
                              </div>
                            ))}
                            <div className="text-slate-400">
                              Morphs:{" "}
                              <span className="text-cyan-300 font-mono">
                                {rigCtrlRef.current?.installedMorphs.length
                                  ? rigCtrlRef.current.installedMorphs.join(", ")
                                  : m.morphTargetNames.length
                                    ? m.morphTargetNames.join(", ")
                                    : "None (procedural ready)"}
                              </span>
                            </div>
                          </div>
                        ))}
                      </section>

                      {/* Mixamo Bone Hierarchy */}
                      <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
                        <button
                          type="button"
                          onClick={() => setShowBoneTree((s) => !s)}
                          className="flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-300"
                        >
                          <span className="flex items-center gap-1.5">
                            <Bone className="h-3.5 w-3.5 text-cyan-400" />
                            Mixamo Hierarchy ({diagnostics.boneCount})
                          </span>
                          {showBoneTree ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {showBoneTree && (
                          <div className="max-h-[260px] overflow-y-auto rounded bg-[#0a0d14] p-1.5 border border-slate-800/80">
                            <BoneTreeList nodes={diagnostics.boneTree} />
                          </div>
                        )}
                      </section>
                    </>
                  ) : (
                    <div className="text-xs text-slate-400 p-2">Loading model diagnostics…</div>
                  )}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* ================= CENTER VIEWPORT: 3D Studio + Camera Presets + 2D UV Preview ================= */}
        <main className="relative flex-1 min-w-0 bg-[#0d111a] overflow-hidden">
          {/* Interactive Three.js Canvas Mount */}
          <div ref={viewportHostRef} className="h-full w-full" data-testid="vroid3d-viewport" />

          {/* Unified Top Viewport Bar (Camera Presets + Hair Tools + Diagnostics + 2D UV Preview) */}
          <div className="absolute top-3 left-3 right-3 flex flex-wrap items-start justify-between gap-1.5 pointer-events-none">
            <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
              <div className="flex items-center rounded-lg border border-slate-700/80 bg-[#0f131e]/90 backdrop-blur p-1 gap-1 shadow-lg">
                <button
                  type="button"
                  data-testid="cam-preset-full-body"
                  onClick={() => handleCameraPreset("full-body")}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                    project.cameraPreset === "full-body"
                      ? "bg-cyan-500 text-slate-950"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <User className="h-3.5 w-3.5" />
                  Full Body
                </button>
                <button
                  type="button"
                  data-testid="cam-preset-head-face"
                  onClick={() => handleCameraPreset("head-face")}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                    project.cameraPreset === "head-face"
                      ? "bg-cyan-500 text-slate-950"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  Head / Face
                </button>
                <button
                  type="button"
                  data-testid="cam-preset-head-hair"
                  onClick={() => handleCameraPreset("head-hair")}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-colors ${
                    project.cameraPreset === "head-hair"
                      ? "bg-indigo-500 text-white"
                      : "text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  <Scissors className="h-3.5 w-3.5" />
                  Head / Hair
                </button>
              </div>

              {workspaceMode === "hair" && (
                <div className="flex items-center rounded-lg border border-slate-700/80 bg-[#0f131e]/90 backdrop-blur p-1 gap-1 shadow-lg">
                  <button
                    type="button"
                    data-testid="hair-mode-orbit"
                    onClick={() => setInteractionMode("orbit")}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      interactionMode === "orbit"
                        ? "bg-slate-200 text-slate-950"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <MousePointer2 className="h-3.5 w-3.5" />
                    Orbit
                  </button>
                  <button
                    type="button"
                    data-testid="hair-mode-draw"
                    title="Draw Hair Stroke"
                    onClick={() => setInteractionMode("draw-hair")}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      interactionMode === "draw-hair"
                        ? "bg-cyan-500 text-slate-950"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Draw
                  </button>
                  <button
                    type="button"
                    data-testid="hair-mode-edit"
                    title="Edit Guide & Strand Points"
                    onClick={() => setInteractionMode("edit-hair")}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      interactionMode === "edit-hair"
                        ? "bg-emerald-500 text-slate-950"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <Move className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateHair((prev) => ({ ...prev, showGuides: !prev.showGuides }))
                    }
                    className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      project.hair.showGuides
                        ? "bg-amber-500/25 text-amber-200 border border-amber-400/50"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Guides
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateHair((prev) => ({
                        ...prev,
                        physics: { ...prev.physics, paused: !prev.physics.paused },
                      }))
                    }
                    title={project.hair.physics.paused ? "Resume physics" : "Pause physics"}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      project.hair.physics.paused
                        ? "bg-amber-500/20 text-amber-200"
                        : "bg-emerald-500/20 text-emerald-200"
                    }`}
                  >
                    {project.hair.physics.paused ? (
                      <Play className="h-3 w-3" />
                    ) : (
                      <Pause className="h-3 w-3" />
                    )}
                    Phys
                  </button>
                </div>
              )}

              <div className="flex items-center rounded-lg border border-slate-700/80 bg-[#0f131e]/90 backdrop-blur p-1 gap-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => setShowWireframe((w) => !w)}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                    showWireframe
                      ? "bg-indigo-500/30 text-indigo-200 border border-indigo-400/50"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Grid2x2 className="h-3.5 w-3.5" />
                  Wire
                </button>
                <button
                  type="button"
                  onClick={() => setShowSkeleton((s) => !s)}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                    showSkeleton
                      ? "bg-emerald-500/30 text-emerald-200 border border-emerald-400/50"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <Bone className="h-3.5 w-3.5" />
                  Rig
                </button>
              </div>
            </div>

            {/* Top-Right Toggleable 2D UV & Decal Canvas Preview Trigger */}
            <div className="pointer-events-auto shrink-0">
              <button
                type="button"
                data-testid="toggle-uv-preview-btn"
                onClick={() => setShowUvOverlay((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold backdrop-blur shadow-lg transition-colors ${
                  showUvOverlay
                    ? "border-emerald-400/70 bg-emerald-500/20 text-emerald-200"
                    : "border-slate-700/80 bg-[#0f131e]/90 text-slate-200 hover:border-cyan-400/60"
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" />
                2D UV & Decal Canvas
              </button>
            </div>
          </div>

          {/* Floating Interactive 2D UV & Decal Canvas Preview Panel */}
          {showUvOverlay && (
            <div
              data-testid="uv-preview-overlay"
              className="absolute bottom-3 right-3 w-[320px] sm:w-[360px] rounded-xl border border-slate-700 bg-[#0d111a]/95 backdrop-blur p-2.5 shadow-2xl space-y-2"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-100">2048×2048 Canvas & UV Map</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setUvOverlayTexture((v) => !v)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      uvOverlayTexture
                        ? "bg-cyan-500/25 text-cyan-200"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    Tex
                  </button>
                  <button
                    type="button"
                    onClick={() => setUvOverlayWire((v) => !v)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      uvOverlayWire
                        ? "bg-indigo-500/25 text-indigo-200"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    UV
                  </button>
                  <button
                    type="button"
                    onClick={() => setUvOverlayHighlight((v) => !v)}
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      uvOverlayHighlight
                        ? "bg-emerald-500/25 text-emerald-200"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    Face
                  </button>
                </div>
              </div>
              <canvas
                ref={overlayUvCanvasRef}
                width={340}
                height={340}
                className="w-full aspect-square rounded-lg border border-slate-800 bg-[#090c12]"
              />
              <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                <span>
                  Box U:{project.uvCalibration.u.toFixed(2)} V:{project.uvCalibration.v.toFixed(2)}
                </span>
                <span className="text-emerald-300">
                  {project.uvCalibration.uvMode === "face-atlas" ? "Face Atlas" : "Original UVs"}
                </span>
              </div>
            </div>
          )}

          {/* Bottom-Left Status Pill */}
          <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-lg border border-slate-800/90 bg-[#0f131e]/85 backdrop-blur px-2.5 py-1 text-[10px] font-mono text-slate-400 pointer-events-none">
            <span className="text-slate-200 font-semibold">{project.modelSource.name}</span>
            <span>·</span>
            <span>2048² CanvasTexture</span>
            <span>·</span>
            <span className="text-cyan-300">
              {project.uvCalibration.uvMode === "face-atlas" ? "Face Atlas" : "Original UVs"}
            </span>
          </div>

          {/* Loading & Error Banners */}
          {loadingStatus && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#0d111a]/75 backdrop-blur-xs">
              <div className="rounded-xl border border-slate-700 bg-[#121723] px-5 py-3 text-xs font-semibold text-cyan-300 shadow-2xl">
                {loadingStatus}
              </div>
            </div>
          )}
          {loadError && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 max-w-md rounded-lg border border-rose-500/50 bg-rose-950/90 px-4 py-2 text-xs text-rose-100 shadow-xl">
              {loadError}
            </div>
          )}
        </main>

        {/* ================= RIGHT SIDEBAR: Body/Face OR Hair Calibration + Physics ================= */}
        {workspaceMode === "hair" ? (
          <HairRightSidebar
            hair={project.hair}
            basePreviewCanvas={hairMatCtrlRef.current?.baseCanvas ?? null}
            highlightPreviewCanvas={hairMatCtrlRef.current?.highlightCanvas ?? null}
            onUpdateHair={handleUpdateHair}
            onResetPhysics={() => hairPhysicsRef.current.resetToRest()}
          />
        ) : (
          <aside className="w-[300px] xl:w-[325px] shrink-0 border-l border-slate-800 bg-[#121622] overflow-y-auto p-3 space-y-3">
            {/* 1. Body Proportions (Mixamo Bones + Child Counter-Scaling) */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenSections((s) => ({ ...s, body: !s.body }))}
                className="flex w-full items-center justify-between px-3 py-2 bg-[#141926] text-xs font-semibold text-slate-100"
              >
                <span className="flex items-center gap-1.5">
                  <Sliders className="h-3.5 w-3.5 text-cyan-400" />
                  Body Proportions (Mixamo)
                </span>
                {openSections.body ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                )}
              </button>
              {openSections.body && (
                <div className="p-3 space-y-2.5">
                  {BODY_SLIDER_META.map((item) => (
                    <StudioSlider
                      key={item.key}
                      label={item.label}
                      value={project.bodySliders[item.key]}
                      min={item.min}
                      max={item.max}
                      step={item.step}
                      displayValue={`${Math.round(project.bodySliders[item.key] * 100)}%`}
                      testId={`body-slider-${item.key}`}
                      onChange={(v) => handleUpdateBody(item.key, v)}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setProject((prev) => ({
                        ...prev,
                        bodySliders: createDefaultBodySliders(),
                      }))
                    }
                    className="w-full rounded border border-slate-700 bg-slate-800/70 py-1 text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                  >
                    Reset Body Proportions
                  </button>
                </div>
              )}
            </section>

            {/* 2. Procedural Head / Face Morph Targets */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenSections((s) => ({ ...s, morphs: !s.morphs }))}
                className="flex w-full items-center justify-between px-3 py-2 bg-[#141926] text-xs font-semibold text-slate-100"
              >
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                  Head / Face Morphs
                </span>
                {openSections.morphs ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                )}
              </button>
              {openSections.morphs && (
                <div className="p-3 space-y-2.5">
                  {FACE_MORPH_META.map((item) => (
                    <StudioSlider
                      key={item.key}
                      label={item.label}
                      value={project.faceMorphs[item.key]}
                      min={-1}
                      max={1}
                      step={0.02}
                      accentClass="accent-indigo-400"
                      displayValue={`${project.faceMorphs[item.key] >= 0 ? "+" : ""}${Math.round(
                        project.faceMorphs[item.key] * 100,
                      )}%`}
                      testId={`face-morph-${item.key}`}
                      onChange={(v) => handleUpdateMorph(item.key, v)}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setProject((prev) => ({
                        ...prev,
                        faceMorphs: createDefaultFaceMorphs(),
                      }))
                    }
                    className="w-full rounded border border-slate-700 bg-slate-800/70 py-1 text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                  >
                    Reset Face Morphs
                  </button>
                </div>
              )}
            </section>

            {/* 3. RGB Skin Color Controller */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenSections((s) => ({ ...s, skin: !s.skin }))}
                className="flex w-full items-center justify-between px-3 py-2 bg-[#141926] text-xs font-semibold text-slate-100"
              >
                <span className="flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-amber-300" />
                  RGB Skin Color
                </span>
                {openSections.skin ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                )}
              </button>
              {openSections.skin && (
                <div className="p-3 space-y-2.5">
                  {/* Skin Preset Swatches */}
                  <div className="grid grid-cols-8 gap-1">
                    {VROID_SKIN_SWATCHES.map((sw) => (
                      <button
                        key={sw.name}
                        type="button"
                        title={sw.name}
                        data-testid={`skin-swatch-${sw.name.toLowerCase().replace(/\s+/g, "-")}`}
                        onClick={() => handleUpdateSkin({ r: sw.r, g: sw.g, b: sw.b })}
                        className={`h-6 rounded border transition-transform hover:scale-105 ${
                          skinHex.toLowerCase() === sw.hex.toLowerCase()
                            ? "border-cyan-400 ring-1 ring-cyan-400"
                            : "border-white/15"
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>

                  {/* Color Picker + Hex */}
                  <label className="flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2.5 py-1.5 text-[11px]">
                    <span className="text-slate-300 font-medium">Custom Skin Picker</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-slate-400 uppercase">
                        {skinHex}
                      </span>
                      <input
                        type="color"
                        value={skinHex}
                        onChange={(e) => {
                          const rgb = hexToRgb(e.target.value);
                          if (rgb) handleUpdateSkin(rgb);
                        }}
                        className="h-5 w-7 cursor-pointer rounded bg-transparent border-0"
                      />
                    </div>
                  </label>

                  <StudioSlider
                    label="Red (R)"
                    value={project.skinColor.r}
                    min={0}
                    max={255}
                    step={1}
                    accentClass="accent-rose-400"
                    displayValue={`${Math.round(project.skinColor.r)}`}
                    testId="skin-slider-r"
                    onChange={(v) => handleUpdateSkin({ r: v })}
                  />
                  <StudioSlider
                    label="Green (G)"
                    value={project.skinColor.g}
                    min={0}
                    max={255}
                    step={1}
                    accentClass="accent-emerald-400"
                    displayValue={`${Math.round(project.skinColor.g)}`}
                    testId="skin-slider-g"
                    onChange={(v) => handleUpdateSkin({ g: v })}
                  />
                  <StudioSlider
                    label="Blue (B)"
                    value={project.skinColor.b}
                    min={0}
                    max={255}
                    step={1}
                    accentClass="accent-sky-400"
                    displayValue={`${Math.round(project.skinColor.b)}`}
                    testId="skin-slider-b"
                    onChange={(v) => handleUpdateSkin({ b: v })}
                  />

                  <div className="pt-1 border-t border-slate-800/80 space-y-2">
                    <StudioSlider
                      label="Tint Blend"
                      value={project.skinColor.tintStrength}
                      min={0}
                      max={1}
                      step={0.02}
                      accentClass="accent-amber-400"
                      displayValue={`${Math.round(project.skinColor.tintStrength * 100)}%`}
                      onChange={(v) => handleUpdateSkin({ tintStrength: v })}
                    />
                    <StudioSlider
                      label="Brightness"
                      value={project.skinColor.brightness}
                      min={-0.35}
                      max={0.35}
                      step={0.01}
                      accentClass="accent-amber-400"
                      displayValue={`${project.skinColor.brightness >= 0 ? "+" : ""}${Math.round(
                        project.skinColor.brightness * 100,
                      )}%`}
                      onChange={(v) => handleUpdateSkin({ brightness: v })}
                    />
                    <StudioSlider
                      label="Contrast"
                      value={project.skinColor.contrast}
                      min={-0.35}
                      max={0.35}
                      step={0.01}
                      accentClass="accent-amber-400"
                      displayValue={`${project.skinColor.contrast >= 0 ? "+" : ""}${Math.round(
                        project.skinColor.contrast * 100,
                      )}%`}
                      onChange={(v) => handleUpdateSkin({ contrast: v })}
                    />
                  </div>
                </div>
              )}
            </section>

            {/* 4. UV Face-Region Calibrator */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenSections((s) => ({ ...s, uv: !s.uv }))}
                className="flex w-full items-center justify-between px-3 py-2 bg-[#141926] text-xs font-semibold text-slate-100"
              >
                <span className="flex items-center gap-1.5">
                  <Crosshair className="h-3.5 w-3.5 text-emerald-400" />
                  UV Face-Region Calibrator
                </span>
                {openSections.uv ? (
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                )}
              </button>
              {openSections.uv && (
                <div className="p-3 space-y-2.5">
                  {/* UV Mode & Auto-Detect Action */}
                  <div className="flex items-center gap-1.5">
                    <div className="flex flex-1 rounded border border-slate-700 bg-[#0b0f17] p-0.5 text-[10px] font-semibold">
                      <button
                        type="button"
                        data-testid="uv-mode-face-atlas"
                        onClick={() => handleSwitchUvMode("face-atlas")}
                        className={`flex-1 rounded-xs py-1 transition-colors ${
                          project.uvCalibration.uvMode === "face-atlas"
                            ? "bg-emerald-500 text-slate-950"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        Face Atlas
                      </button>
                      <button
                        type="button"
                        data-testid="uv-mode-original"
                        onClick={() => handleSwitchUvMode("original")}
                        className={`flex-1 rounded-xs py-1 transition-colors ${
                          project.uvCalibration.uvMode === "original"
                            ? "bg-emerald-500 text-slate-950"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        Original UVs
                      </button>
                    </div>
                    <button
                      type="button"
                      data-testid="auto-detect-uv-btn"
                      onClick={handleAutoDetectFaceUvs}
                      title="Auto-detect front-facing head UV bounds"
                      className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      <Wand2 className="h-3 w-3" />
                      Auto
                    </button>
                  </div>

                  {/* Inline Miniature 2D UV Wireframe + Face Box Preview */}
                  <canvas
                    ref={miniUvCanvasRef}
                    width={260}
                    height={260}
                    className="w-full aspect-square rounded-lg border border-slate-800 bg-[#090c12]"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <StudioSlider
                      label="UV Center U"
                      value={project.uvCalibration.u}
                      min={0.05}
                      max={0.95}
                      step={0.005}
                      accentClass="accent-emerald-400"
                      onChange={(v) => handleUpdateUv({ u: v })}
                    />
                    <StudioSlider
                      label="UV Center V"
                      value={project.uvCalibration.v}
                      min={0.05}
                      max={0.95}
                      step={0.005}
                      accentClass="accent-emerald-400"
                      onChange={(v) => handleUpdateUv({ v })}
                    />
                    <StudioSlider
                      label="UV Width"
                      value={project.uvCalibration.width}
                      min={0.08}
                      max={0.95}
                      step={0.005}
                      accentClass="accent-emerald-400"
                      onChange={(v) => handleUpdateUv({ width: v })}
                    />
                    <StudioSlider
                      label="UV Height"
                      value={project.uvCalibration.height}
                      min={0.08}
                      max={0.95}
                      step={0.005}
                      accentClass="accent-emerald-400"
                      onChange={(v) => handleUpdateUv({ height: v })}
                    />
                  </div>

                  <StudioSlider
                    label="UV Rotation"
                    value={project.uvCalibration.rotationDeg}
                    min={-180}
                    max={180}
                    step={1}
                    accentClass="accent-emerald-400"
                    displayValue={`${Math.round(project.uvCalibration.rotationDeg)}°`}
                    onChange={(v) => handleUpdateUv({ rotationDeg: v })}
                  />

                  <label className="flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2.5 py-1.5 text-[11px] cursor-pointer">
                    <span className="text-slate-300 font-medium">Flip V Vertically</span>
                    <input
                      type="checkbox"
                      checked={project.uvCalibration.flipV}
                      onChange={(e) => handleUpdateUv({ flipV: e.target.checked })}
                      className="h-3.5 w-3.5 accent-emerald-400"
                    />
                  </label>
                </div>
              )}
            </section>
          </aside>
        )}
      </div>
    </div>
  );
}

export default Character3DStudio;
