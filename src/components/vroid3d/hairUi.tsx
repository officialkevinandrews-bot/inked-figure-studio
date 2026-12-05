import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  FlipHorizontal2,
  ImagePlus,
  Layers,
  Minus,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  Wind,
} from "lucide-react";
import {
  DEFAULT_SCULPTING_CAGE,
  HAIR_GROUP_COLORS,
  HAIR_GROUP_LABELS,
  type HairGroupId,
  type HairGuideConfig,
  type SculptingCageConfig,
} from "@/lib/vroid3d/hairGuides";
import {
  ANIME_HAIR_COLOR_PRESETS,
  DEFAULT_HAIR_CALIBRATION,
  HAIR_BASE_TEXTURE_LABELS,
  HAIR_HIGHLIGHT_PRESET_LABELS,
  hslToRgb,
  parseHexToRgb,
  rgbToHexString,
  rgbToHsl,
  type HairBaseTexturePreset,
  type HairColorCalibration,
  type HairHighlightPreset,
} from "@/lib/vroid3d/hairMaterials";
import {
  DEFAULT_HAIR_PHYSICS,
  type HairPhysicsState,
  type HeadMotionTestMode,
} from "@/lib/vroid3d/hairPhysics";
import {
  HAIR_PART_PRESETS,
  type HairPartPreset,
  type HairProjectState,
  type HairShapePreset,
} from "@/lib/vroid3d/hairPresets";
import type {
  HairCrossSection,
  HairStrandData,
  ProceduralHairParams,
} from "@/lib/vroid3d/hairSplineEngine";
import type { ViewportInteractionMode } from "@/lib/vroid3d/viewport";

export type HairLeftTab = "groups" | "presets";
export type HairRightTab = "shape" | "color" | "physics";

export interface DrawBrushConfig {
  width: number;
  thickness: number;
  taper: number;
  mirrorX: boolean;
  crossSection: HairCrossSection;
}

