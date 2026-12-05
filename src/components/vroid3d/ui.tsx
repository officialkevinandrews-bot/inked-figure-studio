import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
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
  Film,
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
  Redo2,
  RotateCcw,
  Save,
  Scissors,
  Shirt,
  Sliders,
  Smile,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  User,
  Wand2,
  X,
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
import {
  applyFacialAnimOverridesToDecals,
  FaceDecalCompositor,
  presetsForCategory,
} from "@/lib/vroid3d/faceDecalCompositor";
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
  buildSculptingCageGroup,
  computeHeadScalpFrame,
  createFittedScalpCapGeometry,
  DEFAULT_SCULPTING_CAGE,
  getParameterizedGuideSpinePoints,
  HAIR_GROUP_COLORS,
  projectPointOutsideScalp,
  solveGuideControlPointForTarget,
  syncHairGroupToHead,
  updateSculptingCageGroupGeometry,
  type HairGroupId,
  type HairGuideConfig,
  type HeadScalpFrame,
  type SculptingCageConfig,
  type SculptingCageParam,
} from "@/lib/vroid3d/hairGuides";
import {
  buildStrandGeometry,
  convertProceduralToEditableStrands,
  generateProceduralStrandsForGuide,
  insertStrandControlPoint,
  refineDrawnStrokeToStrand,
  removeStrandControlPoint,
  smoothStrandPoints,
  updateStrandGeometryPositions,
  type HairStrandData,
} from "@/lib/vroid3d/hairSplineEngine";
import { HairMaterialController } from "@/lib/vroid3d/hairMaterials";
import {
  computeHeadTestRotation,
  HairPhysicsSimulator,
  type HairPhysicsChainTarget,
} from "@/lib/vroid3d/hairPhysics";
import {
  applyHairPartPreset,
  applyHairPresetToState,
  BUILTIN_HAIR_PRESETS,
  cloneHairProjectState,
  createUserPresetFromState,
  deleteSavedHairPreset,
  exportHairPresetJson,
  loadSavedHairPresets,
  parseHairPresetJson,
  renameSavedHairPreset,
  saveHairPresets,
  type HairPartPreset,
  type HairProjectState,
  type HairShapePreset,
} from "@/lib/vroid3d/hairPresets";
import {
  HairLeftSidebar,
  HairRightSidebar,
  type DrawBrushConfig,
  type HairLeftTab,
  type HairRightTab,
} from "./hairUi";
import {
  applyMeshCulling,
  computeEffectiveHiddenRegions,
  createMeshCullingController,
  disposeMeshCullingController,
  type MeshCullingController,
  type MeshCullingState,
  type MeshCullingStats,
} from "@/lib/vroid3d/meshCulling";
import {
  applyOutfitStarterSet,
  buildOutfitGroupMeshes,
  createEquippedOutfitItem,
  getAutoHiddenRegionsForOutfits,
  syncOutfitGroupToModel,
  type EquippedOutfitItem,
  type OutfitStarterSet,
} from "@/lib/vroid3d/outfitSystem";
import {
  buildAccessoryGroupObjects,
  createAccessoryFromCatalog,
  syncAccessoriesToBones,
  type AccessoryItemState,
} from "@/lib/vroid3d/accessorySystem";
import {
  DEFAULT_RENDERING_SETTINGS,
  ToonShaderController,
  type RenderingSettings,
} from "@/lib/vroid3d/toonShader";
import {
  evaluateFacialMotion,
  evaluatePoseAndAnimation,
  type AnimationPreviewState,
  type PerformanceMetrics,
} from "@/lib/vroid3d/animationPreview";
import {
  cloneCharacterProjectState,
  deleteSavedCharacterProject,
  loadSavedCharacterProjects,
  parseCharacterProjectJson,
  serializeCharacterProjectJson,
  upsertSavedCharacterProject,
  type SavedCharacterProjectEntry,
} from "@/lib/vroid3d/projectIo";
import {
  exportCharacterBinary,
  type ExportCharacterResult,
  type ExportFormat,
} from "@/lib/vroid3d/exporter";
import {
  ExportLeftSidebar,
  ExportRightSidebar,
  LookPoseLeftSidebar,
  LookPoseRightSidebar,
  OutfitsLeftSidebar,
  OutfitsRightSidebar,
} from "./phase3Ui";

export interface Character3DStudioProps {
  elementCount?: number;
  onGoTab: (tab: "panels" | "create" | "scenes" | "pose") => void;
  onSwitchTo2D: () => void;
  onSendToPoseStage?: (payload: {
    name: string;
    blob: Blob;
    thumbnailDataUrl?: string;
  }) => Promise<void> | void;
}

type WorkspaceSectionMode = "body" | "face" | "hair" | "outfits" | "look" | "export";

type LeftTab = "decals" | "layers" | "inspector";

