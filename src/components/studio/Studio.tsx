import { FacePanel } from "./FacePanel";
import { AccountMenu } from "@/components/auth/AccountMenu";
import { FeedbackButton, useOptionalFeedback } from "@/components/feedback/FeedbackProvider";
import { buildFullAccountBackup, markProjectDeletedForCloudSync } from "@/lib/cloud-sync";
import { saveCustomTemplates, loadCustomTemplates } from "@/lib/custom-templates";
import { getActiveStorageUser, userLsSet } from "@/lib/user-storage";
import { loadPacks, savePacks, type FacePack } from "@/lib/face-parts";
import { ExtractOutfitModal } from "./ExtractOutfitModal";
import { WardrobePanel } from "./WardrobePanel";
import { CharacterPanel } from "./CharacterPanel";
import {
  DUMMY_MODEL, activeOutfitOf, addOutfit, customItemIds, deleteOutfit, duplicateCharacter, loadCharacters, newCharacter,
  renameOutfit, saveCharacters, updateActiveOutfit, upsertCharacter, type Character,
} from "@/lib/characters";
import type { VRM } from "@pixiv/three-vrm";
import { deleteFile, getFile, putFile } from "@/lib/file-store";
import {
  BUILTIN_MODELS,
  builtinModel,
  detectSkinMaterials,
  loadBaseModels,
  reconcileBaseModels,
  removeBaseModel,
  renameBaseModel,
  saveBaseModels,
  uploadedBodies,
  upsertBaseModel,
  type CustomBaseModel,
} from "@/lib/base-models";
import { b64ToBlob, blobToB64, mergeById, parseBackup, referencedFileIds, type StudioBackup } from "@/lib/backup";
import {
  createDefaultPages,
  hydratePageAssets,
  saveChapterState,
} from "@/lib/chapter-storage";
import {
  addChapterToProject,
  collectLibraryFileIds,
  createDefaultLibrary,
  createProjectInLibrary,
  deleteChapterFromProject,
  deleteProjectFromLibrary,
  duplicateChapterInProject,
  duplicateProjectInLibrary,
  exportMangaProjectPackage,
  externalizeLibraryAssets,
  garbageCollectRemovedFiles,
  getActiveChapter,
  getActiveProject,
  hydrateChapter,
  importMangaProjectPackage,
  loadMangaLibrary,
  renameChapterInProject,
  renameProjectInLibrary,
  saveMangaLibrary,
  selectChapterInLibrary,
  updateProjectChapterPages,
  type MangaLibraryState,
} from "@/lib/manga-projects";
import {
  createHistory,
  pushHistory,
  redoHistory,
  resetHistory,
  undoHistory,
  type HistoryState,
} from "@/lib/history";
import { generateAiPose } from "@/lib/ai-pose.functions";
import { loadWardrobeAsset } from "./WardrobeRig";
import type { CustomAsset } from "./WardrobeRig";
import { equip, loadOutfit, saveOutfit, type Outfit } from "@/lib/wardrobe";
import {
  DEFAULT_FACE,
  loadFace,
  loadModelCalibration,
  saveFace,
  saveModelCalibration,
  type FaceCalibration,
  type FaceConfig,
} from "@/lib/face-library";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  applyPose,
  groundedHipsDrop,
  mirrorBoneName,
  mirrorPose,
  offsetFromBone,
  rigCoverage,
  type Pose,
  type PoseData,
  type Rig,
  type RigCoverage,
  type Rot,
} from "@/lib/rig";
import { CATEGORIES, POSES } from "@/lib/poses";
import { applyHandPresetToPose, HAND_PRESETS, type HandSide } from "@/lib/hand-poses";
import {
  LIGHT_PRESETS,
  OUTLINE_SWATCHES,
  lightCartesianToSpherical,
  lightSphericalToCartesian,
} from "@/lib/lighting";
import {
  Viewport,
  toonify,
  type ViewSettings,
  type CameraPose,
  CAMERA_PRESETS,
  type ViewportHandle,
} from "./Viewport";
import { loadCharacterModel, type LoadedCharacter } from "@/lib/model-loader";
import {
  loadCustomPoses,
  saveCustomPose,
  deleteCustomPose,
  type CustomPose,
} from "@/lib/pose-storage";
import { SnapshotModal } from "./SnapshotModal";
import { SavePoseModal } from "./SavePoseModal";
import type { SnapshotResult } from "@/lib/snapshot";
import { useDeviceLayout } from "@/lib/use-device-layout";
import { ResponsiveDrawer } from "@/components/ui/ResponsiveDrawer";
import {
  Camera,
  BookmarkPlus,
  Sparkles,
  Trash2,
  RotateCw,
  Eye,
  EyeOff,
  Copy,
  Plus,
  Sword,
  Package,
  Undo2,
  Redo2,
  SlidersHorizontal,
  PanelLeft,
  Compass,
  Hand,
} from "lucide-react";
const PanelStudio = lazy(() =>
  import("@/components/panels/PanelStudio").then((m) => ({ default: m.PanelStudio })),
);
const Character2DStudio = lazy(() =>
  import("@/components/character2d/Character2DStudio").then((m) => ({
    default: m.Character2DStudio,
  })),
);
const Character3DStudio = lazy(() =>
  import("@/components/vroid3d/ui").then((m) => ({
    default: m.Character3DStudio,
  })),
);
const Scene2DStudio = lazy(() =>
  import("@/components/scene2d/Scene2DStudio").then((m) => ({
    default: m.Scene2DStudio,
  })),
);
const Pose2DStudio = lazy(() =>
  import("@/components/pose2d/Pose2DStudio").then((m) => ({
    default: m.Pose2DStudio,
  })),
);
import {
  type PageLayout,
  type PlacedElement,
  PAGE_FORMATS,
  getPresetPanels,
  getPanelPixelBounds,
  savePanelOverlapPreference,
} from "@/lib/manga-layout";
import {
  BUILTIN_PROPS,
  createActiveProp,
  ATTACHABLE_BONES,
  type ActiveProp,
  type PropTransform,
  type PropCategory,
} from "@/lib/props";
import { loadSavedRoster, saveRosterItem } from "@/lib/character-roster";
import { solveCCD, chainOffsets, pinFeet } from "@/lib/ik";
import {
  nextStagePosition,
  serializeCastForSnapshot,
  type StagedActor,
} from "@/lib/scene-cast";
import { snapPropToHand } from "@/lib/prop-grips";
import {
  deleteCustomPropMeta,
  detectPropExtension,
  loadCustomPropObject,
  loadCustomPropsMeta,
  saveCustomPropsMeta,
  upsertCustomPropMeta,
  type CustomPropMeta,
} from "@/lib/custom-props";

const AXES = ["X", "Y", "Z"] as const;