interface HairSliderProps {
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

function HairSlider({
  label,
  value,
  min,
  max,
  step,
  displayValue,
  accentClass = "accent-cyan-400",
  testId,
  onChange,
}: HairSliderProps) {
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

const HAIR_GROUPS: HairGroupId[] = ["bangs", "sides", "back", "ahoge"];

const CROSS_SECTION_LABELS: { id: HairCrossSection; label: string }[] = [
  { id: "diamond", label: "Diamond" },
  { id: "crescent", label: "Ribbon" },
  { id: "tube", label: "Tube" },
  { id: "flat", label: "Flat" },
];

/** Stylized inline SVG anime hairstyle silhouette glyph for Hairstyle Gallery cards. */
function HairStyleGlyph({ presetId, color }: { presetId: string; color: string }) {
  const fill = color || "#64748b";
  let hairPath =
    "M12 19 C12 9 20 5 24 5 C28 5 36 9 36 19 L34 28 L30 22 L28 30 L24 23 L20 30 L18 22 L14 28 Z";
  if (presetId === "preset-curtain-part") {
    hairPath =
      "M10 30 C10 10 18 5 24 5 C30 5 38 10 38 30 L34 32 C32 22 28 16 24 14 C20 16 16 22 14 32 Z";
  } else if (presetId === "preset-wolf-cut") {
    hairPath =
      "M9 36 L12 18 C13 9 19 5 24 5 C29 5 35 9 36 18 L39 36 L34 33 L32 24 L27 29 L24 21 L21 29 L16 24 L14 33 Z";
  } else if (presetId === "preset-long-straight") {
    hairPath =
      "M11 41 L12 16 C13 8 19 5 24 5 C29 5 35 8 36 16 L37 41 L32 41 L31 23 L24 21 L17 23 L16 41 Z";
  } else if (presetId === "preset-short-bob") {
    hairPath =
      "M11 31 C11 11 17 5 24 5 C31 5 37 11 37 31 C33 34 31 31 30 22 L18 22 C17 31 15 34 11 31 Z";
  } else if (presetId === "preset-twin-tails") {
    hairPath =
      "M6 39 L10 17 L13 18 C15 9 19 5 24 5 C29 5 33 9 35 18 L38 17 L42 39 L36 39 L34 22 L14 22 L12 39 Z";
  } else if (presetId === "preset-high-ponytail") {
    hairPath =
      "M13 24 C13 10 18 5 24 5 C30 5 34 9 35 17 C40 16 43 22 42 37 L36 35 C37 26 35 22 33 21 L16 22 Z";
  } else if (presetId === "preset-slicked-back") {
    hairPath = "M14 27 L13 14 C14 7 19 4 24 4 C29 4 34 7 35 14 L34 27 L31 19 L24 14 L17 19 Z";
  }
  return (
    <svg
      viewBox="0 0 48 44"
      className="h-9 w-10 shrink-0 rounded bg-[#090d16] p-1 border border-slate-800/90"
    >
      <circle cx="24" cy="23" r="8" fill="#f1cbb5" />
      <path d={hairPath} fill={fill} stroke="#e2e8f0" strokeOpacity="0.35" strokeWidth="1" />
    </svg>
  );
}

export interface HairLeftSidebarProps {
  hair: HairProjectState;
  leftTab: HairLeftTab;
  onChangeLeftTab: (tab: HairLeftTab) => void;
  selectedStrandId: string | null;
  onSelectStrand: (id: string | null) => void;
  interactionMode: ViewportInteractionMode;
  onChangeInteractionMode: (mode: ViewportInteractionMode) => void;
  onUpdateHair: (
    updater: (prev: HairProjectState) => HairProjectState,
    recordUndo?: boolean,
  ) => void;
  onConvertProceduralToEditable: (group: HairGroupId) => void;
  onRestoreExcludedGroup: (group: HairGroupId) => void;
  onDuplicateStrand: (id: string) => void;
  onDeleteStrand: (id: string) => void;
  onClearEditableStrands: () => void;
  allPresets: HairShapePreset[];
  onApplyPreset: (preset: HairShapePreset) => void;
  onApplyPartPreset?: (group: HairGroupId, part: HairPartPreset) => void;
  onSaveUserPreset: (name: string) => void;
  onRenameUserPreset: (id: string, name: string) => void;
  onDeleteUserPreset: (id: string) => void;
  onExportPresetJson: (preset: HairShapePreset) => void;
  onImportPresetJson: (raw: string) => void;
}

export function HairLeftSidebar({
  hair,
  leftTab,
  onChangeLeftTab,
  selectedStrandId,
  onSelectStrand,
  interactionMode,
  onChangeInteractionMode,
  onUpdateHair,
  onConvertProceduralToEditable,
  onRestoreExcludedGroup,
  onDuplicateStrand,
  onDeleteStrand,
  onClearEditableStrands,
  allPresets,
  onApplyPreset,
  onApplyPartPreset,
  onSaveUserPreset,
  onRenameUserPreset,
  onDeleteUserPreset,
  onExportPresetJson,
  onImportPresetJson,
}: HairLeftSidebarProps) {
  const [newPresetName, setNewPresetName] = useState("My Hairstyle");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [partGroupTab, setPartGroupTab] = useState<HairGroupId>("bangs");
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);

  const activeGroup = hair.activeGroup;
  const selectedStrand = hair.editableStrands.find((s) => s.id === selectedStrandId) ?? null;

  const updateGuide = (guideId: string, patch: Partial<HairGuideConfig>, recordUndo = false) => {
    onUpdateHair(
      (prev) => ({
        ...prev,
        guides: prev.guides.map((g) => (g.id === guideId ? { ...g, ...patch } : g)),
      }),
      recordUndo,
    );
  };

  const updateStrand = (id: string, patch: Partial<HairStrandData>, recordUndo = false) => {
    onUpdateHair(
      (prev) => ({
        ...prev,
        editableStrands: prev.editableStrands.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      }),
      recordUndo,
    );
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        if (typeof reader.result === "string") {
          onImportPresetJson(reader.result);
        }
      } catch (err) {
        setImportError(err instanceof Error ? err.message : "Invalid preset JSON");
      }
    };
    reader.readAsText(file);
  };

  return (
    <aside
      data-testid="hair-left-sidebar"
      className="w-[295px] xl:w-[315px] shrink-0 border-r border-slate-800 bg-[#121622] flex flex-col min-h-0"
    >
      <input
        ref={jsonFileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportJsonFile}
      />

      {/* Hair Outliner Tabs: Styles Gallery (first) vs Sculpt & Locks */}
      <div className="grid grid-cols-2 border-b border-slate-800 bg-[#0e121b] p-1 gap-1 shrink-0">
        {(
          [
            { id: "presets", label: "Styles", icon: Sparkles },
            { id: "groups", label: "Sculpt & Locks", icon: Layers },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            data-testid={`hair-left-tab-${id}`}
            onClick={() => onChangeLeftTab(id)}
            className={`flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-[11px] font-semibold transition-colors ${
              leftTab === id
                ? "bg-indigo-500/25 text-indigo-200 border border-indigo-400/50"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {leftTab === "groups" && (
          <>
            {/* 1. VRoid Hair Groups Hierarchy */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span>Hair Groups (Procedural)</span>
                <span className="text-slate-500">Select to sculpt</span>
              </div>
              <div className="space-y-1.5">
                {HAIR_GROUPS.map((g) => {
                  const guide = hair.guides.find((gd) => gd.group === g);
                  const proc = hair.proceduralByGroup[g];
                  const customCount = hair.editableStrands.filter((s) => s.group === g).length;
                  const poppedCount = guide
                    ? hair.excludedProceduralIds.filter((id) => id.startsWith(`proc-${guide.id}-`))
                        .length
                    : 0;
                  const active = activeGroup === g;
                  return (
                    <div
                      key={g}
                      data-testid={`hair-group-${g}`}
                      onClick={() =>
                        onUpdateHair((prev) => ({
                          ...prev,
                          activeGroup: g,
                        }))
                      }
                      className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 cursor-pointer transition-colors ${
                        active
                          ? "border-cyan-400/70 bg-cyan-500/15 text-white"
                          : "border-slate-800 bg-[#141926] text-slate-300 hover:border-slate-700"
                      }`}
                    >
                      {guide && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateGuide(guide.id, { visible: !guide.visible }, true);
                          }}
                          title={guide.visible ? "Hide group" : "Show group"}
                          className="text-slate-400 hover:text-white shrink-0"
                        >
                          {guide.visible ? (
                            <Eye className="h-3.5 w-3.5 text-cyan-400" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-slate-600" />
                          )}
                        </button>
                      )}
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: HAIR_GROUP_COLORS[g] }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold truncate">
                          {HAIR_GROUP_LABELS[g]}
                        </div>
                        <div className="text-[9px] font-mono text-slate-400">
                          {Math.max(0, proc.strandCount - poppedCount)} proc · {customCount} custom
                        </div>
                      </div>
                      {poppedCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRestoreExcludedGroup(g);
                          }}
                          title={`Restore ${poppedCount} popped procedural lock(s)`}
                          className="rounded bg-amber-500/20 border border-amber-400/40 px-1.5 py-0.5 text-[9px] font-semibold text-amber-200 hover:bg-amber-500/30"
                        >
                          +{poppedCount}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onConvertProceduralToEditable(g);
                        }}
                        disabled={proc.strandCount <= 0}
                        title={`Convert ${HAIR_GROUP_LABELS[g]} to freehand editable locks`}
                        className="rounded border border-indigo-400/40 bg-indigo-500/15 p-1 text-indigo-200 hover:bg-indigo-500/30 disabled:opacity-30"
                      >
                        <Wand2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 2. Editable / Freehand Hair Strands Hierarchy */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Editable Locks ({hair.editableStrands.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeInteractionMode(
                      interactionMode === "draw-brush" ? "select-edit" : "draw-brush",
                    )
                  }
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold border transition-colors ${
                    interactionMode === "draw-brush"
                      ? "border-cyan-400 bg-cyan-500 text-slate-950"
                      : "border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25"
                  }`}
                >
                  <Pencil className="h-3 w-3" />
                  {interactionMode === "draw-brush" ? "Drawing" : "Freehand Brush"}
                </button>
              </div>

              {hair.editableStrands.length === 0 ? (
                <div className="rounded border border-dashed border-slate-800 bg-[#141926] p-2.5 text-[10px] text-slate-400 leading-relaxed">
                  Click any hair strand directly in the 3D viewport and choose{" "}
                  <span className="text-cyan-300 font-semibold">Edit This Lock Freehand</span>, or
                  use <span className="text-cyan-300 font-semibold">Freehand Brush</span> to sketch
                  new 3D hair locks directly over the head cage.
                </div>
              ) : (
                <div className="space-y-1 max-h-[260px] overflow-y-auto pr-0.5">
                  {hair.editableStrands.map((st) => {
                    const isSel = selectedStrand?.id === st.id;
                    return (
                      <div
                        key={st.id}
                        onClick={() => {
                          onSelectStrand(st.id);
                          onUpdateHair((prev) => ({ ...prev, activeGroup: st.group }));
                        }}
                        data-testid={`editable-strand-${st.id}`}
                        className={`flex items-center gap-1.5 rounded px-2 py-1.5 cursor-pointer border text-[11px] transition-colors ${
                          isSel
                            ? "border-cyan-400/80 bg-cyan-500/20 text-white"
                            : "border-slate-800 bg-[#141926] text-slate-300 hover:border-slate-700"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateStrand(st.id, { visible: !st.visible }, true);
                          }}
                          className="text-slate-400 hover:text-white shrink-0"
                        >
                          {st.visible ? (
                            <Eye className="h-3 w-3 text-cyan-400" />
                          ) : (
                            <EyeOff className="h-3 w-3 text-slate-600" />
                          )}
                        </button>
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: HAIR_GROUP_COLORS[st.group] }}
                        />
                        <span className="truncate flex-1 font-medium">{st.name}</span>
                        {st.mirrorX && (
                          <span className="rounded bg-indigo-500/20 px-1 text-[9px] text-indigo-300">
                            2×
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateStrand(st.id);
                          }}
                          title="Duplicate lock"
                          className="text-slate-400 hover:text-cyan-300"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteStrand(st.id);
                          }}
                          title="Delete lock"
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {hair.editableStrands.length > 0 && (
                <button
                  type="button"
                  onClick={onClearEditableStrands}
                  className="w-full rounded border border-rose-500/35 bg-rose-500/10 py-1 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/20"
                >
                  Clear All Editable Locks
                </button>
              )}
            </section>
          </>
        )}

        {/* ==================== STYLES GALLERY, MIX & MATCH, AND COLORS TAB ==================== */}
        {leftTab === "presets" && (
          <>
            {/* 1. Hairstyle Gallery (8 Built-in + User Saved) */}
            <section className="space-y-2">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                <span>Hairstyle Gallery ({allPresets.length})</span>
                <span className="text-slate-500">1-Click Full Look</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {allPresets
                  .filter((p) => p.isBuiltin)
                  .map((preset) => {
                    const isActive = hair.activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`hair-preset-${preset.id}`}
                        title={preset.description}
                        onClick={() => onApplyPreset(preset)}
                        className={`flex items-center gap-2 rounded-lg border p-1.5 text-left transition-colors ${
                          isActive
                            ? "border-cyan-400 bg-cyan-500/18 text-white shadow-sm"
                            : "border-slate-800 bg-[#0f131e] text-slate-300 hover:border-slate-600"
                        }`}
                      >
                        <HairStyleGlyph presetId={preset.id} color={preset.calibration.baseColor} />
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-semibold leading-tight truncate">
                            {preset.name}
                          </div>
                          <div className="text-[9px] text-slate-400">
                            {isActive ? "Active" : "Apply"}
                          </div>
                        </div>
                      </button>
                    );
                  })}
              </div>
            </section>

            {/* 2. Mix & Match Modular Parts */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                  Mix &amp; Match Parts
                </span>
                <span className="text-[9px] text-slate-500">Swap 1 section</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {HAIR_GROUPS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    data-testid={`hair-part-tab-${g}`}
                    onClick={() => setPartGroupTab(g)}
                    className={`rounded py-1 text-[10px] font-semibold capitalize border transition-colors ${
                      partGroupTab === g
                        ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
                        : "border-slate-800 bg-[#141926] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1">
                {HAIR_PART_PRESETS[partGroupTab].map((part) => (
                  <button
                    key={part.id}
                    type="button"
                    data-testid={`hair-part-${part.id}`}
                    title={part.description}
                    onClick={() => onApplyPartPreset?.(partGroupTab, part)}
                    className="rounded border border-slate-800 bg-[#141926] px-2 py-1 text-left hover:border-cyan-400/60 hover:bg-cyan-500/10 transition-colors"
                  >
                    <div className="text-[10px] font-semibold text-slate-200 truncate">
                      {part.name}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* 3. Quick Anime Hair Colors (12 Swatches) */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                <span>Quick Anime Hair Colors</span>
                <span className="text-slate-500">Keep shape</span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {ANIME_HAIR_COLOR_PRESETS.map((sw) => {
                  const selected =
                    hair.calibration.baseColor.toLowerCase() === sw.baseColor.toLowerCase();
                  return (
                    <button
                      key={sw.id}
                      type="button"
                      title={sw.name}
                      data-testid={`hair-color-swatch-${sw.id}`}
                      onClick={() =>
                        onUpdateHair((prev) => ({
                          ...prev,
                          calibration: {
                            ...prev.calibration,
                            baseColor: sw.baseColor,
                            shadowRootColor: sw.shadowRootColor,
                            highlightColor: sw.highlightColor,
                            tipColor: sw.tipColor,
                            tipGradientStrength: sw.tipGradientStrength,
                          },
                        }))
                      }
                      className={`h-6 rounded-md border transition-transform hover:scale-105 ${
                        selected ? "border-cyan-300 ring-1 ring-cyan-400" : "border-white/20"
                      }`}
                      style={{
                        background: `linear-gradient(180deg, ${sw.shadowRootColor} 0%, ${sw.baseColor} 55%, ${sw.tipColor} 100%)`,
                      }}
                    />
                  );
                })}
              </div>
            </section>

            {/* 4. Save / Import / User Presets */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Save &amp; Share Custom Styles
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder="Preset name..."
                  className="flex-1 min-w-0 rounded border border-slate-700 bg-[#141926] px-2 py-1 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="button"
                  data-testid="save-hair-preset-btn"
                  onClick={() => onSaveUserPreset(newPresetName)}
                  className="inline-flex items-center gap-1 rounded bg-cyan-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  Save
                </button>
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => jsonFileInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800/80 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-800"
                >
                  <Upload className="h-3 w-3 text-cyan-400" />
                  Import JSON
                </button>
                {(() => {
                  const activePreset =
                    allPresets.find((p) => p.id === hair.activePresetId) ?? allPresets[0];
                  return activePreset ? (
                    <button
                      type="button"
                      onClick={() => onExportPresetJson(activePreset)}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800/80 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-800"
                    >
                      <Download className="h-3 w-3 text-indigo-300" />
                      Export Current
                    </button>
                  ) : null;
                })()}
              </div>
              {importError && <div className="text-[10px] text-rose-400">{importError}</div>}

              {allPresets
                .filter((p) => !p.isBuiltin)
                .map((preset) => {
                  const isActive = hair.activePresetId === preset.id;
                  const isRenaming = renamingId === preset.id;
                  return (
                    <div
                      key={preset.id}
                      data-testid={`hair-preset-card-${preset.id}`}
                      className={`rounded-md border p-2 space-y-1 transition-colors ${
                        isActive
                          ? "border-cyan-400/70 bg-cyan-500/12"
                          : "border-slate-800 bg-[#141926]"
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: preset.calibration.baseColor }}
                        />
                        {isRenaming ? (
                          <input
                            type="text"
                            value={renameDraft}
                            autoFocus
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                onRenameUserPreset(preset.id, renameDraft);
                                setRenamingId(null);
                              }
                            }}
                            className="flex-1 min-w-0 rounded border border-cyan-500 bg-[#0f131e] px-1.5 py-0.5 text-xs text-white"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => onApplyPreset(preset)}
                            className="flex-1 text-left text-[11px] font-semibold text-slate-100 truncate hover:text-cyan-300"
                          >
                            {preset.name}
                          </button>
                        )}
                        {isRenaming ? (
                          <button
                            type="button"
                            onClick={() => {
                              onRenameUserPreset(preset.id, renameDraft);
                              setRenamingId(null);
                            }}
                            title="Confirm rename"
                            className="rounded border border-emerald-500/50 bg-emerald-500/20 p-1 text-emerald-300"
                          >
                            <Check className="h-3 w-3" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(preset.id);
                              setRenameDraft(preset.name);
                            }}
                            title="Rename preset"
                            className="rounded border border-slate-700 bg-slate-800/70 p-1 text-slate-300 hover:text-white"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteUserPreset(preset.id)}
                          title="Delete saved preset"
                          className="rounded border border-slate-700 bg-slate-800/70 p-1 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </section>
          </>
        )}
      </div>
    </aside>
  );
}