const DEFAULT_SHONEN_MODEL: ModelSourceDescriptor = (() => {
  const animeMale =
    BUILTIN_MODELS.find((m) => m.key === "builtin:anime-male-base") ?? BUILTIN_MODELS[0]!;
  return {
    key: animeMale.key,
    name: animeMale.name,
    url: animeMale.url,
    fallbackUrl: animeMale.fallbackUrl,
    ext: animeMale.ext,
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
  { key: "waistWidth", label: "Waist Width", min: 0.72, max: 1.32, step: 0.01 },
  { key: "hipWidth", label: "Hip Width", min: 0.75, max: 1.35, step: 0.01 },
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
  onSendToPoseStage,
}: Character3DStudioProps) {
  const [project, setProject] = useState<CharacterProjectState>(() =>
    createDefaultProjectState(DEFAULT_SHONEN_MODEL),
  );
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceSectionMode>("face");
  const [customModels, setCustomModels] = useState<CustomBaseModel[]>(() => loadBaseModels());
  const [leftTab, setLeftTab] = useState<LeftTab>("decals");
  const [hairLeftTab, setHairLeftTab] = useState<HairLeftTab>("presets");
  const [hairRightTab, setHairRightTab] = useState<HairRightTab>("shape");
  const [interactionMode, setInteractionMode] = useState<ViewportInteractionMode>("orbit");
  const [selectedDecalId, setSelectedDecalId] = useState<string>("decal-eyes");
  const [selectedStrandId, setSelectedStrandId] = useState<string | null>(null);
  const [selectedOutfitId, setSelectedOutfitId] = useState<string | null>(null);
  const [selectedAccessoryId, setSelectedAccessoryId] = useState<string | null>(null);
  const [cullingStats, setCullingStats] = useState<MeshCullingStats | null>(null);
  const [outfitTexVersion, setOutfitTexVersion] = useState<number>(0);
  const [isNativeVrmModel, setIsNativeVrmModel] = useState<boolean>(false);
  const outfitRebuildTimerRef = useRef<number | null>(null);
  const outfitPrevStructRef = useRef<{
    outfits: CharacterProjectState["outfits"];
    meshCulling: CharacterProjectState["meshCulling"];
    outfitTexVersion: number;
    modelVersion: number;
  } | null>(null);
  const [savedProjects, setSavedProjects] = useState<SavedCharacterProjectEntry[]>(() =>
    loadSavedCharacterProjects(),
  );
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState<boolean>(false);
  const [lastExportResult, setLastExportResult] = useState<ExportCharacterResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [perfMetrics, setPerfMetrics] = useState<PerformanceMetrics>({
    fps: 60,
    drawCalls: 0,
    triangles: 0,
  });
  const [globalHistoryCounts, setGlobalHistoryCounts] = useState<{ undo: number; redo: number }>({
    undo: 0,
    redo: 0,
  });
  const [clickedProcStrand, setClickedProcStrand] = useState<{
    id: string;
    group: HairGroupId;
    name: string;
    strand: HairStrandData;
  } | null>(null);
  const [autoConvertOnClick, setAutoConvertOnClick] = useState<boolean>(false);
  const [historyCounts, setHistoryCounts] = useState<{ undo: number; redo: number }>({
    undo: 0,
    redo: 0,
  });
  const [userHairPresets, setUserHairPresets] = useState<HairShapePreset[]>(() =>
    loadSavedHairPresets(),
  );
  const [drawBrush, setDrawBrush] = useState<DrawBrushConfig>({
    width: 0.16,
    thickness: 0.075,
    taper: 0.88,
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
  const hairCageGroupRef = useRef<THREE.Group | null>(null);
  const strandHandlesGroupRef = useRef<THREE.Group | null>(null);
  const hairUndoStackRef = useRef<HairProjectState[]>([]);
  const hairRedoStackRef = useRef<HairProjectState[]>([]);

  const dragSessionRef = useRef<
    | { kind: "click-select" }
    | { kind: "draw"; points: THREE.Vector3[] }
    | {
        kind: "guide-handle";
        guideId: string;
        pointIndex: number;
        plane: THREE.Plane;
        preDragHair: HairProjectState;
        workingGuide: HairGuideConfig;
        guideMeshes: THREE.Mesh[];
        handleObjs: THREE.Mesh[];
        centerLine: THREE.Line | null;
      }
    | {
        kind: "strand-handle";
        strandId: string;
        pointIndex: number;
        mirrorSign: 1 | -1;
        plane: THREE.Plane;
        preDragHair: HairProjectState;
        strandTemplate: HairStrandData;
        workingPoints: THREE.Vector3[];
        strandMeshes: THREE.Mesh[];
        handleObjs: THREE.Mesh[];
        splineLines: THREE.Line[];
      }
    | {
        kind: "cage-handle";
        cageParam: SculptingCageParam;
        plane: THREE.Plane;
        preDragHair: HairProjectState;
        workingCage: SculptingCageConfig;
      }
    | null
  >(null);

  const inspectedRef = useRef<InspectedModelHandle | null>(null);
  const rigCtrlRef = useRef<RigAndMorphController | null>(null);
  const meshCullCtrlRef = useRef<MeshCullingController | null>(null);
  const toonCtrlRef = useRef<ToonShaderController | null>(null);
  const customOutfitGlbCacheRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const customAccGlbCacheRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const outfitImageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const lastFacialKeyRef = useRef<string>("open|neutral");
  const perfSampleRef = useRef<{ frames: number; accSec: number }>({ frames: 0, accSec: 0 });
  const globalUndoStackRef = useRef<CharacterProjectState[]>([]);
  const globalRedoStackRef = useRef<CharacterProjectState[]>([]);
  const miniUvCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayUvCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const modelFileInputRef = useRef<HTMLInputElement | null>(null);
  const layerPngInputRef = useRef<HTMLInputElement | null>(null);
  const decalPngInputRef = useRef<HTMLInputElement | null>(null);

  const projectRef = useRef<CharacterProjectState>(project);
  projectRef.current = project;
  const workspaceModeRef = useRef<WorkspaceSectionMode>(workspaceMode);
  workspaceModeRef.current = workspaceMode;
  const interactionModeRef = useRef<ViewportInteractionMode>(interactionMode);
  interactionModeRef.current = interactionMode;
  const selectedStrandIdRef = useRef<string | null>(selectedStrandId);
  selectedStrandIdRef.current = selectedStrandId;
  const drawBrushRef = useRef<DrawBrushConfig>(drawBrush);
  drawBrushRef.current = drawBrush;
  const autoConvertOnClickRef = useRef<boolean>(autoConvertOnClick);
  autoConvertOnClickRef.current = autoConvertOnClick;
  const popOutProcRef = useRef<((strand: HairStrandData) => void) | null>(null);

  const syncGlobalHistoryCounts = useCallback(() => {
    setGlobalHistoryCounts({
      undo: globalUndoStackRef.current.length,
      redo: globalRedoStackRef.current.length,
    });
  }, []);

  const pushGlobalUndoSnapshot = useCallback(
    (snapshot: CharacterProjectState) => {
      globalUndoStackRef.current.push(cloneCharacterProjectState(snapshot));
      if (globalUndoStackRef.current.length > 30) {
        globalUndoStackRef.current.shift();
      }
      globalRedoStackRef.current = [];
      syncGlobalHistoryCounts();
    },
    [syncGlobalHistoryCounts],
  );

  const syncToonToCurrentScene = useCallback((settings: RenderingSettings) => {
    const vp = viewportCtrlRef.current;
    const toon = toonCtrlRef.current;
    if (!vp || !toon) return;
    const roots: THREE.Object3D[] = [vp.characterRoot, vp.outfitGroup, vp.accessoryGroup];
    if (hairStrandsGroupRef.current) roots.push(hairStrandsGroupRef.current);
    if (scalpCapMeshRef.current) roots.push(scalpCapMeshRef.current);
    toon.applyToScene(roots, settings);
  }, []);
  const syncHistoryCounts = useCallback(() => {
    setHistoryCounts({
      undo: hairUndoStackRef.current.length,
      redo: hairRedoStackRef.current.length,
    });
  }, []);

  const pushHairUndoSnapshot = useCallback(
    (snapshot: HairProjectState) => {
      hairUndoStackRef.current.push(cloneHairProjectState(snapshot));
      if (hairUndoStackRef.current.length > 40) {
        hairUndoStackRef.current.shift();
      }
      hairRedoStackRef.current = [];
      syncHistoryCounts();
    },
    [syncHistoryCounts],
  );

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
      toonCtrlRef.current?.syncMaterialTexturesFromSource();
      redrawUvPreviews();
    },
    [redrawUvPreviews],
  );

  // 1. Mount Three.js Viewport + 2048x2048 Compositor + Phase 2/3 Controllers once
  useEffect(() => {
    const host = viewportHostRef.current;
    if (!host) return;
    const vp = new VroidViewportController(host);
    const comp = new FaceDecalCompositor(vp.getMaxAnisotropy());
    const hairMat = new HairMaterialController(vp.getMaxAnisotropy());
    const toonCtrl = new ToonShaderController(vp.scene);
    toonCtrlRef.current = toonCtrl;
    comp.setOnImageLoaded(() => {
      recompositeTexture(projectRef.current);
    });
    hairMat.setOnImageLoaded(() => {
      hairMat.updateCalibration(projectRef.current.hair.calibration);
      toonCtrlRef.current?.syncMaterialTexturesFromSource();
    });

    const strandsGroup = new THREE.Group();
    strandsGroup.name = "hairStrands";
    const guidesGroup = new THREE.Group();
    guidesGroup.name = "hairGuidesRoot";
    guidesGroup.userData = { noToonShader: true, noOutline: true, noExport: true };
    const cageGroup = new THREE.Group();
    cageGroup.name = "sculptingCageRoot";
    cageGroup.userData = { noToonShader: true, noOutline: true, noExport: true };
    const handlesGroup = new THREE.Group();
    handlesGroup.name = "strandHandlesRoot";
    handlesGroup.userData = { noToonShader: true, noOutline: true, noExport: true };

    const drawGeo = new THREE.BufferGeometry();
    const drawMat = new THREE.LineBasicMaterial({
      color: 0x22d3ee,
      depthTest: false,
    });
    const drawLine = new THREE.Line(drawGeo, drawMat);
    drawLine.visible = false;
    drawLine.frustumCulled = false;
    drawLine.renderOrder = 40;
    drawLine.userData = { noToonShader: true, noOutline: true, noExport: true };

    const hoverGeo = new THREE.BufferGeometry();
    const hoverMat = new THREE.LineBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    const hoverLine = new THREE.Line(hoverGeo, hoverMat);
    hoverLine.visible = false;
    hoverLine.frustumCulled = false;
    hoverLine.renderOrder = 39;
    hoverLine.userData = { noToonShader: true, noOutline: true, noExport: true };

    const drawPreviewMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.98,
      transparent: true,
      opacity: 0.9,
      roughness: 0.35,
      side: THREE.DoubleSide,
    });
    const drawPreviewMesh = new THREE.Mesh(new THREE.BufferGeometry(), drawPreviewMat);
    drawPreviewMesh.visible = false;
    drawPreviewMesh.frustumCulled = false;
    drawPreviewMesh.renderOrder = 37;
    drawPreviewMesh.userData = { noToonShader: true, noOutline: true, noExport: true };

    const drawPreviewMirrorMesh = new THREE.Mesh(new THREE.BufferGeometry(), drawPreviewMat);
    drawPreviewMirrorMesh.visible = false;
    drawPreviewMirrorMesh.frustumCulled = false;
    drawPreviewMirrorMesh.renderOrder = 37;
    drawPreviewMirrorMesh.userData = { noToonShader: true, noOutline: true, noExport: true };

    vp.hairGroup.add(
      strandsGroup,
      guidesGroup,
      cageGroup,
      handlesGroup,
      hoverLine,
      drawPreviewMesh,
      drawPreviewMirrorMesh,
      drawLine,
    );

    hairStrandsGroupRef.current = strandsGroup;
    hairGuidesGroupRef.current = guidesGroup;
    hairCageGroupRef.current = cageGroup;
    strandHandlesGroupRef.current = handlesGroup;
    viewportCtrlRef.current = vp;
    compositorRef.current = comp;
    hairMatCtrlRef.current = hairMat;
    vp.setStageTheme(projectRef.current.rendering.stageTheme);

    const testDeltaQuat = new THREE.Quaternion();
    const raycaster = new THREE.Raycaster();
    const worldPt = new THREE.Vector3();
    const localPt = new THREE.Vector3();
    const dragPlaneTmp = new THREE.Plane();
    const camDirTmp = new THREE.Vector3();
    let hoveredHandle: THREE.Mesh | null = null;

    const clearHoveredHandle = () => {
      if (!hoveredHandle) return;
      const vis = hoveredHandle.userData?.visualMesh as THREE.Mesh | undefined;
      const baseColor = hoveredHandle.userData?.baseColor as number | undefined;
      if (vis) {
        vis.scale.setScalar(1);
        const m = vis.material as THREE.MeshBasicMaterial;
        if (typeof baseColor === "number") m.color.setHex(baseColor);
      }
      hoveredHandle = null;
    };

    const setHoveredHandle = (handle: THREE.Mesh | null) => {
      if (hoveredHandle === handle) return;
      clearHoveredHandle();
      hoveredHandle = handle;
      if (handle) {
        const vis = handle.userData?.visualMesh as THREE.Mesh | undefined;
        if (vis) {
          vis.scale.setScalar(1.38);
          (vis.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
        }
      }
    };

    const disposeObjectTree = (obj: THREE.Object3D) => {
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (
          m.material &&
          m.material !== hairMat.strandMaterial &&
          m.material !== hairMat.scalpCapMaterial &&
          m.material !== drawPreviewMat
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

      const curHair = projectRef.current.hair;

      // Priority 1: Ahoge air plane above crown so spiky extensions can soar freely off the head
      if (curHair.activeGroup === "ahoge") {
        vp.camera.getWorldDirection(camDirTmp);
        const crownWorld = vp.hairGroup.localToWorld(
          new THREE.Vector3(0, frame.ellipsoid[1] * 1.04, 0),
        );
        dragPlaneTmp.setFromNormalAndCoplanarPoint(camDirTmp, crownWorld);
        if (raycaster.ray.intersectPlane(dragPlaneTmp, worldPt)) {
          const lp = vp.hairGroup.worldToLocal(localPt.copy(worldPt)).clone();
          if (lp.y > frame.ellipsoid[1] * 0.55) {
            return lp;
          }
        }
      }

      // Priority 2: 360-degree FrontSide Sculpting Guide Cage hit proxy (works from every orbit angle!)
      const cageTargets: THREE.Object3D[] = [];
      cageGroup.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.userData?.kind === "sculpting-cage-hit") {
          cageTargets.push(o);
        }
      });
      if (cageTargets.length > 0) {
        const hitsCage = raycaster.intersectObjects(cageTargets, false);
        if (hitsCage[0]) {
          worldPt.copy(hitsCage[0].point);
          return vp.hairGroup.worldToLocal(localPt.copy(worldPt)).clone();
        }
      }

      // Priority 3: Character head mesh fallback
      const primMesh = inspectedRef.current?.primaryMesh;
      if (primMesh) {
        const meshHits = raycaster.intersectObject(primMesh, false);
        if (meshHits[0]) {
          worldPt.copy(meshHits[0].point);
          const lp = vp.hairGroup.worldToLocal(localPt.copy(worldPt)).clone();
          projectPointOutsideScalp(lp, frame.ellipsoid, 0.08, lp);
          return lp;
        }
      }

      // Priority 4: Mathematical sphere at hairGroup origin
      const worldCenter = new THREE.Vector3();
      vp.hairGroup.getWorldPosition(worldCenter);
      const sphere = new THREE.Sphere(worldCenter, frame.unitRadius * 1.18);
      if (raycaster.ray.intersectSphere(sphere, worldPt)) {
        const lp = vp.hairGroup.worldToLocal(localPt.copy(worldPt)).clone();
        projectPointOutsideScalp(lp, frame.ellipsoid, 0.08, lp);
        return lp;
      }
      return null;
    };

    const collectHandleColliders = (mode: ViewportInteractionMode): THREE.Object3D[] => {
      const handleObjs: THREE.Object3D[] = [];
      if (mode === "select-edit" || mode === "draw-brush") {
        handlesGroup.traverse((o) => {
          if ((o as THREE.Mesh).isMesh && o.userData?.kind === "strand-handle") {
            handleObjs.push(o);
          }
        });
      }
      if (mode === "select-edit" || mode === "guide-sculpt") {
        guidesGroup.traverse((o) => {
          if ((o as THREE.Mesh).isMesh && o.userData?.kind === "guide-handle") {
            handleObjs.push(o);
          }
        });
      }
      if (mode === "guide-sculpt") {
        cageGroup.traverse((o) => {
          if ((o as THREE.Mesh).isMesh && o.userData?.kind === "cage-handle") {
            handleObjs.push(o);
          }
        });
      }
      return handleObjs;
    };

    const updateLiveDrawPreview = (rawPts: THREE.Vector3[]) => {
      if (rawPts.length < 2) {
        drawPreviewMesh.visible = false;
        drawPreviewMirrorMesh.visible = false;
        return;
      }
      const brush = drawBrushRef.current;
      const previewTemplate: HairStrandData = {
        id: "__draw-preview__",
        name: "Preview",
        group: projectRef.current.hair.activeGroup,
        source: "drawn",
        visible: true,
        mirrorX: false,
        crossSection: brush.crossSection,
        width: brush.width,
        thickness: brush.thickness,
        taper: brush.taper,
        twistDeg: 6,
        points: [],
      };
      drawPreviewMesh.geometry.dispose();
      drawPreviewMesh.geometry = buildStrandGeometry(previewTemplate, 1, rawPts, 14);
      drawPreviewMesh.visible = true;

      if (brush.mirrorX) {
        drawPreviewMirrorMesh.geometry.dispose();
        drawPreviewMirrorMesh.geometry = buildStrandGeometry(previewTemplate, -1, rawPts, 14);
        drawPreviewMirrorMesh.visible = true;
      } else {
        drawPreviewMirrorMesh.visible = false;
      }
    };

    vp.setPointerHandlers({
      onPointerHover: (ndc) => {
        if (workspaceModeRef.current !== "hair") {
          clearHoveredHandle();
          hoverLine.visible = false;
          return;
        }
        const mode = interactionModeRef.current;
        if (mode === "orbit") {
          clearHoveredHandle();
          hoverLine.visible = false;
          vp.setCursor("grab");
          return;
        }

        raycaster.setFromCamera(ndc, vp.camera);

        // 1. Hovering a 3D control handle takes top priority
        const handleHits = raycaster.intersectObjects(collectHandleColliders(mode), false);
        if (handleHits[0]) {
          setHoveredHandle(handleHits[0].object as THREE.Mesh);
          hoverLine.visible = false;
          vp.setCursor("grab");
          return;
        }
        clearHoveredHandle();

        // 2. Hovering any hair strand in Select/Edit mode highlights its spline curve!
        if (mode === "select-edit") {
          const strandObjs: THREE.Object3D[] = [];
          strandsGroup.traverse((o) => {
            if ((o as THREE.Mesh).isMesh && o.userData?.kind === "hair-strand") {
              strandObjs.push(o);
            }
          });
          const strandHits = raycaster.intersectObjects(strandObjs, false);
          const hitMesh = strandHits[0]?.object as THREE.Mesh | undefined;
          const st = hitMesh?.userData?.strand as HairStrandData | undefined;
          const mirrorSign = (hitMesh?.userData?.mirrorSign as 1 | -1 | undefined) ?? 1;
          if (st && st.points.length >= 2) {
            const pts = st.points.map(
              (p) => new THREE.Vector3(mirrorSign < 0 ? -p[0] : p[0], p[1], p[2]),
            );
            const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
            hoverLine.geometry.dispose();
            hoverLine.geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(20));
            hoverMat.color.setHex(st.source === "drawn" ? 0x22d3ee : 0xfacc15);
            hoverLine.visible = true;
            vp.setCursor("pointer");
            return;
          }
        }

        hoverLine.visible = false;
        vp.setCursor(mode === "draw-brush" ? "crosshair" : "default");
      },

      onPointerDown: (ndc) => {
        if (workspaceModeRef.current !== "hair") return false;
        const mode = interactionModeRef.current;
        if (mode === "orbit") return false;

        raycaster.setFromCamera(ndc, vp.camera);

        // 1. Check clickable 3D control handles first (works across select-edit, guide-sculpt, and draw-brush!)
        const handleHits = raycaster.intersectObjects(collectHandleColliders(mode), false);
        if (handleHits[0]) {
          const hit = handleHits[0];
          const camDir = new THREE.Vector3();
          vp.camera.getWorldDirection(camDir);
          const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, hit.point);
          const ud = hit.object.userData;
          const preDragHair = cloneHairProjectState(projectRef.current.hair);

          if (ud?.kind === "strand-handle") {
            const strandId = ud.strandId as string;
            const pointIndex = ud.pointIndex as number;
            const mirrorSign = (ud.mirrorSign as 1 | -1 | undefined) ?? 1;
            const strand = projectRef.current.hair.editableStrands.find((s) => s.id === strandId);
            if (!strand) return false;

            const strandMeshes: THREE.Mesh[] = [];
            strandsGroup.traverse((o) => {
              const m = o as THREE.Mesh;
              if (m.isMesh && m.userData?.strandId === strandId) strandMeshes.push(m);
            });
            const handleObjs: THREE.Mesh[] = [];
            const splineLines: THREE.Line[] = [];
            handlesGroup.traverse((o) => {
              const m = o as THREE.Mesh;
              if (
                m.isMesh &&
                m.userData?.kind === "strand-handle" &&
                m.userData?.strandId === strandId
              ) {
                handleObjs.push(m);
              }
              if (
                (o as THREE.Line).isLine &&
                o.userData?.kind === "strand-spline-line" &&
                o.userData?.strandId === strandId
              ) {
                splineLines.push(o as THREE.Line);
              }
            });

            hoverLine.visible = false;
            dragSessionRef.current = {
              kind: "strand-handle",
              strandId,
              pointIndex,
              mirrorSign,
              plane,
              preDragHair,
              strandTemplate: strand,
              workingPoints: strand.points.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
              strandMeshes,
              handleObjs,
              splineLines,
            };
            vp.setCursor("grabbing");
            return true;
          }

          if (ud?.kind === "guide-handle") {
            const guideId = ud.guideId as string;
            const pointIndex = ud.pointIndex as number;
            const guide = projectRef.current.hair.guides.find((g) => g.id === guideId);
            if (!guide) return false;

            const workingGuide: HairGuideConfig = {
              ...guide,
              controlPoints: guide.controlPoints.map((cp) => ({
                id: cp.id,
                pos: [...cp.pos] as [number, number, number],
              })),
            };
            const guideMeshes: THREE.Mesh[] = [];
            strandsGroup.traverse((o) => {
              const m = o as THREE.Mesh;
              if (
                m.isMesh &&
                m.userData?.source === "procedural" &&
                m.userData?.group === guide.group
              ) {
                guideMeshes.push(m);
              }
            });
            const handleObjs: THREE.Mesh[] = [];
            let centerLine: THREE.Line | null = null;
            guidesGroup.traverse((o) => {
              const m = o as THREE.Mesh;
              if (
                m.isMesh &&
                m.userData?.kind === "guide-handle" &&
                m.userData?.guideId === guideId
              ) {
                handleObjs.push(m);
              }
              if (
                (o as THREE.Line).isLine &&
                o.userData?.kind === "guide-center-line" &&
                o.userData?.guideId === guideId
              ) {
                centerLine = o as THREE.Line;
              }
            });

            hoverLine.visible = false;
            dragSessionRef.current = {
              kind: "guide-handle",
              guideId,
              pointIndex,
              plane,
              preDragHair,
              workingGuide,
              guideMeshes,
              handleObjs,
              centerLine,
            };
            vp.setCursor("grabbing");
            return true;
          }

          if (ud?.kind === "cage-handle") {
            hoverLine.visible = false;
            dragSessionRef.current = {
              kind: "cage-handle",
              cageParam: ud.cageParam as SculptingCageParam,
              plane,
              preDragHair,
              workingCage: { ...projectRef.current.hair.sculptingCage },
            };
            vp.setCursor("grabbing");
            return true;
          }
        }

        // 2. Freehand 3D Brush stroke creation
        if (mode === "draw-brush") {
          const pt = raycastDrawPointLocal(ndc);
          if (!pt) return false;
          hoverLine.visible = false;
          dragSessionRef.current = { kind: "draw", points: [pt] };
          drawLine.geometry.dispose();
          drawLine.geometry = new THREE.BufferGeometry().setFromPoints([
            pt,
            pt.clone().addScalar(0.002),
          ]);
          drawLine.visible = true;
          return true;
        }

        // 3. Direct 3D clicking on ANY hair strand (Select & Edit!)
        if (mode === "select-edit") {
          const strandObjs: THREE.Object3D[] = [];
          strandsGroup.traverse((o) => {
            if ((o as THREE.Mesh).isMesh && o.userData?.kind === "hair-strand") {
              strandObjs.push(o);
            }
          });
          const strandHits = raycaster.intersectObjects(strandObjs, false);
          const hitMesh = strandHits[0]?.object as THREE.Mesh | undefined;
          const st = hitMesh?.userData?.strand as HairStrandData | undefined;
          if (st) {
            hoverLine.visible = false;
            setHairRightTab("shape");
            if (st.source === "drawn") {
              setSelectedStrandId(st.id);
              setClickedProcStrand(null);
              setProject((prev) =>
                prev.hair.activeGroup === st.group
                  ? prev
                  : { ...prev, hair: { ...prev.hair, activeGroup: st.group } },
              );
            } else if (autoConvertOnClickRef.current && popOutProcRef.current) {
              popOutProcRef.current(st);
            } else {
              setSelectedStrandId(null);
              setClickedProcStrand({
                id: st.id,
                group: st.group,
                name: st.name,
                strand: st,
              });
              setProject((prev) => ({
                ...prev,
                hair: { ...prev.hair, activeGroup: st.group },
              }));
            }
            dragSessionRef.current = { kind: "click-select" };
            return true;
          }
        }

        return false;
      },

      onPointerMove: (ndc) => {
        const session = dragSessionRef.current;
        if (!session || session.kind === "click-select") return;

        if (session.kind === "draw") {
          const pt = raycastDrawPointLocal(ndc);
          if (!pt) return;
          const last = session.points[session.points.length - 1];
          if (!last || pt.distanceTo(last) > 0.028) {
            session.points.push(pt);
            drawLine.geometry.dispose();
            drawLine.geometry = new THREE.BufferGeometry().setFromPoints(session.points);
            updateLiveDrawPreview(session.points);
          }
          return;
        }

        raycaster.setFromCamera(ndc, vp.camera);
        if (!raycaster.ray.intersectPlane(session.plane, worldPt)) return;
        const nextLocal = vp.hairGroup.worldToLocal(localPt.copy(worldPt)).clone();
        const frame = scalpFrameRef.current;
        if (!frame) return;

        // Pure in-place 60fps geometry + handle updates (ZERO React state rebuild mid-drag!)
        if (session.kind === "strand-handle") {
          if (session.mirrorSign < 0) nextLocal.x = -nextLocal.x;
          if (session.strandTemplate.group !== "ahoge") {
            projectPointOutsideScalp(nextLocal, frame.ellipsoid, 0.03, nextLocal);
          }
          const wp = session.workingPoints[session.pointIndex];
          if (!wp) return;
          wp.copy(nextLocal);

          for (const h of session.handleObjs) {
            if (h.userData?.pointIndex === session.pointIndex) {
              const side = (h.userData?.mirrorSign as 1 | -1 | undefined) ?? 1;
              h.position.set(side < 0 ? -wp.x : wp.x, wp.y, wp.z);
            }
          }
          for (const sl of session.splineLines) {
            const side = (sl.userData?.mirrorSign as 1 | -1 | undefined) ?? 1;
            const curve = new THREE.CatmullRomCurve3(
              session.workingPoints.map((p) => new THREE.Vector3(side < 0 ? -p.x : p.x, p.y, p.z)),
              false,
              "centripetal",
            );
            sl.geometry.dispose();
            sl.geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
          }
          for (const m of session.strandMeshes) {
            const side = (m.userData?.mirrorSign as 1 | -1 | undefined) ?? 1;
            updateStrandGeometryPositions(
              m.geometry,
              session.strandTemplate,
              session.workingPoints,
              side,
              16,
            );
          }
          hairPhysicsRef.current.updateChainRestPoints(session.strandId, session.workingPoints);
          return;
        }

        if (session.kind === "guide-handle") {
          const solved = solveGuideControlPointForTarget(
            session.workingGuide,
            session.pointIndex,
            nextLocal,
            frame.ellipsoid,
          );
          session.workingGuide.controlPoints[session.pointIndex] = {
            ...session.workingGuide.controlPoints[session.pointIndex]!,
            pos: solved,
          };

          const spinePts = getParameterizedGuideSpinePoints(session.workingGuide, frame.ellipsoid);
          for (const h of session.handleObjs) {
            const idx = h.userData?.pointIndex as number;
            const sp = spinePts[idx];
            if (sp) h.position.copy(sp);
          }
          if (session.centerLine) {
            const curve = new THREE.CatmullRomCurve3(spinePts, false, "centripetal");
            session.centerLine.geometry.dispose();
            session.centerLine.geometry = new THREE.BufferGeometry().setFromPoints(
              curve.getPoints(16),
            );
          }

          const excludedSet = new Set(projectRef.current.hair.excludedProceduralIds);
          const procParams = projectRef.current.hair.proceduralByGroup[session.workingGuide.group];
          const regen = generateProceduralStrandsForGuide(
            session.workingGuide,
            procParams,
            frame.ellipsoid,
            excludedSet,
          );
          const byId = new Map(regen.map((s) => [s.id, s]));
          for (const m of session.guideMeshes) {
            const sData = byId.get(m.userData?.strandId as string);
            if (!sData) continue;
            const side = (m.userData?.mirrorSign as 1 | -1 | undefined) ?? 1;
            const vecs = sData.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
            updateStrandGeometryPositions(m.geometry, sData, vecs, side, 16);
          }
          return;
        }

        if (session.kind === "cage-handle") {
          const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
          const [rx, ry, rz] = frame.ellipsoid;
          const c = session.workingCage;
          if (session.cageParam === "crown") {
            c.heightOffset = Number(
              clamp(nextLocal.y - ry * (1 + c.radialOffset), -0.3, 0.3).toFixed(3),
            );
          } else if (session.cageParam === "front") {
            c.radialOffset = Number(clamp(nextLocal.z / rz - 1, 0.04, 0.42).toFixed(3));
          } else if (session.cageParam === "back") {
            c.radialOffset = Number(clamp(-nextLocal.z / rz - 1, 0.04, 0.42).toFixed(3));
          } else if (session.cageParam === "left") {
            c.radialOffset = Number(clamp(nextLocal.x / rx - 1, 0.04, 0.42).toFixed(3));
          } else if (session.cageParam === "right") {
            c.radialOffset = Number(clamp(-nextLocal.x / rx - 1, 0.04, 0.42).toFixed(3));
          } else if (session.cageParam === "hem") {
            c.length = Number(clamp((-nextLocal.y / ry - 0.32) / 1.08, 0.4, 2.0).toFixed(3));
            const radNorm = Math.hypot(nextLocal.x / rx, nextLocal.z / rz);
            c.flare = Number(clamp((radNorm - 1 - c.radialOffset) * 1.4, -0.25, 0.45).toFixed(3));
          }
          updateSculptingCageGroupGeometry(cageGroup, c, frame.ellipsoid);
        }
      },

      onPointerUp: () => {
        const session = dragSessionRef.current;
        dragSessionRef.current = null;
        const mode = interactionModeRef.current;
        vp.setCursor(mode === "draw-brush" ? "crosshair" : mode === "orbit" ? "grab" : "default");
        if (!session || session.kind === "click-select") return;

        if (session.kind === "draw") {
          drawLine.visible = false;
          drawPreviewMesh.visible = false;
          drawPreviewMirrorMesh.visible = false;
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
              taper: brush.taper,
              crossSection: brush.crossSection,
              radialOffset: guide?.radialOffset ?? 0.06,
            },
          );
          if (newStrand) {
            pushHairUndoSnapshot(curHair);
            setProject((prev) => ({
              ...prev,
              hair: {
                ...prev.hair,
                editableStrands: [...prev.hair.editableStrands, newStrand],
              },
            }));
            setSelectedStrandId(newStrand.id);
            setClickedProcStrand(null);
            setHairRightTab("shape");
          }
          return;
        }

        if (session.kind === "strand-handle") {
          pushHairUndoSnapshot(session.preDragHair);
          const committedPts = session.workingPoints.map(
            (p) =>
              [Number(p.x.toFixed(4)), Number(p.y.toFixed(4)), Number(p.z.toFixed(4))] as [
                number,
                number,
                number,
              ],
          );
          setProject((prev) => ({
            ...prev,
            hair: {
              ...prev.hair,
              editableStrands: prev.hair.editableStrands.map((st) =>
                st.id === session.strandId ? { ...st, points: committedPts } : st,
              ),
            },
          }));
          return;
        }

        if (session.kind === "guide-handle") {
          pushHairUndoSnapshot(session.preDragHair);
          const committedControlPoints = session.workingGuide.controlPoints.map((cp) => ({
            id: cp.id,
            pos: [...cp.pos] as [number, number, number],
          }));
          setProject((prev) => ({
            ...prev,
            hair: {
              ...prev.hair,
              guides: prev.hair.guides.map((g) =>
                g.id === session.guideId ? { ...g, controlPoints: committedControlPoints } : g,
              ),
            },
          }));
          return;
        }

        if (session.kind === "cage-handle") {
          pushHairUndoSnapshot(session.preDragHair);
          setProject((prev) => ({
            ...prev,
            hair: {
              ...prev.hair,
              sculptingCage: { ...session.workingCage },
            },
          }));
        }
      },
    });

    vp.setFrameCallback((dt, elapsedSec) => {
      const frame = scalpFrameRef.current;
      const rigCtrl = rigCtrlRef.current;
      const st = projectRef.current;
      if (!frame || !rigCtrl) return;

      // 1. Evaluate Mixamo pose preset + breathing/wave cycle + joint adjustments
      evaluatePoseAndAnimation(rigCtrl, st.animation, elapsedSec, vp.camera.position);

      // 2. Apply manual Yaw/Pitch + Head Motion Test loop relative to bind pose if active in Hair
      const phys = st.hair.physics;
      const hasHeadTest =
        workspaceModeRef.current === "hair" &&
        (phys.headMotionMode !== "still" ||
          Math.abs(phys.manualHeadYawDeg) > 0.1 ||
          Math.abs(phys.manualHeadPitchDeg) > 0.1);

      if (hasHeadTest) {
        computeHeadTestRotation(phys, elapsedSec, testDeltaQuat);
        applyHeadTestRotation(rigCtrl, testDeltaQuat);
      }

      vp.characterRoot.updateMatrixWorld(true);

      // 3. Synchronize Phase 3 outfits, head hair, bone accessories, Verlet physics, and outlines
      syncOutfitGroupToModel(vp.outfitGroup, inspectedRef.current?.primaryMesh ?? null);
      syncHairGroupToHead(vp.hairGroup, frame, st.faceMorphs.headWidth);
      syncAccessoriesToBones(vp.accessoryGroup, rigCtrl, frame);

      if (!dragSessionRef.current || dragSessionRef.current.kind === "click-select") {
        hairPhysicsRef.current.step(
          dt,
          elapsedSec,
          phys,
          vp.hairGroup.position,
          vp.hairGroup.quaternion,
          frame.ellipsoid,
          workspaceModeRef.current === "hair" ? selectedStrandIdRef.current : null,
        );
      }

      toonCtrlRef.current?.syncOutlines();

      // 4. Drive transient Auto-Blink & Mouth Viseme overrides (paused while editing decals)
      const blinkPhase =
        workspaceModeRef.current === "face"
          ? "open"
          : evaluateFacialMotion(st.animation.autoBlink && st.animation.playing, elapsedSec);
      const viseme = st.animation.viseme;
      const facialKey = `${blinkPhase}|${viseme}`;
      if (facialKey !== lastFacialKeyRef.current) {
        lastFacialKeyRef.current = facialKey;
        recompositeTexture({
          skinColor: st.skinColor,
          uvCalibration: st.uvCalibration,
          layers: st.layers,
          decals: applyFacialAnimOverridesToDecals(st.decals, blinkPhase, viseme),
        });
      }

      // 5. Telemetry sample (throttled when Look & Pose tab is visible)
      if (workspaceModeRef.current === "look") {
        const ps = perfSampleRef.current;
        ps.frames += 1;
        ps.accSec += dt;
        if (ps.accSec >= 0.45) {
          const fps = Math.max(1, Math.round(ps.frames / ps.accSec));
          ps.frames = 0;
          ps.accSec = 0;
          setPerfMetrics({
            fps,
            drawCalls: vp.renderer.info.render.calls,
            triangles: vp.renderer.info.render.triangles,
          });
        }
      }
    });

    const physSim = hairPhysicsRef.current;

    return () => {
      vp.setFrameCallback(null);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (meshCullCtrlRef.current) {
        disposeMeshCullingController(meshCullCtrlRef.current);
        meshCullCtrlRef.current = null;
      }
      toonCtrl.dispose();
      toonCtrlRef.current = null;
      disposeObjectTree(vp.hairGroup);
      physSim.syncChains([]);
      comp.dispose();
      hairMat.dispose();
      drawGeo.dispose();
      drawMat.dispose();
      hoverGeo.dispose();
      hoverMat.dispose();
      drawPreviewMesh.geometry.dispose();
      drawPreviewMirrorMesh.geometry.dispose();
      drawPreviewMat.dispose();
      vp.dispose();
      compositorRef.current = null;
      hairMatCtrlRef.current = null;
      viewportCtrlRef.current = null;
      inspectedRef.current = null;
      rigCtrlRef.current = null;
      scalpFrameRef.current = null;
    };
  }, [recompositeTexture, pushHairUndoSnapshot]);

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
        setIsNativeVrmModel(handle.isNativeVrm);

        // Dispose any prior mesh culling controller and attach fresh index-buffer controller
        if (meshCullCtrlRef.current) {
          disposeMeshCullingController(meshCullCtrlRef.current);
          meshCullCtrlRef.current = null;
        }
        if (handle.primaryMesh) {
          const cullCtrl = createMeshCullingController(handle.primaryMesh, handle.root);
          (handle.primaryMesh.parent ?? handle.root).add(cullCtrl.hiddenPreviewMesh);
          meshCullCtrlRef.current = cullCtrl;
        } else {
          setCullingStats(null);
        }

        // Build head-anchored scalp frame for Phase 2 Hair Studio
        const headBone =
          (handle.primaryMesh && (handle.primaryMesh as THREE.SkinnedMesh).isSkinnedMesh
            ? findHeadBoneIndex(handle.primaryMesh as THREE.SkinnedMesh).bone
            : null) ??
          rigCtrl.bonesByCanonical.get("Head")?.bone ??
          null;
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
    toonCtrlRef.current?.syncMaterialTexturesFromSource();
  }, [project.hair.calibration, modelVersion]);

  // 9. Phase 2: Sync Hair Interaction Mode cleanly with OrbitControls
  useEffect(() => {
    const vp = viewportCtrlRef.current;
    if (!vp) return;
    vp.setInteractionMode(workspaceMode === "hair" ? interactionMode : "orbit");
  }, [workspaceMode, interactionMode]);

  // 10. Phase 2: Rebuild 3D Hair Strands, Scalp Cap, 360 Guide Cage, Guides, & Handles
  useEffect(() => {
    const strandsGroup = hairStrandsGroupRef.current;
    const guidesGroup = hairGuidesGroupRef.current;
    const cageGroup = hairCageGroupRef.current;
    const handlesGroup = strandHandlesGroupRef.current;
    const hairMat = hairMatCtrlRef.current;
    const frame = scalpFrameRef.current;
    if (!strandsGroup || !guidesGroup || !cageGroup || !handlesGroup || !hairMat || !frame) return;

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
    clearGroup(cageGroup);
    clearGroup(handlesGroup);

    if (scalpCapMeshRef.current) {
      scalpCapMeshRef.current.visible = project.hair.showScalpCap;
    }

    const excludedSet = new Set(project.hair.excludedProceduralIds);

    // Collect Procedural Strands + Editable/Drawn Strands across visible guides
    const allStrands: HairStrandData[] = [];
    for (const guide of project.hair.guides) {
      if (!guide.visible) continue;
      const procParams = project.hair.proceduralByGroup[guide.group];
      const generated = generateProceduralStrandsForGuide(
        guide,
        procParams,
        frame.ellipsoid,
        excludedSet,
        project.hair.sculptingCage,
      );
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
          source: strand.source,
          group: strand.group,
          name: strand.name,
          mirrorSign: side,
          strand,
        };
        strandsGroup.add(mesh);
        physicsTargets.push({ mesh, strand, mirrorSign: side });
      }
    }

    hairPhysicsRef.current.syncChains(physicsTargets);

    const inHairMode = workspaceMode === "hair";
    const showVisualCage =
      inHairMode &&
      (interactionMode === "draw-brush" ||
        interactionMode === "guide-sculpt" ||
        project.hair.showGuides);
    const showCageHandles = inHairMode && interactionMode === "guide-sculpt";

    // Build 360-degree Sculpting Guide Cage (always has invisible FrontSide hit proxy for drawing)
    const builtCage = buildSculptingCageGroup(
      project.hair.sculptingCage,
      frame.ellipsoid,
      showVisualCage,
      showCageHandles,
    );
    cageGroup.add(builtCage);

    // Build Guide Visuals & Guide Control Handles
    const activeGuide =
      project.hair.guides.find((g) => g.group === project.hair.activeGroup) ??
      project.hair.guides[0] ??
      null;
    const showGuideHandles =
      inHairMode && (interactionMode === "guide-sculpt" || clickedProcStrand !== null);
    const showVisualGuides = inHairMode && project.hair.showGuides;

    const visualGuides = buildGuideVisualGroup(
      project.hair.guides,
      activeGuide?.id ?? null,
      frame.ellipsoid,
      showVisualGuides,
      showGuideHandles,
    );
    guidesGroup.add(visualGuides);

    // Highlight selected editable strand with glowing spline + generous double-layered control handles
    if (inHairMode && selectedStrandId) {
      const sel = project.hair.editableStrands.find((s) => s.id === selectedStrandId);
      if (sel) {
        const sides: (1 | -1)[] = sel.mirrorX ? [1, -1] : [1];
        const colorHex = new THREE.Color(HAIR_GROUP_COLORS[sel.group]).getHex();
        const visGeo = new THREE.SphereGeometry(0.044, 14, 12);
        const hitGeo = new THREE.SphereGeometry(0.118, 10, 8);

        for (const side of sides) {
          if (sel.points.length >= 2) {
            const vecs = sel.points.map(
              (p) => new THREE.Vector3(side < 0 ? -p[0] : p[0], p[1], p[2]),
            );
            const curve = new THREE.CatmullRomCurve3(vecs, false, "centripetal");
            const splineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
            const splineMat = new THREE.LineBasicMaterial({
              color: 0x22d3ee,
              transparent: true,
              opacity: side === 1 ? 0.95 : 0.55,
              depthTest: false,
            });
            const splineLine = new THREE.Line(splineGeo, splineMat);
            splineLine.frustumCulled = false;
            splineLine.renderOrder = 31;
            splineLine.userData = {
              kind: "strand-spline-line",
              strandId: sel.id,
              mirrorSign: side,
            };
            handlesGroup.add(splineLine);
          }

          sel.points.forEach((pt, pointIndex) => {
            const isRoot = pointIndex === 0;
            const isTip = pointIndex === sel.points.length - 1;
            const baseColorNum = isRoot ? 0xffffff : isTip ? 0xfbbf24 : colorHex;

            const hitMat = new THREE.MeshBasicMaterial({
              transparent: true,
              opacity: 0,
              depthWrite: false,
              depthTest: false,
            });
            const collider = new THREE.Mesh(hitGeo, hitMat);
            collider.position.set(side < 0 ? -pt[0] : pt[0], pt[1], pt[2]);
            collider.frustumCulled = false;
            collider.renderOrder = 35;

            const visMat = new THREE.MeshBasicMaterial({
              color: baseColorNum,
              depthTest: false,
            });
            const visSphere = new THREE.Mesh(visGeo, visMat);
            visSphere.frustumCulled = false;
            visSphere.renderOrder = 36;
            visSphere.userData = { kind: "handle-visual" };
            collider.add(visSphere);

            collider.userData = {
              kind: "strand-handle",
              strandId: sel.id,
              pointIndex,
              mirrorSign: side,
              visualMesh: visSphere,
              baseColor: baseColorNum,
            };
            handlesGroup.add(collider);
          });
        }
      }
    } else if (inHairMode && clickedProcStrand && clickedProcStrand.strand.points.length >= 2) {
      // Highlight the clicked procedural lock clearly with a glowing amber spline
      const sides: (1 | -1)[] = clickedProcStrand.strand.mirrorX ? [1, -1] : [1];
      for (const side of sides) {
        const vecs = clickedProcStrand.strand.points.map(
          (p) => new THREE.Vector3(side < 0 ? -p[0] : p[0], p[1], p[2]),
        );
        const curve = new THREE.CatmullRomCurve3(vecs, false, "centripetal");
        const hiGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
        const hiMat = new THREE.LineBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0.96,
          depthTest: false,
        });
        const hiLine = new THREE.Line(hiGeo, hiMat);
        hiLine.frustumCulled = false;
        hiLine.renderOrder = 34;
        handlesGroup.add(hiLine);
      }
    }

    // Re-sync wireframe state & toon shader materials onto newly built hair meshes
    vpSetWireframeOnHair(strandsGroup, showWireframe);
    if (projectRef.current.rendering.shaderMode === "toon") {
      syncToonToCurrentScene(projectRef.current.rendering);
    }
  }, [
    project.hair.guides,
    project.hair.sculptingCage,
    project.hair.excludedProceduralIds,
    project.hair.proceduralByGroup,
    project.hair.editableStrands,
    project.hair.showGuides,
    project.hair.showScalpCap,
    project.hair.activeGroup,
    workspaceMode,
    interactionMode,
    selectedStrandId,
    clickedProcStrand,
    showWireframe,
    modelVersion,
    syncToonToCurrentScene,
  ]);

  // 11. Phase 3: Build Body-Conforming Skinned Outfits + Sync Culling & Toon Materials
  useEffect(() => {
    const vp = viewportCtrlRef.current;
    const handle = inspectedRef.current;
    const rigCtrl = rigCtrlRef.current;
    if (!vp || !handle || !handle.primaryMesh) return;

    let cancelled = false;
    for (const item of project.outfits.items) {
      if (
        item.customTextureDataUrl &&
        !outfitImageCacheRef.current.has(item.customTextureDataUrl)
      ) {
        const img = new Image();
        const url = item.customTextureDataUrl;
        img.onload = () => {
          outfitImageCacheRef.current.set(url, img);
          if (!cancelled) setOutfitTexVersion((v) => v + 1);
        };
        img.src = url;
      }
    }

    const runOutfitRebuild = () => {
      if (cancelled) return;
      const latestOutfits = projectRef.current.outfits.items;
      const latestCulling = projectRef.current.meshCulling;
      const latestHandle = inspectedRef.current;
      const latestRig = rigCtrlRef.current;
      const latestVp = viewportCtrlRef.current;
      if (!latestVp || !latestHandle || !latestHandle.primaryMesh) return;

      buildOutfitGroupMeshes(
        latestVp.outfitGroup,
        latestOutfits,
        latestHandle.primaryMesh,
        latestHandle.root,
        latestRig,
        meshCullCtrlRef.current?.originalIndex ?? null,
        outfitImageCacheRef.current,
        customOutfitGlbCacheRef.current,
      );

      if (meshCullCtrlRef.current) {
        const autoHidden = getAutoHiddenRegionsForOutfits(latestOutfits);
        const hiddenSet = computeEffectiveHiddenRegions(latestCulling, autoHidden);
        setCullingStats(
          applyMeshCulling(
            meshCullCtrlRef.current,
            hiddenSet,
            latestCulling.previewHiddenWireframe,
          ),
        );
      }

      if (projectRef.current.rendering.shaderMode === "toon") {
        syncToonToCurrentScene(projectRef.current.rendering);
      }
    };

    const prevStruct = outfitPrevStructRef.current;
    const structuralChange =
      !prevStruct ||
      prevStruct.outfits !== project.outfits ||
      prevStruct.meshCulling !== project.meshCulling ||
      prevStruct.outfitTexVersion !== outfitTexVersion ||
      prevStruct.modelVersion !== modelVersion;

    outfitPrevStructRef.current = {
      outfits: project.outfits,
      meshCulling: project.meshCulling,
      outfitTexVersion,
      modelVersion,
    };

    if (outfitRebuildTimerRef.current !== null) {
      window.clearTimeout(outfitRebuildTimerRef.current);
      outfitRebuildTimerRef.current = null;
    }

    if (structuralChange) {
      runOutfitRebuild();
    } else {
      outfitRebuildTimerRef.current = window.setTimeout(() => {
        outfitRebuildTimerRef.current = null;
        runOutfitRebuild();
      }, 110);
    }

    return () => {
      cancelled = true;
      if (outfitRebuildTimerRef.current !== null) {
        window.clearTimeout(outfitRebuildTimerRef.current);
        outfitRebuildTimerRef.current = null;
      }
    };
  }, [
    project.outfits,
    project.bodySliders,
    project.faceMorphs,
    project.meshCulling,
    outfitTexVersion,
    modelVersion,
    syncToonToCurrentScene,
  ]);

  // 12. Phase 3: Build Bone-Socketed Accessories + Sync Toon Materials
  useEffect(() => {
    const vp = viewportCtrlRef.current;
    const rigCtrl = rigCtrlRef.current;
    const frame = scalpFrameRef.current;
    if (!vp || !rigCtrl) return;

    buildAccessoryGroupObjects(
      vp.accessoryGroup,
      project.accessories,
      frame,
      rigCtrl,
      customAccGlbCacheRef.current,
    );

    if (projectRef.current.rendering.shaderMode === "toon") {
      syncToonToCurrentScene(projectRef.current.rendering);
    }
  }, [project.accessories, modelVersion, syncToonToCurrentScene]);

  // 13. Phase 3: Apply Anime Toon Shader & Inverted-Hull Outline settings
  useEffect(() => {
    syncToonToCurrentScene(projectRef.current.rendering);
  }, [
    project.rendering.shaderMode,
    project.rendering.celBands,
    project.rendering.outlineEnabled,
    modelVersion,
    syncToonToCurrentScene,
  ]);

  useEffect(() => {
    toonCtrlRef.current?.updateUniforms(project.rendering);
    toonCtrlRef.current?.syncOutlines();
  }, [project.rendering]);

  useEffect(() => {
    viewportCtrlRef.current?.setStageTheme(project.rendering.stageTheme);
  }, [project.rendering.stageTheme]);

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

  const handleUpdateHair = useCallback(
    (updater: (prev: HairProjectState) => HairProjectState, recordUndo = false) => {
      setProject((prev) => {
        if (recordUndo) {
          pushHairUndoSnapshot(prev.hair);
        }
        return { ...prev, hair: updater(prev.hair) };
      });
    },
    [pushHairUndoSnapshot],
  );

  const handleUndoHair = useCallback(() => {
    const prevSnapshot = hairUndoStackRef.current.pop();
    if (!prevSnapshot) return;
    setProject((prev) => {
      hairRedoStackRef.current.push(cloneHairProjectState(prev.hair));
      return { ...prev, hair: cloneHairProjectState(prevSnapshot) };
    });
    setClickedProcStrand(null);
    syncHistoryCounts();
  }, [syncHistoryCounts]);

  const handleRedoHair = useCallback(() => {
    const redoSnapshot = hairRedoStackRef.current.pop();
    if (!redoSnapshot) return;
    setProject((prev) => {
      hairUndoStackRef.current.push(cloneHairProjectState(prev.hair));
      return { ...prev, hair: cloneHairProjectState(redoSnapshot) };
    });
    setClickedProcStrand(null);
    syncHistoryCounts();
  }, [syncHistoryCounts]);

  const handleGlobalUndo = useCallback(() => {
    const snap = globalUndoStackRef.current.pop();
    if (!snap) return;
    globalRedoStackRef.current.push(cloneCharacterProjectState(projectRef.current));
    const next = cloneCharacterProjectState(snap);
    projectRef.current = next;
    setProject(next);
    syncGlobalHistoryCounts();
  }, [syncGlobalHistoryCounts]);

  const handleGlobalRedo = useCallback(() => {
    const snap = globalRedoStackRef.current.pop();
    if (!snap) return;
    globalUndoStackRef.current.push(cloneCharacterProjectState(projectRef.current));
    const next = cloneCharacterProjectState(snap);
    projectRef.current = next;
    setProject(next);
    syncGlobalHistoryCounts();
  }, [syncGlobalHistoryCounts]);

  // Ctrl+Z / Ctrl+Y Undo/Redo hotkeys (Hair stack in Hair Editor, Global stack elsewhere)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        if (workspaceModeRef.current === "hair") handleUndoHair();
        else handleGlobalUndo();
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        e.preventDefault();
        if (workspaceModeRef.current === "hair") handleRedoHair();
        else handleGlobalRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndoHair, handleRedoHair, handleGlobalUndo, handleGlobalRedo]);

  const handlePopOutProceduralStrand = useCallback(
    (procStrand: HairStrandData) => {
      const converted = convertProceduralToEditableStrands([procStrand], Date.now())[0];
      if (!converted) return;
      handleUpdateHair(
        (prev) => ({
          ...prev,
          activeGroup: procStrand.group,
          excludedProceduralIds: prev.excludedProceduralIds.includes(procStrand.id)
            ? prev.excludedProceduralIds
            : [...prev.excludedProceduralIds, procStrand.id],
          editableStrands: [...prev.editableStrands, converted],
        }),
        true,
      );
      setClickedProcStrand(null);
      setSelectedStrandId(converted.id);
      setInteractionMode("select-edit");
      setHairRightTab("shape");
    },
    [handleUpdateHair],
  );
  popOutProcRef.current = handlePopOutProceduralStrand;

  const handleConvertProceduralToEditable = (group: HairGroupId) => {
    const frame = scalpFrameRef.current;
    if (!frame) return;
    const guide = project.hair.guides.find((g) => g.group === group);
    if (!guide) return;
    const procParams = project.hair.proceduralByGroup[group];
    const excludedSet = new Set(project.hair.excludedProceduralIds);
    const generated = generateProceduralStrandsForGuide(
      guide,
      procParams,
      frame.ellipsoid,
      excludedSet,
    );
    const converted = convertProceduralToEditableStrands(generated);
    handleUpdateHair(
      (prev) => ({
        ...prev,
        proceduralByGroup: {
          ...prev.proceduralByGroup,
          [group]: { ...prev.proceduralByGroup[group], strandCount: 0 },
        },
        excludedProceduralIds: prev.excludedProceduralIds.filter(
          (id) => !id.startsWith(`proc-${guide.id}-`),
        ),
        editableStrands: [...prev.editableStrands, ...converted],
      }),
      true,
    );
    setClickedProcStrand(null);
    if (converted[0]) setSelectedStrandId(converted[0].id);
    setInteractionMode("select-edit");
  };

  const handleRestoreExcludedGroup = (group: HairGroupId) => {
    const guide = project.hair.guides.find((g) => g.group === group);
    if (!guide) return;
    handleUpdateHair(
      (prev) => ({
        ...prev,
        excludedProceduralIds: prev.excludedProceduralIds.filter(
          (id) => !id.startsWith(`proc-${guide.id}-`),
        ),
      }),
      true,
    );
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
    handleUpdateHair(
      (prev) => ({ ...prev, editableStrands: [...prev.editableStrands, copy] }),
      true,
    );
    setSelectedStrandId(copyId);
  };

  const handleDeleteStrand = (id: string) => {
    handleUpdateHair(
      (prev) => ({
        ...prev,
        editableStrands: prev.editableStrands.filter((s) => s.id !== id),
      }),
      true,
    );
    if (selectedStrandId === id) setSelectedStrandId(null);
  };

  const handleAddControlPoint = (strandId: string) => {
    handleUpdateHair(
      (prev) => ({
        ...prev,
        editableStrands: prev.editableStrands.map((st) =>
          st.id === strandId ? insertStrandControlPoint(st) : st,
        ),
      }),
      true,
    );
  };

  const handleRemoveControlPoint = (strandId: string) => {
    handleUpdateHair(
      (prev) => ({
        ...prev,
        editableStrands: prev.editableStrands.map((st) =>
          st.id === strandId ? removeStrandControlPoint(st) : st,
        ),
      }),
      true,
    );
  };

  const handleSmoothStrand = (strandId: string) => {
    const frame = scalpFrameRef.current;
    if (!frame) return;
    handleUpdateHair(
      (prev) => ({
        ...prev,
        editableStrands: prev.editableStrands.map((st) =>
          st.id === strandId ? smoothStrandPoints(st, frame.ellipsoid, 0.48) : st,
        ),
      }),
      true,
    );
  };

  const handleClearEditableStrands = () => {
    handleUpdateHair((prev) => ({ ...prev, editableStrands: [] }), true);
    setSelectedStrandId(null);
  };

  const handleResetSculptingCage = () => {
    handleUpdateHair((prev) => ({ ...prev, sculptingCage: { ...DEFAULT_SCULPTING_CAGE } }), true);
  };

  const handleApplyHairPreset = (preset: HairShapePreset) => {
    setSelectedStrandId(null);
    setClickedProcStrand(null);
    handleUpdateHair(() => applyHairPresetToState(preset, projectRef.current.hair.physics), true);
  };

  const handleApplyHairPartPreset = (group: HairGroupId, part: HairPartPreset) => {
    setSelectedStrandId(null);
    setClickedProcStrand(null);
    handleUpdateHair((prev) => applyHairPartPreset(prev, group, part), true);
  };

  const handleSaveUserHairPreset = (name: string) => {
    const entry = createUserPresetFromState(name, project.hair);
    const next = [entry, ...userHairPresets];
    setUserHairPresets(next);
    saveHairPresets(next);
    handleUpdateHair((prev) => ({ ...prev, activePresetId: entry.id }));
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

  // ==================== PHASE 3 HANDLERS ====================
  const updateProjectWithUndo = useCallback(
    (updater: (prev: CharacterProjectState) => CharacterProjectState) => {
      pushGlobalUndoSnapshot(projectRef.current);
      setProject((prev) => updater(prev));
    },
    [pushGlobalUndoSnapshot],
  );

  const handleApplyStarterSet = (set: OutfitStarterSet) => {
    updateProjectWithUndo((prev) => ({
      ...prev,
      outfits: applyOutfitStarterSet(set),
    }));
    const first = applyOutfitStarterSet(set).items[0];
    setSelectedOutfitId(first?.instanceId ?? null);
  };

  const handleStripAllOutfits = () => {
    updateProjectWithUndo((prev) => ({
      ...prev,
      outfits: { activeSetId: null, items: [] },
    }));
    setSelectedOutfitId(null);
  };

  const handleToggleCatalogOutfit = (catalogId: string) => {
    let newlySelected: string | null = null;
    updateProjectWithUndo((prev) => {
      const exists = prev.outfits.items.find((i) => i.itemId === catalogId);
      if (exists) {
        return {
          ...prev,
          outfits: {
            activeSetId: null,
            items: prev.outfits.items.filter((i) => i.itemId !== catalogId),
          },
        };
      }
      const created = createEquippedOutfitItem(catalogId);
      if (!created) return prev;
      newlySelected = created.instanceId;
      return {
        ...prev,
        outfits: {
          activeSetId: null,
          items: [...prev.outfits.items.filter((i) => i.slot !== created.slot), created],
        },
      };
    });
    if (newlySelected) setSelectedOutfitId(newlySelected);
  };

  const handleUpdateOutfitItem = (instanceId: string, patch: Partial<EquippedOutfitItem>) => {
    updateProjectWithUndo((prev) => ({
      ...prev,
      outfits: {
        ...prev.outfits,
        items: prev.outfits.items.map((item) =>
          item.instanceId === instanceId ? { ...item, ...patch } : item,
        ),
      },
    }));
  };

  const handleRemoveOutfitItem = (instanceId: string) => {
    updateProjectWithUndo((prev) => ({
      ...prev,
      outfits: {
        ...prev.outfits,
        activeSetId: null,
        items: prev.outfits.items.filter((i) => i.instanceId !== instanceId),
      },
    }));
  };

  const handleUploadCustomOutfitGlb = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const loader = new GLTFLoader();
      const gltf = await loader.parseAsync(buf, "");
      const fileKey = `custom-outfit-${Date.now()}`;
      customOutfitGlbCacheRef.current.set(fileKey, gltf.scene);
      const customItem: EquippedOutfitItem = {
        instanceId: `outfit-${fileKey}`,
        itemId: fileKey,
        name: file.name.replace(/\.[^.]+$/, "").slice(0, 24) || "Custom Outfit",
        slot: "outerwear",
        visible: true,
        primaryColor: "#cbd5e1",
        secondaryColor: "#38bdf8",
        pattern: "solid",
        patternScale: 1,
        roughness: 0.72,
        layerOffsetMm: 0,
        customGlbFileKey: fileKey,
      };
      updateProjectWithUndo((prev) => ({
        ...prev,
        outfits: { activeSetId: null, items: [...prev.outfits.items, customItem] },
      }));
      setSelectedOutfitId(customItem.instanceId);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load custom outfit GLB.");
    }
  };

  const handleUpdateMeshCulling = (updater: (prev: MeshCullingState) => MeshCullingState) => {
    updateProjectWithUndo((prev) => ({
      ...prev,
      meshCulling: updater(prev.meshCulling),
    }));
  };

  const handleAddBuiltinAccessory = (catalogId: string) => {
    const created = createAccessoryFromCatalog(catalogId);
    if (!created) return;
    updateProjectWithUndo((prev) => ({
      ...prev,
      accessories: [...prev.accessories, created],
    }));
    setSelectedAccessoryId(created.id);
  };

  const handleUploadCustomAccessoryGlb = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const loader = new GLTFLoader();
      const gltf = await loader.parseAsync(buf, "");
      const fileKey = `custom-acc-${Date.now()}`;
      customAccGlbCacheRef.current.set(fileKey, gltf.scene);
      const acc: AccessoryItemState = {
        id: `acc-${fileKey}`,
        catalogId: fileKey,
        name: file.name.replace(/\.[^.]+$/, "").slice(0, 22) || "GLB Accessory",
        visible: true,
        socket: "Head",
        position: [0, 0.04, 0.06],
        rotationDeg: [0, 0, 0],
        scale: 1,
        mirrorX: false,
        primaryColor: "#38bdf8",
        secondaryColor: "#1e293b",
        metalness: 0.35,
        roughness: 0.45,
        customGlbFileKey: fileKey,
      };
      updateProjectWithUndo((prev) => ({
        ...prev,
        accessories: [...prev.accessories, acc],
      }));
      setSelectedAccessoryId(acc.id);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load custom accessory GLB.");
    }
  };

  const handleUpdateAccessory = (id: string, patch: Partial<AccessoryItemState>) => {
    updateProjectWithUndo((prev) => ({
      ...prev,
      accessories: prev.accessories.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  };

  const handleDuplicateAccessory = (id: string) => {
    const src = project.accessories.find((a) => a.id === id);
    if (!src) return;
    const copy: AccessoryItemState = {
      ...src,
      id: `acc-copy-${Date.now()}`,
      name: `${src.name} Copy`,
      position: [src.position[0] + 0.025, src.position[1], src.position[2]],
      rotationDeg: [...src.rotationDeg] as [number, number, number],
    };
    updateProjectWithUndo((prev) => ({
      ...prev,
      accessories: [...prev.accessories, copy],
    }));
    setSelectedAccessoryId(copy.id);
  };

  const handleDeleteAccessory = (id: string) => {
    updateProjectWithUndo((prev) => ({
      ...prev,
      accessories: prev.accessories.filter((a) => a.id !== id),
    }));
  };

  const handleUpdateRendering = (patch: Partial<RenderingSettings>) => {
    updateProjectWithUndo((prev) => ({
      ...prev,
      rendering: { ...prev.rendering, ...patch },
    }));
  };

  const handleResetRendering = () => {
    updateProjectWithUndo((prev) => ({
      ...prev,
      rendering: { ...DEFAULT_RENDERING_SETTINGS },
    }));
  };

  const handleUpdateAnimation = (
    updater: (prev: AnimationPreviewState) => AnimationPreviewState,
  ) => {
    setProject((prev) => ({
      ...prev,
      animation: updater(prev.animation),
    }));
  };

  const captureThumbnailDataUrl = (): string | undefined => {
    const vp = viewportCtrlRef.current;
    if (!vp) return undefined;
    try {
      vp.renderer.render(vp.scene, vp.camera);
      return vp.renderer.domElement.toDataURL("image/png");
    } catch {
      return undefined;
    }
  };

  const handleSaveProjectToLibrary = () => {
    const id = activeProjectId || `vroid3d-proj-${Date.now()}`;
    const name = project.projectName.trim() || `${project.modelSource.name} Character`;
    const entry: SavedCharacterProjectEntry = {
      id,
      name,
      updatedAt: Date.now(),
      modelName: project.modelSource.name,
      thumbnailDataUrl: captureThumbnailDataUrl(),
      state: cloneCharacterProjectState({ ...project, projectName: name }),
    };
    const nextList = upsertSavedCharacterProject(entry);
    setSavedProjects(nextList);
    setActiveProjectId(id);
  };

  const handleDownloadProjectJson = () => {
    const json = serializeCharacterProjectJson(project);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(project.projectName || "character").toLowerCase().replace(/[^a-z0-9-_]+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportProjectJson = (jsonText: string) => {
    try {
      const parsed = parseCharacterProjectJson(jsonText, project.modelSource);
      pushGlobalUndoSnapshot(projectRef.current);
      setProject(parsed);
      setExportError(null);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Invalid character JSON file.");
    }
  };

  const handleLoadSavedProject = (entry: SavedCharacterProjectEntry) => {
    pushGlobalUndoSnapshot(projectRef.current);
    setProject(cloneCharacterProjectState(entry.state));
    setActiveProjectId(entry.id);
    setExportError(null);
  };

  const handleDeleteSavedProject = (id: string) => {
    const next = deleteSavedCharacterProject(id);
    setSavedProjects(next);
    if (activeProjectId === id) setActiveProjectId(null);
  };

  const runBinaryExport = async (format: ExportFormat): Promise<ExportCharacterResult | null> => {
    const vp = viewportCtrlRef.current;
    if (!vp) return null;
    setExportBusy(true);
    setExportError(null);
    try {
      const res = await exportCharacterBinary({
        format,
        fileNameBase: project.vrmMeta.title || project.projectName || project.modelSource.name,
        vrmMeta: project.vrmMeta,
        characterRoot: vp.characterRoot,
        hairGroup: vp.hairGroup,
        outfitGroup: vp.outfitGroup,
        accessoryGroup: vp.accessoryGroup,
        rigCtrl: rigCtrlRef.current,
        currentShaderMode: project.rendering.shaderMode,
        setShaderModeForExport: (mode) =>
          syncToonToCurrentScene({ ...project.rendering, shaderMode: mode }),
        restorePoseAndSync: () => {
          const rig = rigCtrlRef.current;
          const frame = scalpFrameRef.current;
          if (rig) {
            evaluatePoseAndAnimation(rig, projectRef.current.animation, 0, vp.camera.position);
            vp.characterRoot.updateMatrixWorld(true);
            syncOutfitGroupToModel(vp.outfitGroup, inspectedRef.current?.primaryMesh ?? null);
            if (frame) {
              syncHairGroupToHead(vp.hairGroup, frame, projectRef.current.faceMorphs.headWidth);
              syncAccessoriesToBones(vp.accessoryGroup, rig, frame);
            }
          }
          toonCtrlRef.current?.syncOutlines();
        },
      });
      setLastExportResult(res);
      return res;
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "3D export failed.");
      return null;
    } finally {
      setExportBusy(false);
    }
  };

  const handleExportBinaryDownload = async (format: ExportFormat) => {
    const res = await runBinaryExport(format);
    if (!res) return;
    const url = URL.createObjectURL(res.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = res.fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSendToPoseStage = async () => {
    if (!onSendToPoseStage) return;
    const thumb = captureThumbnailDataUrl();
    const res = await runBinaryExport("glb");
    if (!res) return;
    await onSendToPoseStage({
      name: project.vrmMeta.title || project.projectName || `${project.modelSource.name} 3D`,
      blob: res.blob,
      thumbnailDataUrl: thumb,
    });
  };

  const selectedEditableStrand = useMemo(
    () => project.hair.editableStrands.find((s) => s.id === selectedStrandId) ?? null,
    [project.hair.editableStrands, selectedStrandId],
  );

  const skinHex = rgbToHex(project.skinColor.r, project.skinColor.g, project.skinColor.b);
  const visualLayersTopDown = useMemo(() => [...project.layers].reverse(), [project.layers]);

  const switchSectionMode = (nextMode: WorkspaceSectionMode) => {
    setWorkspaceMode(nextMode);
    setClickedProcStrand(null);
    if (nextMode === "body") {
      setInteractionMode("orbit");
      setLeftTab("inspector");
      handleCameraPreset("full-body");
    } else if (nextMode === "face") {
      setInteractionMode("orbit");
      if (leftTab === "inspector") setLeftTab("decals");
      handleCameraPreset("head-face");
    } else if (nextMode === "hair") {
      setInteractionMode("select-edit");
      setHairRightTab("shape");
      handleCameraPreset("head-hair");
    } else {
      setInteractionMode("orbit");
      handleCameraPreset("full-body");
    }
  };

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
            3D Studio · Phase 1–3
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

      {/* Primary 3D Studio Section Bar (6 clean tabs + Global Undo/Redo) */}
      <div
        role="tablist"
        aria-label="3D Studio Sections"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0e121c] px-3 py-1.5 shrink-0"
      >
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === "body"}
            data-testid="workspace-mode-body"
            onClick={() => switchSectionMode("body")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors whitespace-nowrap ${
              workspaceMode === "body"
                ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200 shadow-sm"
                : "border-slate-800 bg-[#141926] text-slate-400 hover:text-white hover:border-slate-700"
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Body
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === "face"}
            data-testid="workspace-mode-face"
            onClick={() => switchSectionMode("face")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors whitespace-nowrap ${
              workspaceMode === "face"
                ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200 shadow-sm"
                : "border-slate-800 bg-[#141926] text-slate-400 hover:text-white hover:border-slate-700"
            }`}
          >
            <Smile className="h-3.5 w-3.5" />
            Face &amp; Skin
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === "hair"}
            data-testid="workspace-mode-hair"
            onClick={() => switchSectionMode("hair")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors whitespace-nowrap ${
              workspaceMode === "hair"
                ? "border-indigo-400 bg-indigo-500 text-white shadow-sm"
                : "border-slate-800 bg-[#141926] text-slate-300 hover:text-white hover:border-indigo-400/50"
            }`}
          >
            <Scissors className="h-3.5 w-3.5" />
            Hair
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === "outfits"}
            data-testid="workspace-mode-outfits"
            onClick={() => switchSectionMode("outfits")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors whitespace-nowrap ${
              workspaceMode === "outfits"
                ? "border-fuchsia-400/80 bg-fuchsia-500/20 text-fuchsia-100 shadow-sm"
                : "border-slate-800 bg-[#141926] text-slate-300 hover:text-white hover:border-fuchsia-400/50"
            }`}
          >
            <Shirt className="h-3.5 w-3.5" />
            Outfits &amp; Accs
            {project.outfits.items.length > 0 && (
              <span className="rounded bg-black/30 px-1.5 py-0.2 text-[9px] font-mono">
                {project.outfits.items.length}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === "look"}
            data-testid="workspace-mode-look"
            onClick={() => switchSectionMode("look")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors whitespace-nowrap ${
              workspaceMode === "look"
                ? "border-amber-400/80 bg-amber-500/20 text-amber-100 shadow-sm"
                : "border-slate-800 bg-[#141926] text-slate-300 hover:text-white hover:border-amber-400/50"
            }`}
          >
            <Film className="h-3.5 w-3.5" />
            Look &amp; Pose
            {project.rendering.shaderMode === "toon" && (
              <span className="rounded bg-amber-400/30 px-1 py-0.2 text-[9px] font-bold text-amber-200">
                Toon
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={workspaceMode === "export"}
            data-testid="workspace-mode-export"
            onClick={() => switchSectionMode("export")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors whitespace-nowrap ${
              workspaceMode === "export"
                ? "border-emerald-400/80 bg-emerald-500/20 text-emerald-100 shadow-sm"
                : "border-slate-800 bg-[#141926] text-slate-300 hover:text-white hover:border-emerald-400/50"
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            Save &amp; Export
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center rounded-md border border-slate-800 bg-[#141926] p-0.5">
            <button
              type="button"
              data-testid="global-undo-btn"
              disabled={globalHistoryCounts.undo === 0}
              onClick={handleGlobalUndo}
              title={`Global Undo (Ctrl+Z) · ${globalHistoryCounts.undo}`}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold text-slate-300 hover:text-white disabled:opacity-30"
            >
              <Undo2 className="h-3 w-3" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              type="button"
              data-testid="global-redo-btn"
              disabled={globalHistoryCounts.redo === 0}
              onClick={handleGlobalRedo}
              title={`Global Redo (Ctrl+Y) · ${globalHistoryCounts.redo}`}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold text-slate-300 hover:text-white disabled:opacity-30"
            >
              <Redo2 className="h-3 w-3" />
              <span className="hidden sm:inline">Redo</span>
            </button>
          </div>
          <div className="hidden xl:flex items-center gap-2 text-[11px] text-slate-400">
            {workspaceMode === "hair" ? (
              <span>Click any lock to sculpt in 3D or draw strands</span>
            ) : workspaceMode === "outfits" ? (
              <span>Equip outfits, hide covered body regions &amp; socket accessories</span>
            ) : workspaceMode === "look" ? (
              <span>Switch Anime Toon shader &amp; preview poses, auto-blink &amp; visemes</span>
            ) : workspaceMode === "export" ? (
              <span>Save JSON, export rigged GLB/VRM, or send directly to Pose &amp; Stage</span>
            ) : workspaceMode === "body" ? (
              <span>Adjust Mixamo body proportions &amp; inspect bone/mesh diagnostics</span>
            ) : (
              <span>Customize expression decals, layers, face morphs, skin tone &amp; UVs</span>
            )}
          </div>
        </div>
      </div>

      {/* Main 3-Pane Studio Workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* ================= LEFT SIDEBAR ================= */}
        {workspaceMode === "hair" ? (
          <HairLeftSidebar
            hair={project.hair}
            leftTab={hairLeftTab}
            onChangeLeftTab={setHairLeftTab}
            selectedStrandId={selectedStrandId}
            onSelectStrand={(id) => {
              setSelectedStrandId(id);
              setClickedProcStrand(null);
              if (id) {
                setInteractionMode("select-edit");
                setHairRightTab("shape");
              }
            }}
            interactionMode={interactionMode}
            onChangeInteractionMode={(m) => {
              setInteractionMode(m);
              if (m === "draw-brush" || m === "guide-sculpt") {
                setHairRightTab("shape");
              }
            }}
            onUpdateHair={handleUpdateHair}
            onConvertProceduralToEditable={handleConvertProceduralToEditable}
            onRestoreExcludedGroup={handleRestoreExcludedGroup}
            onDuplicateStrand={handleDuplicateStrand}
            onDeleteStrand={handleDeleteStrand}
            onClearEditableStrands={handleClearEditableStrands}
            allPresets={allHairPresets}
            onApplyPreset={handleApplyHairPreset}
            onApplyPartPreset={handleApplyHairPartPreset}
            onSaveUserPreset={handleSaveUserHairPreset}
            onRenameUserPreset={handleRenameUserHairPreset}
            onDeleteUserPreset={handleDeleteUserHairPreset}
            onExportPresetJson={handleExportHairPresetJson}
            onImportPresetJson={handleImportHairPresetJson}
          />
        ) : workspaceMode === "outfits" ? (
          <OutfitsLeftSidebar
            outfits={project.outfits}
            meshCulling={project.meshCulling}
            cullingStats={cullingStats}
            selectedOutfitId={selectedOutfitId}
            onApplyStarterSet={handleApplyStarterSet}
            onStripAllOutfits={handleStripAllOutfits}
            onToggleCatalogOutfit={handleToggleCatalogOutfit}
            onSelectEquippedOutfit={setSelectedOutfitId}
            onUploadCustomOutfitGlb={handleUploadCustomOutfitGlb}
            onUpdateMeshCulling={handleUpdateMeshCulling}
          />
        ) : workspaceMode === "look" ? (
          <LookPoseLeftSidebar
            rendering={project.rendering}
            metrics={perfMetrics}
            cullingStats={cullingStats}
            onUpdateRendering={handleUpdateRendering}
            onResetRendering={handleResetRendering}
          />
        ) : workspaceMode === "export" ? (
          <ExportLeftSidebar
            projectName={project.projectName}
            savedProjects={savedProjects}
            activeProjectId={activeProjectId}
            onChangeProjectName={(name) => setProject((prev) => ({ ...prev, projectName: name }))}
            onSaveToLibrary={handleSaveProjectToLibrary}
            onDownloadProjectJson={handleDownloadProjectJson}
            onImportProjectJson={handleImportProjectJson}
            onLoadSavedProject={handleLoadSavedProject}
            onDeleteSavedProject={handleDeleteSavedProject}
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

          {/* Unified Top Viewport Bar: Row 1 Camera + Diag, Row 2 Hair Tools */}
          <div className="absolute top-2.5 left-3 right-3 flex flex-col gap-1.5 pointer-events-none">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center rounded-lg border border-slate-700/80 bg-[#0f131e]/90 backdrop-blur p-1 gap-1 shadow-lg pointer-events-auto">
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

              <div className="flex items-center gap-1.5 pointer-events-auto">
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

                {workspaceMode !== "hair" && (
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
                )}
              </div>
            </div>

            {workspaceMode === "hair" && (
              <div className="flex items-center">
                <div
                  data-testid="hair-viewport-toolbar"
                  className="pointer-events-auto flex flex-wrap items-center rounded-lg border border-indigo-400/40 bg-[#0f131e]/95 backdrop-blur p-1 gap-1 shadow-lg"
                >
                  <button
                    type="button"
                    data-testid="hair-mode-select"
                    title="Select hair strands & drag 3D control points"
                    onClick={() => setInteractionMode("select-edit")}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      interactionMode === "select-edit"
                        ? "bg-emerald-500 text-slate-950"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    <Move className="h-3.5 w-3.5" />
                    Select / Edit
                  </button>
                  <button
                    type="button"
                    data-testid="hair-mode-draw"
                    title="Freehand 3D Brush over 360° Guide Cage"
                    onClick={() => {
                      setInteractionMode("draw-brush");
                      setHairRightTab("shape");
                      setClickedProcStrand(null);
                    }}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      interactionMode === "draw-brush"
                        ? "bg-cyan-500 text-slate-950"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Freehand Brush
                  </button>
                  <button
                    type="button"
                    data-testid="hair-mode-guide"
                    title="Sculpt 360° Guide Cage & Group Splines"
                    onClick={() => {
                      setInteractionMode("guide-sculpt");
                      setHairRightTab("shape");
                      setSelectedStrandId(null);
                    }}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      interactionMode === "guide-sculpt"
                        ? "bg-indigo-500 text-white"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Sculpt Guide
                  </button>
                  <button
                    type="button"
                    data-testid="hair-mode-orbit"
                    title="Orbit camera freely"
                    onClick={() => setInteractionMode("orbit")}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      interactionMode === "orbit"
                        ? "bg-slate-200 text-slate-950"
                        : "text-slate-300 hover:text-white"
                    }`}
                  >
                    <MousePointer2 className="h-3.5 w-3.5" />
                    Orbit
                  </button>

                  <span className="h-4 w-px bg-slate-700/80 mx-0.5" />

                  <button
                    type="button"
                    data-testid="hair-mirror-toggle"
                    title="Toggle Mirror X Symmetry"
                    onClick={() => {
                      const nextMirror = !drawBrush.mirrorX;
                      setDrawBrush((b) => ({ ...b, mirrorX: nextMirror }));
                      if (selectedEditableStrand) {
                        handleUpdateHair(
                          (prev) => ({
                            ...prev,
                            editableStrands: prev.editableStrands.map((st) =>
                              st.id === selectedEditableStrand.id
                                ? { ...st, mirrorX: nextMirror }
                                : st,
                            ),
                          }),
                          true,
                        );
                      }
                    }}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      (selectedEditableStrand ? selectedEditableStrand.mirrorX : drawBrush.mirrorX)
                        ? "bg-indigo-500/30 text-indigo-200 border border-indigo-400/50"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                    Mirror X
                  </button>

                  <button
                    type="button"
                    data-testid="hair-auto-convert-toggle"
                    title="Automatically pop out procedural locks to editable splines on click"
                    onClick={() => setAutoConvertOnClick((v) => !v)}
                    className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      autoConvertOnClick
                        ? "bg-amber-500/30 text-amber-200 border border-amber-400/50"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Auto-Convert
                  </button>

                  <button
                    type="button"
                    data-testid="toggle-hair-guides-btn"
                    onClick={() =>
                      handleUpdateHair((prev) => ({ ...prev, showGuides: !prev.showGuides }))
                    }
                    className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      project.hair.showGuides
                        ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Guides
                  </button>

                  <span className="h-4 w-px bg-slate-700/80 mx-0.5" />

                  <button
                    type="button"
                    data-testid="hair-undo-btn"
                    disabled={historyCounts.undo === 0}
                    onClick={handleUndoHair}
                    title={`Undo (Ctrl+Z) · ${historyCounts.undo}`}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white disabled:opacity-30"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    data-testid="hair-redo-btn"
                    disabled={historyCounts.redo === 0}
                    onClick={handleRedoHair}
                    title={`Redo (Ctrl+Y) · ${historyCounts.redo}`}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white disabled:opacity-30"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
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
              </div>
            )}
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

          {/* Floating Bottom-Center VRoid Hair Context Action Pill */}
          {workspaceMode === "hair" && (
            <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 flex justify-center px-3 max-w-[92%]">
              {clickedProcStrand ? (
                <div
                  data-testid="clicked-proc-action-pill"
                  className="pointer-events-auto flex items-center gap-2 rounded-xl border border-amber-400/60 bg-[#101522]/95 backdrop-blur px-3 py-1.5 text-xs shadow-2xl"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: HAIR_GROUP_COLORS[clickedProcStrand.group] }}
                  />
                  <span className="font-semibold text-amber-200 truncate max-w-[140px]">
                    {clickedProcStrand.name}
                  </span>
                  <button
                    type="button"
                    data-testid="edit-clicked-lock-freehand-btn"
                    onClick={() => handlePopOutProceduralStrand(clickedProcStrand.strand)}
                    className="inline-flex items-center gap-1 rounded-md bg-cyan-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
                  >
                    <Wand2 className="h-3 w-3" />
                    Edit This Lock Freehand
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConvertProceduralToEditable(clickedProcStrand.group)}
                    className="rounded-md border border-indigo-400/50 bg-indigo-500/20 px-2 py-1 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-500/30"
                  >
                    Convert Group
                  </button>
                  <button
                    type="button"
                    onClick={() => setClickedProcStrand(null)}
                    aria-label="Dismiss selection"
                    className="text-slate-400 hover:text-white p-0.5"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : selectedEditableStrand ? (
                <div
                  data-testid="selected-strand-action-pill"
                  className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border border-cyan-400/60 bg-[#101522]/95 backdrop-blur px-3 py-1.5 text-xs shadow-2xl"
                >
                  <span className="font-semibold text-cyan-200 truncate max-w-[140px]">
                    {selectedEditableStrand.name}
                  </span>
                  <button
                    type="button"
                    data-testid="strand-add-point-btn"
                    onClick={() => handleAddControlPoint(selectedEditableStrand.id)}
                    className="rounded bg-slate-800 px-2 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-slate-700"
                  >
                    + Point
                  </button>
                  <button
                    type="button"
                    data-testid="strand-remove-point-btn"
                    disabled={selectedEditableStrand.points.length <= 3}
                    onClick={() => handleRemoveControlPoint(selectedEditableStrand.id)}
                    className="rounded bg-slate-800 px-2 py-1 text-[11px] font-semibold text-amber-200 hover:bg-slate-700 disabled:opacity-35"
                  >
                    - Point
                  </button>
                  <button
                    type="button"
                    data-testid="strand-smooth-btn"
                    onClick={() => handleSmoothStrand(selectedEditableStrand.id)}
                    className="rounded bg-slate-800 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-slate-700"
                  >
                    Smooth
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateStrand(selectedEditableStrand.id)}
                    className="rounded bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteStrand(selectedEditableStrand.id)}
                    className="rounded bg-rose-500/20 px-2 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/35"
                  >
                    Delete
                  </button>
                </div>
              ) : (
                <div className="rounded-full border border-slate-700/80 bg-[#0f131e]/85 backdrop-blur px-3 py-1 text-[11px] text-slate-300 shadow-lg">
                  {interactionMode === "draw-brush"
                    ? "Drag on the cyan 360° Guide Cage to draw live 3D hair locks · Alt+drag or Right-drag to orbit"
                    : interactionMode === "guide-sculpt"
                      ? "Drag any glowing 3D Guide or Cage sphere to sculpt group silhouette"
                      : "Click any hair lock in 3D to select & sculpt · Drag empty space to orbit"}
                </div>
              )}
            </div>
          )}

          {/* Bottom-Left Status Pill (shown in Body & Face modes so Hair Action Pill stays clean) */}
          {workspaceMode !== "hair" && (
            <div className="absolute bottom-3 left-3 hidden xl:flex items-center gap-2 rounded-lg border border-slate-800/90 bg-[#0f131e]/85 backdrop-blur px-2.5 py-1 text-[10px] font-mono text-slate-400 pointer-events-none">
              <span className="text-slate-200 font-semibold">{project.modelSource.name}</span>
              <span>·</span>
              <span>2048² CanvasTexture</span>
              <span>·</span>
              <span className="text-cyan-300">
                {project.uvCalibration.uvMode === "face-atlas" ? "Face Atlas" : "Original UVs"}
              </span>
            </div>
          )}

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

        {/* ================= RIGHT SIDEBAR ================= */}
        {workspaceMode === "hair" ? (
          <HairRightSidebar
            hair={project.hair}
            rightTab={hairRightTab}
            onChangeRightTab={setHairRightTab}
            interactionMode={interactionMode}
            selectedStrandId={selectedStrandId}
            drawBrush={drawBrush}
            onChangeDrawBrush={(patch) => setDrawBrush((b) => ({ ...b, ...patch }))}
            basePreviewCanvas={hairMatCtrlRef.current?.baseCanvas ?? null}
            highlightPreviewCanvas={hairMatCtrlRef.current?.highlightCanvas ?? null}
            onUpdateHair={handleUpdateHair}
            onAddControlPoint={handleAddControlPoint}
            onRemoveControlPoint={handleRemoveControlPoint}
            onSmoothStrand={handleSmoothStrand}
            onDuplicateStrand={handleDuplicateStrand}
            onDeleteStrand={handleDeleteStrand}
            onConvertProceduralToEditable={handleConvertProceduralToEditable}
            onResetSculptingCage={handleResetSculptingCage}
            onResetPhysics={() => hairPhysicsRef.current.resetToRest()}
          />
        ) : workspaceMode === "outfits" ? (
          <OutfitsRightSidebar
            outfits={project.outfits}
            accessories={project.accessories}
            selectedOutfitId={selectedOutfitId}
            selectedAccessoryId={selectedAccessoryId}
            onSelectOutfitId={setSelectedOutfitId}
            onUpdateOutfitItem={handleUpdateOutfitItem}
            onRemoveOutfitItem={handleRemoveOutfitItem}
            onAddBuiltinAccessory={handleAddBuiltinAccessory}
            onUploadCustomAccessoryGlb={handleUploadCustomAccessoryGlb}
            onSelectAccessory={setSelectedAccessoryId}
            onUpdateAccessory={handleUpdateAccessory}
            onDuplicateAccessory={handleDuplicateAccessory}
            onDeleteAccessory={handleDeleteAccessory}
          />
        ) : workspaceMode === "look" ? (
          <LookPoseRightSidebar
            animation={project.animation}
            onUpdateAnimation={handleUpdateAnimation}
          />
        ) : workspaceMode === "export" ? (
          <ExportRightSidebar
            vrmMeta={project.vrmMeta}
            exportBusy={exportBusy}
            lastExportResult={lastExportResult}
            exportError={exportError}
            onUpdateVrmMeta={(patch) =>
              setProject((prev) => ({
                ...prev,
                vrmMeta: { ...prev.vrmMeta, ...patch },
              }))
            }
            onExportBinary={handleExportBinaryDownload}
            onSendToPoseStage={handleSendToPoseStage}
          />
        ) : (
          <aside className="w-[300px] xl:w-[325px] shrink-0 border-l border-slate-800 bg-[#121622] overflow-y-auto p-3 space-y-3">
            {/* 1. Body Proportions (Visible in Body mode) */}
            {workspaceMode === "body" && (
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
            )}

            {/* 2. Quick Anime Face Proportions + Procedural Head Morphs (Face & Skin mode) */}
            {workspaceMode === "face" && isNativeVrmModel && (
              <div
                data-testid="native-vrm-notice"
                className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100 leading-relaxed"
              >
                <span className="font-semibold text-amber-200">
                  Native VRM multi-material active:
                </span>{" "}
                Native MToon textures, eye shaders, body proportions, hair & pose controls are live.
              </div>
            )}

            {workspaceMode === "face" && !isNativeVrmModel && (
              <section className="rounded-lg border border-slate-800 bg-[#0f131e] overflow-hidden">
                <div className="flex items-center justify-between px-3 py-2 bg-[#141926] text-xs font-semibold text-slate-100">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                    Quick Anime Face Proportions
                  </span>
                </div>
                {(() => {
                  const eyeDecal = project.decals.find((d) => d.category === "eyes");
                  const browDecal = project.decals.find((d) => d.category === "eyebrows");
                  const mouthDecal = project.decals.find((d) => d.category === "mouth");
                  const patchCategoryDecal = (
                    category: "eyes" | "eyebrows" | "mouth",
                    patch: Partial<(typeof project.decals)[number]>,
                  ) => {
                    setProject((prev) => ({
                      ...prev,
                      decals: prev.decals.map((d) =>
                        d.category === category ? { ...d, ...patch } : d,
                      ),
                    }));
                  };
                  return (
                    <div className="p-3 space-y-2">
                      {eyeDecal && (
                        <>
                          <StudioSlider
                            label="Eye Size"
                            value={eyeDecal.scaleX}
                            min={0.6}
                            max={1.5}
                            step={0.02}
                            displayValue={`${Math.round(eyeDecal.scaleX * 100)}%`}
                            testId="quick-face-eye-size"
                            onChange={(v) => {
                              patchCategoryDecal("eyes", { scaleX: v, scaleY: v });
                            }}
                          />
                          <StudioSlider
                            label="Eye Spacing"
                            value={eyeDecal.x}
                            min={0.11}
                            max={0.26}
                            step={0.005}
                            displayValue={`${Math.round(eyeDecal.x * 1000)}`}
                            testId="quick-face-eye-spacing"
                            onChange={(v) => patchCategoryDecal("eyes", { x: v })}
                          />
                          <StudioSlider
                            label="Eye Height"
                            value={eyeDecal.y}
                            min={0.42}
                            max={0.64}
                            step={0.005}
                            displayValue={`${Math.round(eyeDecal.y * 100)}%`}
                            testId="quick-face-eye-height"
                            onChange={(v) => patchCategoryDecal("eyes", { y: v })}
                          />
                          <StudioSlider
                            label="Eye Tilt"
                            value={eyeDecal.rotation}
                            min={-25}
                            max={25}
                            step={1}
                            displayValue={`${eyeDecal.rotation > 0 ? "+" : ""}${Math.round(eyeDecal.rotation)}°`}
                            testId="quick-face-eye-tilt"
                            onChange={(v) => patchCategoryDecal("eyes", { rotation: v })}
                          />
                        </>
                      )}
                      {browDecal && (
                        <StudioSlider
                          label="Brow Height"
                          value={browDecal.y}
                          min={0.32}
                          max={0.54}
                          step={0.005}
                          displayValue={`${Math.round(browDecal.y * 100)}%`}
                          testId="quick-face-brow-height"
                          onChange={(v) => patchCategoryDecal("eyebrows", { y: v })}
                        />
                      )}
                      {mouthDecal && (
                        <StudioSlider
                          label="Mouth Height"
                          value={mouthDecal.y}
                          min={0.7}
                          max={0.9}
                          step={0.005}
                          displayValue={`${Math.round(mouthDecal.y * 100)}%`}
                          testId="quick-face-mouth-height"
                          onChange={(v) => patchCategoryDecal("mouth", { y: v })}
                        />
                      )}
                    </div>
                  );
                })()}
              </section>
            )}

            {workspaceMode === "face" && (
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
            )}

            {/* 3. RGB Skin Color Controller (Face & Skin mode) */}
            {workspaceMode === "face" && (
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
            )}

            {/* 4. UV Face-Region Calibrator (Face & Skin mode) */}
            {workspaceMode === "face" && (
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
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

export default Character3DStudio;