export function Studio() {
  const [model, setModel] = useState<THREE.Object3D | null>(null);
  const [rig, setRig] = useState<Rig | null>(null);
  const [vrm, setVrm] = useState<VRM | null>(null);
  const [modelName, setModelName] = useState("");
  const [modelType, setModelType] = useState<string>("glb");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);

  // Pose state + Undo/Redo history
  const [poseHist, setPoseHist] = useState<HistoryState<{ pose: PoseData; hipsDrop: number }>>(() =>
    createHistory({ pose: {}, hipsDrop: 0 }),
  );
  const pose = poseHist.present.pose;
  const hipsDrop = poseHist.present.hipsDrop;
  const canUndoPose = poseHist.past.length > 0;
  const canRedoPose = poseHist.future.length > 0;
  const setPoseAndDrop = useCallback(
    (
      updater: (cur: { pose: PoseData; hipsDrop: number }) => { pose: PoseData; hipsDrop: number },
      coalesceMs = 0,
    ) => {
      setPoseHist((h) => pushHistory(h, updater(h.present), { coalesceMs }));
    },
    [],
  );
  const setPose = useCallback(
    (valOrFn: PoseData | ((cur: PoseData) => PoseData), coalesceMs = 0) => {
      setPoseAndDrop(
        (cur) => ({
          ...cur,
          pose: typeof valOrFn === "function" ? valOrFn(cur.pose) : valOrFn,
        }),
        coalesceMs,
      );
    },
    [setPoseAndDrop],
  );
  const setHipsDrop = useCallback(
    (valOrFn: number | ((cur: number) => number), coalesceMs = 0) => {
      setPoseAndDrop(
        (cur) => ({
          ...cur,
          hipsDrop: typeof valOrFn === "function" ? valOrFn(cur.hipsDrop) : valOrFn,
        }),
        coalesceMs,
      );
    },
    [setPoseAndDrop],
  );
  const undoPose = useCallback(() => setPoseHist((h) => undoHistory(h)), []);
  const redoPose = useCallback(() => setPoseHist((h) => redoHistory(h)), []);
  const [activePose, setActivePose] = useState<string | null>(null);
  const [customPoses, setCustomPoses] = useState<CustomPose[]>([]);
  const [category, setCategory] = useState<string>("Standing");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  // 3D Props & Multi-Actor Scene Cast state
  const [propsList, setPropsList] = useState<ActiveProp[]>([]);
  const [selectedPropId, setSelectedPropId] = useState<string | null>(null);
  const [customPropsMeta, setCustomPropsMeta] = useState<CustomPropMeta[]>([]);
  const [customPropObjects, setCustomPropObjects] = useState<Record<string, THREE.Object3D>>({});
  const customPropFileRef = useRef<HTMLInputElement>(null);

  const [activeActorMeta, setActiveActorMeta] = useState<{
    id: string;
    modelKey: string;
    position: [number, number, number];
    rotationY: number;
    visible: boolean;
  }>({
    id: "actor-primary",
    modelKey: DUMMY_MODEL,
    position: [0, 0, 0],
    rotationY: 0,
    visible: true,
  });
  const [coActors, setCoActors] = useState<StagedActor[]>([]);
  const [stageCharPick, setStageCharPick] = useState<string>("__demo__");
  const [stagingBusy, setStagingBusy] = useState(false);

  const [leftTab, setLeftTab] = useState<"poses" | "props" | "cast" | "face" | "outfit">("poses");
  const [propCategory, setPropCategory] = useState<PropCategory>("weapons");

  // Camera & Rendering Settings
  const [cameraPose, setCameraPose] = useState<CameraPose | null>(null);
  const [handSide, setHandSide] = useState<HandSide>("Both");
  const [settings, setSettings] = useState<ViewSettings>({
    outline: 3,
    muscleLines: 4.5,
    outlineColor: "#0d0d0d",
    mono: false,
    tones: 3,
    shadowHatch: false,
    showJoints: true,
    fov: 35,
    lightIntensity: 2.2,
    rimIntensity: 0.5,
    fillIntensity: 0.6,
    lightAngle: lightSphericalToCartesian(40, 46),
  });
  const mangaRef = useRef({
    muscleLines: settings.muscleLines ?? 4.5,
    outlineColor: settings.outlineColor ?? "#0d0d0d",
  });
  mangaRef.current = {
    muscleLines: settings.muscleLines ?? 4.5,
    outlineColor: settings.outlineColor ?? "#0d0d0d",
  };

  // VRM Expression sliders
  const [vrmExpressions, setVrmExpressions] = useState<Record<string, number>>({
    happy: 0,
    angry: 0,
    sad: 0,
    relaxed: 0,
    surprised: 0,
    blink: 0,
  });

  // Navigation & Multi-Page Chapter State
  const [face, setFace] = useState<FaceConfig>(DEFAULT_FACE);
  const [faceFitRequest, setFaceFitRequest] = useState(0);
  const [facePacks, setFacePacks] = useState<FacePack[]>([]);
  const [baseModels, setBaseModels] = useState<CustomBaseModel[]>([]);
  const [rigInfo, setRigInfo] = useState<RigCoverage | null>(null);
  const [materialInfo, setMaterialInfo] = useState<{ all: string[]; targets: string[]; isSingleMaterial: boolean } | null>(null);
  useEffect(() => { setFacePacks(loadPacks()); }, []);
  const updateFacePacks = (p: FacePack[]) => { setFacePacks(p); if (!savePacks(p)) alert("Browser storage is full; this face pack will only last until you reload."); };
  const activeFacePack = facePacks.find((p) => p.id === face.pack) ?? null;
  const [extractOpen, setExtractOpen] = useState(false);
  const faceModelRef = useRef<string>("");
  // When a saved character is loaded its own face/outfit win over the per-model defaults.
  const charRef = useRef<string | null>(null);
  useEffect(() => {
    if (!modelName || charRef.current) return;
    faceModelRef.current = modelName;
    const loaded = loadFace(modelName);
    const cachedCalib = loadModelCalibration(activeActorMeta.modelKey);
    setFace(cachedCalib ? { ...loaded, fitted: true, calib: cachedCalib } : loaded);
  }, [modelName, activeActorMeta.modelKey]);
  useEffect(() => {
    if (faceModelRef.current === modelName && modelName && !charRef.current) saveFace(modelName, face);
  }, [face, modelName]);
  // First time a body is loaded (demo or character), run adaptive raycast auto-fit to hug its head mesh.
  useEffect(() => {
    if (rig && !loading && !face.fitted && activeActorMeta.modelKey === loadedModelKey.current) {
      setFaceFitRequest((n) => n + 1);
    }
  }, [rig, loading, face.fitted, activeActorMeta.modelKey]);
  // Outfit (hair, clothes, accessories) saved per model; imported files stay in memory.
  const [outfit, setOutfit] = useState<Outfit>({});
  const [wardrobeAssets, setWardrobeAssets] = useState<Record<string, CustomAsset>>({});
  const outfitModelRef = useRef<string>("");
  useEffect(() => {
    if (!modelName || charRef.current) return;
    outfitModelRef.current = modelName;
    setOutfit(loadOutfit(modelName));
  }, [modelName]);
  useEffect(() => {
    if (outfitModelRef.current === modelName && modelName && !charRef.current) saveOutfit(modelName, outfit);
  }, [outfit, modelName]);
  const [activeTab, setActiveTab] = useState<"create" | "scenes" | "pose" | "panels">("panels");
  const [createSubMode, setCreateSubMode] = useState<"2d" | "3d">("2d");
  const [poseSubMode, setPoseSubMode] = useState<"2d" | "3d">("2d");
  const [editing2DTarget, setEditing2DTarget] = useState<{
    elementId: string;
    source2d: import("@/lib/character2d-types").Source2DMetadata;
  } | null>(null);
  const [editingScene2DTarget, setEditingScene2DTarget] = useState<{
    elementId: string;
    sourceScene2d: import("@/lib/scene2d-types").SourceScene2DMetadata;
  } | null>(null);
  const [editingStage2DTarget, setEditingStage2DTarget] = useState<{
    elementId: string;
    sourceStage2d: import("@/lib/pose2d-types").SourceStage2DMetadata;
  } | null>(null);
  const [hasMounted3d, setHasMounted3d] = useState(false);
  const preservePoseOnInitRef = useRef(false);
  useEffect(() => {
    if (activeTab === "pose" && poseSubMode === "3d") {
      setHasMounted3d(true);
    }
  }, [activeTab, poseSubMode]);
  const [chapterHist, setChapterHist] = useState<HistoryState<{ pages: PageLayout[]; activePageIndex: number }>>(() =>
    createHistory({ pages: createDefaultPages(), activePageIndex: 0 }),
  );
  const [chapterHydrated, setChapterHydrated] = useState(false);
  const [libraryState, setLibraryState] = useState<MangaLibraryState>(() => createDefaultLibrary(null));
  const libraryRef = useRef<MangaLibraryState>(libraryState);
  libraryRef.current = libraryState;
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving">("saved");
  const pages = chapterHist.present.pages;
  const activePageIndex = chapterHist.present.activePageIndex;
  const canUndoChapter = chapterHist.past.length > 0;
  const canRedoChapter = chapterHist.future.length > 0;
  const currentPageLayout = pages[activePageIndex] || pages[0];

  const commitChapter = useCallback(
    (
      updater: (cur: { pages: PageLayout[]; activePageIndex: number }) => {
        pages: PageLayout[];
        activePageIndex: number;
      },
      coalesceMs = 0,
    ) => {
      setChapterHist((h) => pushHistory(h, updater(h.present), { coalesceMs }));
    },
    [],
  );
  const undoChapter = useCallback(() => setChapterHist((h) => undoHistory(h)), []);
  const redoChapter = useCallback(() => setChapterHist((h) => redoHistory(h)), []);

  // Load multi-series Manga Library (automatically migrating legacy single-chapter storage if present)
  useEffect(() => {
    let mounted = true;
    loadMangaLibrary()
      .then(async (lib) => {
        if (!mounted) return;
        const proj = getActiveProject(lib);
        const ch = await hydrateChapter(getActiveChapter(proj));
        if (!mounted) return;
        libraryRef.current = lib;
        setLibraryState(lib);
        setChapterHist(resetHistory({ pages: ch.pages, activePageIndex: ch.activePageIndex }));
        setSaveStatus("saved");
      })
      .finally(() => {
        if (mounted) setChapterHydrated(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Sync live pages into the active project/chapter and auto-save cleanly
  useEffect(() => {
    if (!chapterHydrated) return;
    const curLib = libraryRef.current;
    const activeProj = getActiveProject(curLib);
    const activeCh = getActiveChapter(activeProj);
    const synced = updateProjectChapterPages(
      curLib,
      activeProj.id,
      activeCh.id,
      pages,
      activePageIndex,
    );
    libraryRef.current = synced;
    setLibraryState(synced);
    setSaveStatus("saving");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void saveMangaLibrary(libraryRef.current).then(() => setSaveStatus("saved"));
    }, 180);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [pages, activePageIndex, chapterHydrated]);

  const flushActiveChapterToLibrary = useCallback((): MangaLibraryState => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const curLib = libraryRef.current;
    const proj = getActiveProject(curLib);
    const ch = getActiveChapter(proj);
    const synced = updateProjectChapterPages(curLib, proj.id, ch.id, pages, activePageIndex);
    libraryRef.current = synced;
    return synced;
  }, [pages, activePageIndex]);

  const applyAndSaveLibrary = useCallback(
    async (nextLib: MangaLibraryState, reloadActiveChapter: boolean) => {
      setSaveStatus("saving");
      const saved = await saveMangaLibrary(nextLib);
      libraryRef.current = saved;
      setLibraryState(saved);
      if (reloadActiveChapter) {
        const proj = getActiveProject(saved);
        const ch = await hydrateChapter(getActiveChapter(proj));
        setChapterHist(resetHistory({ pages: ch.pages, activePageIndex: ch.activePageIndex }));
      }
      setSaveStatus("saved");
      return saved;
    },
    [],
  );

  const handleSaveProjectNow = useCallback(async () => {
    const flushed = flushActiveChapterToLibrary();
    await applyAndSaveLibrary(flushed, false);
  }, [flushActiveChapterToLibrary, applyAndSaveLibrary]);

  const handleSelectLibraryChapter = useCallback(
    async (projectId: string, chapterId: string) => {
      const flushed = flushActiveChapterToLibrary();
      const nextLib = selectChapterInLibrary(flushed, projectId, chapterId);
      await applyAndSaveLibrary(nextLib, true);
    },
    [flushActiveChapterToLibrary, applyAndSaveLibrary],
  );

  const handleCreateProject = useCallback(
    async (title: string) => {
      const flushed = flushActiveChapterToLibrary();
      const { library: nextLib } = createProjectInLibrary(flushed, title);
      await applyAndSaveLibrary(nextLib, true);
    },
    [flushActiveChapterToLibrary, applyAndSaveLibrary],
  );

  const handleAddChapterToProject = useCallback(
    async (projectId: string, chapterTitle?: string) => {
      const flushed = flushActiveChapterToLibrary();
      const res = addChapterToProject(flushed, projectId, chapterTitle);
      if (!res) return;
      await applyAndSaveLibrary(res.library, true);
    },
    [flushActiveChapterToLibrary, applyAndSaveLibrary],
  );

  const handleRenameProject = useCallback(
    (projectId: string, title: string) => {
      const flushed = flushActiveChapterToLibrary();
      const nextLib = renameProjectInLibrary(flushed, projectId, title);
      void applyAndSaveLibrary(nextLib, false);
    },
    [flushActiveChapterToLibrary, applyAndSaveLibrary],
  );

  const handleRenameChapter = useCallback(
    (projectId: string, chapterId: string, title: string) => {
      const flushed = flushActiveChapterToLibrary();
      const nextLib = renameChapterInProject(flushed, projectId, chapterId, title);
      void applyAndSaveLibrary(nextLib, false);
    },
    [flushActiveChapterToLibrary, applyAndSaveLibrary],
  );

  const handleDuplicateProject = useCallback(
    async (projectId: string) => {
      const flushed = flushActiveChapterToLibrary();
      const res = duplicateProjectInLibrary(flushed, projectId);
      if (!res) return;
      await applyAndSaveLibrary(res.library, true);
    },
    [flushActiveChapterToLibrary, applyAndSaveLibrary],
  );

  const handleDuplicateChapter = useCallback(
    async (projectId: string, chapterId: string) => {
      const flushed = flushActiveChapterToLibrary();
      const res = duplicateChapterInProject(flushed, projectId, chapterId);
      if (!res) return;
      await applyAndSaveLibrary(res.library, true);
    },
    [flushActiveChapterToLibrary, applyAndSaveLibrary],
  );

  const handleDeleteProject = useCallback(
    async (projectId: string) => {
      const flushed = flushActiveChapterToLibrary();
      const beforeIds = collectLibraryFileIds(flushed);
      const deletingActive = flushed.activeProjectId === projectId;
      const nextLib = deleteProjectFromLibrary(flushed, projectId);
      const saved = await applyAndSaveLibrary(nextLib, deletingActive);
      markProjectDeletedForCloudSync(projectId);
      await garbageCollectRemovedFiles(beforeIds, saved);
    },
    [flushActiveChapterToLibrary, applyAndSaveLibrary],
  );

  const handleDeleteChapter = useCallback(
    async (projectId: string, chapterId: string) => {
      const flushed = flushActiveChapterToLibrary();
      const beforeIds = collectLibraryFileIds(flushed);
      const targetProj = flushed.projects.find((p) => p.id === projectId);
      const deletingActive =
        flushed.activeProjectId === projectId && targetProj?.activeChapterId === chapterId;
      const nextLib = deleteChapterFromProject(flushed, projectId, chapterId);
      if (!nextLib) return;
      const saved = await applyAndSaveLibrary(nextLib, deletingActive);
      await garbageCollectRemovedFiles(beforeIds, saved);
    },
    [flushActiveChapterToLibrary, applyAndSaveLibrary],
  );

  const handleExportProject = useCallback(
    async (projectId: string) => {
      const flushed = flushActiveChapterToLibrary();
      await applyAndSaveLibrary(flushed, false);
      const target = libraryRef.current.projects.find((p) => p.id === projectId);
      if (!target) return;
      const pkg = await exportMangaProjectPackage(target);
      const slug = target.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "manga-project";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(pkg)], { type: "application/json" }));
      a.download = `${slug}-${new Date().toISOString().slice(0, 10)}.manga.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    },
    [flushActiveChapterToLibrary, applyAndSaveLibrary],
  );

  const handleImportProject = useCallback(
    async (file: File) => {
      try {
        const flushed = flushActiveChapterToLibrary();
        const { library: nextLib } = await importMangaProjectPackage(flushed, await file.text());
        await applyAndSaveLibrary(nextLib, true);
      } catch (e) {
        alert(e instanceof Error ? e.message : "Couldn't read that manga project file.");
      }
    },
    [flushActiveChapterToLibrary, applyAndSaveLibrary],
  );

  // Global keyboard shortcuts for Undo / Redo across Pose Studio and Manga Panels
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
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
      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        if (activeTab === "panels") undoChapter();
        else if (activeTab === "pose") undoPose();
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        e.preventDefault();
        if (activeTab === "panels") redoChapter();
        else if (activeTab === "pose") redoPose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeTab, undoChapter, redoChapter, undoPose, redoPose]);

  // Snapshot & Save modals
  const [snapshotModalOpen, setSnapshotModalOpen] = useState(false);
  const [currentSnapshot, setCurrentSnapshot] = useState<SnapshotResult | null>(null);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [poseThumbnail, setPoseThumbnail] = useState<string | undefined>(undefined);

  const fileRef = useRef<HTMLInputElement>(null);
  const viewportRef = useRef<ViewportHandle>(null);

  // Load custom poses & custom 3D props on mount
  useEffect(() => {
    setCustomPoses(loadCustomPoses());
    const metas = loadCustomPropsMeta();
    setCustomPropsMeta(metas);
    metas.forEach(async (m) => {
      const f = await getFile(m.fileId).catch(() => null);
      if (!f) return;
      try {
        const obj = await loadCustomPropObject(f.blob, f.name);
        toonify(obj, settings.tones, settings.mono, Boolean(settings.shadowHatch));
        setCustomPropObjects((cur) => ({ ...cur, [m.id]: obj }));
      } catch {
        /* skip unreadable prop asset */
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const load = useCallback(async (
    url: string,
    ext: string,
    name: string,
    fallbackUrl?: string,
    opts?: { preservePose?: boolean },
  ) => {
    setLoading(true);
    setError("");
    try {
      const char: LoadedCharacter = await loadCharacterModel(url, ext, name, fallbackUrl);
      setModel(char.object);
      setRig(char.rig);
      setRigInfo(char.rig ? rigCoverage(char.rig) : null);
      setMaterialInfo(detectSkinMaterials(char.object));
      setVrm(char.vrm ?? null);
      setModelName(name);
      setModelType(char.type);
      setSelected(null);
      if (!opts?.preservePose && !preservePoseOnInitRef.current) {
        setPoseHist(resetHistory({ pose: {}, hipsDrop: 0 }));
      }
      preservePoseOnInitRef.current = false;
      setActivePose(null);
      return char;
    } catch (e) {
      console.error(e);
      setError(e instanceof Error ? e.message : "Could not load 3D model.");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // Default demo model (loaded lazily on first entry into 3D Character or 3D Pose tabs)
  const loadedModelKey = useRef<string>("");
  useEffect(() => {
    if (!hasMounted3d || loadedModelKey.current) return;
    loadedModelKey.current = DUMMY_MODEL;
    const xbot = builtinModel(DUMMY_MODEL);
    load(xbot?.url ?? "/models/xbot.glb", xbot?.ext ?? "glb", xbot?.name ?? "X Bot (demo)", xbot?.fallbackUrl, {
      preservePose: preservePoseOnInitRef.current,
    });
  }, [hasMounted3d, load]);

  // ---------- Characters & Persistent Base Model Library ----------
  const [characters, setCharacters] = useState<Character[]>([]);
  const [activeCharId, setActiveCharId] = useState<string | null>(null);
  const [charLoaded, setCharLoaded] = useState<string | null>(null);
  const [previewSkinColor, setPreviewSkinColor] = useState<string | undefined>(undefined);
  const [previewSkinMaterials, setPreviewSkinMaterials] = useState<string[] | undefined>(undefined);
  const commitBaseModels = useCallback((fn: (list: CustomBaseModel[]) => CustomBaseModel[]) => {
    setBaseModels((cur) => {
      const next = fn(cur);
      saveBaseModels(next);
      return next;
    });
  }, []);
  useEffect(() => {
    const loadedChars = loadCharacters();
    setCharacters(loadedChars);
    const lib = loadBaseModels();
    const merged = reconcileBaseModels(lib, loadedChars);
    setBaseModels(merged);
    if (merged !== lib) saveBaseModels(merged);
  }, []);
  const activeChar = characters.find((c) => c.id === activeCharId) ?? null;
  const commitChars = (fn: (list: Character[]) => Character[]) =>
    setCharacters((list) => { const n = fn(list); if (!saveCharacters(n)) alert("Browser storage is full; recent character changes may not be saved."); return n; });
  const patchChar = (id: string, fn: (c: Character) => Character) =>
    commitChars((list) => list.map((c) => (c.id === id ? { ...fn(c), updatedAt: Date.now() } : c)));

  /** Loads a character's body (only if different), its saved clothing files, face, and the chosen outfit. */
  const showCharacter = useCallback(async (c: Character | null, outfitId?: string) => {
    charRef.current = c?.id ?? null;
    setCharLoaded(null);
    setActiveCharId(c?.id ?? null);
    const key = c?.model ?? DUMMY_MODEL;
    setActiveActorMeta((m) => ({ ...m, modelKey: key }));
    if (loadedModelKey.current !== key) {
      let ok = false;
      const bm = builtinModel(key);
      if (bm) ok = !!(await load(bm.url, bm.ext, bm.name, bm.fallbackUrl));
      else {
        const f = await getFile(key).catch(() => null);
        if (f) {
          const objUrl = URL.createObjectURL(f.blob);
          try {
            ok = !!(await load(objUrl, f.name.split(".").pop()?.toLowerCase() ?? "glb", f.name));
          } finally {
            URL.revokeObjectURL(objUrl);
          }
        } else setError("This character's body file is missing from this browser. Upload it again in Create Character.");
      }
      if (ok) loadedModelKey.current = key;
    }
    if (!c) {
      // Back to the plain built-in model with its own saved face/outfit.
      const bm = builtinModel(key);
      const fallbackName = bm?.name ?? "X Bot (demo)";
      faceModelRef.current = ""; outfitModelRef.current = "";
      const loadedFace = loadFace(fallbackName);
      const cachedCalib = loadModelCalibration(key);
      setFace(cachedCalib ? { ...loadedFace, fitted: true, calib: cachedCalib } : loadedFace);
      setOutfit(loadOutfit(fallbackName)); setPropsList([]);
      faceModelRef.current = fallbackName; outfitModelRef.current = fallbackName;
      return;
    }
    const needed = customItemIds(c);
    const found: Record<string, CustomAsset> = {};
    await Promise.all(needed.map(async (id) => {
      const f = await getFile(id).catch(() => null);
      if (!f) return;
      try {
        const a = await loadWardrobeAsset(new File([f.blob], f.name), (f.slot ?? "top") as CustomAsset["slot"]);
        found[id] = { ...a, id, name: f.name.replace(/\.[^.]+$/, "") };
      } catch { /* skip broken file */ }
    }));
    setWardrobeAssets((m) => ({ ...found, ...m }));
    const o = c.outfits.find((x) => x.id === (outfitId ?? c.activeOutfit)) ?? activeOutfitOf(c);
    const outfitClean = Object.fromEntries(Object.entries(o.outfit).filter(([, v]) => v && (!v.itemId.startsWith("custom:") || found[v.itemId])));
    const cachedCalib = loadModelCalibration(key);
    setFace(c.face.fitted ? c.face : cachedCalib ? { ...c.face, fitted: true, calib: cachedCalib } : c.face);
    setOutfit(outfitClean);
    setPropsList(o.props.map((p) => ({ ...p })));
    setSelectedPropId(null);
    setCharLoaded(c.id);
  }, [load]);

  // Create tab: every face / outfit / prop edit saves straight into the character.
  useEffect(() => {
    if (activeTab !== "create" || !activeCharId || charLoaded !== activeCharId) return;
    patchChar(activeCharId, (c) => updateActiveOutfit({ ...c, face: { ...face, expression: "Neutral", overrides: {}, fx: [] } }, { outfit, props: propsList }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face, outfit, propsList]);

  useEffect(() => {
    if (activeTab === "create" && leftTab === "poses") setLeftTab("outfit");
    if (activeTab === "pose" && activeChar && leftTab === "outfit") setLeftTab("poses");
  }, [activeTab, leftTab, activeChar]);

  const goTab = useCallback((t: "create" | "scenes" | "pose" | "panels") => {
    // Returning to the 3D legacy creator restores the character's saved master look.
    if (t === "create" && activeTab !== "create" && createSubMode === "3d" && activeChar) {
      showCharacter(activeChar);
    }
    setActiveTab(t);
  }, [activeTab, createSubMode, activeChar, showCharacter]);

  const feedback = useOptionalFeedback();
  useEffect(() => {
    if (!feedback) return;
    const area =
      activeTab === "panels"
        ? "Manga Panels"
        : activeTab === "create"
        ? "Create Character"
        : activeTab === "scenes"
        ? "Scene Builder"
        : "Pose & Stage";
    feedback.setActiveArea(area);
    feedback.registerCaptureHandler(async () => {
      if (activeTab === "panels") {
        const { exportPageAsImage } = await import("@/lib/export");
        return exportPageAsImage(currentPageLayout, { scale: 1, format: "jpeg" });
      }
      if (activeTab === "scenes") {
        const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="scene2d-canvas"]');
        return canvas ? canvas.toDataURL("image/jpeg", 0.85) : null;
      }
      if (activeTab === "pose" && poseSubMode === "2d") {
        const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="pose2d-canvas"]');
        return canvas ? canvas.toDataURL("image/jpeg", 0.85) : null;
      }
      return viewportRef.current?.captureSnapshot({ pixelRatio: 1 })?.dataUrl ?? null;
    });
    return () => feedback.registerCaptureHandler(null);
  }, [activeTab, poseSubMode, currentPageLayout, feedback]);

  const createCharacter = () => {
    const curKey = loadedModelKey.current || DUMMY_MODEL;
    const curLib = baseModels.find((m) => m.key === curKey);
    const curBuiltin = builtinModel(curKey);
    const curName = curBuiltin?.name ?? curLib?.name ?? (modelName || "X Bot (demo)");
    const cachedCalib = loadModelCalibration(curKey);
    const c = newCharacter(`Character ${characters.length + 1}`);
    const base: Character = {
      ...c,
      model: curKey,
      modelName: curName,
      skinColor: activeChar ? undefined : previewSkinColor,
      skinMaterials: (activeChar ? undefined : previewSkinMaterials) ?? curLib?.skinMaterials,
      face: !activeChar
        ? { ...face, expression: "Neutral", overrides: {}, fx: [], ...(cachedCalib && !face.fitted ? { fitted: true, calib: cachedCalib } : {}) }
        : { ...c.face, ...(cachedCalib ? { fitted: true, calib: cachedCalib } : {}) },
    };
    const seeded = !activeChar ? updateActiveOutfit(base, { outfit, props: propsList }) : base;
    commitChars((l) => upsertCharacter(l, seeded));
    showCharacter(seeded);
  };

  const setCharacterBody = async (f: File | string | null) => {
    let targetKey = DUMMY_MODEL;
    let targetName = "X Bot (demo)";
    let customEntry: CustomBaseModel | null = null;

    if (typeof f === "string") {
      targetKey = f;
      targetName =
        builtinModel(f)?.name ??
        baseModels.find((m) => m.key === f)?.name ??
        characters.find((c) => c.model === f)?.modelName ??
        f;
    } else if (f) {
      targetKey = `file:${crypto.randomUUID()}`;
      targetName = f.name;
      try {
        await putFile(targetKey, f, f.name, "body");
      } catch {
        setError("Could not save that file in this browser.");
        return;
      }
      const ext = f.name.split(".").pop()?.toLowerCase() ?? "glb";
      customEntry = { id: targetKey, key: targetKey, name: targetName, ext, addedAt: Date.now() };
      commitBaseModels((list) => upsertBaseModel(list, customEntry!));
    }

    const cachedCalib = loadModelCalibration(targetKey);
    const savedLib = baseModels.find((m) => m.key === targetKey);

    if (!activeChar) {
      setActiveActorMeta((m) => ({ ...m, modelKey: targetKey }));
      const bm = builtinModel(targetKey);
      let loadedChar: LoadedCharacter | null = null;
      if (bm) loadedChar = await load(bm.url, bm.ext, bm.name, bm.fallbackUrl);
      else {
        const stored = await getFile(targetKey).catch(() => null);
        if (stored) {
          const objUrl = URL.createObjectURL(stored.blob);
          try {
            loadedChar = await load(objUrl, stored.name.split(".").pop()?.toLowerCase() ?? "glb", targetName);
          } finally {
            URL.revokeObjectURL(objUrl);
          }
        }
      }
      if (loadedChar) {
        loadedModelKey.current = targetKey;
        if (customEntry) {
          const cov = loadedChar.rig ? rigCoverage(loadedChar.rig) : null;
          const mats = detectSkinMaterials(loadedChar.object);
          commitBaseModels((list) =>
            upsertBaseModel(list, {
              ...customEntry!,
              boneCount: cov?.mapped,
              hasFullHands: cov?.hasFullHands,
              skinMaterials: mats.targets,
            }),
          );
        }
        const loadedFace = loadFace(targetName);
        setFace(cachedCalib ? { ...loadedFace, fitted: true, calib: cachedCalib } : { ...loadedFace, fitted: false });
      }
      return;
    }

    const updated: Character = {
      ...activeChar,
      model: targetKey,
      modelName: targetName,
      skinMaterials: savedLib?.skinMaterials,
      face: cachedCalib
        ? { ...activeChar.face, fitted: true, calib: cachedCalib }
        : { ...activeChar.face, fitted: false },
    };
    commitChars((l) => upsertCharacter(l, updated));
    await showCharacter(updated);
    if (customEntry) {
      const stored = await getFile(targetKey).catch(() => null);
      if (stored && loadedModelKey.current === targetKey && model) {
        const cov = rig ? rigCoverage(rig) : null;
        const mats = detectSkinMaterials(model);
        commitBaseModels((list) =>
          upsertBaseModel(list, {
            ...customEntry!,
            boneCount: cov?.mapped,
            hasFullHands: cov?.hasFullHands,
            skinMaterials: mats.targets,
          }),
        );
      }
    }
  };

  const handleRenameBaseModel = (key: string, nextName: string) => {
    const clean = nextName.trim();
    if (!clean) return;
    commitBaseModels((list) => renameBaseModel(list, key, clean));
    commitChars((list) => list.map((c) => (c.model === key ? { ...c, modelName: clean } : c)));
    if (loadedModelKey.current === key) setModelName(clean);
  };

  const handleDeleteBaseModel = async (key: string) => {
    commitBaseModels((list) => removeBaseModel(list, key));
    await deleteFile(key).catch(() => {});
    const fallback = builtinModel(DUMMY_MODEL)!;
    commitChars((list) =>
      list.map((c) =>
        c.model === key
          ? { ...c, model: fallback.key, modelName: fallback.name, skinMaterials: undefined, face: { ...c.face, fitted: false } }
          : c,
      ),
    );
    if (loadedModelKey.current === key) {
      await setCharacterBody(DUMMY_MODEL);
    }
  };

  const storeAssetFile = (a: CustomAsset, file?: File) => {
    if (file) putFile(a.id, file, file.name, a.slot).catch(() => {});
  };

  // Toon shading & selective skin tinting sync updates
  useEffect(() => {
    const { muscleLines: ml, outlineColor: oc } = mangaRef.current;
    if (model) {
      const libMats = baseModels.find((b) => b.key === activeActorMeta.modelKey)?.skinMaterials;
      const effectiveSkin = activeChar ? activeChar.skinColor : previewSkinColor;
      const effectiveMats = activeChar ? activeChar.skinMaterials : previewSkinMaterials;
      toonify(
        model,
        settings.tones,
        settings.mono,
        Boolean(settings.shadowHatch),
        effectiveSkin,
        effectiveMats ?? libMats,
        ml,
        oc,
      );
    }
    for (const co of coActors) {
      if (co.model) {
        const libMats = baseModels.find((b) => b.key === co.modelKey)?.skinMaterials;
        toonify(
          co.model,
          settings.tones,
          settings.mono,
          Boolean(settings.shadowHatch),
          co.skinColor,
          co.skinMaterials ?? libMats,
          ml,
          oc,
        );
      }
    }
    for (const propObj of Object.values(customPropObjects)) {
      toonify(propObj, settings.tones, settings.mono, Boolean(settings.shadowHatch), undefined, undefined, ml, oc);
    }
  }, [
    model,
    coActors,
    customPropObjects,
    baseModels,
    activeActorMeta.modelKey,
    settings.tones,
    settings.mono,
    settings.shadowHatch,
    activeChar,
    previewSkinColor,
    previewSkinMaterials,
  ]);

  // Apply pose to rig (active actor + co-actors)
  useEffect(() => {
    if (rig) applyPose(rig, activeTab === "create" ? {} : pose, activeTab === "create" ? 0 : hipsDrop);
  }, [rig, pose, hipsDrop, activeTab]);

  useEffect(() => {
    for (const co of coActors) {
      if (co.rig) applyPose(co.rig, co.pose, co.hipsDrop);
    }
  }, [coActors]);

  // Update VRM expressions
  useEffect(() => {
    const em = vrm?.expressionManager;
    if (em) {
      Object.entries(vrmExpressions).forEach(([name, val]) => {
        em.setValue(name, val);
      });
      em.update();
    }
  }, [vrm, vrmExpressions]);

  const onFiles = (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (!["glb", "gltf", "fbx", "vrm", "obj"].includes(ext)) {
      setError("Supported formats: .fbx (Mixamo), .vrm, .glb, .gltf, or .obj");
      return;
    }
    if (ext === "obj") {
      const objUrl = URL.createObjectURL(f);
      load(objUrl, ext, f.name).finally(() => URL.revokeObjectURL(objUrl));
      return;
    }
    void setCharacterBody(f);
  };

  const allAvailablePoses = useMemo(() => {
    return [...POSES, ...customPoses];
  }, [customPoses]);

  const allCategories = useMemo(() => {
    const cats = new Set(allAvailablePoses.map((p) => p.category));
    if (customPoses.length > 0) cats.add("Custom");
    return Array.from(cats);
  }, [allAvailablePoses, customPoses]);

  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState("");
  const [aiFromCurrent, setAiFromCurrent] = useState(false);
  const [aiGround, setAiGround] = useState(true);
  const [aiVariations, setAiVariations] = useState<{ bones: PoseData; hipsDrop: number; note: string }[]>([]);
  const [aiPick, setAiPick] = useState(0);
  const applyAiVariation = (v: { bones: PoseData; hipsDrop: number; note: string }, i: number) => {
    let hd = v.hipsDrop;
    if (aiGround && rig && hd >= 0) hd = Math.max(-0.6, Math.min(1.2, groundedHipsDrop(rig, v.bones, hd)));
    setPoseAndDrop(() => ({ pose: { ...v.bones }, hipsDrop: +hd.toFixed(3) }));
    setActivePose(null); setAiPick(i);
    setAiNote(v.note || "Pose applied — fine-tune with the joint controls.");
  };
  const runAiPose = async () => {
    if (!aiPrompt.trim() || aiBusy) return;
    setAiBusy(true); setAiNote("");
    try {
      const r = await generateAiPose({ data: { prompt: aiPrompt, current: aiFromCurrent ? { bones: pose, hipsDrop } : null } });
      if ("error" in r) { setAiNote(r.error); return; }
      setAiVariations(r.variations);
      applyAiVariation(r.variations[0], 0);
    } catch { setAiNote("Couldn't reach the AI. Try again."); } finally { setAiBusy(false); }
  };

  const exportBackup = async () => {
    const flushed = flushActiveChapterToLibrary();
    const externalLib = await externalizeLibraryAssets(flushed);
    const uid = getActiveStorageUser() ?? "local";
    const b = await buildFullAccountBackup(uid, null, externalLib);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: "application/json" }));
    a.download = `manga-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const importBackup = async (file: File) => {
    try {
      const b = parseBackup(await file.text());
      for (const f of b.files) await putFile(f.id, b64ToBlob(f.data, f.type), f.name, f.slot);
      commitChars((l) => mergeById(l, b.characters));
      if (b.baseModels && b.baseModels.length > 0) {
        commitBaseModels((l) => reconcileBaseModels(mergeById(l, b.baseModels!), b.characters));
      } else {
        commitBaseModels((l) => reconcileBaseModels(l, b.characters));
      }
      updateFacePacks(mergeById(facePacks, b.facePacks));
      if (Array.isArray(b.customPoses) && b.customPoses.length > 0) {
        userLsSet(
          "inked_figure_studio_custom_poses_v1",
          JSON.stringify(mergeById(loadCustomPoses(), b.customPoses)),
          "workspace",
        );
      }
      if (Array.isArray(b.customProps) && b.customProps.length > 0) {
        saveCustomPropsMeta(mergeById(loadCustomPropsMeta(), b.customProps));
      }
      if (Array.isArray(b.customTemplates) && b.customTemplates.length > 0) {
        saveCustomTemplates(mergeById(loadCustomTemplates(), b.customTemplates));
      }
      if (Array.isArray(b.roster) && b.roster.length > 0) {
        userLsSet(
          "inked_manga_roster_v1",
          JSON.stringify(mergeById(loadSavedRoster(), b.roster).slice(0, 30)),
          "workspace",
        );
      }
      if (b.faceConfigs) {
        for (const [k, v] of Object.entries(b.faceConfigs)) {
          userLsSet(`koma-face:${k}`, JSON.stringify(v), "workspace");
        }
      }
      if (b.faceCalibrations) {
        for (const [k, v] of Object.entries(b.faceCalibrations)) {
          userLsSet(`koma-face-calib:${k}`, JSON.stringify(v), "workspace");
        }
      }
      if (b.wardrobeOutfits) {
        for (const [k, v] of Object.entries(b.wardrobeOutfits)) {
          userLsSet(`koma-outfit:${k}`, JSON.stringify(v), "workspace");
        }
      }
      if (b.panelOverlapPref) {
        savePanelOverlapPreference(b.panelOverlapPref);
      }
      if (b.mangaLibrary && b.mangaLibrary.projects.length > 0) {
        await saveMangaLibrary(b.mangaLibrary);
      } else if (b.pages && b.pages.length > 0) {
        const hydrated = await hydratePageAssets(b.pages);
        await saveChapterState(hydrated, b.activePageIndex ?? 0);
      }
      const pageCount = b.mangaLibrary
        ? b.mangaLibrary.projects.reduce(
            (sum, p) => sum + p.chapters.reduce((cs, c) => cs + c.pages.length, 0),
            0,
          )
        : b.pages?.length ?? 0;
      const bodyCount = b.baseModels?.length ?? 0;
      alert(`Restored ${b.characters.length} character(s), ${bodyCount} base model(s), ${b.facePacks.length} face pack(s), ${pageCount} page(s), and ${b.files.length} file(s). The page will reload to load them.`);
      location.reload();
    } catch (e) { alert(e instanceof Error ? e.message : "Couldn't read that backup."); }
  };

  const applyPreset = (preset: Pose | CustomPose) => {
    setActivePose(preset.id);
    if (preset.partial) {
      setPose((cur) => ({ ...cur, ...preset.bones }));
    } else {
      setPoseAndDrop(() => ({ pose: { ...preset.bones }, hipsDrop: preset.hipsDrop ?? 0 }));
    }
  };

  const setRot = (bone: string, axis: number, v: number) =>
    setPose(
      (cur) => {
        const r: Rot = [...(cur[bone] ?? [0, 0, 0])] as Rot;
        r[axis] = v;
        return { ...cur, [bone]: r };
      },
      350,
    );

  const [ikMode, setIkMode] = useState(true);
  const [pinFeetOn, setPinFeetOn] = useState(true);
  const [cameraLocked, setCameraLocked] = useState(false);
  const device = useDeviceLayout();
  const [studioLeftOpen, setStudioLeftOpen] = useState(() => device.pinLeftByDefault);
  const [studioRightOpen, setStudioRightOpen] = useState(() => device.pinRightByDefault);
  const [touchOrbitOnly, setTouchOrbitOnly] = useState(false);

  useEffect(() => {
    setStudioLeftOpen(device.pinLeftByDefault);
    setStudioRightOpen(device.pinRightByDefault);
  }, [device.tier, device.pinLeftByDefault, device.pinRightByDefault]);

  const toggleStudioLeft = () => {
    setStudioLeftOpen((open) => {
      const next = !open;
      if (next && !device.pinRightByDefault) setStudioRightOpen(false);
      return next;
    });
  };
  const toggleStudioRight = () => {
    setStudioRightOpen((open) => {
      const next = !open;
      if (next && !device.pinLeftByDefault) setStudioLeftOpen(false);
      return next;
    });
  };
  const onIkDrag = (effector: string, world: THREE.Vector3) => {
    if (!rig) return;
    if (effector === "Hips") {
      if (!rig.hipsRestWorld) return;
      const feet = pinFeetOn
        ? {
            LeftFoot: rig.bones.get("LeftFoot")?.getWorldPosition(new THREE.Vector3()),
            RightFoot: rig.bones.get("RightFoot")?.getWorldPosition(new THREE.Vector3()),
          }
        : {};
      const drop = Math.max(-0.3, Math.min(1.2, (rig.hipsRestWorld.y - world.y) / rig.scale));
      applyPose(rig, pose, drop);
      const legs = pinFeet(rig, feet as Record<string, THREE.Vector3>);
      setPoseAndDrop((cur) => ({ pose: { ...cur.pose, ...legs }, hipsDrop: drop }), 350);
      return;
    }
    solveCCD(rig, effector, world);
    const offs = chainOffsets(rig, effector);
    setPose((cur) => ({ ...cur, ...offs }), 350);
  };

  const onBoneDrag = () => {
    if (!rig || !selected) return;
    const r = offsetFromBone(rig, selected);
    setPose((cur) => ({ ...cur, [selected]: r }), 350);
  };

  // 3D Props Handlers
  const handleAddProp = (propDefId: string) => {
    const newProp = createActiveProp(propDefId);
    setPropsList((cur) => [...cur, newProp]);
    setSelectedPropId(newProp.id);
  };

  const handleUpdateProp = (id: string, updated: Partial<ActiveProp>) => {
    setPropsList((cur) => cur.map((p) => (p.id === id ? { ...p, ...updated } : p)));
  };

  const handleDeleteProp = (id: string) => {
    setPropsList((cur) => cur.filter((p) => p.id !== id));
    if (selectedPropId === id) setSelectedPropId(null);
  };

  const handleDuplicateProp = (id: string) => {
    const source = propsList.find((p) => p.id === id);
    if (!source) return;
    const dup: ActiveProp = {
      ...source,
      id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${source.name} (Copy)`,
      transform: {
        position: [
          source.transform.position[0] + 0.1,
          source.transform.position[1],
          source.transform.position[2] + 0.1,
        ],
        rotation: [...source.transform.rotation],
        scale: [...source.transform.scale],
      },
    };
    setPropsList((cur) => [...cur, dup]);
    setSelectedPropId(dup.id);
  };

  const handleSnapPropToHand = (hand: "RightHand" | "LeftHand") => {
    if (!selectedProp) return;
    const { propPatch, posePatch } = snapPropToHand(selectedProp, hand);
    handleUpdateProp(selectedProp.id, propPatch);
    setPose((cur) => ({ ...cur, ...posePatch }));
  };

  const handleImportCustomProp = async (file: File | undefined) => {
    if (!file) return;
    const ext = detectPropExtension(file.name);
    if (!ext) {
      alert("Unsupported prop format. Please upload .glb, .gltf, .fbx, or .obj.");
      return;
    }
    try {
      const fileId = `propfile:${crypto.randomUUID()}`;
      await putFile(fileId, file, file.name, "prop");
      const obj = await loadCustomPropObject(file, file.name);
      toonify(obj, settings.tones, settings.mono, Boolean(settings.shadowHatch));
      const cleanName = file.name.replace(/\.[^.]+$/, "");
      const meta: CustomPropMeta = {
        id: `customprop:${crypto.randomUUID()}`,
        name: cleanName,
        fileId,
        ext,
        defaultBone: "RightHand",
      };
      setCustomPropObjects((cur) => ({ ...cur, [meta.id]: obj }));
      setCustomPropsMeta((cur) => {
        const next = upsertCustomPropMeta(cur, meta);
        saveCustomPropsMeta(next);
        return next;
      });
      const spawned: ActiveProp = {
        id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        propDefId: meta.id,
        name: cleanName,
        attachedBone: meta.defaultBone,
        transform: { position: [0.01, -0.01, 0.03], rotation: [85, 0, 0], scale: [1, 1, 1] },
        visible: true,
      };
      setPropsList((cur) => [...cur, spawned]);
      setSelectedPropId(spawned.id);
    } catch (e) {
      alert(e instanceof Error ? e.message : "Could not load custom prop file.");
    }
  };

  const handleSpawnCustomProp = (meta: CustomPropMeta) => {
    const spawned: ActiveProp = {
      id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      propDefId: meta.id,
      name: meta.name,
      attachedBone: meta.defaultBone,
      transform: { position: [0.01, -0.01, 0.03], rotation: [85, 0, 0], scale: [1, 1, 1] },
      visible: true,
    };
    setPropsList((cur) => [...cur, spawned]);
    setSelectedPropId(spawned.id);
  };

  const handleRemoveCustomProp = (id: string) => {
    setCustomPropsMeta((cur) => {
      const next = deleteCustomPropMeta(cur, id);
      saveCustomPropsMeta(next);
      return next;
    });
  };

  // Multi-actor Scene Cast helpers
  const buildStagedActorFromChar = useCallback(
    async (
      charOrNull: Character | null,
      position: [number, number, number],
      rotationY = 0,
      poseInit: PoseData = {},
      hipsInit = 0,
      actorId = `actor-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      overrideModelKey?: string,
    ): Promise<StagedActor | null> => {
      const key = charOrNull?.model ?? overrideModelKey ?? DUMMY_MODEL;
      let loaded: LoadedCharacter;
      const bm = builtinModel(key);
      if (bm) {
        loaded = await loadCharacterModel(bm.url, bm.ext, bm.name, bm.fallbackUrl);
      } else {
        const f = await getFile(key).catch(() => null);
        if (!f) return null;
        const url = URL.createObjectURL(f.blob);
        try {
          loaded = await loadCharacterModel(url, f.name.split(".").pop()?.toLowerCase() ?? "glb", f.name);
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      const wAssets: Record<string, CustomAsset> = {};
      if (charOrNull) {
        await Promise.all(
          customItemIds(charOrNull).map(async (id) => {
            const f = await getFile(id).catch(() => null);
            if (!f) return;
            try {
              const a = await loadWardrobeAsset(new File([f.blob], f.name), (f.slot ?? "top") as CustomAsset["slot"]);
              wAssets[id] = { ...a, id, name: f.name.replace(/\.[^.]+$/, "") };
            } catch {
              /* skip broken item */
            }
          }),
        );
      }
      const libMats = baseModels.find((b) => b.key === key)?.skinMaterials;
      const skinMaterials = charOrNull?.skinMaterials ?? libMats;
      toonify(
        loaded.object,
        settings.tones,
        settings.mono,
        Boolean(settings.shadowHatch),
        charOrNull?.skinColor,
        skinMaterials,
        mangaRef.current.muscleLines,
        mangaRef.current.outlineColor,
      );
      if (loaded.rig) applyPose(loaded.rig, poseInit, hipsInit);
      const activeOutfit = charOrNull ? activeOutfitOf(charOrNull) : null;
      const fallbackName = bm?.name ?? "X Bot (demo)";
      const baseFace = charOrNull ? charOrNull.face : loadFace(fallbackName);
      const cachedCalib = loadModelCalibration(key);
      const finalFace = baseFace.fitted || !cachedCalib ? baseFace : { ...baseFace, fitted: true, calib: cachedCalib };
      return {
        id: actorId,
        characterId: charOrNull?.id ?? null,
        name: charOrNull?.name ?? fallbackName,
        modelKey: key,
        skinColor: charOrNull?.skinColor,
        skinMaterials,
        position,
        rotationY,
        pose: { ...poseInit },
        hipsDrop: hipsInit,
        face: finalFace,
        outfit: activeOutfit ? { ...activeOutfit.outfit } : loadOutfit(fallbackName),
        props: activeOutfit ? activeOutfit.props.map((p) => ({ ...p })) : [],
        vrmExpressions: { happy: 0, angry: 0, sad: 0, relaxed: 0, surprised: 0, blink: 0 },
        visible: true,
        model: loaded.object,
        rig: loaded.rig,
        vrm: loaded.vrm ?? null,
        wardrobeAssets: wAssets,
      };
    },
    [settings.tones, settings.mono, settings.shadowHatch, baseModels],
  );

  const handleStageCharacter = async () => {
    if (stagingBusy) return;
    setStagingBusy(true);
    try {
      const isBuiltin = stageCharPick === "__demo__" || stageCharPick.startsWith("builtin:");
      const targetChar = isBuiltin ? null : characters.find((c) => c.id === stageCharPick) ?? null;
      const overrideKey = stageCharPick.startsWith("builtin:") ? stageCharPick : undefined;
      const slotPos = nextStagePosition(1 + coActors.length);
      const staged = await buildStagedActorFromChar(targetChar, slotPos, 0, {}, 0, undefined, overrideKey);
      if (staged) setCoActors((cur) => [...cur, staged]);
      else setError("Selected character's model file is missing from browser storage.");
    } finally {
      setStagingBusy(false);
    }
  };

  const switchActiveActor = (targetId: string) => {
    if (targetId === activeActorMeta.id) return;
    const target = coActors.find((a) => a.id === targetId);
    if (!target) return;
    const currentSnapshotActor: StagedActor = {
      id: activeActorMeta.id,
      characterId: activeCharId,
      name: activeChar?.name ?? (modelName || "Primary Figure"),
      modelKey: activeActorMeta.modelKey,
      skinColor: activeChar ? activeChar.skinColor : previewSkinColor,
      skinMaterials: activeChar ? activeChar.skinMaterials : previewSkinMaterials,
      position: [...activeActorMeta.position],
      rotationY: activeActorMeta.rotationY,
      pose: { ...pose },
      hipsDrop,
      face,
      outfit,
      props: propsList.map((p) => ({ ...p })),
      vrmExpressions: { ...vrmExpressions },
      visible: activeActorMeta.visible,
      model,
      rig,
      vrm,
      wardrobeAssets,
    };
    setCoActors((cur) => cur.map((a) => (a.id === targetId ? currentSnapshotActor : a)));
    charRef.current = target.characterId;
    loadedModelKey.current = target.modelKey;
    setActiveCharId(target.characterId);
    setCharLoaded(target.characterId);
    setActiveActorMeta({
      id: target.id,
      modelKey: target.modelKey,
      position: [...target.position],
      rotationY: target.rotationY,
      visible: target.visible,
    });
    setModel(target.model);
    setRig(target.rig);
    setVrm(target.vrm);
    setModelName(target.name);
    setPoseHist(resetHistory({ pose: { ...target.pose }, hipsDrop: target.hipsDrop }));
    setFace(target.face);
    setOutfit(target.outfit);
    setPropsList(target.props);
    setWardrobeAssets(target.wardrobeAssets);
    setVrmExpressions(target.vrmExpressions);
    if (!target.characterId) {
      setPreviewSkinColor(target.skinColor);
      setPreviewSkinMaterials(target.skinMaterials);
    }
    setSelected(null);
    setSelectedPropId(null);
  };

  const handleToggleActorVisibility = (actorId: string) => {
    if (actorId === activeActorMeta.id) {
      setActiveActorMeta((m) => ({ ...m, visible: !m.visible }));
      return;
    }
    setCoActors((cur) => cur.map((a) => (a.id === actorId ? { ...a, visible: !a.visible } : a)));
  };

  const handleRemoveStagedActor = (actorId: string) => {
    if (coActors.length === 0) return;
    if (actorId === activeActorMeta.id) {
      const nextPrimary = coActors[0];
      switchActiveActor(nextPrimary.id);
      setCoActors((cur) => cur.filter((a) => a.id !== activeActorMeta.id));
      return;
    }
    setCoActors((cur) => cur.filter((a) => a.id !== actorId));
  };

  const selectedProp = propsList.find((p) => p.id === selectedPropId);

  // Snapshot triggers
  const handleCaptureSnapshot = (pixelRatio = 2) => {
    if (!viewportRef.current) return;
    const result = viewportRef.current.captureSnapshot({
      pixelRatio,
      outlineThickness: settings.outline,
      outlineColor: settings.outlineColor,
    });
    if (result) {
      setCurrentSnapshot(result);
      setSnapshotModalOpen(true);
    }
  };

  // Save custom pose
  const handleOpenSavePose = () => {
    if (!viewportRef.current) return;
    const thumb = viewportRef.current.captureSnapshot({ pixelRatio: 1 });
    setPoseThumbnail(thumb?.dataUrl);
    setSaveModalOpen(true);
  };

  const handleSavePose = (name: string, cat: string) => {
    const saved = saveCustomPose(name, cat, pose, hipsDrop, poseThumbnail);
    setCustomPoses(loadCustomPoses());
    setCategory(cat);
    setActivePose(saved.id);
  };

  const handleDeleteCustomPose = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = deleteCustomPose(id);
    setCustomPoses(updated);
    if (activePose === id) setActivePose(null);
  };

  const visiblePoses = useMemo(() => {
    return allAvailablePoses.filter((p) =>
      search ? p.name.toLowerCase().includes(search.toLowerCase()) : p.category === category
    );
  }, [allAvailablePoses, search, category]);

  const sel = selected ? pose[selected] ?? [0, 0, 0] : null;

  // Multi-Page Management Handlers (backed by undo/redo + IndexedDB persistence)
  const handleUpdateCurrentPage = (updated: PageLayout) => {
    commitChapter(
      (cur) => ({
        ...cur,
        pages: cur.pages.map((p, idx) => (idx === cur.activePageIndex ? updated : p)),
      }),
      350,
    );
  };

  const handleSelectPage = (index: number) => {
    commitChapter((cur) => ({
      ...cur,
      activePageIndex: Math.max(0, Math.min(index, cur.pages.length - 1)),
    }));
  };

  const handleAddPage = () => {
    commitChapter((cur) => {
      const fmt = (cur.pages[cur.activePageIndex] || cur.pages[0]).format;
      const newPage: PageLayout = {
        id: `page-${Date.now()}`,
        pageNumber: cur.pages.length + 1,
        format: fmt,
        panels: getPresetPanels("classic-6"),
        elements: [],
        balloons: [],
        comicMarks: [],
        speedLines: [],
        sfxStamps: [],
      };
      return {
        pages: [...cur.pages, newPage],
        activePageIndex: cur.pages.length,
      };
    });
  };

  const handleDuplicatePage = (index: number) => {
    commitChapter((cur) => {
      const target = cur.pages[index];
      if (!target) return cur;
      const copy: PageLayout = {
        ...target,
        id: `page-${Date.now()}`,
        pageNumber: index + 2,
        elements: target.elements.map((el) => ({
          ...el,
          id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        })),
      };
      const updated = [...cur.pages];
      updated.splice(index + 1, 0, copy);
      return { pages: updated, activePageIndex: index + 1 };
    });
  };

  const handleDeletePage = (index: number) => {
    commitChapter((cur) => {
      if (cur.pages.length <= 1) return cur;
      const updated = cur.pages.filter((_, idx) => idx !== index);
      return {
        pages: updated,
        activePageIndex: Math.min(cur.activePageIndex, updated.length - 1),
      };
    });
  };

  const handleMovePage = (fromIndex: number, toIndex: number) => {
    commitChapter((cur) => {
      if (toIndex < 0 || toIndex >= cur.pages.length) return cur;
      const updated = [...cur.pages];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return { pages: updated, activePageIndex: toIndex };
    });
  };

  const handleUpdatePageAt = (index: number, updatedPage: PageLayout) => {
    commitChapter(
      (cur) => ({
        pages: cur.pages.map((p, idx) => (idx === index ? updatedPage : p)),
        activePageIndex: cur.activePageIndex,
      }),
      350,
    );
  };

  const handleInsertPageAt = (index: number, newPage: PageLayout) => {
    commitChapter((cur) => {
      const updated = [...cur.pages];
      const clamped = Math.max(0, Math.min(index, updated.length));
      updated.splice(clamped, 0, newPage);
      return { pages: updated, activePageIndex: clamped };
    });
  };

  // If in 2D Panels Studio mode, render full Manga Studio (code-split)
  const panelsView = activeTab === "panels" && (
      <Suspense fallback={<div className="flex h-screen items-center justify-center text-sm font-semibold">Loading Manga Panel Studio...</div>}>
      <PanelStudio
        layout={currentPageLayout}
        onUpdateLayout={handleUpdateCurrentPage}
        onOpenCreateCharacter={() => {
          setEditing2DTarget(null);
          setCreateSubMode("2d");
          goTab("create");
        }}
        onEdit2DCharacter={(elementId, source2d) => {
          setEditing2DTarget({ elementId, source2d });
          setCreateSubMode("2d");
          goTab("create");
        }}
        onOpenScenes={() => {
          setEditingScene2DTarget(null);
          goTab("scenes");
        }}
        onEditScene2D={(elementId, sourceScene2d) => {
          setEditingScene2DTarget({ elementId, sourceScene2d });
          goTab("scenes");
        }}
        onEditStage2D={(elementId, sourceStage2d) => {
          setEditingStage2DTarget({ elementId, sourceStage2d });
          setPoseSubMode("2d");
          goTab("pose");
        }}
        onOpen3dStudio={() => goTab("pose")}
        onRePoseIn3D={(source3d) => {
          setPoseSubMode("3d");
          if (!loadedModelKey.current) {
            preservePoseOnInitRef.current = true;
          }
          if (source3d.cast && source3d.cast.length > 0) {
            const targetActiveId = source3d.activeActorId ?? source3d.cast[0].id;
            const primarySpec =
              source3d.cast.find((c) => c.id === targetActiveId) ?? source3d.cast[0];
            const otherSpecs = source3d.cast.filter((c) => c.id !== primarySpec.id);
            setPoseAndDrop(() => ({
              pose: { ...primarySpec.pose },
              hipsDrop: primarySpec.hipsDrop ?? 0,
            }));
            setActiveActorMeta((m) => ({
              ...m,
              id: primarySpec.id,
              position: [...primarySpec.position],
              rotationY: primarySpec.rotationY ?? 0,
            }));
            Promise.all(
              otherSpecs.map((spec) =>
                buildStagedActorFromChar(
                  spec.characterId
                    ? characters.find((ch) => ch.id === spec.characterId) ?? null
                    : null,
                  spec.position,
                  spec.rotationY,
                  spec.pose,
                  spec.hipsDrop,
                  spec.id,
                  spec.modelKey,
                ),
              ),
            ).then((loadedOthers) => {
              setCoActors(loadedOthers.filter((x): x is StagedActor => x !== null));
            });
          } else {
            setPoseAndDrop(() => ({
              pose: source3d.pose ?? pose,
              hipsDrop: source3d.hipsDrop ?? hipsDrop,
            }));
          }
          if (source3d.cameraPose) setCameraPose(source3d.cameraPose);
          if (source3d.fov) setSettings((s) => ({ ...s, fov: source3d.fov }));
          setActiveTab("pose");
        }}
        allPages={pages}
        activePageIndex={activePageIndex}
        onSelectPage={handleSelectPage}
        onAddPage={handleAddPage}
        onDuplicatePage={handleDuplicatePage}
        onDeletePage={handleDeletePage}
        onMovePage={handleMovePage}
        onUpdatePageAt={handleUpdatePageAt}
        onInsertPageAt={handleInsertPageAt}
        canUndo={canUndoChapter}
        canRedo={canRedoChapter}
        onUndo={undoChapter}
        onRedo={redoChapter}
        library={libraryState}
        saveStatus={saveStatus}
        onSaveProjectNow={handleSaveProjectNow}
        onSelectLibraryChapter={handleSelectLibraryChapter}
        onCreateProject={handleCreateProject}
        onAddChapterToProject={handleAddChapterToProject}
        onRenameProject={handleRenameProject}
        onRenameChapter={handleRenameChapter}
        onDuplicateProject={handleDuplicateProject}
        onDuplicateChapter={handleDuplicateChapter}
        onDeleteProject={handleDeleteProject}
        onDeleteChapter={handleDeleteChapter}
        onExportProject={handleExportProject}
        onImportProject={handleImportProject}
      />
      </Suspense>
  );

  const character2dView = activeTab === "create" && createSubMode === "2d" && (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center text-sm font-semibold">
          Loading 2D Character Studio…
        </div>
      }
    >
      <Character2DStudio
        panels={currentPageLayout.panels}
        elementCount={currentPageLayout.elements.length}
        editingTarget={editing2DTarget}
        onCancelEditingTarget={() => setEditing2DTarget(null)}
        onGoTab={goTab}
        onSwitchTo3DLegacy={() => {
          setCreateSubMode("3d");
        }}
        onStampToPanel={async (panelId, dataUrl, source2d) => {
          const targetPanel =
            currentPageLayout.panels.find((p) => p.id === panelId) || currentPageLayout.panels[0];
          const bounds = getPanelPixelBounds(
            targetPanel,
            currentPageLayout.format.width,
            currentPageLayout.format.height,
            currentPageLayout.format.margin,
            currentPageLayout.format.gutter,
          );
          const dim = await new Promise<{ w: number; h: number }>((resolve) => {
            const im = new Image();
            im.onload = () => resolve({ w: im.naturalWidth || 480, h: im.naturalHeight || 1000 });
            im.onerror = () => resolve({ w: 480, h: 1000 });
            im.src = dataUrl;
          });
          const fitH = Math.min(bounds.height * 0.86, 360);
          const fitW = Math.max(44, Math.round((fitH * dim.w) / Math.max(1, dim.h)));
          const newEl: PlacedElement = {
            id: `el-${Date.now()}`,
            panelId: targetPanel.id,
            type: "character",
            imageUrl: dataUrl,
            x: bounds.minX + Math.max(8, (bounds.width - fitW) / 2),
            y: bounds.minY + Math.max(8, (bounds.height - fitH) / 2),
            width: fitW,
            height: fitH,
            rotation: 0,
            flipX: false,
            flipY: false,
            zIndex: currentPageLayout.elements.length + 1,
            breakout: false,
            source2d,
          };
          saveRosterItem({
            id: `roster-${Date.now()}`,
            name: `${source2d.characterName} (${source2d.angle}°)`,
            role: source2d.renderMode === "manga" ? "2D Manga Lineart" : "2D Character",
            previewUrl: dataUrl,
            source2d,
          });
          handleUpdateCurrentPage({
            ...currentPageLayout,
            elements: [...currentPageLayout.elements, newEl],
          });
          setEditing2DTarget(null);
          setActiveTab("panels");
        }}
        onUpdatePanelElement={async (elementId, dataUrl, source2d) => {
          const dim = await new Promise<{ w: number; h: number }>((resolve) => {
            const im = new Image();
            im.onload = () => resolve({ w: im.naturalWidth || 480, h: im.naturalHeight || 1000 });
            im.onerror = () => resolve({ w: 480, h: 1000 });
            im.src = dataUrl;
          });
          handleUpdateCurrentPage({
            ...currentPageLayout,
            elements: currentPageLayout.elements.map((el) => {
              if (el.id !== elementId) return el;
              const nextW = Math.max(40, Math.round((el.height * dim.w) / Math.max(1, dim.h)));
              const cx = el.x + el.width / 2;
              return {
                ...el,
                x: cx - nextW / 2,
                width: nextW,
                imageUrl: dataUrl,
                source2d,
              };
            }),
          });
          setEditing2DTarget(null);
          setActiveTab("panels");
        }}
      />
    </Suspense>
  );

  const character3dView = activeTab === "create" && createSubMode === "3d" && (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-[#0d111a] text-sm font-semibold text-slate-200">
          Loading 3D Character Studio…
        </div>
      }
    >
      <Character3DStudio
        elementCount={currentPageLayout.elements.length}
        onGoTab={goTab}
        onSwitchTo2D={() => setCreateSubMode("2d")}
        onSendToPoseStage={async ({ name, blob, thumbnailDataUrl }) => {
          const fileId = `file:vroid3d-export-${Date.now()}`;
          await putFile(fileId, blob, `${name}.glb`, "base-model");
          const modelEntry: CustomBaseModel = {
            id: fileId,
            key: fileId,
            name,
            ext: "glb",
            addedAt: Date.now(),
          };
          commitBaseModels((cur) => upsertBaseModel(cur, modelEntry));
          const created = {
            ...newCharacter(name),
            model: fileId,
            modelName: name,
            face: { ...DEFAULT_FACE, visible: false },
            thumbnail: thumbnailDataUrl,
          };
          commitChars((cur) => upsertCharacter(cur, created));
          goTab("pose");
          await showCharacter(created);
        }}
      />
    </Suspense>
  );

  const scene2dView = activeTab === "scenes" && (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center text-sm font-semibold">
          Loading 2D Scene Builder…
        </div>
      }
    >
      <Scene2DStudio
        panels={currentPageLayout.panels}
        elementCount={currentPageLayout.elements.length}
        editingTarget={editingScene2DTarget}
        onCancelEditingTarget={() => setEditingScene2DTarget(null)}
        onGoTab={goTab}
        onStampToPanel={async (panelId, dataUrl, sourceScene2d) => {
          const targetPanel =
            currentPageLayout.panels.find((p) => p.id === panelId) || currentPageLayout.panels[0];
          const bounds = getPanelPixelBounds(
            targetPanel,
            currentPageLayout.format.width,
            currentPageLayout.format.height,
            currentPageLayout.format.margin,
            currentPageLayout.format.gutter,
          );
          const newEl: PlacedElement = {
            id: `el-${Date.now()}`,
            panelId: targetPanel.id,
            type: "background",
            imageUrl: dataUrl,
            x: bounds.minX,
            y: bounds.minY,
            width: bounds.width,
            height: bounds.height,
            rotation: 0,
            flipX: false,
            flipY: false,
            fitMode: "fill-panel",
            zIndex: 2,
            breakout: false,
            sourceScene2d,
          };
          handleUpdateCurrentPage({
            ...currentPageLayout,
            elements: [...currentPageLayout.elements, newEl],
          });
          setEditingScene2DTarget(null);
          setActiveTab("panels");
        }}
        onUpdatePanelElement={async (elementId, dataUrl, sourceScene2d) => {
          handleUpdateCurrentPage({
            ...currentPageLayout,
            elements: currentPageLayout.elements.map((el) =>
              el.id === elementId
                ? {
                    ...el,
                    imageUrl: dataUrl,
                    sourceScene2d,
                  }
                : el,
            ),
          });
          setEditingScene2DTarget(null);
          setActiveTab("panels");
        }}
      />
    </Suspense>
  );

  const pose2dView = activeTab === "pose" && poseSubMode === "2d" && (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center text-sm font-semibold">
          Loading 2D Pose &amp; Stage Studio…
        </div>
      }
    >
      <Pose2DStudio
        panels={currentPageLayout.panels}
        elementCount={currentPageLayout.elements.length}
        editingTarget={editingStage2DTarget}
        onCancelEditingTarget={() => setEditingStage2DTarget(null)}
        onGoTab={goTab}
        onSwitchTo3DLegacy={() => setPoseSubMode("3d")}
        onStampStageToPanel={async (panelId, dataUrl, sourceStage2d) => {
          const targetPanel =
            currentPageLayout.panels.find((p) => p.id === panelId) || currentPageLayout.panels[0];
          if (!targetPanel) return;
          const bounds = getPanelPixelBounds(
            targetPanel,
            currentPageLayout.format.width,
            currentPageLayout.format.height,
            currentPageLayout.format.margin,
            currentPageLayout.format.gutter,
          );
          const newEl: PlacedElement = {
            id: `el-${Date.now()}`,
            panelId: targetPanel.id,
            type: "background",
            imageUrl: dataUrl,
            x: bounds.minX,
            y: bounds.minY,
            width: bounds.width,
            height: bounds.height,
            rotation: 0,
            flipX: false,
            flipY: false,
            fitMode: "fill-panel",
            zIndex: 2,
            breakout: false,
            sourceStage2d,
          };
          handleUpdateCurrentPage({
            ...currentPageLayout,
            elements: [...currentPageLayout.elements, newEl],
          });
          setEditingStage2DTarget(null);
          setActiveTab("panels");
        }}
        onStampActorToPanel={async (panelId, dataUrl, sourceStage2d) => {
          const targetPanel =
            currentPageLayout.panels.find((p) => p.id === panelId) || currentPageLayout.panels[0];
          if (!targetPanel) return;
          const bounds = getPanelPixelBounds(
            targetPanel,
            currentPageLayout.format.width,
            currentPageLayout.format.height,
            currentPageLayout.format.margin,
            currentPageLayout.format.gutter,
          );
          const dim = await new Promise<{ w: number; h: number }>((resolve) => {
            const im = new Image();
            im.onload = () => resolve({ w: im.naturalWidth || 480, h: im.naturalHeight || 900 });
            im.onerror = () => resolve({ w: 480, h: 900 });
            im.src = dataUrl;
          });
          const fitH = Math.min(bounds.height * 0.86, 360);
          const fitW = Math.max(44, Math.round((fitH * dim.w) / Math.max(1, dim.h)));
          const newEl: PlacedElement = {
            id: `el-${Date.now()}`,
            panelId: targetPanel.id,
            type: "character",
            imageUrl: dataUrl,
            x: bounds.minX + Math.max(8, (bounds.width - fitW) / 2),
            y: bounds.minY + Math.max(8, (bounds.height - fitH) / 2),
            width: fitW,
            height: fitH,
            rotation: 0,
            flipX: false,
            flipY: false,
            zIndex: currentPageLayout.elements.length + 4,
            breakout: false,
            sourceStage2d,
          };
          handleUpdateCurrentPage({
            ...currentPageLayout,
            elements: [...currentPageLayout.elements, newEl],
          });
          setEditingStage2DTarget(null);
          setActiveTab("panels");
        }}
        onUpdatePanelElement={async (elementId, dataUrl, sourceStage2d) => {
          const dim = await new Promise<{ w: number; h: number }>((resolve) => {
            const im = new Image();
            im.onload = () => resolve({ w: im.naturalWidth || 480, h: im.naturalHeight || 900 });
            im.onerror = () => resolve({ w: 480, h: 900 });
            im.src = dataUrl;
          });
          handleUpdateCurrentPage({
            ...currentPageLayout,
            elements: currentPageLayout.elements.map((el) => {
              if (el.id !== elementId) return el;
              if (el.type === "background") {
                return { ...el, imageUrl: dataUrl, sourceStage2d };
              }
              const nextW = Math.max(40, Math.round((el.height * dim.w) / Math.max(1, dim.h)));
              const cx = el.x + el.width / 2;
              return {
                ...el,
                x: cx - nextW / 2,
                width: nextW,
                imageUrl: dataUrl,
                sourceStage2d,
              };
            }),
          });
          setEditingStage2DTarget(null);
          setActiveTab("panels");
        }}
      />
    </Suspense>
  );

  return (
    <>
    {panelsView}
    {character2dView}
    {character3dView}
    {scene2dView}
    {pose2dView}
    <div className={`${activeTab === "panels" || activeTab === "scenes" || activeTab === "create" || (activeTab === "pose" && poseSubMode === "2d") ? "hidden" : "flex"} h-dvh flex-col bg-background text-foreground select-none overflow-hidden`}>
      {/* Top Bar */}
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b-2 border-foreground px-2.5 sm:px-4 py-1.5 sm:py-2 bg-card safe-pt shrink-0">
        <h1 className="font-display text-base sm:text-xl tracking-wide shrink-0">
          MANGAKA<span className="text-primary">DESK</span>
        </h1>

        <nav aria-label="Workspace views" className="flex items-center gap-1 text-xs sm:text-sm overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => goTab("panels")}
            aria-pressed={activeTab === "panels"}
            className="whitespace-nowrap rounded-sm px-2 sm:px-3 py-1 font-semibold text-muted-foreground hover:text-foreground transition-colors"
          >
            Manga Panels {currentPageLayout.elements.length > 0 && `(${currentPageLayout.elements.length})`}
          </button>
          {([["create", "Create Character"], ["scenes", "Scenes"], ["pose", "Pose & Stage"]] as const).map(([t, label]) => (
            <button key={t} type="button" onClick={() => goTab(t)} aria-pressed={activeTab === t}
              className={`whitespace-nowrap rounded-sm px-2 sm:px-3 py-1 font-semibold transition-colors ${activeTab === t ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>
              {label}
            </button>
          ))}
        </nav>

        {activeTab === "create" && (
          <div className="flex items-center rounded-sm border border-border bg-background p-0.5 text-[11px] font-semibold shrink-0">
            <button
              type="button"
              onClick={() => setCreateSubMode("2d")}
              className="rounded-xs px-2 py-0.5 text-muted-foreground hover:text-foreground"
            >
              2D Studio
            </button>
            <span className="rounded-xs bg-primary px-2 py-0.5 text-primary-foreground">
              3D Legacy
            </span>
          </div>
        )}

        {activeTab === "pose" && (
          <div className="flex items-center gap-2 text-xs max-w-full overflow-x-auto" data-testid="pose-character-picker">
            <div className="flex items-center rounded-sm border border-border bg-background p-0.5 text-[11px] font-semibold shrink-0">
              <button
                type="button"
                onClick={() => setPoseSubMode("2d")}
                className="rounded-xs px-2 py-0.5 text-muted-foreground hover:text-foreground"
              >
                2D Stage
              </button>
              <span className="rounded-xs bg-primary px-2 py-0.5 text-primary-foreground">
                3D Legacy
              </span>
            </div>
            <label className="font-semibold flex items-center shrink-0">
              <span className="hidden sm:inline">Character</span>
              <select aria-label="Character" value={activeCharId ?? ""} className="sm:ml-1 max-w-[130px] rounded-sm border border-input bg-background p-1"
                onChange={(e) => showCharacter(characters.find((c) => c.id === e.target.value) ?? null)}>
                <option value="">Test dummy</option>
                {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            {activeChar && (
              <label className="font-semibold flex items-center shrink-0">
                <span className="hidden sm:inline">Outfit</span>
                <select aria-label="Outfit" key={activeChar.id} defaultValue={activeChar.activeOutfit} className="sm:ml-1 max-w-[120px] rounded-sm border border-input bg-background p-1"
                  onChange={(e) => showCharacter(activeChar, e.target.value)}>
                  {activeChar.outfits.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </label>
            )}
          </div>
        )}

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2 text-sm shrink-0">
          <span className="text-muted-foreground text-xs hidden xl:inline">
            {modelName} ({modelType.toUpperCase()})
            {rig ? ` · ${rig.bones.size} bones mapped` : " · Static Object"}
          </span>

          <button
            onClick={() => handleCaptureSnapshot(2)}
            aria-label="Capture 2D Render"
            className="flex items-center gap-1 rounded-sm border-2 border-foreground bg-accent px-2 sm:px-3 py-1 font-semibold shadow-ink transition-transform hover:-translate-y-0.5 text-xs whitespace-nowrap"
          >
            <Camera className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary shrink-0" />
            <span className="hidden sm:inline">Capture 2D Render</span>
            <span className="sm:hidden">Capture</span>
          </button>

          <button
            hidden={activeTab === "create" || !!activeChar}
            onClick={() => fileRef.current?.click()}
            className="hidden sm:inline-block rounded-sm border-2 border-foreground bg-primary px-2.5 sm:px-3 py-1 font-semibold text-primary-foreground shadow-ink transition-transform hover:-translate-y-0.5 text-xs whitespace-nowrap"
          >
            Import Model (.fbx/.vrm/.glb)
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".glb,.gltf,.fbx,.vrm,.obj"
            hidden
            onChange={(e) => onFiles(e.target.files)}
          />
          <FeedbackButton compact area={activeTab === "create" ? "Create Character" : "3D Pose Studio"} />
          <AccountMenu />
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: Character / Poses / Props / Face Drawer */}
        <ResponsiveDrawer
          mode={
            device.pinLeftByDefault
              ? "pinned-left"
              : device.useBottomSheet
              ? "sheet-bottom"
              : "drawer-left"
          }
          isOpen={studioLeftOpen}
          onClose={() => setStudioLeftOpen(false)}
          title={activeTab === "create" ? "Character & Appearance" : "Poses, Props & Scene"}
          pinnedClassName={device.tier === "tablet-landscape" ? "w-64" : "w-76"}
          testId="studio-left-drawer"
        >
          {/* Tabs: Poser vs 3D Props */}
          {activeTab === "create" && (
            <CharacterPanel
              onExport={exportBackup}
              onImport={importBackup}
              characters={characters}
              active={activeChar}
              onSelect={(id) => showCharacter(characters.find((c) => c.id === id) ?? null)}
              onNew={createCharacter}
              onRename={(name) => activeChar && patchChar(activeChar.id, (c) => ({ ...c, name }))}
              onDuplicate={() => { if (!activeChar) return; const d = duplicateCharacter(activeChar); commitChars((l) => upsertCharacter(l, d)); showCharacter(d); }}
              onDelete={() => { if (!activeChar) return; const id = activeChar.id; commitChars((l) => l.filter((c) => c.id !== id)); showCharacter(null); }}
              onModelFile={(f) => setCharacterBody(f)}
              onUseDummy={() => setCharacterBody(null)}
              onPickBody={(key) => setCharacterBody(key)}
              savedBodies={uploadedBodies(characters, baseModels)}
              skinColor={activeChar ? activeChar.skinColor : previewSkinColor}
              onSkin={(hex) => {
                if (activeChar) patchChar(activeChar.id, (c) => ({ ...c, skinColor: hex }));
                else setPreviewSkinColor(hex);
              }}
              activeModelKey={activeActorMeta.modelKey}
              rigInfo={rigInfo}
              materialInfo={materialInfo}
              skinMaterials={activeChar ? activeChar.skinMaterials : previewSkinMaterials}
              onSkinMaterials={(mats) => {
                if (activeChar) {
                  patchChar(activeChar.id, (c) => ({ ...c, skinMaterials: mats }));
                  if (activeChar.model.startsWith("file:")) {
                    commitBaseModels((list) =>
                      list.map((b) => (b.key === activeChar.model ? { ...b, skinMaterials: mats } : b)),
                    );
                  }
                } else {
                  setPreviewSkinMaterials(mats);
                }
              }}
              onRenameBody={handleRenameBaseModel}
              onDeleteBody={(key) => void handleDeleteBaseModel(key)}
              onSelectOutfit={(id) => { if (!activeChar) return; const u = { ...activeChar, activeOutfit: id }; patchChar(u.id, () => u); showCharacter(u); }}
              onAddOutfit={() => { if (!activeChar) return; const u = addOutfit(activeChar); patchChar(u.id, () => u); showCharacter(u); }}
              onDuplicateOutfit={() => { if (!activeChar) return; const u = addOutfit(activeChar, activeChar.activeOutfit); patchChar(u.id, () => u); showCharacter(u); }}
              onRenameOutfit={(id, name) => activeChar && patchChar(activeChar.id, (c) => renameOutfit(c, id, name))}
              onDeleteOutfit={(id) => { if (!activeChar) return; const u = deleteOutfit(activeChar, id); patchChar(u.id, () => u); showCharacter(u); }}
              onPose={() => goTab("pose")}
            />
          )}
          <div className="flex border-b-2 border-foreground bg-muted text-xs font-semibold">
            <button
              hidden={activeTab === "create"}
              onClick={() => setLeftTab("poses")}
              className={`flex-1 py-2 text-center transition-colors ${
                leftTab === "poses"
                  ? "border-b-2 border-primary bg-card text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              🥋 Poses
            </button>
            <button
              onClick={() => setLeftTab("props")}
              className={`flex-1 py-2 text-center transition-colors ${
                leftTab === "props"
                  ? "border-b-2 border-primary bg-card text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              🗡️ Props {propsList.length > 0 && `(${propsList.length})`}
            </button>
            <button
              hidden={activeTab === "create"}
              onClick={() => setLeftTab("cast")}
              className={`flex-1 py-2 text-center transition-colors ${
                leftTab === "cast"
                  ? "border-b-2 border-primary bg-card text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              👥 Cast ({1 + coActors.length})
            </button>
            <button
              onClick={() => setLeftTab("face")}
              className={`flex-1 py-2 text-center transition-colors ${
                leftTab === "face"
                  ? "border-b-2 border-primary bg-card text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              😠 Face
            </button>
            <button
              hidden={activeTab === "pose" && !!activeChar}
              onClick={() => setLeftTab("outfit")}
              className={`flex-1 py-2 text-center transition-colors ${
                leftTab === "outfit"
                  ? "border-b-2 border-primary bg-card text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              👕 Outfit
            </button>
          </div>

          {leftTab === "outfit" ? (
            <WardrobePanel
              outfit={outfit}
              onChange={setOutfit}
              assets={wardrobeAssets}
              onAddAsset={(a, file) => { setWardrobeAssets((m) => ({ ...m, [a.id]: a })); storeAssetFile(a, file); }}
              hasRig={!!rig}
              onOpenExtractor={() => setExtractOpen(true)}
            />
          ) : leftTab === "face" ? (
            <FacePanel
              face={face}
              onChange={(next) => {
                setFace(next);
                if (next.fitted) saveModelCalibration(activeActorMeta.modelKey, next.calib);
              }}
              hasHead={!!rig?.bones.get("Head")}
              onAutoFit={() => setFaceFitRequest((n) => n + 1)}
              packs={facePacks}
              onPacksChange={updateFacePacks}
              mode={activeTab === "create" ? "create" : activeChar ? "pose" : "all"}
            />
          ) : leftTab === "poses" ? (
            <>
              <div className="border-b border-border p-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg">Pose Library</h2>
                  <button
                    disabled={!rig}
                    onClick={handleOpenSavePose}
                    title="Save current joint angles as a reusable pose preset"
                    className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline disabled:opacity-40"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Save Pose
                  </button>
                </div>

                <input
                  id="pose-search"
                  aria-label="Search poses"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Search ${allAvailablePoses.length} poses…`}
                  className="mt-2 w-full rounded-sm border border-input bg-background px-2 py-1.5 text-sm outline-none focus:border-foreground"
                />

                {!search && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {allCategories.map((c) => (
                      <button
                        key={c}
                        onClick={() => setCategory(c)}
                        className={`rounded-sm border px-2 py-0.5 text-xs font-medium transition-colors ${
                          c === category
                            ? "border-foreground bg-foreground text-background"
                            : "border-border hover:border-foreground"
                        }`}
                      >
                        {c} {c === "Custom" && `(${customPoses.length})`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Preset Grid */}
              <div className="grid flex-1 grid-cols-2 content-start gap-2 overflow-y-auto p-3">
                {visiblePoses.map((p) => {
                  const isCustom = "createdAt" in p;
                  return (
                    <button
                      key={p.id}
                      onClick={() => applyPreset(p)}
                      disabled={!rig}
                      className={`relative screentone min-h-14 rounded-sm border-2 p-2 text-left text-xs font-semibold leading-tight transition-all disabled:opacity-40 group ${
                        activePose === p.id
                          ? "border-primary bg-primary/10"
                          : "border-foreground hover:-translate-y-0.5 hover:shadow-ink"
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <span className="truncate pr-1">{p.name}</span>
                        {isCustom && (
                          <button
                            onClick={(e) => handleDeleteCustomPose(p.id, e)}
                            title="Delete custom pose"
                            className="opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 hover:text-destructive p-0.5 transition-opacity"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                      {p.partial && (
                        <span className="mt-1 block text-[10px] font-normal text-muted-foreground">
                          adds to pose
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Posing mode */}
              <div className="space-y-2 border-t border-border p-3 text-sm">
                <div className="flex gap-1">
                  {([["Drag Limbs", true], ["Rotate Joints", false]] as const).map(([label, v]) => (
                    <button
                      key={label}
                      onClick={() => setIkMode(v)}
                      className={`flex-1 rounded-sm border-2 border-foreground py-1 font-semibold ${ikMode === v ? "bg-foreground text-background" : "hover:bg-accent"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {ikMode && (
                  <>
                    <p className="text-[11px] text-muted-foreground">
                      Press on any body part and drag — the arms, legs and spine bend to follow. Drag empty space to turn the camera.
                    </p>
                    <label className="flex items-center gap-2 text-xs">
                      <input type="checkbox" checked={pinFeetOn} onChange={(e) => setPinFeetOn(e.target.checked)} />
                      Keep feet planted when moving hips
                    </label>
                  </>
                )}

                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={cameraLocked} onChange={(e) => setCameraLocked(e.target.checked)} />
                  Lock camera
                </label>
              </div>
              <div className="space-y-1.5 border-t border-border p-3" data-testid="ai-pose">
                <p className="text-xs font-semibold">✨ Describe a pose (AI)</p>
                <textarea value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} rows={2} aria-label="Pose description"
                  placeholder="e.g. furious hero pointing at the enemy, leaning forward"
                  className="w-full rounded-sm border border-input bg-background px-2 py-1 text-xs outline-none focus:border-foreground" />
                <button disabled={!rig || aiBusy || !aiPrompt.trim()} onClick={runAiPose}
                  className="w-full rounded-sm border-2 border-foreground bg-primary py-1 text-xs font-semibold text-primary-foreground disabled:opacity-40">
                  {aiBusy ? "Posing…" : "Generate pose"}
                </button>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={aiFromCurrent} onChange={(e) => setAiFromCurrent(e.target.checked)} />
                  Edit current pose (keep what's already there)
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={aiGround} onChange={(e) => setAiGround(e.target.checked)} />
                  Keep feet on the floor
                </label>
                {aiVariations.length > 1 && (
                  <div className="flex gap-1" aria-label="AI variations">
                    {aiVariations.map((v, i) => (
                      <button key={i} onClick={() => applyAiVariation(v, i)}
                        className={`flex-1 rounded-sm border-2 py-1 text-xs font-semibold ${aiPick === i ? "border-foreground bg-foreground text-background" : "border-border"}`}>
                        {"ABC"[i]}
                      </button>
                    ))}
                  </div>
                )}
                {aiVariations.length > 0 && (
                  <button onClick={handleOpenSavePose} className="w-full rounded-sm border border-foreground py-1 text-xs font-semibold">
                    💾 Save to Custom poses
                  </button>
                )}
                {aiNote && <p className="text-[10px] text-muted-foreground">{aiNote}</p>}
              </div>
              {/* Undo / Redo, Mirror & Reset Tools */}
              <div className="flex gap-1.5 border-t border-border p-3">
                <button
                  disabled={!rig || !canUndoPose}
                  onClick={undoPose}
                  title="Undo Pose (Ctrl+Z)"
                  aria-label="Undo Pose"
                  className="rounded-sm border-2 border-foreground px-2 py-1.5 hover:bg-accent disabled:opacity-35"
                >
                  <Undo2 className="h-4 w-4" />
                </button>
                <button
                  disabled={!rig || !canRedoPose}
                  onClick={redoPose}
                  title="Redo Pose (Ctrl+Y)"
                  aria-label="Redo Pose"
                  className="rounded-sm border-2 border-foreground px-2 py-1.5 hover:bg-accent disabled:opacity-35"
                >
                  <Redo2 className="h-4 w-4" />
                </button>
                <button
                  disabled={!rig}
                  onClick={() => {
                    setPose((c) => mirrorPose(c));
                    setSelected((s) => (s ? mirrorBoneName(s) : s));
                  }}
                  className="flex-1 rounded-sm border-2 border-foreground py-1.5 text-sm font-semibold hover:bg-accent transition-transform hover:-translate-y-0.5"
                >
                  ⇋ Mirror
                </button>
                <button
                  disabled={!rig}
                  onClick={() => {
                    setPoseAndDrop(() => ({ pose: {}, hipsDrop: 0 }));
                    setActivePose(null);
                  }}
                  className="flex-1 rounded-sm border-2 border-foreground py-1.5 text-sm font-semibold hover:bg-accent transition-transform hover:-translate-y-0.5"
                >
                  Reset
                </button>
              </div>
            </>
          ) : leftTab === "cast" ? (
            /* Multi-Character Scene Cast Panel */
            <div className="flex flex-1 flex-col overflow-y-auto p-3 space-y-3 text-xs">
              <div className="space-y-1.5 border-b border-border pb-3">
                <h2 className="font-display text-base">Stage Scene Cast</h2>
                <p className="text-[11px] text-muted-foreground">
                  Pose up to 4+ characters together with shared lighting, shadows, and transparent 2D cutout export.
                </p>
                <div className="flex gap-1.5 pt-1">
                  <select
                    aria-label="Character to stage"
                    value={stageCharPick}
                    onChange={(e) => setStageCharPick(e.target.value)}
                    className="flex-1 rounded border border-input bg-background p-1.5 text-xs"
                  >
                    <optgroup label="Built-in bases">
                      {BUILTIN_MODELS.map((m) => (
                        <option key={m.key} value={m.key === DUMMY_MODEL ? "__demo__" : m.key}>
                          {m.name}
                        </option>
                      ))}
                    </optgroup>
                    {characters.length > 0 && (
                      <optgroup label="Saved characters">
                        {characters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <button
                    type="button"
                    disabled={stagingBusy}
                    onClick={handleStageCharacter}
                    className="rounded border-2 border-foreground bg-primary px-2.5 py-1 text-xs font-bold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                  >
                    {stagingBusy ? "…" : "+ Add"}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="font-display text-xs uppercase tracking-wider text-muted-foreground">
                  Active Stage Roster ({1 + coActors.length})
                </span>
                {[
                  {
                    id: activeActorMeta.id,
                    name: activeChar?.name ?? (modelName || "X Bot (demo)"),
                    visible: activeActorMeta.visible,
                    isActive: true,
                    pos: activeActorMeta.position,
                  },
                  ...coActors.map((co) => ({
                    id: co.id,
                    name: co.name,
                    visible: co.visible,
                    isActive: false,
                    pos: co.position,
                  })),
                ].map((actor) => (
                  <div
                    key={actor.id}
                    onClick={() => !actor.isActive && switchActiveActor(actor.id)}
                    className={`flex items-center justify-between rounded border p-2 cursor-pointer transition-colors ${
                      actor.isActive
                        ? "border-primary bg-primary/10 font-bold"
                        : "border-border hover:border-foreground"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="truncate">{actor.name}</span>
                        {actor.isActive && (
                          <span className="rounded bg-primary px-1 py-0.2 text-[9px] text-primary-foreground">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        x:{actor.pos[0].toFixed(2)}m z:{actor.pos[2].toFixed(2)}m
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Toggle Visibility"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleActorVisibility(actor.id);
                        }}
                        className="p-1 hover:text-primary"
                      >
                        {actor.visible ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 opacity-50" />
                        )}
                      </button>
                      {coActors.length > 0 && (
                        <button
                          type="button"
                          title="Remove from Scene"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveStagedActor(actor.id);
                          }}
                          className="p-1 hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Selected Character Floor Placement</span>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveActorMeta((m) => ({ ...m, position: [0, 0, 0], rotationY: 0 }))
                    }
                    className="rounded border border-border px-1.5 py-0.5 text-[10px] hover:bg-accent"
                  >
                    Center
                  </button>
                </div>
                <label className="block text-[11px]">
                  <span className="flex justify-between">
                    <span>Floor Left / Right (X)</span>
                    <span className="font-mono">{activeActorMeta.position[0].toFixed(2)}m</span>
                  </span>
                  <input
                    type="range"
                    aria-label="Actor Floor X"
                    min={-2.5}
                    max={2.5}
                    step={0.05}
                    value={activeActorMeta.position[0]}
                    onChange={(e) =>
                      setActiveActorMeta((m) => ({
                        ...m,
                        position: [+e.target.value, m.position[1], m.position[2]],
                      }))
                    }
                    className="w-full accent-primary"
                  />
                </label>
                <label className="block text-[11px]">
                  <span className="flex justify-between">
                    <span>Floor Depth (Z)</span>
                    <span className="font-mono">{activeActorMeta.position[2].toFixed(2)}m</span>
                  </span>
                  <input
                    type="range"
                    aria-label="Actor Floor Z"
                    min={-2.5}
                    max={2.5}
                    step={0.05}
                    value={activeActorMeta.position[2]}
                    onChange={(e) =>
                      setActiveActorMeta((m) => ({
                        ...m,
                        position: [m.position[0], m.position[1], +e.target.value],
                      }))
                    }
                    className="w-full accent-primary"
                  />
                </label>
                <label className="block text-[11px]">
                  <span className="flex justify-between">
                    <span>Facing Angle (Yaw)</span>
                    <span className="font-mono">{activeActorMeta.rotationY}°</span>
                  </span>
                  <input
                    type="range"
                    aria-label="Actor Facing Yaw"
                    min={-180}
                    max={180}
                    step={5}
                    value={activeActorMeta.rotationY}
                    onChange={(e) =>
                      setActiveActorMeta((m) => ({ ...m, rotationY: +e.target.value }))
                    }
                    className="w-full accent-primary"
                  />
                </label>
              </div>
            </div>
          ) : (
            /* 3D Props Panel */
            <div className="flex flex-1 flex-col overflow-y-auto">
              <div className="border-b border-border p-3 space-y-2">
                <h2 className="font-display text-base">Add Prop to Character</h2>
                <div className="flex gap-1">
                  {(["weapons", "items", "furniture", "primitives"] as const).map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setPropCategory(cat)}
                      className={`flex-1 rounded border py-1 text-center text-[11px] font-semibold capitalize ${
                        propCategory === cat
                          ? "border-foreground bg-primary text-primary-foreground font-bold"
                          : "border-border hover:bg-muted"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Built-in Catalog Grid */}
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  {BUILTIN_PROPS.filter((p) => p.category === propCategory).map((propDef) => (
                    <button
                      key={propDef.id}
                      onClick={() => handleAddProp(propDef.id)}
                      className="flex items-center gap-1.5 rounded border border-border p-1.5 text-xs font-semibold hover:border-foreground hover:bg-accent transition-colors text-left"
                    >
                      <span className="text-base">{propDef.icon}</span>
                      <span className="truncate">{propDef.name}</span>
                    </button>
                  ))}
                </div>

                {/* Custom 3D Prop Import */}
                <div className="border-t border-border pt-2 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-muted-foreground">Custom 3D Props</span>
                    <button
                      type="button"
                      onClick={() => customPropFileRef.current?.click()}
                      className="rounded border border-foreground px-2 py-0.5 text-[10px] font-bold hover:bg-accent"
                    >
                      + Import .glb / .fbx / .obj
                    </button>
                    <input
                      ref={customPropFileRef}
                      type="file"
                      accept=".glb,.gltf,.fbx,.obj"
                      className="hidden"
                      onChange={(e) => {
                        void handleImportCustomProp(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </div>
                  {customPropsMeta.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {customPropsMeta.map((cp) => (
                        <div key={cp.id} className="flex items-center rounded border border-border bg-muted/40 text-[10px]">
                          <button
                            type="button"
                            onClick={() => handleSpawnCustomProp(cp)}
                            className="px-1.5 py-0.5 font-semibold hover:bg-accent"
                          >
                            + {cp.name}
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${cp.name}`}
                            onClick={() => handleRemoveCustomProp(cp.id)}
                            className="px-1 py-0.5 text-muted-foreground hover:text-destructive"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Active Spawned Props List */}
              <div className="p-3 border-b border-border space-y-2">
                <span className="font-display text-xs text-muted-foreground uppercase tracking-wider block">
                  Spawned Props ({propsList.length})
                </span>
                {propsList.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground italic">
                    No props added yet. Click an item above to attach it to the character!
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {propsList.map((p) => (
                      <div
                        key={p.id}
                        onClick={() => setSelectedPropId(p.id)}
                        className={`flex items-center justify-between rounded border p-2 text-xs transition-colors cursor-pointer ${
                          selectedPropId === p.id
                            ? "border-primary bg-primary/10 font-bold"
                            : "border-border hover:border-foreground"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 truncate">
                          <span>{p.name}</span>
                          <span className="rounded bg-muted px-1.5 py-0.2 text-[10px] text-muted-foreground font-normal">
                            {p.attachedBone}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUpdateProp(p.id, { visible: !p.visible });
                            }}
                            className="p-1 hover:text-primary"
                          >
                            {p.visible ? (
                              <Eye className="h-3.5 w-3.5" />
                            ) : (
                              <EyeOff className="h-3.5 w-3.5 opacity-50" />
                            )}
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDuplicateProp(p.id);
                            }}
                            className="p-1 hover:text-primary"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteProp(p.id);
                            }}
                            className="p-1 hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Selected Prop Inspector */}
              {selectedProp && (
                <div className="p-3 space-y-3 text-xs flex-1">
                  <h3 className="font-display text-sm flex items-center justify-between">
                    <span>Prop Settings</span>
                    <span className="text-[11px] font-mono text-primary">{selectedProp.name}</span>
                  </h3>

                  {/* Bone Attachment + 1-Click Smart Hand Grip Snap */}
                  <div>
                    <label className="font-semibold block mb-1">Attached Bone</label>
                    <select
                      aria-label="Attached Bone"
                      value={selectedProp.attachedBone}
                      onChange={(e) =>
                        handleUpdateProp(selectedProp.id, { attachedBone: e.target.value })
                      }
                      className="w-full rounded border border-input bg-background p-1.5 text-xs font-medium"
                    >
                      {ATTACHABLE_BONES.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-2 gap-1 pt-1.5">
                      <button
                        type="button"
                        onClick={() => handleSnapPropToHand("LeftHand")}
                        className="rounded border border-border bg-muted/40 py-1 text-[10px] font-semibold hover:border-foreground hover:bg-accent"
                      >
                        🤚 Snap Left Grip
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSnapPropToHand("RightHand")}
                        className="rounded border border-border bg-muted/40 py-1 text-[10px] font-semibold hover:border-foreground hover:bg-accent"
                      >
                        ✋ Snap Right Grip
                      </button>
                    </div>
                  </div>

                  {/* Translation Sliders */}
                  <div className="space-y-1.5 border-t border-border pt-2">
                    <span className="font-semibold block">Position Offset</span>
                    {AXES.map((axis, i) => (
                      <label key={axis} className="block text-[11px]">
                        <span className="flex justify-between">
                          <span>{axis} Offset</span>
                          <span className="font-mono">
                            {selectedProp.transform.position[i].toFixed(2)}m
                          </span>
                        </span>
                        <input
                          type="range"
                          min={-1}
                          max={1}
                          step={0.01}
                          value={selectedProp.transform.position[i]}
                          onChange={(e) => {
                            const pos = [...selectedProp.transform.position] as [
                              number,
                              number,
                              number,
                            ];
                            pos[i] = +e.target.value;
                            handleUpdateProp(selectedProp.id, {
                              transform: { ...selectedProp.transform, position: pos },
                            });
                          }}
                          className="w-full accent-primary"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Rotation Sliders */}
                  <div className="space-y-1.5 border-t border-border pt-2">
                    <span className="font-semibold block">Rotation Offset</span>
                    {AXES.map((axis, i) => (
                      <label key={axis} className="block text-[11px]">
                        <span className="flex justify-between">
                          <span>R{axis} Angle</span>
                          <span className="font-mono">{selectedProp.transform.rotation[i]}°</span>
                        </span>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={5}
                          value={selectedProp.transform.rotation[i]}
                          onChange={(e) => {
                            const rot = [...selectedProp.transform.rotation] as [
                              number,
                              number,
                              number,
                            ];
                            rot[i] = +e.target.value;
                            handleUpdateProp(selectedProp.id, {
                              transform: { ...selectedProp.transform, rotation: rot },
                            });
                          }}
                          className="w-full accent-primary"
                        />
                      </label>
                    ))}
                  </div>

                  {/* Scale Slider */}
                  <div className="border-t border-border pt-2">
                    <label className="block text-[11px]">
                      <span className="flex justify-between">
                        <span>Scale</span>
                        <span className="font-mono">
                          {selectedProp.transform.scale[0].toFixed(2)}x
                        </span>
                      </span>
                      <input
                        type="range"
                        min={0.2}
                        max={3}
                        step={0.05}
                        value={selectedProp.transform.scale[0]}
                        onChange={(e) => {
                          const s = +e.target.value;
                          handleUpdateProp(selectedProp.id, {
                            transform: { ...selectedProp.transform, scale: [s, s, s] },
                          });
                        }}
                        className="w-full accent-primary"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}
        </ResponsiveDrawer>

        {/* Center: 3D Viewport with Quick Camera Angles */}
        <main
          className="relative min-w-0 flex-1 flex flex-col"
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            onFiles(e.dataTransfer.files);
          }}
        >
          {/* Camera Angles Toolbar */}
          <div className="flex items-center gap-1.5 border-b border-border bg-card/90 px-4 py-1.5 text-xs overflow-x-auto">
            <span className="font-semibold text-muted-foreground flex items-center gap-1 mr-2">
              <Camera className="h-3.5 w-3.5" /> Angles:
            </span>
            {Object.keys(CAMERA_PRESETS).map((name) => (
              <button
                key={name}
                onClick={() => setCameraPose(CAMERA_PRESETS[name])}
                className="rounded-sm border border-border px-2 py-1 text-xs hover:border-foreground hover:bg-accent transition-colors"
              >
                {name}
              </button>
            ))}
          </div>

          <div
            className="relative flex-1 m-1.5 sm:m-4 border-[2px] sm:border-[3px] border-foreground bg-card shadow-ink overflow-hidden"
            data-scene-ready={hasMounted3d && rig ? "" : undefined}
          >
            {hasMounted3d && (
              <Viewport
                ref={viewportRef}
                model={model}
                rig={rig}
                selected={selected}
                onSelect={setSelected}
                onBoneDrag={onBoneDrag}
                ikMode={ikMode}
                orbitOnly={device.isCompact && touchOrbitOnly}
                onIkDrag={onIkDrag}
                cameraLocked={cameraLocked}
                settings={settings}
                cameraPose={cameraPose}
                propsList={propsList}
                selectedPropId={selectedPropId}
                onSelectProp={setSelectedPropId}
                customPropObjects={customPropObjects}
                face={activeTab === "create" ? { ...face, expression: "Neutral", overrides: {}, fx: [] } : face}
                facePack={activeFacePack}
                faceFitRequest={faceFitRequest}
                outfit={outfit}
                wardrobeAssets={wardrobeAssets}
                primaryStageTransform={
                  activeTab === "create"
                    ? { position: [0, 0, 0], rotationY: 0 }
                    : { position: activeActorMeta.position, rotationY: activeActorMeta.rotationY }
                }
                primaryVisible={activeTab === "create" ? true : activeActorMeta.visible}
                coActors={activeTab === "create" ? [] : coActors}
                onSelectActor={switchActiveActor}
                onFaceFit={(fit: Partial<FaceCalibration>) =>
                  setFace((f) => {
                    const nextCalib = { ...f.calib, ...fit };
                    saveModelCalibration(activeActorMeta.modelKey, nextCalib);
                    return { ...f, fitted: true, calib: nextCalib };
                  })
                }
              />
            )}
          </div>

          {extractOpen && (
            <ExtractOutfitModal
              onClose={() => setExtractOpen(false)}
              onExtract={(items) => {
                setWardrobeAssets((m) => { const n = { ...m }; items.forEach((a) => { n[a.id] = a; }); return n; });
                // Keep extracted pieces as files so saved characters can bring them back after a reload.
                (async () => {
                  const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
                  for (const a of items) {
                    try {
                      const buf = (await new GLTFExporter().parseAsync(a.object, { binary: true })) as ArrayBuffer;
                      await putFile(a.id, new Blob([buf], { type: "model/gltf-binary" }), `${a.name}.glb`, a.slot);
                    } catch (e) { console.warn("Could not store extracted piece", a.name, e); }
                  }
                })();
                setOutfit((o) => { let n = { ...o }; items.forEach((a) => { n = equip(n, a.slot, a.id); }); return n; });
                setExtractOpen(false);
              }}
            />
          )}
          {(dragOver || loading || error) && (
            <div className="pointer-events-none absolute inset-4 flex items-center justify-center bg-background/85 backdrop-blur-xs">
              <p className={`font-display text-2xl ${error ? "text-destructive" : ""}`}>
                {loading
                  ? "Loading 3D Model…"
                  : error || "Drop a Mixamo .fbx, .vrm, or .glb model here"}
              </p>
            </div>
          )}

          {/* Compact / Touch 3D Camera Orbit vs Pose Limbs Toggle Pill */}
          {(device.isCompact || device.isTouch) && activeTab === "pose" && (
            <button
              type="button"
              data-testid="touch-orbit-toggle"
              aria-pressed={touchOrbitOnly}
              onClick={() => setTouchOrbitOnly((v) => !v)}
              className={`absolute bottom-3 right-3 z-20 flex items-center gap-1.5 rounded-full border-2 border-foreground px-3 py-1.5 text-xs font-bold shadow-ink transition-colors ${
                touchOrbitOnly
                  ? "bg-primary text-primary-foreground"
                  : "bg-card/95 text-foreground hover:bg-accent"
              }`}
            >
              {touchOrbitOnly ? <Compass className="h-3.5 w-3.5" /> : <Hand className="h-3.5 w-3.5 text-primary" />}
              <span>{touchOrbitOnly ? "Orbit Only (Tap to Pose)" : "Pose Limbs"}</span>
            </button>
          )}

          <div className="hidden md:flex absolute bottom-6 left-8 items-center gap-4 text-xs text-muted-foreground pointer-events-none">
            {ikMode ? (
              <>
                <span>✋ Drag any limb or joint to bend with IK</span>
                <span>· Drag empty space to orbit</span>
                <span>· Right drag to pan</span>
              </>
            ) : (
              <>
                <span>🖱️ Click joint sphere to rotate</span>
                <span>· Drag gizmo ring to articulate</span>
                <span>· Left drag empty space to orbit</span>
                <span>· Right drag to pan</span>
              </>
            )}
          </div>
        </main>

        {/* Right: Inspector & Controls */}
        <ResponsiveDrawer
          mode={
            device.pinRightByDefault
              ? "pinned-right"
              : device.useBottomSheet
              ? "sheet-bottom"
              : "drawer-right"
          }
          isOpen={activeTab !== "create" && studioRightOpen}
          onClose={() => setStudioRightOpen(false)}
          title="Joints, Lighting & Ink Render"
          pinnedClassName="w-76"
          testId="studio-right-drawer"
        >
          <div className="flex-1 min-h-0 overflow-y-auto">
          {/* Quick Capture Panel Card */}
          <section className="border-b border-border p-3 bg-accent/40">
            <h2 className="font-display text-base mb-1 flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-primary" /> 2D Panel Snapshot
            </h2>
            <p className="text-[11px] text-muted-foreground mb-2">
              Snap this posed character with transparent background to put onto a manga panel.
            </p>
            <button
              onClick={() => handleCaptureSnapshot(2)}
              className="w-full flex items-center justify-center gap-2 rounded-sm border-2 border-foreground bg-primary py-2 text-xs font-bold text-primary-foreground shadow-ink transition-transform hover:-translate-y-0.5"
            >
              <Camera className="h-4 w-4" />
              Capture Transparent 2D Render
            </button>
          </section>

          {/* Bone Rotation Gizmo Sliders */}
          <section className="border-b border-border p-3">
            <h2 className="font-display text-base">Joint Rotation</h2>
            <p className="text-xs text-muted-foreground">
              {selected ? (
                <>
                  Selected: <span className="font-semibold text-foreground">{selected}</span>
                </>
              ) : ikMode ? (
                "Drag a limb in the viewport, or click a joint sphere for fine sliders"
              ) : (
                "Click a joint sphere in the viewport"
              )}
            </p>

            {selected && sel && (
              <div className="mt-3 space-y-2">
                {AXES.map((a, i) => (
                  <label key={a} className="block text-xs">
                    <span className="flex justify-between">
                      <span className="font-semibold">{a} Axis</span>
                      <span className="tabular-nums">{sel[i]}°</span>
                    </span>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={sel[i]}
                      onChange={(e) => setRot(selected, i, +e.target.value)}
                      className="w-full accent-primary"
                    />
                  </label>
                ))}
                <button
                  onClick={() =>
                    setPose((c) => {
                      const n = { ...c };
                      delete n[selected];
                      return n;
                    })
                  }
                  className="w-full rounded-sm border border-foreground py-1 text-xs hover:bg-accent"
                >
                  Reset joint
                </button>
              </div>
            )}
          </section>

          {/* Body height & translation */}
          <section className="border-b border-border p-3">
            <h2 className="font-display text-base">Body Height</h2>
            <label className="block text-xs">
              <span className="flex justify-between">
                <span>Hips Drop</span>
                <span className="tabular-nums font-semibold">{hipsDrop.toFixed(2)} m</span>
              </span>
              <input
                type="range"
                min={-0.5}
                max={1}
                step={0.01}
                value={hipsDrop}
                onChange={(e) => setHipsDrop(+e.target.value, 350)}
                className="w-full accent-primary"
              />
            </label>
          </section>

          {/* 1-Click Left / Right / Both Hand Pose Presets */}
          <section className="border-b border-border p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base">Hand Poses</h2>
              <div className="flex rounded-sm border border-border overflow-hidden text-[10px] font-semibold">
                {(["Left", "Right", "Both"] as HandSide[]).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setHandSide(side)}
                    className={`px-1.5 py-0.5 ${
                      handSide === side ? "bg-primary text-primary-foreground" : "bg-background hover:bg-accent"
                    }`}
                  >
                    {side}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {HAND_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setPose((cur) => applyHandPresetToPose(cur, handSide, preset.id))}
                  className="rounded-sm border border-border px-1.5 py-1 text-[11px] font-medium hover:bg-accent"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </section>

          {/* VRM Blendshape Facial Expressions (if VRM avatar loaded) */}
          {vrm && (
            <section className="border-b border-border p-3 space-y-2">
              <h2 className="font-display text-base">VRM Facial Expressions</h2>
              {["happy", "angry", "sad", "relaxed", "surprised", "blink"].map((exp) => (
                <label key={exp} className="block text-xs">
                  <span className="flex justify-between capitalize">
                    <span>{exp}</span>
                    <span className="tabular-nums font-semibold">
                      {Math.round((vrmExpressions[exp] ?? 0) * 100)}%
                    </span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={vrmExpressions[exp] ?? 0}
                    onChange={(e) =>
                      setVrmExpressions((cur) => ({ ...cur, [exp]: +e.target.value }))
                    }
                    className="w-full accent-primary"
                  />
                </label>
              ))}
            </section>
          )}

          {/* Manga Cel-Shading & Studio Lighting */}
          <section className="space-y-3 p-3 text-xs">
            <h2 className="font-display text-base">Manga Cel-Shading & Light</h2>
            {(() => {
              const curLight = lightCartesianToSpherical(settings.lightAngle ?? [2.5, 4, 3]);
              const setSpherical = (az: number, el: number) =>
                setSettings((s) => ({
                  ...s,
                  lightAngle: lightSphericalToCartesian(az, el),
                }));
              const dialX = 44 + Math.sin((curLight.azimuth * Math.PI) / 180) * 32;
              const dialY = 44 - (curLight.elevation / 85) * 32;
              const updateDialFromPointer = (e: React.PointerEvent<SVGSVGElement>) => {
                const r = e.currentTarget.getBoundingClientRect();
                const nx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
                const ny = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
                const az = Math.round(nx * 180);
                const el = Math.round(-ny * 85);
                setSpherical(az, el);
              };
              return (
                <div className="space-y-2 rounded-sm border border-border bg-muted/30 p-2">
                  <div className="flex flex-wrap gap-1">
                    {LIGHT_PRESETS.map((lp) => (
                      <button
                        key={lp.id}
                        type="button"
                        onClick={() =>
                          setSettings((s) => ({
                            ...s,
                            lightAngle: lightSphericalToCartesian(lp.azimuth, lp.elevation),
                            lightIntensity: lp.lightIntensity,
                            rimIntensity: lp.rimIntensity,
                            fillIntensity: lp.fillIntensity,
                          }))
                        }
                        className="rounded-sm border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium hover:bg-accent"
                      >
                        {lp.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <svg
                      width={88}
                      height={88}
                      viewBox="0 0 88 88"
                      role="slider"
                      aria-label="Key light direction pad"
                      aria-valuetext={`Azimuth ${curLight.azimuth}°, Elevation ${curLight.elevation}°`}
                      className="shrink-0 cursor-crosshair rounded-full border border-border bg-card"
                      onPointerDown={(e) => {
                        (e.currentTarget as Element).setPointerCapture(e.pointerId);
                        updateDialFromPointer(e);
                      }}
                      onPointerMove={(e) => {
                        if (e.buttons === 1) updateDialFromPointer(e);
                      }}
                    >
                      <circle cx={44} cy={44} r={34} fill="none" stroke="#999" strokeDasharray="3,3" strokeWidth={1} />
                      <line x1={44} y1={6} x2={44} y2={82} stroke="#bbb" strokeWidth={0.75} />
                      <line x1={6} y1={44} x2={82} y2={44} stroke="#bbb" strokeWidth={0.75} />
                      <line x1={44} y1={44} x2={dialX} y2={dialY} stroke="#e11d2e" strokeWidth={1.5} />
                      <circle cx={dialX} cy={dialY} r={5.5} fill="#e11d2e" stroke="#111" strokeWidth={1.5} />
                    </svg>
                    <div className="flex-1 space-y-1.5">
                      <label className="block">
                        <span className="flex justify-between text-[11px]">
                          <span>Azimuth</span>
                          <span className="tabular-nums">{curLight.azimuth}°</span>
                        </span>
                        <input
                          type="range"
                          aria-label="Key Light Azimuth"
                          min={-180}
                          max={180}
                          value={curLight.azimuth}
                          onChange={(e) => setSpherical(+e.target.value, curLight.elevation)}
                          className="w-full accent-primary"
                        />
                      </label>
                      <label className="block">
                        <span className="flex justify-between text-[11px]">
                          <span>Elevation</span>
                          <span className="tabular-nums">{curLight.elevation}°</span>
                        </span>
                        <input
                          type="range"
                          aria-label="Key Light Elevation"
                          min={-60}
                          max={85}
                          value={curLight.elevation}
                          onChange={(e) => setSpherical(curLight.azimuth, +e.target.value)}
                          className="w-full accent-primary"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                    <label className="block">
                      <span className="flex justify-between text-[10px]">
                        <span>Key</span>
                        <span>{(settings.lightIntensity ?? 2.2).toFixed(1)}</span>
                      </span>
                      <input
                        type="range"
                        aria-label="Key Light Intensity"
                        min={0}
                        max={4.5}
                        step={0.1}
                        value={settings.lightIntensity ?? 2.2}
                        onChange={(e) => setSettings((s) => ({ ...s, lightIntensity: +e.target.value }))}
                        className="w-full accent-primary"
                      />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-[10px]">
                        <span>Rim</span>
                        <span>{(settings.rimIntensity ?? 0.5).toFixed(1)}</span>
                      </span>
                      <input
                        type="range"
                        aria-label="Rim Light Intensity"
                        min={0}
                        max={3}
                        step={0.1}
                        value={settings.rimIntensity ?? 0.5}
                        onChange={(e) => setSettings((s) => ({ ...s, rimIntensity: +e.target.value }))}
                        className="w-full accent-primary"
                      />
                    </label>
                    <label className="block">
                      <span className="flex justify-between text-[10px]">
                        <span>Fill</span>
                        <span>{(settings.fillIntensity ?? 0.6).toFixed(1)}</span>
                      </span>
                      <input
                        type="range"
                        aria-label="Fill Light Intensity"
                        min={0}
                        max={1.5}
                        step={0.05}
                        value={settings.fillIntensity ?? 0.6}
                        onChange={(e) => setSettings((s) => ({ ...s, fillIntensity: +e.target.value }))}
                        className="w-full accent-primary"
                      />
                    </label>
                  </div>
                </div>
              );
            })()}
            <label className="block">
              <span className="flex justify-between">
                <span>Ink Outline Width</span>
                <span>{settings.outline}</span>
              </span>
              <input
                type="range"
                min={0}
                max={8}
                step={0.5}
                value={settings.outline}
                onChange={(e) => setSettings((s) => ({ ...s, outline: +e.target.value }))}
                className="w-full accent-primary"
              />
            </label>
            <label className="block">
              <span className="flex justify-between">
                <span>Muscle Definition Lines</span>
                <span>{(settings.muscleLines ?? 4.5) <= 0 ? "Off" : (settings.muscleLines ?? 4.5)}</span>
              </span>
              <input
                type="range"
                min={0}
                max={8}
                step={0.5}
                value={settings.muscleLines ?? 4.5}
                onChange={(e) => setSettings((s) => ({ ...s, muscleLines: +e.target.value }))}
                className="w-full accent-primary"
              />
            </label>
            <div className="flex items-center justify-between gap-2">
              <span>Ink Color</span>
              <div className="flex items-center gap-1">
                {OUTLINE_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    title={sw.label}
                    aria-label={`Ink Color ${sw.label}`}
                    onClick={() => setSettings((s) => ({ ...s, outlineColor: sw.hex }))}
                    style={{ backgroundColor: sw.hex }}
                    className={`h-5 w-5 rounded-full border ${
                      (settings.outlineColor ?? "#0d0d0d") === sw.hex
                        ? "ring-2 ring-primary ring-offset-1 border-white"
                        : "border-border"
                    }`}
                  />
                ))}
                <input
                  type="color"
                  aria-label="Custom Ink Outline Color"
                  value={settings.outlineColor ?? "#0d0d0d"}
                  onChange={(e) => setSettings((s) => ({ ...s, outlineColor: e.target.value }))}
                  className="h-5 w-6 cursor-pointer rounded-sm border border-border bg-transparent p-0"
                />
              </div>
            </div>
            <label className="block">
              <span className="flex justify-between">
                <span>Shading Tone Steps</span>
                <span>{settings.tones}</span>
              </span>
              <input
                type="range"
                min={2}
                max={6}
                value={settings.tones}
                onChange={(e) => setSettings((s) => ({ ...s, tones: +e.target.value }))}
                className="w-full accent-primary"
              />
            </label>
            <label className="block">
              <span className="flex justify-between">
                <span>Camera FOV (Foreshortening)</span>
                <span>{settings.fov ?? 35}°</span>
              </span>
              <input
                type="range"
                min={15}
                max={90}
                value={settings.fov ?? 35}
                onChange={(e) => setSettings((s) => ({ ...s, fov: +e.target.value }))}
                className="w-full accent-primary"
              />
            </label>
            <div className="flex flex-wrap gap-3 pt-1">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.mono}
                  onChange={(e) => setSettings((s) => ({ ...s, mono: e.target.checked }))}
                  className="accent-primary"
                />
                <span>Manga Monochrome</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.shadowHatch)}
                  onChange={(e) => setSettings((s) => ({ ...s, shadowHatch: e.target.checked }))}
                  className="accent-primary"
                />
                <span>Print Hatching</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.showJoints}
                  onChange={(e) => setSettings((s) => ({ ...s, showJoints: e.target.checked }))}
                  className="accent-primary"
                />
                <span>Show Rig Joints</span>
              </label>
            </div>
          </section>
          </div>
        </ResponsiveDrawer>
      </div>

      {/* Mobile / Tablet Bottom Dock (Zero hidden controls on compact viewports) */}
      {(!device.pinLeftByDefault || (activeTab === "pose" && !device.pinRightByDefault)) && (
        <div
          data-testid="studio-mobile-dock"
          className="flex items-center justify-around gap-1.5 border-t-2 border-foreground bg-card px-2 py-1.5 text-xs safe-pb shrink-0"
        >
          {!device.pinLeftByDefault && (
            <button
              type="button"
              data-testid="studio-dock-tools"
              onClick={toggleStudioLeft}
              className={`flex flex-1 items-center justify-center gap-1 rounded border px-2 py-1.5 font-semibold ${
                studioLeftOpen ? "border-foreground bg-foreground text-background" : "border-border bg-background"
              }`}
            >
              <PanelLeft className="h-3.5 w-3.5" />
              <span>{activeTab === "create" ? "Character" : "Poses & Props"}</span>
            </button>
          )}
          {activeTab === "pose" && !device.pinRightByDefault && (
            <button
              type="button"
              data-testid="studio-dock-inspector"
              onClick={toggleStudioRight}
              className={`flex flex-1 items-center justify-center gap-1 rounded border px-2 py-1.5 font-semibold ${
                studioRightOpen ? "border-foreground bg-foreground text-background" : "border-border bg-background"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Joints &amp; Ink</span>
            </button>
          )}
          {device.isPhone && activeTab === "pose" && !activeChar && (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex items-center justify-center gap-1 rounded border border-border bg-background px-2.5 py-1.5 font-semibold"
            >
              Import
            </button>
          )}
        </div>
      )}

      {/* Snapshot Modal */}
      <SnapshotModal
        isOpen={snapshotModalOpen}
        onClose={() => setSnapshotModalOpen(false)}
        snapshot={currentSnapshot}
        onReRender={(pixelRatio) => {
          if (!viewportRef.current) return;
          const res = viewportRef.current.captureSnapshot({
            pixelRatio,
            outlineThickness: settings.outline,
            outlineColor: settings.outlineColor,
          });
          if (res) setCurrentSnapshot(res);
        }}
        panels={currentPageLayout.panels}
        onAddToPanel={(panelId, dataUrl) => {
          const targetPanel =
            currentPageLayout.panels.find((p) => p.id === panelId) || currentPageLayout.panels[0];
          const bounds = getPanelPixelBounds(
            targetPanel,
            currentPageLayout.format.width,
            currentPageLayout.format.height,
            currentPageLayout.format.margin,
            currentPageLayout.format.gutter
          );
          const newEl: PlacedElement = {
            id: `el-${Date.now()}`,
            panelId: targetPanel.id,
            type: "character",
            imageUrl: dataUrl,
            x: bounds.minX + 30,
            y: bounds.minY + 30,
            width: Math.min(bounds.width * 0.75, 320),
            height: Math.min(bounds.height * 0.75, 420),
            rotation: 0,
            flipX: false,
            flipY: false,
            zIndex: currentPageLayout.elements.length + 1,
            breakout: false,
            source3d: {
              modelName,
              pose: { ...pose },
              hipsDrop,
              cameraPose,
              fov: settings.fov,
              activeActorId: activeActorMeta.id,
              cast: serializeCastForSnapshot([
                {
                  id: activeActorMeta.id,
                  characterId: activeCharId,
                  name: activeChar?.name ?? (modelName || "Figure"),
                  modelKey: activeActorMeta.modelKey,
                  position: activeActorMeta.position,
                  rotationY: activeActorMeta.rotationY,
                  pose,
                  hipsDrop,
                  face,
                  outfit,
                  props: propsList,
                  vrmExpressions,
                  visible: activeActorMeta.visible,
                  model,
                  rig,
                  vrm,
                  wardrobeAssets,
                },
                ...coActors,
              ]),
            },
          };
          saveRosterItem({
            id: `roster-${Date.now()}`,
            name: `${modelName || "Figure"} Pose`,
            role: "Posed Figure",
            previewUrl: dataUrl,
            source3d: {
              modelName,
              pose: { ...pose },
              hipsDrop,
              fov: settings.fov,
            },
          });
          handleUpdateCurrentPage({
            ...currentPageLayout,
            elements: [...currentPageLayout.elements, newEl],
          });
          setActiveTab("panels");
        }}
      />

      {/* Save Pose Preset Modal */}
      <SavePoseModal
        isOpen={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        thumbnail={poseThumbnail}
        onSave={handleSavePose}
      />
    </div>
    </>
  );
}