export interface HairRightSidebarProps {
  hair: HairProjectState;
  rightTab: HairRightTab;
  onChangeRightTab: (tab: HairRightTab) => void;
  interactionMode: ViewportInteractionMode;
  selectedStrandId: string | null;
  drawBrush: DrawBrushConfig;
  onChangeDrawBrush: (patch: Partial<DrawBrushConfig>) => void;
  basePreviewCanvas: HTMLCanvasElement | null;
  highlightPreviewCanvas: HTMLCanvasElement | null;
  onUpdateHair: (
    updater: (prev: HairProjectState) => HairProjectState,
    recordUndo?: boolean,
  ) => void;
  onAddControlPoint: (strandId: string) => void;
  onRemoveControlPoint: (strandId: string) => void;
  onSmoothStrand: (strandId: string) => void;
  onDuplicateStrand: (strandId: string) => void;
  onDeleteStrand: (strandId: string) => void;
  onConvertProceduralToEditable: (group: HairGroupId) => void;
  onResetSculptingCage: () => void;
  onResetPhysics: () => void;
}

const HEAD_MOTION_MODES: { id: HeadMotionTestMode; label: string }[] = [
  { id: "still", label: "Still" },
  { id: "turn", label: "Turn" },
  { id: "nod", label: "Nod" },
  { id: "shake", label: "Shake" },
];

export function HairRightSidebar({
  hair,
  rightTab,
  onChangeRightTab,
  interactionMode,
  selectedStrandId,
  drawBrush,
  onChangeDrawBrush,
  basePreviewCanvas,
  highlightPreviewCanvas,
  onUpdateHair,
  onAddControlPoint,
  onRemoveControlPoint,
  onSmoothStrand,
  onDuplicateStrand,
  onDeleteStrand,
  onConvertProceduralToEditable,
  onResetSculptingCage,
  onResetPhysics,
}: HairRightSidebarProps) {
  const [colorTab, setColorTab] = useState<"hsl" | "rgb">("hsl");
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);
  const isAdvancedOpen =
    advancedOpen || interactionMode === "guide-sculpt" || interactionMode === "draw-brush";

  const baseThumbRef = useRef<HTMLCanvasElement | null>(null);
  const hlThumbRef = useRef<HTMLCanvasElement | null>(null);
  const baseImgInputRef = useRef<HTMLInputElement | null>(null);
  const hlImgInputRef = useRef<HTMLInputElement | null>(null);

  const cal = hair.calibration;
  const phys = hair.physics;
  const activeGroup = hair.activeGroup;
  const activeGuide = hair.guides.find((g) => g.group === activeGroup) ?? hair.guides[0];
  const procParams = hair.proceduralByGroup[activeGroup];
  const selectedStrand = hair.editableStrands.find((s) => s.id === selectedStrandId) ?? null;

  const baseRgb = parseHexToRgb(cal.baseColor);
  const baseHsl = rgbToHsl(baseRgb.r, baseRgb.g, baseRgb.b);

  // Paint compact Base & Highlight texture thumbnails whenever calibration or active tab changes
  useEffect(() => {
    if (rightTab !== "color") return;
    if (baseThumbRef.current && basePreviewCanvas) {
      const ctx = baseThumbRef.current.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, 96, 64);
        ctx.drawImage(basePreviewCanvas, 0, 0, 96, 64);
      }
    }
    if (hlThumbRef.current && highlightPreviewCanvas) {
      const ctx = hlThumbRef.current.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, 96, 64);
        ctx.drawImage(highlightPreviewCanvas, 0, 0, 96, 64);
      }
    }
  }, [rightTab, cal, basePreviewCanvas, highlightPreviewCanvas]);

  const updateCal = (patch: Partial<HairColorCalibration>) => {
    onUpdateHair((prev) => ({
      ...prev,
      calibration: { ...prev.calibration, ...patch },
    }));
  };

  const updatePhys = (patch: Partial<HairPhysicsState>) => {
    onUpdateHair((prev) => ({
      ...prev,
      physics: { ...prev.physics, ...patch },
    }));
  };

  const updateStrand = (id: string, patch: Partial<HairStrandData>) => {
    onUpdateHair((prev) => ({
      ...prev,
      editableStrands: prev.editableStrands.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const updateGuide = (guideId: string, patch: Partial<HairGuideConfig>) => {
    onUpdateHair((prev) => ({
      ...prev,
      guides: prev.guides.map((g) => (g.id === guideId ? { ...g, ...patch } : g)),
    }));
  };

  const updateProc = (group: HairGroupId, patch: Partial<ProceduralHairParams>) => {
    onUpdateHair((prev) => ({
      ...prev,
      proceduralByGroup: {
        ...prev.proceduralByGroup,
        [group]: { ...prev.proceduralByGroup[group], ...patch },
      },
    }));
  };

  const updateCage = (patch: Partial<SculptingCageConfig>) => {
    onUpdateHair((prev) => ({
      ...prev,
      sculptingCage: { ...prev.sculptingCage, ...patch },
    }));
  };

  const handleUploadTexture = (
    target: "base" | "highlight",
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      if (target === "base") {
        updateCal({ customBaseImageDataUrl: reader.result });
      } else {
        updateCal({ customHighlightImageDataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside
      data-testid="hair-right-sidebar"
      className="w-[305px] xl:w-[330px] shrink-0 border-l border-slate-800 bg-[#121622] flex flex-col min-h-0"
    >
      <input
        ref={baseImgInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        className="hidden"
        onChange={(e) => handleUploadTexture("base", e)}
      />
      <input
        ref={hlImgInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg"
        className="hidden"
        onChange={(e) => handleUploadTexture("highlight", e)}
      />

      {/* Right Hair Inspector Tab Switcher */}
      <div className="grid grid-cols-3 border-b border-slate-800 bg-[#0e121b] p-1 gap-1 shrink-0">
        {(
          [
            { id: "shape", label: "Shape", icon: Sliders },
            { id: "color", label: "Color", icon: Palette },
            { id: "physics", label: "Physics", icon: Wind },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            data-testid={`hair-right-tab-${id}`}
            onClick={() => onChangeRightTab(id)}
            className={`flex items-center justify-center gap-1 rounded px-2 py-1.5 text-[11px] font-semibold transition-colors ${
              rightTab === id
                ? "bg-cyan-500/20 text-cyan-200 border border-cyan-500/45"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* ==================== TAB 1: SHAPE, STRAND, BRUSH & GUIDE SLIDERS ==================== */}
        {rightTab === "shape" && (
          <>
            {/* Always-visible Quick Hair Shaping Card */}
            <section className="rounded-lg border border-slate-800 bg-[#0e1320] p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: HAIR_GROUP_COLORS[activeGroup] }}
                  />
                  Quick Shaping: {HAIR_GROUP_LABELS[activeGroup]}
                </span>
                <button
                  type="button"
                  onClick={onResetSculptingCage}
                  className="text-[10px] text-slate-400 hover:text-cyan-300"
                >
                  Reset Volume
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <HairSlider
                  label="Global Volume"
                  value={hair.sculptingCage.radialOffset}
                  min={0.04}
                  max={0.42}
                  step={0.01}
                  accentClass="accent-cyan-400"
                  onChange={(v) => updateCage({ radialOffset: v })}
                />
                <HairSlider
                  label="Global Length"
                  value={hair.sculptingCage.length}
                  min={0.4}
                  max={2.0}
                  step={0.02}
                  accentClass="accent-cyan-400"
                  onChange={(v) => updateCage({ length: v })}
                />
                <HairSlider
                  label="Lock Fullness"
                  value={procParams.width}
                  min={0.05}
                  max={0.36}
                  step={0.005}
                  accentClass="accent-indigo-400"
                  onChange={(v) => updateProc(activeGroup, { width: v })}
                />
                <HairSlider
                  label="Wave / Curl"
                  value={procParams.curlAmplitude}
                  min={0}
                  max={0.16}
                  step={0.005}
                  accentClass="accent-indigo-400"
                  onChange={(v) => updateProc(activeGroup, { curlAmplitude: v })}
                />
              </div>
              <HairSlider
                label="Tip Sharpness"
                value={procParams.taper}
                min={0.2}
                max={1.0}
                step={0.02}
                displayValue={`${Math.round(procParams.taper * 100)}%`}
                accentClass="accent-indigo-400"
                onChange={(v) => updateProc(activeGroup, { taper: v })}
              />
            </section>

            {/* Context Card A: Selected Editable Strand Inspector */}
            {selectedStrand && (
              <section
                data-testid="selected-strand-inspector"
                className="rounded-lg border border-cyan-500/45 bg-[#0f1626] p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-1.5">
                    <Scissors className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                    <span className="text-xs font-semibold text-white truncate">
                      {selectedStrand.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateStrand(selectedStrand.id, { mirrorX: !selectedStrand.mirrorX })
                    }
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold border ${
                      selectedStrand.mirrorX
                        ? "border-indigo-400/60 bg-indigo-500/25 text-indigo-200"
                        : "border-slate-700 bg-slate-800 text-slate-400"
                    }`}
                  >
                    <FlipHorizontal2 className="h-3 w-3" />
                    {selectedStrand.mirrorX ? "Mirror X" : "Single"}
                  </button>
                </div>

                {/* Hair Group & Cross-Section */}
                <div className="grid grid-cols-4 gap-1">
                  {HAIR_GROUPS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => updateStrand(selectedStrand.id, { group: g })}
                      className={`rounded py-0.5 text-[10px] font-semibold border capitalize ${
                        selectedStrand.group === g
                          ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
                          : "border-slate-800 bg-[#141926] text-slate-400"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {CROSS_SECTION_LABELS.map((cs) => (
                    <button
                      key={cs.id}
                      type="button"
                      onClick={() => updateStrand(selectedStrand.id, { crossSection: cs.id })}
                      className={`rounded py-1 text-[10px] font-semibold border ${
                        selectedStrand.crossSection === cs.id
                          ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
                          : "border-slate-800 bg-[#141926] text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {cs.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <HairSlider
                    label="Width"
                    value={selectedStrand.width}
                    min={0.04}
                    max={0.4}
                    step={0.005}
                    testId="selected-strand-width"
                    onChange={(v) => updateStrand(selectedStrand.id, { width: v })}
                  />
                  <HairSlider
                    label="Thickness"
                    value={selectedStrand.thickness}
                    min={0.015}
                    max={0.2}
                    step={0.005}
                    onChange={(v) => updateStrand(selectedStrand.id, { thickness: v })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <HairSlider
                    label="Tip Taper"
                    value={selectedStrand.taper}
                    min={0.15}
                    max={1}
                    step={0.02}
                    displayValue={`${Math.round(selectedStrand.taper * 100)}%`}
                    onChange={(v) => updateStrand(selectedStrand.id, { taper: v })}
                  />
                  <HairSlider
                    label="Axial Twist"
                    value={selectedStrand.twistDeg}
                    min={-180}
                    max={180}
                    step={2}
                    displayValue={`${Math.round(selectedStrand.twistDeg)}°`}
                    onChange={(v) => updateStrand(selectedStrand.id, { twistDeg: v })}
                  />
                </div>

                {/* Spline Point Ops */}
                <div className="flex items-center gap-1 pt-1 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => onAddControlPoint(selectedStrand.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    <Plus className="h-3 w-3 text-cyan-400" />
                    Point ({selectedStrand.points.length})
                  </button>
                  <button
                    type="button"
                    disabled={selectedStrand.points.length <= 3}
                    onClick={() => onRemoveControlPoint(selectedStrand.id)}
                    className="inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-35"
                  >
                    <Minus className="h-3 w-3 text-amber-300" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSmoothStrand(selectedStrand.id)}
                    className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-cyan-200 hover:bg-slate-700"
                  >
                    Smooth
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateStrand(selectedStrand.id)}
                    title="Duplicate strand"
                    className="rounded border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:text-cyan-300"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteStrand(selectedStrand.id)}
                    title="Delete strand"
                    className="rounded border border-rose-500/40 bg-rose-500/15 p-1 text-rose-200 hover:bg-rose-500/25"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </section>
            )}

            {/* Collapsible Advanced Guide, Brush & 360° Cage */}
            <button
              type="button"
              data-testid="toggle-advanced-hair-guide"
              onClick={() => setAdvancedOpen((o) => !o)}
              className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-[#141926] px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-300 hover:text-white"
            >
              <span>Advanced Guide &amp; 360° Cage</span>
              {isAdvancedOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-cyan-400" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              )}
            </button>

            {isAdvancedOpen && (
              <>
                {/* Context Card B: Freehand 3D Brush + 360 Guide Cage */}
                {(interactionMode === "draw-brush" || interactionMode === "guide-sculpt") && (
                  <section className="rounded-lg border border-indigo-500/40 bg-[#0f131e] p-3 space-y-2.5">
                    {interactionMode === "draw-brush" && (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                            Freehand 3D Hair Brush
                          </span>
                          <label className="inline-flex items-center gap-1 text-[10px] text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={drawBrush.mirrorX}
                              onChange={(e) => onChangeDrawBrush({ mirrorX: e.target.checked })}
                              className="h-3 w-3 accent-cyan-400"
                            />
                            Mirror X
                          </label>
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {CROSS_SECTION_LABELS.map((cs) => (
                            <button
                              key={cs.id}
                              type="button"
                              onClick={() => onChangeDrawBrush({ crossSection: cs.id })}
                              className={`rounded py-1 text-[10px] font-semibold border ${
                                drawBrush.crossSection === cs.id
                                  ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
                                  : "border-slate-800 bg-[#141926] text-slate-400"
                              }`}
                            >
                              {cs.label}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <HairSlider
                            label="Brush Width"
                            value={drawBrush.width}
                            min={0.05}
                            max={0.36}
                            step={0.005}
                            onChange={(v) => onChangeDrawBrush({ width: v })}
                          />
                          <HairSlider
                            label="Depth"
                            value={drawBrush.thickness}
                            min={0.02}
                            max={0.18}
                            step={0.005}
                            onChange={(v) => onChangeDrawBrush({ thickness: v })}
                          />
                        </div>
                        <HairSlider
                          label="Tip Taper"
                          value={drawBrush.taper}
                          min={0.2}
                          max={1}
                          step={0.02}
                          displayValue={`${Math.round(drawBrush.taper * 100)}%`}
                          onChange={(v) => onChangeDrawBrush({ taper: v })}
                        />
                      </>
                    )}

                    <div className="pt-1 border-t border-slate-800/80 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                          360° VRoid Guide Cage
                        </span>
                        <button
                          type="button"
                          onClick={onResetSculptingCage}
                          className="text-[10px] text-slate-400 hover:text-cyan-300"
                        >
                          Reset Cage
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <HairSlider
                          label="Cage Offset"
                          value={hair.sculptingCage.radialOffset}
                          min={0.04}
                          max={0.42}
                          step={0.01}
                          accentClass="accent-indigo-400"
                          onChange={(v) => updateCage({ radialOffset: v })}
                        />
                        <HairSlider
                          label="Crown Height"
                          value={hair.sculptingCage.heightOffset}
                          min={-0.3}
                          max={0.3}
                          step={0.01}
                          accentClass="accent-indigo-400"
                          onChange={(v) => updateCage({ heightOffset: v })}
                        />
                        <HairSlider
                          label="Drape Length"
                          value={hair.sculptingCage.length}
                          min={0.4}
                          max={2.0}
                          step={0.02}
                          accentClass="accent-indigo-400"
                          onChange={(v) => updateCage({ length: v })}
                        />
                        <HairSlider
                          label="Hem Flare"
                          value={hair.sculptingCage.flare}
                          min={-0.25}
                          max={0.45}
                          step={0.01}
                          accentClass="accent-indigo-400"
                          onChange={(v) => updateCage({ flare: v })}
                        />
                      </div>
                      <HairSlider
                        label="Hem Inward Curve"
                        value={hair.sculptingCage.curveInward}
                        min={-0.3}
                        max={0.5}
                        step={0.01}
                        accentClass="accent-indigo-400"
                        onChange={(v) => updateCage({ curveInward: v })}
                      />
                      {hair.sculptingCage.length === DEFAULT_SCULPTING_CAGE.length &&
                        interactionMode === "guide-sculpt" && (
                          <p className="text-[10px] text-slate-400">
                            Drag any glowing cyan/amber sphere on the 3D cage or guide spline
                            directly!
                          </p>
                        )}
                    </div>
                  </section>
                )}

                {/* Context Card C: Active Procedural Group Guide & Parameters */}
                {activeGuide && (
                  <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: HAIR_GROUP_COLORS[activeGroup] }}
                        />
                        {HAIR_GROUP_LABELS[activeGroup]} Guide
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateGuide(activeGuide.id, { mirrorX: !activeGuide.mirrorX })
                        }
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          activeGuide.mirrorX
                            ? "bg-indigo-500/25 text-indigo-200"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        <FlipHorizontal2 className="h-3 w-3" />
                        {activeGuide.mirrorX ? "Mirror X" : "1-Side"}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <HairSlider
                        label="Guide Height"
                        value={activeGuide.height}
                        min={-0.35}
                        max={0.35}
                        step={0.01}
                        displayValue={`${activeGuide.height >= 0 ? "+" : ""}${activeGuide.height.toFixed(2)}`}
                        onChange={(v) => updateGuide(activeGuide.id, { height: v })}
                      />
                      <HairSlider
                        label="Radial Offset"
                        value={activeGuide.radialOffset}
                        min={0.02}
                        max={0.42}
                        step={0.01}
                        onChange={(v) => updateGuide(activeGuide.id, { radialOffset: v })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <HairSlider
                        label="Fit-to-Head"
                        value={activeGuide.fitToHead}
                        min={0}
                        max={1}
                        step={0.02}
                        displayValue={`${Math.round(activeGuide.fitToHead * 100)}%`}
                        onChange={(v) => updateGuide(activeGuide.id, { fitToHead: v })}
                      />
                      <HairSlider
                        label="Hair Length"
                        value={activeGuide.length}
                        min={0.4}
                        max={2.4}
                        step={0.02}
                        displayValue={`${Math.round(activeGuide.length * 100)}%`}
                        testId="guide-length-slider"
                        onChange={(v) => updateGuide(activeGuide.id, { length: v })}
                      />
                    </div>

                    {/* Procedural Generator Sub-Sliders */}
                    <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
                      <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        <span>Procedural Strands</span>
                        <span className="font-mono">{procParams.strandCount} locks</span>
                      </div>

                      <div className="grid grid-cols-4 gap-1">
                        {CROSS_SECTION_LABELS.map((cs) => (
                          <button
                            key={cs.id}
                            type="button"
                            onClick={() => updateProc(activeGroup, { crossSection: cs.id })}
                            className={`rounded py-1 text-[10px] font-semibold border transition-colors ${
                              procParams.crossSection === cs.id
                                ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
                                : "border-slate-800 bg-[#141926] text-slate-400 hover:text-slate-200"
                            }`}
                          >
                            {cs.label}
                          </button>
                        ))}
                      </div>

                      <HairSlider
                        label="Strand Count"
                        value={procParams.strandCount}
                        min={0}
                        max={26}
                        step={1}
                        displayValue={`${procParams.strandCount}`}
                        testId="proc-strand-count"
                        onChange={(v) => updateProc(activeGroup, { strandCount: Math.round(v) })}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <HairSlider
                          label="Width"
                          value={procParams.width}
                          min={0.05}
                          max={0.36}
                          step={0.005}
                          onChange={(v) => updateProc(activeGroup, { width: v })}
                        />
                        <HairSlider
                          label="Thickness"
                          value={procParams.thickness}
                          min={0.02}
                          max={0.18}
                          step={0.005}
                          onChange={(v) => updateProc(activeGroup, { thickness: v })}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <HairSlider
                          label="Tip Taper"
                          value={procParams.taper}
                          min={0.2}
                          max={1.0}
                          step={0.02}
                          displayValue={`${Math.round(procParams.taper * 100)}%`}
                          onChange={(v) => updateProc(activeGroup, { taper: v })}
                        />
                        <HairSlider
                          label="Axial Twist"
                          value={procParams.twistDeg}
                          min={-120}
                          max={120}
                          step={2}
                          displayValue={`${Math.round(procParams.twistDeg)}°`}
                          onChange={(v) => updateProc(activeGroup, { twistDeg: v })}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <HairSlider
                          label="Wave / Curl"
                          value={procParams.curlAmplitude}
                          min={0}
                          max={0.16}
                          step={0.005}
                          onChange={(v) => updateProc(activeGroup, { curlAmplitude: v })}
                        />
                        <HairSlider
                          label="Clumping"
                          value={procParams.clumping}
                          min={0}
                          max={0.95}
                          step={0.02}
                          onChange={(v) => updateProc(activeGroup, { clumping: v })}
                        />
                      </div>

                      <button
                        type="button"
                        data-testid="convert-proc-strands-btn"
                        disabled={procParams.strandCount <= 0}
                        onClick={() => onConvertProceduralToEditable(activeGroup)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded border border-indigo-400/50 bg-indigo-500/20 py-1.5 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-500/30 disabled:opacity-35 transition-colors"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        Convert All {HAIR_GROUP_LABELS[activeGroup]} to Editable
                      </button>
                    </div>
                  </section>
                )}
              </>
            )}
          </>
        )}

        {/* ==================== TAB 2: BASE + HIGHLIGHT COLOR & TEXTURE ==================== */}
        {rightTab === "color" && (
          <>
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-3 space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                <Palette className="h-3.5 w-3.5" />
                Anime Color Palette &amp; Texture
              </div>

              <div className="grid grid-cols-6 gap-1.5">
                {ANIME_HAIR_COLOR_PRESETS.map((sw) => {
                  const selected = cal.baseColor.toLowerCase() === sw.baseColor.toLowerCase();
                  return (
                    <button
                      key={sw.id}
                      type="button"
                      title={sw.name}
                      onClick={() =>
                        updateCal({
                          baseColor: sw.baseColor,
                          shadowRootColor: sw.shadowRootColor,
                          highlightColor: sw.highlightColor,
                          tipColor: sw.tipColor,
                          tipGradientStrength: sw.tipGradientStrength,
                        })
                      }
                      className={`h-6 rounded-md border transition-transform hover:scale-105 ${
                        selected ? "border-cyan-300 ring-1 ring-cyan-400" : "border-white/20"
                      }`}
                      style={{
                        background: `linear-gradient(180deg, ${sw.shadowRootColor} 0%, ${sw.baseColor} 55%, ${sw.tipColor} 100%)`,
                      }}
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Base Texture</span>
                    <button
                      type="button"
                      onClick={() => baseImgInputRef.current?.click()}
                      className="text-cyan-300 hover:underline inline-flex items-center gap-0.5"
                    >
                      <ImagePlus className="h-2.5 w-2.5" /> PNG
                    </button>
                  </div>
                  <canvas
                    ref={baseThumbRef}
                    width={96}
                    height={64}
                    className="w-full h-12 rounded border border-slate-700 bg-[#090c12]"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Highlight Map</span>
                    <button
                      type="button"
                      onClick={() => hlImgInputRef.current?.click()}
                      className="text-amber-300 hover:underline inline-flex items-center gap-0.5"
                    >
                      <ImagePlus className="h-2.5 w-2.5" /> PNG
                    </button>
                  </div>
                  <canvas
                    ref={hlThumbRef}
                    width={96}
                    height={64}
                    className="w-full h-12 rounded border border-slate-700 bg-[#090c12]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1">
                {(Object.keys(HAIR_BASE_TEXTURE_LABELS) as HairBaseTexturePreset[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      updateCal({ baseTexturePreset: key, customBaseImageDataUrl: undefined })
                    }
                    className={`rounded px-2 py-1 text-[10px] font-semibold border truncate ${
                      cal.baseTexturePreset === key && !cal.customBaseImageDataUrl
                        ? "border-cyan-400/70 bg-cyan-500/20 text-cyan-200"
                        : "border-slate-800 bg-[#141926] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {HAIR_BASE_TEXTURE_LABELS[key]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <label className="flex-1 flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2 py-1 text-[11px]">
                  <span className="text-slate-300 font-medium">Base Color</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-slate-400 uppercase">
                      {cal.baseColor}
                    </span>
                    <input
                      type="color"
                      data-testid="hair-base-color-picker"
                      value={cal.baseColor}
                      onChange={(e) => updateCal({ baseColor: e.target.value })}
                      className="h-5 w-7 cursor-pointer rounded bg-transparent border-0"
                    />
                  </div>
                </label>

                <div className="flex rounded border border-slate-700 bg-[#0b0f17] p-0.5 text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setColorTab("hsl")}
                    className={`rounded-xs px-1.5 py-0.5 ${
                      colorTab === "hsl" ? "bg-cyan-500 text-slate-950" : "text-slate-400"
                    }`}
                  >
                    HSL
                  </button>
                  <button
                    type="button"
                    onClick={() => setColorTab("rgb")}
                    className={`rounded-xs px-1.5 py-0.5 ${
                      colorTab === "rgb" ? "bg-cyan-500 text-slate-950" : "text-slate-400"
                    }`}
                  >
                    RGB
                  </button>
                </div>
              </div>

              {colorTab === "hsl" ? (
                <div className="space-y-2">
                  <HairSlider
                    label="Hue"
                    value={baseHsl.h}
                    min={0}
                    max={360}
                    step={1}
                    displayValue={`${baseHsl.h}°`}
                    onChange={(h) => {
                      const rgb = hslToRgb(h, baseHsl.s, baseHsl.l);
                      updateCal({ baseColor: rgbToHexString(rgb.r, rgb.g, rgb.b) });
                    }}
                  />
                  <HairSlider
                    label="Saturation"
                    value={baseHsl.s}
                    min={0}
                    max={100}
                    step={1}
                    displayValue={`${baseHsl.s}%`}
                    onChange={(s) => {
                      const rgb = hslToRgb(baseHsl.h, s, baseHsl.l);
                      updateCal({ baseColor: rgbToHexString(rgb.r, rgb.g, rgb.b) });
                    }}
                  />
                  <HairSlider
                    label="Lightness"
                    value={baseHsl.l}
                    min={5}
                    max={92}
                    step={1}
                    displayValue={`${baseHsl.l}%`}
                    onChange={(l) => {
                      const rgb = hslToRgb(baseHsl.h, baseHsl.s, l);
                      updateCal({ baseColor: rgbToHexString(rgb.r, rgb.g, rgb.b) });
                    }}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <HairSlider
                    label="Red"
                    value={baseRgb.r}
                    min={0}
                    max={255}
                    step={1}
                    accentClass="accent-rose-400"
                    displayValue={`${baseRgb.r}`}
                    onChange={(r) =>
                      updateCal({ baseColor: rgbToHexString(r, baseRgb.g, baseRgb.b) })
                    }
                  />
                  <HairSlider
                    label="Green"
                    value={baseRgb.g}
                    min={0}
                    max={255}
                    step={1}
                    accentClass="accent-emerald-400"
                    displayValue={`${baseRgb.g}`}
                    onChange={(g) =>
                      updateCal({ baseColor: rgbToHexString(baseRgb.r, g, baseRgb.b) })
                    }
                  />
                  <HairSlider
                    label="Blue"
                    value={baseRgb.b}
                    min={0}
                    max={255}
                    step={1}
                    accentClass="accent-sky-400"
                    displayValue={`${baseRgb.b}`}
                    onChange={(b) =>
                      updateCal({ baseColor: rgbToHexString(baseRgb.r, baseRgb.g, b) })
                    }
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/80">
                <HairSlider
                  label="Brightness"
                  value={cal.baseBrightness}
                  min={-0.35}
                  max={0.35}
                  step={0.01}
                  onChange={(v) => updateCal({ baseBrightness: v })}
                />
                <HairSlider
                  label="Contrast"
                  value={cal.baseContrast}
                  min={-0.35}
                  max={0.45}
                  step={0.01}
                  onChange={(v) => updateCal({ baseContrast: v })}
                />
              </div>

              <div className="flex items-center gap-2 pt-1 border-t border-slate-800/80">
                <label className="flex-1 flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2 py-1 text-[11px]">
                  <span className="text-slate-300">Root Shadow</span>
                  <input
                    type="color"
                    value={cal.shadowRootColor}
                    onChange={(e) => updateCal({ shadowRootColor: e.target.value })}
                    className="h-5 w-7 cursor-pointer rounded bg-transparent border-0"
                  />
                </label>

                <label className="inline-flex items-center gap-1.5 rounded border border-slate-800 bg-[#151b2a] px-2 py-1 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hair.showScalpCap}
                    onChange={(e) =>
                      onUpdateHair((prev) => ({ ...prev, showScalpCap: e.target.checked }))
                    }
                    className="h-3.5 w-3.5 accent-cyan-400"
                  />
                  Scalp Cap
                </label>
              </div>

              <HairSlider
                label="Root Shadow Depth"
                value={cal.rootShadowStrength}
                min={0}
                max={1}
                step={0.02}
                displayValue={`${Math.round(cal.rootShadowStrength * 100)}%`}
                onChange={(v) => updateCal({ rootShadowStrength: v })}
              />

              <div className="flex items-center gap-2 pt-1 border-t border-slate-800/80">
                <label className="flex-1 flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2 py-1 text-[11px]">
                  <span className="text-slate-300">Tip Ombre Color</span>
                  <input
                    type="color"
                    value={cal.tipColor ?? DEFAULT_HAIR_CALIBRATION.tipColor ?? "#3b5280"}
                    onChange={(e) => updateCal({ tipColor: e.target.value })}
                    className="h-5 w-7 cursor-pointer rounded bg-transparent border-0"
                  />
                </label>
              </div>
              <HairSlider
                label="Tip Ombre Blend"
                value={cal.tipGradientStrength ?? 0.25}
                min={0}
                max={1}
                step={0.02}
                displayValue={`${Math.round((cal.tipGradientStrength ?? 0.25) * 100)}%`}
                testId="hair-tip-ombre-blend"
                onChange={(v) => updateCal({ tipGradientStrength: v })}
              />
            </section>

            {/* Hair Highlight Calibration */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-3 space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Highlight Calibration
              </div>

              <div className="grid grid-cols-2 gap-1">
                {(Object.keys(HAIR_HIGHLIGHT_PRESET_LABELS) as HairHighlightPreset[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      updateCal({ highlightPreset: key, customHighlightImageDataUrl: undefined })
                    }
                    className={`rounded px-2 py-1 text-[10px] font-semibold border truncate ${
                      cal.highlightPreset === key && !cal.customHighlightImageDataUrl
                        ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                        : "border-slate-800 bg-[#141926] text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {HAIR_HIGHLIGHT_PRESET_LABELS[key]}
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2.5 py-1 text-[11px]">
                <span className="text-slate-300 font-medium">Highlight Color</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-slate-400 uppercase">
                    {cal.highlightColor}
                  </span>
                  <input
                    type="color"
                    data-testid="hair-highlight-color-picker"
                    value={cal.highlightColor}
                    onChange={(e) => updateCal({ highlightColor: e.target.value })}
                    className="h-5 w-7 cursor-pointer rounded bg-transparent border-0"
                  />
                </div>
              </label>

              <HairSlider
                label="Highlight Intensity"
                value={cal.highlightIntensity}
                min={0}
                max={1.4}
                step={0.02}
                accentClass="accent-amber-400"
                onChange={(v) => updateCal({ highlightIntensity: v })}
              />
              <div className="grid grid-cols-2 gap-2">
                <HairSlider
                  label="Position"
                  value={cal.highlightPosition}
                  min={0.12}
                  max={0.85}
                  step={0.01}
                  accentClass="accent-amber-400"
                  onChange={(v) => updateCal({ highlightPosition: v })}
                />
                <HairSlider
                  label="Band Width"
                  value={cal.highlightWidth}
                  min={0.05}
                  max={0.4}
                  step={0.01}
                  accentClass="accent-amber-400"
                  onChange={(v) => updateCal({ highlightWidth: v })}
                />
              </div>
              <HairSlider
                label="Strand Opacity"
                value={cal.strandOpacity}
                min={0.25}
                max={1}
                step={0.02}
                accentClass="accent-cyan-400"
                displayValue={`${Math.round(cal.strandOpacity * 100)}%`}
                onChange={(v) => updateCal({ strandOpacity: v })}
              />
            </section>
          </>
        )}

        {/* ==================== TAB 3: SPRING & WIND PHYSICS ==================== */}
        {rightTab === "physics" && (
          <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-3 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Wind className="h-3.5 w-3.5" />
              Spring & Wind Physics
            </div>

            <div className="flex items-center gap-1.5">
              <label className="inline-flex items-center gap-1.5 rounded border border-slate-800 bg-[#151b2a] px-2 py-1 text-[10px] font-semibold text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={phys.enabled}
                  onChange={(e) => updatePhys({ enabled: e.target.checked })}
                  className="h-3.5 w-3.5 accent-emerald-400"
                />
                Sim On
              </label>

              <button
                type="button"
                data-testid="hair-physics-pause-btn"
                onClick={() => updatePhys({ paused: !phys.paused })}
                className={`flex-1 inline-flex items-center justify-center gap-1 rounded border py-1 text-[10px] font-semibold ${
                  phys.paused
                    ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                    : "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                }`}
              >
                {phys.paused ? (
                  <>
                    <Play className="h-3 w-3" /> Resume
                  </>
                ) : (
                  <>
                    <Pause className="h-3 w-3" /> Pause
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="hair-physics-reset-btn"
                onClick={() => {
                  onResetPhysics();
                  updatePhys({
                    headMotionMode: "still",
                    manualHeadYawDeg: 0,
                    manualHeadPitchDeg: 0,
                  });
                }}
                title="Snap hair back to rest shape"
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <HairSlider
                label="Gravity"
                value={phys.gravity}
                min={0}
                max={1.2}
                step={0.02}
                accentClass="accent-emerald-400"
                onChange={(v) => updatePhys({ gravity: v })}
              />
              <HairSlider
                label="Stiffness"
                value={phys.stiffness}
                min={0.15}
                max={1.0}
                step={0.02}
                accentClass="accent-emerald-400"
                onChange={(v) => updatePhys({ stiffness: v })}
              />
            </div>

            <HairSlider
              label="Damping"
              value={phys.damping}
              min={0.5}
              max={0.98}
              step={0.01}
              accentClass="accent-emerald-400"
              onChange={(v) => updatePhys({ damping: v })}
            />

            <div className="grid grid-cols-2 gap-2">
              <HairSlider
                label="Wind Strength"
                value={phys.windStrength}
                min={0}
                max={1.2}
                step={0.02}
                accentClass="accent-sky-400"
                testId="hair-wind-strength"
                onChange={(v) => updatePhys({ windStrength: v })}
              />
              <HairSlider
                label="Wind Dir"
                value={phys.windDirectionDeg}
                min={-180}
                max={180}
                step={5}
                accentClass="accent-sky-400"
                displayValue={`${Math.round(phys.windDirectionDeg)}°`}
                onChange={(v) => updatePhys({ windDirectionDeg: v })}
              />
            </div>

            <HairSlider
              label="Head-Motion Response"
              value={phys.headResponsiveness}
              min={0}
              max={1.5}
              step={0.05}
              accentClass="accent-emerald-400"
              onChange={(v) => updatePhys({ headResponsiveness: v })}
            />

            <div className="pt-2 border-t border-slate-800/80 space-y-2">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                <span className="flex items-center gap-1">
                  <Activity className="h-3 w-3 text-cyan-400" /> Head Motion Test
                </span>
                <button
                  type="button"
                  onClick={() => updatePhys({ ...DEFAULT_HAIR_PHYSICS })}
                  className="text-slate-400 hover:text-cyan-300"
                >
                  Defaults
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {HEAD_MOTION_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-testid={`head-motion-${m.id}`}
                    onClick={() => updatePhys({ headMotionMode: m.id })}
                    className={`rounded py-1 text-[10px] font-semibold border transition-colors ${
                      phys.headMotionMode === m.id
                        ? "border-cyan-400 bg-cyan-500 text-slate-950"
                        : "border-slate-800 bg-[#141926] text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <HairSlider
                  label="Test Yaw"
                  value={phys.manualHeadYawDeg}
                  min={-45}
                  max={45}
                  step={1}
                  displayValue={`${Math.round(phys.manualHeadYawDeg)}°`}
                  testId="head-test-yaw"
                  onChange={(v) => updatePhys({ manualHeadYawDeg: v })}
                />
                <HairSlider
                  label="Test Pitch"
                  value={phys.manualHeadPitchDeg}
                  min={-30}
                  max={30}
                  step={1}
                  displayValue={`${Math.round(phys.manualHeadPitchDeg)}°`}
                  testId="head-test-pitch"
                  onChange={(v) => updatePhys({ manualHeadPitchDeg: v })}
                />
              </div>
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
