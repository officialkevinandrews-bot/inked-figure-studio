import React, { useRef, useState } from "react";
import {
  Check,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FolderOpen,
  Glasses,
  Layers,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Send,
  Shirt,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  BODY_CULL_REGIONS,
  BODY_CULL_REGION_LABELS,
  type BodyCullRegion,
  type MeshCullingState,
  type MeshCullingStats,
} from "@/lib/vroid3d/meshCulling";
import {
  BUILTIN_OUTFIT_ITEMS,
  BUILTIN_OUTFIT_SETS,
  type EquippedOutfitItem,
  type OutfitPatternId,
  type OutfitProjectState,
  type OutfitSlot,
  type OutfitStarterSet,
} from "@/lib/vroid3d/outfitSystem";
import {
  ACCESSORY_SOCKET_OPTIONS,
  BUILTIN_ACCESSORY_CATALOG,
  type AccessoryItemState,
  type AccessorySocketBone,
} from "@/lib/vroid3d/accessorySystem";
import {
  DEFAULT_RENDERING_SETTINGS,
  type CelBandCount,
  type RenderingSettings,
} from "@/lib/vroid3d/toonShader";
import {
  POSE_PRESETS,
  VISEME_OPTIONS,
  createDefaultJointAdjustments,
  type AnimationPreviewState,
  type PerformanceMetrics,
  type PosePresetId,
  type VisemeId,
} from "@/lib/vroid3d/animationPreview";
import type { SavedCharacterProjectEntry } from "@/lib/vroid3d/projectIo";
import type { VrmExportMeta } from "@/lib/vroid3d/projectState";
import type { ExportCharacterResult, ExportFormat } from "@/lib/vroid3d/exporter";

function P3Slider({
  label,
  value,
  min,
  max,
  step,
  displayValue,
  accentClass = "accent-cyan-400",
  testId,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue?: string;
  accentClass?: string;
  testId?: string;
  onChange: (value: number) => void;
}) {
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

const PATTERN_OPTIONS: Array<{ id: OutfitPatternId; label: string }> = [
  { id: "solid", label: "Solid" },
  { id: "stripes", label: "Stripes" },
  { id: "plaid", label: "Plaid" },
  { id: "checker", label: "Checker" },
  { id: "denim", label: "Denim" },
  { id: "sport-stripe", label: "Sport" },
];

const OUTFIT_SLOT_LABELS: Record<"all" | OutfitSlot, string> = {
  all: "All",
  top: "Tops",
  bottom: "Bottoms",
  dress: "Dresses",
  outerwear: "Coats",
  footwear: "Shoes",
};

/* ============================================================================
 * 1. OUTFITS & ACCESSORIES WORKSPACE SIDEBARS
 * ============================================================================ */

export interface OutfitsLeftSidebarProps {
  outfits: OutfitProjectState;
  meshCulling: MeshCullingState;
  cullingStats: MeshCullingStats | null;
  selectedOutfitId: string | null;
  onApplyStarterSet: (set: OutfitStarterSet) => void;
  onStripAllOutfits: () => void;
  onToggleCatalogOutfit: (catalogId: string) => void;
  onSelectEquippedOutfit: (instanceId: string) => void;
  onUploadCustomOutfitGlb: (file: File) => void;
  onUpdateMeshCulling: (updater: (prev: MeshCullingState) => MeshCullingState) => void;
}

export function OutfitsLeftSidebar({
  outfits,
  meshCulling,
  cullingStats,
  onApplyStarterSet,
  onStripAllOutfits,
  onToggleCatalogOutfit,
  onUploadCustomOutfitGlb,
  onUpdateMeshCulling,
}: OutfitsLeftSidebarProps) {
  const [slotFilter, setSlotFilter] = useState<"all" | OutfitSlot>("all");
  const customGlbRef = useRef<HTMLInputElement | null>(null);

  const equippedCatalogIds = new Set(outfits.items.map((i) => i.itemId));
  const filteredCatalog = BUILTIN_OUTFIT_ITEMS.filter(
    (item) => slotFilter === "all" || item.slot === slotFilter,
  );

  return (
    <aside className="w-[300px] xl:w-[325px] shrink-0 border-r border-slate-800 bg-[#121622] flex flex-col min-h-0">
      <input
        ref={customGlbRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onUploadCustomOutfitGlb(f);
        }}
      />

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Starter Outfit Sets */}
        <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-fuchsia-400" />
              Anime Starter Sets
            </span>
            <button
              type="button"
              data-testid="strip-outfits-btn"
              onClick={onStripAllOutfits}
              className="rounded border border-slate-700 px-2 py-0.5 text-[10px] font-medium text-slate-400 hover:text-rose-200 hover:border-rose-400/50"
            >
              Unequip All
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {BUILTIN_OUTFIT_SETS.map((set) => {
              const active = outfits.activeSetId === set.id;
              return (
                <button
                  key={set.id}
                  type="button"
                  data-testid={`starter-set-${set.id}`}
                  onClick={() => onApplyStarterSet(set)}
                  className={`rounded-lg border p-2 text-left transition-colors ${
                    active
                      ? "border-fuchsia-400 bg-fuchsia-500/15 text-fuchsia-100"
                      : "border-slate-800 bg-[#141a29] text-slate-300 hover:border-slate-700"
                  }`}
                >
                  <div className="text-[11px] font-semibold truncate">{set.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">{set.description}</div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Modular Wardrobe Catalog */}
        <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              <Shirt className="h-3.5 w-3.5 text-cyan-400" />
              Wardrobe Pieces
            </span>
            <button
              type="button"
              onClick={() => customGlbRef.current?.click()}
              className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              <Upload className="h-3 w-3" />
              GLB Outfit
            </button>
          </div>

          <div className="flex flex-wrap gap-1">
            {(Object.keys(OUTFIT_SLOT_LABELS) as Array<"all" | OutfitSlot>).map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => setSlotFilter(slot)}
                className={`rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  slotFilter === slot
                    ? "bg-cyan-500/25 text-cyan-200 border border-cyan-400/50"
                    : "bg-[#151b2b] text-slate-400 border border-slate-800 hover:text-white"
                }`}
              >
                {OUTFIT_SLOT_LABELS[slot]}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            {filteredCatalog.map((item) => {
              const equipped = equippedCatalogIds.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`outfit-catalog-${item.id}`}
                  onClick={() => onToggleCatalogOutfit(item.id)}
                  className={`flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
                    equipped
                      ? "border-cyan-400/70 bg-cyan-500/15 text-cyan-100"
                      : "border-slate-800 bg-[#141926] text-slate-300 hover:border-slate-700"
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-[11px] font-semibold truncate">{item.name}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {item.slot} · {item.description}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                      equipped ? "bg-cyan-500 text-slate-950" : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {equipped ? "ON" : "Add"}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Body Mesh Poke-Through Culling */}
        <section
          className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2"
          data-testid="mesh-culling-panel"
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              <Layers className="h-3.5 w-3.5 text-emerald-400" />
              Poke-Through Hiding
            </span>
            {cullingStats && (
              <span
                className="font-mono text-[10px] text-emerald-300"
                data-testid="cull-stats-text"
              >
                {cullingStats.hiddenTriangles}/{cullingStats.totalTriangles} tris hidden
              </span>
            )}
          </div>

          <label className="flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2.5 py-1.5 text-[11px] cursor-pointer">
            <span className="text-slate-200">Auto-Hide Under Outfits</span>
            <input
              type="checkbox"
              checked={meshCulling.autoHideFromOutfits}
              onChange={(e) =>
                onUpdateMeshCulling((prev) => ({
                  ...prev,
                  autoHideFromOutfits: e.target.checked,
                }))
              }
              className="h-3.5 w-3.5 accent-emerald-400"
            />
          </label>

          <label className="flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2.5 py-1.5 text-[11px] cursor-pointer">
            <span className="text-slate-200">Show X-Ray Culled Wireframe</span>
            <input
              type="checkbox"
              data-testid="toggle-cull-wireframe"
              checked={meshCulling.previewHiddenWireframe}
              onChange={(e) =>
                onUpdateMeshCulling((prev) => ({
                  ...prev,
                  previewHiddenWireframe: e.target.checked,
                }))
              }
              className="h-3.5 w-3.5 accent-rose-400"
            />
          </label>

          <div className="grid grid-cols-2 gap-1">
            {BODY_CULL_REGIONS.map((region: BodyCullRegion) => {
              const checked = meshCulling.manualHiddenRegions[region];
              return (
                <button
                  key={region}
                  type="button"
                  data-testid={`cull-region-${region}`}
                  onClick={() =>
                    onUpdateMeshCulling((prev) => ({
                      ...prev,
                      manualHiddenRegions: {
                        ...prev.manualHiddenRegions,
                        [region]: !prev.manualHiddenRegions[region],
                      },
                    }))
                  }
                  className={`flex items-center justify-between rounded border px-2 py-1 text-[10px] font-medium transition-colors ${
                    checked
                      ? "border-rose-400/60 bg-rose-500/20 text-rose-100"
                      : "border-slate-800 bg-[#141a28] text-slate-400 hover:text-white"
                  }`}
                >
                  <span>{BODY_CULL_REGION_LABELS[region]}</span>
                  <span>{checked ? "Hidden" : "Vis"}</span>
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-slate-500">
            Head, neck & hands always remain protected from culling.
          </p>
        </section>
      </div>
    </aside>
  );
}

export interface OutfitsRightSidebarProps {
  outfits: OutfitProjectState;
  accessories: AccessoryItemState[];
  selectedOutfitId: string | null;
  selectedAccessoryId: string | null;
  onSelectOutfitId: (instanceId: string) => void;
  onUpdateOutfitItem: (instanceId: string, patch: Partial<EquippedOutfitItem>) => void;
  onRemoveOutfitItem: (instanceId: string) => void;
  onAddBuiltinAccessory: (catalogId: string) => void;
  onUploadCustomAccessoryGlb: (file: File) => void;
  onSelectAccessory: (id: string) => void;
  onUpdateAccessory: (id: string, patch: Partial<AccessoryItemState>) => void;
  onDuplicateAccessory: (id: string) => void;
  onDeleteAccessory: (id: string) => void;
}

export function OutfitsRightSidebar({
  outfits,
  accessories,
  selectedOutfitId,
  selectedAccessoryId,
  onSelectOutfitId,
  onUpdateOutfitItem,
  onRemoveOutfitItem,
  onAddBuiltinAccessory,
  onUploadCustomAccessoryGlb,
  onSelectAccessory,
  onUpdateAccessory,
  onDuplicateAccessory,
  onDeleteAccessory,
}: OutfitsRightSidebarProps) {
  const [rightMode, setRightMode] = useState<"outfit" | "accessories">("outfit");
  const fabricUploadRef = useRef<HTMLInputElement | null>(null);
  const accGlbRef = useRef<HTMLInputElement | null>(null);

  const selectedOutfit =
    outfits.items.find((i) => i.instanceId === selectedOutfitId) ?? outfits.items[0] ?? null;
  const selectedAccessory =
    accessories.find((a) => a.id === selectedAccessoryId) ?? accessories[0] ?? null;

  return (
    <aside className="w-[300px] xl:w-[325px] shrink-0 border-l border-slate-800 bg-[#121622] flex flex-col min-h-0">
      <input
        ref={fabricUploadRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f || !selectedOutfit) return;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") {
              onUpdateOutfitItem(selectedOutfit.instanceId, {
                customTextureDataUrl: reader.result,
              });
            }
          };
          reader.readAsDataURL(f);
        }}
      />
      <input
        ref={accGlbRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onUploadCustomAccessoryGlb(f);
        }}
      />

      {/* Right Sub-tab Switcher */}
      <div className="grid grid-cols-2 border-b border-slate-800 bg-[#0e121b] p-1 gap-1 shrink-0">
        <button
          type="button"
          data-testid="outfits-right-tab-outfit"
          onClick={() => setRightMode("outfit")}
          className={`flex items-center justify-center gap-1 rounded px-2 py-1.5 text-[11px] font-semibold transition-colors ${
            rightMode === "outfit"
              ? "bg-cyan-500/20 text-cyan-200 border border-cyan-500/40"
              : "text-slate-400 hover:text-white border border-transparent"
          }`}
        >
          <Shirt className="h-3.5 w-3.5" />
          Clothing ({outfits.items.length})
        </button>
        <button
          type="button"
          data-testid="outfits-right-tab-accessories"
          onClick={() => setRightMode("accessories")}
          className={`flex items-center justify-center gap-1 rounded px-2 py-1.5 text-[11px] font-semibold transition-colors ${
            rightMode === "accessories"
              ? "bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-500/40"
              : "text-slate-400 hover:text-white border border-transparent"
          }`}
        >
          <Glasses className="h-3.5 w-3.5" />
          Accessories ({accessories.length})
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {rightMode === "outfit" ? (
          <>
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Equipped Garments
              </div>
              {outfits.items.length === 0 ? (
                <div className="rounded border border-dashed border-slate-700 p-3 text-center text-[11px] text-slate-500">
                  No garments equipped. Pick a Starter Set or Wardrobe Piece on the left.
                </div>
              ) : (
                <div className="space-y-1">
                  {outfits.items.map((item) => {
                    const active = selectedOutfit?.instanceId === item.instanceId;
                    return (
                      <div
                        key={item.instanceId}
                        onClick={() => onSelectOutfitId(item.instanceId)}
                        className={`flex items-center gap-1.5 rounded border px-2 py-1.5 text-xs cursor-pointer ${
                          active
                            ? "border-cyan-400/70 bg-cyan-500/15 text-white"
                            : "border-slate-800 bg-[#141926] text-slate-300"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateOutfitItem(item.instanceId, { visible: !item.visible });
                          }}
                          className="text-slate-400 hover:text-white"
                        >
                          {item.visible ? (
                            <Eye className="h-3.5 w-3.5" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <span
                          className="h-3 w-3 rounded-sm border border-white/20 shrink-0"
                          style={{ backgroundColor: item.primaryColor }}
                        />
                        <span className="flex-1 truncate text-[11px] font-medium">{item.name}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveOutfitItem(item.instanceId);
                          }}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {selectedOutfit && (
              <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-cyan-300 truncate">
                    Customize: {selectedOutfit.name}
                  </span>
                  <span className="text-[10px] uppercase text-slate-500">
                    {selectedOutfit.slot}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1 text-[10px] text-slate-400">
                    <span>Primary Color</span>
                    <input
                      type="color"
                      value={selectedOutfit.primaryColor}
                      onChange={(e) =>
                        onUpdateOutfitItem(selectedOutfit.instanceId, {
                          primaryColor: e.target.value,
                        })
                      }
                      className="h-7 w-full rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="block space-y-1 text-[10px] text-slate-400">
                    <span>Trim / Secondary</span>
                    <input
                      type="color"
                      value={selectedOutfit.secondaryColor}
                      onChange={(e) =>
                        onUpdateOutfitItem(selectedOutfit.instanceId, {
                          secondaryColor: e.target.value,
                        })
                      }
                      className="h-7 w-full rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                  </label>
                </div>

                <div className="space-y-1">
                  <div className="text-[10px] font-semibold text-slate-400">Pattern</div>
                  <div className="grid grid-cols-3 gap-1">
                    {PATTERN_OPTIONS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          onUpdateOutfitItem(selectedOutfit.instanceId, { pattern: p.id })
                        }
                        className={`rounded border py-1 text-[10px] font-semibold transition-colors ${
                          selectedOutfit.pattern === p.id
                            ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                            : "border-slate-800 bg-[#141a28] text-slate-400 hover:text-white"
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <P3Slider
                  label="Fit Offset / Puff"
                  value={selectedOutfit.layerOffsetMm}
                  min={-4}
                  max={18}
                  step={0.5}
                  displayValue={`${selectedOutfit.layerOffsetMm.toFixed(1)}mm`}
                  onChange={(v) =>
                    onUpdateOutfitItem(selectedOutfit.instanceId, { layerOffsetMm: v })
                  }
                />

                <P3Slider
                  label="Fabric Roughness"
                  value={selectedOutfit.roughness}
                  min={0.15}
                  max={1.0}
                  step={0.05}
                  onChange={(v) => onUpdateOutfitItem(selectedOutfit.instanceId, { roughness: v })}
                />

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => fabricUploadRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800/70 py-1.5 text-[10px] font-semibold text-slate-200 hover:border-cyan-400/60"
                  >
                    <Upload className="h-3 w-3 text-cyan-400" />
                    Custom Texture PNG
                  </button>
                  {selectedOutfit.customTextureDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateOutfitItem(selectedOutfit.instanceId, {
                          customTextureDataUrl: undefined,
                        })
                      }
                      className="rounded border border-rose-500/40 bg-rose-500/10 px-2 py-1 text-[10px] text-rose-200"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </section>
            )}
          </>
        ) : (
          <>
            {/* Accessory Quick-Add */}
            <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Add Bone Accessory
                </span>
                <button
                  type="button"
                  onClick={() => accGlbRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded border border-fuchsia-500/40 bg-fuchsia-500/15 px-2 py-0.5 text-[10px] font-semibold text-fuchsia-200 hover:bg-fuchsia-500/25"
                >
                  <Upload className="h-3 w-3" />
                  GLB Prop
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1">
                {BUILTIN_ACCESSORY_CATALOG.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    data-testid={`add-accessory-${acc.id}`}
                    onClick={() => onAddBuiltinAccessory(acc.id)}
                    className="flex items-center gap-1 rounded border border-slate-800 bg-[#141926] px-2 py-1.5 text-left text-[10px] font-medium text-slate-200 hover:border-fuchsia-400/60 hover:bg-fuchsia-500/10"
                  >
                    <Plus className="h-3 w-3 text-fuchsia-400 shrink-0" />
                    <span className="truncate">{acc.name}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* Active Accessories List */}
            {accessories.length > 0 && (
              <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Equipped ({accessories.length})
                </div>
                {accessories.map((acc) => {
                  const active = selectedAccessory?.id === acc.id;
                  return (
                    <div
                      key={acc.id}
                      onClick={() => onSelectAccessory(acc.id)}
                      className={`flex items-center gap-1.5 rounded border px-2 py-1.5 text-xs cursor-pointer ${
                        active
                          ? "border-fuchsia-400/70 bg-fuchsia-500/15 text-white"
                          : "border-slate-800 bg-[#141926] text-slate-300"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateAccessory(acc.id, { visible: !acc.visible });
                        }}
                        className="text-slate-400 hover:text-white"
                      >
                        {acc.visible ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <span className="flex-1 truncate text-[11px] font-medium">{acc.name}</span>
                      <span className="text-[9px] font-mono text-fuchsia-300">{acc.socket}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteAccessory(acc.id);
                        }}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Selected Accessory Bone & Transform Controls */}
            {selectedAccessory && (
              <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-fuchsia-300 truncate">
                    {selectedAccessory.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDuplicateAccessory(selectedAccessory.id)}
                    className="rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300 hover:text-white"
                  >
                    Duplicate
                  </button>
                </div>

                <label className="block space-y-1 text-[10px] text-slate-400">
                  <span>Socket Bone</span>
                  <select
                    value={selectedAccessory.socket}
                    onChange={(e) =>
                      onUpdateAccessory(selectedAccessory.id, {
                        socket: e.target.value as AccessorySocketBone,
                      })
                    }
                    className="w-full rounded border border-slate-700 bg-[#141926] px-2 py-1 text-[11px] text-slate-100"
                  >
                    {ACCESSORY_SOCKET_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2.5 py-1.5 text-[11px] cursor-pointer">
                  <span className="text-slate-200">Mirror X Pair</span>
                  <input
                    type="checkbox"
                    checked={selectedAccessory.mirrorX}
                    onChange={(e) =>
                      onUpdateAccessory(selectedAccessory.id, { mirrorX: e.target.checked })
                    }
                    className="h-3.5 w-3.5 accent-fuchsia-400"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1 text-[10px] text-slate-400">
                    <span>Color A</span>
                    <input
                      type="color"
                      value={selectedAccessory.primaryColor}
                      onChange={(e) =>
                        onUpdateAccessory(selectedAccessory.id, { primaryColor: e.target.value })
                      }
                      className="h-6 w-full rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="block space-y-1 text-[10px] text-slate-400">
                    <span>Color B</span>
                    <input
                      type="color"
                      value={selectedAccessory.secondaryColor}
                      onChange={(e) =>
                        onUpdateAccessory(selectedAccessory.id, { secondaryColor: e.target.value })
                      }
                      className="h-6 w-full rounded border border-slate-700 bg-transparent cursor-pointer"
                    />
                  </label>
                </div>

                {(["X", "Y", "Z"] as const).map((axis, idx) => (
                  <P3Slider
                    key={`pos-${axis}`}
                    label={`Offset ${axis}`}
                    value={selectedAccessory.position[idx] ?? 0}
                    min={-0.35}
                    max={0.35}
                    step={0.005}
                    displayValue={`${(selectedAccessory.position[idx] ?? 0).toFixed(3)}m`}
                    accentClass="accent-fuchsia-400"
                    onChange={(v) => {
                      const next = [...selectedAccessory.position] as [number, number, number];
                      next[idx] = v;
                      onUpdateAccessory(selectedAccessory.id, { position: next });
                    }}
                  />
                ))}

                {(["X", "Y", "Z"] as const).map((axis, idx) => (
                  <P3Slider
                    key={`rot-${axis}`}
                    label={`Rotate ${axis}`}
                    value={selectedAccessory.rotationDeg[idx] ?? 0}
                    min={-180}
                    max={180}
                    step={1}
                    displayValue={`${Math.round(selectedAccessory.rotationDeg[idx] ?? 0)}°`}
                    accentClass="accent-fuchsia-400"
                    onChange={(v) => {
                      const next = [...selectedAccessory.rotationDeg] as [number, number, number];
                      next[idx] = v;
                      onUpdateAccessory(selectedAccessory.id, { rotationDeg: next });
                    }}
                  />
                ))}

                <P3Slider
                  label="Uniform Scale"
                  value={selectedAccessory.scale}
                  min={0.35}
                  max={2.2}
                  step={0.02}
                  accentClass="accent-fuchsia-400"
                  onChange={(v) => onUpdateAccessory(selectedAccessory.id, { scale: v })}
                />
              </section>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

/* ============================================================================
 * 2. LOOK & POSE WORKSPACE SIDEBARS
 * ============================================================================ */

export function LookPoseLeftSidebar({
  rendering,
  metrics,
  cullingStats,
  onUpdateRendering,
  onResetRendering,
}: {
  rendering: RenderingSettings;
  metrics: PerformanceMetrics;
  cullingStats: MeshCullingStats | null;
  onUpdateRendering: (patch: Partial<RenderingSettings>) => void;
  onResetRendering: () => void;
}) {
  return (
    <aside className="w-[300px] xl:w-[325px] shrink-0 border-r border-slate-800 bg-[#121622] flex flex-col min-h-0">
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              Shader & Cel Lighting
            </span>
            <button
              type="button"
              onClick={onResetRendering}
              className="text-[10px] text-slate-400 hover:text-cyan-300"
            >
              Reset
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="shader-mode-studio"
              onClick={() => onUpdateRendering({ shaderMode: "studio" })}
              className={`rounded-md border py-1.5 text-xs font-semibold transition-colors ${
                rendering.shaderMode === "studio"
                  ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                  : "border-slate-800 bg-[#141926] text-slate-400 hover:text-white"
              }`}
            >
              Studio PBR
            </button>
            <button
              type="button"
              data-testid="shader-mode-toon"
              onClick={() => onUpdateRendering({ shaderMode: "toon" })}
              className={`rounded-md border py-1.5 text-xs font-semibold transition-colors ${
                rendering.shaderMode === "toon"
                  ? "border-amber-400 bg-amber-500/20 text-amber-100"
                  : "border-slate-800 bg-[#141926] text-slate-400 hover:text-white"
              }`}
            >
              Anime Toon
            </button>
          </div>

          <div className="space-y-1">
            <div className="text-[10px] font-semibold text-slate-400">Stage Lighting Theme</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="stage-theme-bright-anime"
                onClick={() => onUpdateRendering({ stageTheme: "bright-anime" })}
                className={`rounded-md border py-1 text-[11px] font-semibold transition-colors ${
                  rendering.stageTheme === "bright-anime"
                    ? "border-amber-300 bg-amber-400/20 text-amber-100"
                    : "border-slate-800 bg-[#141926] text-slate-400 hover:text-white"
                }`}
              >
                Bright Anime
              </button>
              <button
                type="button"
                data-testid="stage-theme-studio-dark"
                onClick={() => onUpdateRendering({ stageTheme: "studio-dark" })}
                className={`rounded-md border py-1 text-[11px] font-semibold transition-colors ${
                  rendering.stageTheme === "studio-dark"
                    ? "border-indigo-400 bg-indigo-500/20 text-indigo-100"
                    : "border-slate-800 bg-[#141926] text-slate-400 hover:text-white"
                }`}
              >
                Dark Studio
              </button>
            </div>
          </div>

          {rendering.shaderMode === "toon" && (
            <>
              <div className="space-y-1">
                <div className="text-[10px] font-semibold text-slate-400">Cel Shading Bands</div>
                <div className="grid grid-cols-3 gap-1">
                  {([2, 3, 4] as CelBandCount[]).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => onUpdateRendering({ celBands: b })}
                      className={`rounded border py-1 text-[11px] font-semibold ${
                        rendering.celBands === b
                          ? "border-amber-400 bg-amber-500/20 text-amber-200"
                          : "border-slate-800 bg-[#141926] text-slate-400 hover:text-white"
                      }`}
                    >
                      {b}-Step
                    </button>
                  ))}
                </div>
              </div>

              <P3Slider
                label="Face Shadow Shift"
                value={rendering.faceShadingShift}
                min={0}
                max={1}
                step={0.02}
                accentClass="accent-amber-400"
                onChange={(v) => onUpdateRendering({ faceShadingShift: v })}
              />

              <P3Slider
                label="Body Shadow Shift"
                value={rendering.shadingShift}
                min={-0.5}
                max={0.5}
                step={0.02}
                accentClass="accent-amber-400"
                onChange={(v) => onUpdateRendering({ shadingShift: v })}
              />

              <P3Slider
                label="Toony Crispness"
                value={rendering.shadingToony}
                min={0.1}
                max={1}
                step={0.02}
                accentClass="accent-amber-400"
                onChange={(v) => onUpdateRendering({ shadingToony: v })}
              />

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1 text-[10px] text-slate-400">
                  <span>Shadow Tint</span>
                  <input
                    type="color"
                    value={rendering.shadowColor}
                    onChange={(e) => onUpdateRendering({ shadowColor: e.target.value })}
                    className="h-7 w-full rounded border border-slate-700 bg-transparent cursor-pointer"
                  />
                </label>
                <label className="block space-y-1 text-[10px] text-slate-400">
                  <span>Rim Highlight</span>
                  <input
                    type="color"
                    value={rendering.rimColor}
                    onChange={(e) => onUpdateRendering({ rimColor: e.target.value })}
                    className="h-7 w-full rounded border border-slate-700 bg-transparent cursor-pointer"
                  />
                </label>
              </div>

              <P3Slider
                label="Shadow Strength"
                value={rendering.shadowStrength}
                min={0}
                max={0.85}
                step={0.02}
                accentClass="accent-amber-400"
                onChange={(v) => onUpdateRendering({ shadowStrength: v })}
              />

              <P3Slider
                label="Rim Light Intensity"
                value={rendering.rimIntensity}
                min={0}
                max={1.4}
                step={0.02}
                accentClass="accent-amber-400"
                onChange={(v) => onUpdateRendering({ rimIntensity: v })}
              />

              <P3Slider
                label="Specular Cel Band"
                value={rendering.specularBoost}
                min={0}
                max={1}
                step={0.02}
                accentClass="accent-amber-400"
                onChange={(v) => onUpdateRendering({ specularBoost: v })}
              />

              <div className="border-t border-slate-800 pt-2 space-y-2">
                <label className="flex items-center justify-between text-[11px] cursor-pointer">
                  <span className="font-semibold text-slate-200">Inverted-Hull Outline</span>
                  <input
                    type="checkbox"
                    data-testid="toon-outline-toggle"
                    checked={rendering.outlineEnabled}
                    onChange={(e) => onUpdateRendering({ outlineEnabled: e.target.checked })}
                    className="h-3.5 w-3.5 accent-amber-400"
                  />
                </label>

                {rendering.outlineEnabled && (
                  <>
                    <P3Slider
                      label="Outline Thickness"
                      value={rendering.outlineWidth * 1000}
                      min={0.5}
                      max={7.5}
                      step={0.1}
                      displayValue={`${(rendering.outlineWidth * 1000).toFixed(1)}mm`}
                      accentClass="accent-amber-400"
                      onChange={(mm) => onUpdateRendering({ outlineWidth: mm / 1000 })}
                    />
                    <label className="block space-y-1 text-[10px] text-slate-400">
                      <span>Outline Ink Color</span>
                      <input
                        type="color"
                        value={rendering.outlineColor}
                        onChange={(e) => onUpdateRendering({ outlineColor: e.target.value })}
                        className="h-7 w-full rounded border border-slate-700 bg-transparent cursor-pointer"
                      />
                    </label>
                  </>
                )}
              </div>
            </>
          )}

          {rendering.shaderMode === "studio" && (
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Studio PBR renders clean physically-based three-point lighting. Switch to{" "}
              <span className="text-amber-300 font-semibold">Anime Toon</span> for stepped cel
              shadows, crisp rim lighting, and ink outlines.
            </p>
          )}
        </section>

        {/* Live Telemetry */}
        <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-1.5 text-[11px]">
          <div className="font-semibold uppercase tracking-wider text-slate-400 text-[10px]">
            Viewport Performance
          </div>
          <div className="grid grid-cols-3 gap-1.5 font-mono text-center">
            <div className="rounded border border-slate-800 bg-[#141a28] py-1.5">
              <div className="text-emerald-300 font-bold">{metrics.fps}</div>
              <div className="text-[9px] text-slate-500">FPS</div>
            </div>
            <div className="rounded border border-slate-800 bg-[#141a28] py-1.5">
              <div className="text-cyan-300 font-bold">{metrics.drawCalls}</div>
              <div className="text-[9px] text-slate-500">Draws</div>
            </div>
            <div className="rounded border border-slate-800 bg-[#141a28] py-1.5">
              <div className="text-slate-200 font-bold">
                {(metrics.triangles / 1000).toFixed(1)}k
              </div>
              <div className="text-[9px] text-slate-500">Tris</div>
            </div>
          </div>
          {cullingStats && (
            <div className="text-[10px] font-mono text-slate-400 pt-1">
              Body tris visible: {cullingStats.visibleTriangles} / {cullingStats.totalTriangles}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}

export function LookPoseRightSidebar({
  animation,
  onUpdateAnimation,
}: {
  animation: AnimationPreviewState;
  onUpdateAnimation: (updater: (prev: AnimationPreviewState) => AnimationPreviewState) => void;
}) {
  return (
    <aside className="w-[300px] xl:w-[325px] shrink-0 border-l border-slate-800 bg-[#121622] flex flex-col min-h-0">
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Pose & Motion Presets */}
        <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              Pose & Animation Player
            </span>
            <button
              type="button"
              data-testid="anim-play-toggle"
              onClick={() => onUpdateAnimation((prev) => ({ ...prev, playing: !prev.playing }))}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold ${
                animation.playing
                  ? "bg-emerald-500/20 text-emerald-200 border border-emerald-500/40"
                  : "bg-slate-800 text-slate-300 border border-slate-700"
              }`}
            >
              {animation.playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {animation.playing ? "Playing" : "Paused"}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {POSE_PRESETS.map((p) => {
              const active = animation.posePreset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`pose-preset-${p.id}`}
                  onClick={() =>
                    onUpdateAnimation((prev) => ({ ...prev, posePreset: p.id as PosePresetId }))
                  }
                  className={`rounded-md border p-2 text-left transition-colors ${
                    active
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                      : "border-slate-800 bg-[#141926] text-slate-300 hover:border-slate-700"
                  }`}
                >
                  <div className="text-[11px] font-semibold">{p.label}</div>
                  <div className="text-[9px] text-slate-400 truncate">{p.description}</div>
                </button>
              );
            })}
          </div>

          <P3Slider
            label="Animation Speed"
            value={animation.speed}
            min={0.25}
            max={2.2}
            step={0.05}
            displayValue={`${animation.speed.toFixed(2)}x`}
            onChange={(v) => onUpdateAnimation((prev) => ({ ...prev, speed: v }))}
          />
        </section>

        {/* Facial Motion: Auto-Blink & Visemes */}
        <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Face Motion & Lip-Sync Visemes
          </div>

          <label className="flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2.5 py-1.5 text-[11px] cursor-pointer">
            <span className="text-slate-200">Natural Auto-Blink</span>
            <input
              type="checkbox"
              data-testid="anim-autoblink-toggle"
              checked={animation.autoBlink}
              onChange={(e) =>
                onUpdateAnimation((prev) => ({ ...prev, autoBlink: e.target.checked }))
              }
              className="h-3.5 w-3.5 accent-cyan-400"
            />
          </label>

          <label className="flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2.5 py-1.5 text-[11px] cursor-pointer">
            <span className="text-slate-200">Look at Camera</span>
            <input
              type="checkbox"
              checked={animation.lookAtCamera}
              onChange={(e) =>
                onUpdateAnimation((prev) => ({ ...prev, lookAtCamera: e.target.checked }))
              }
              className="h-3.5 w-3.5 accent-cyan-400"
            />
          </label>

          <div className="space-y-1">
            <div className="text-[10px] font-semibold text-slate-400">Mouth Viseme Test</div>
            <div className="grid grid-cols-6 gap-1">
              {VISEME_OPTIONS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  data-testid={`viseme-btn-${v.id}`}
                  onClick={() =>
                    onUpdateAnimation((prev) => ({ ...prev, viseme: v.id as VisemeId }))
                  }
                  className={`rounded border py-1 text-[11px] font-bold transition-colors ${
                    animation.viseme === v.id
                      ? "border-pink-400 bg-pink-500/25 text-pink-100"
                      : "border-slate-800 bg-[#141926] text-slate-400 hover:text-white"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Fine Joint Adjustments */}
        <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Joint Pose Fine-Tune
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateAnimation((prev) => ({
                  ...prev,
                  jointAdjustments: createDefaultJointAdjustments(),
                }))
              }
              className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-cyan-300"
            >
              <RotateCcw className="h-3 w-3" />
              Zero
            </button>
          </div>

          <P3Slider
            label="Head Pitch"
            value={animation.jointAdjustments.headPitchDeg}
            min={-30}
            max={30}
            step={1}
            displayValue={`${Math.round(animation.jointAdjustments.headPitchDeg)}°`}
            onChange={(v) =>
              onUpdateAnimation((prev) => ({
                ...prev,
                jointAdjustments: { ...prev.jointAdjustments, headPitchDeg: v },
              }))
            }
          />
          <P3Slider
            label="Head Yaw"
            value={animation.jointAdjustments.headYawDeg}
            min={-45}
            max={45}
            step={1}
            displayValue={`${Math.round(animation.jointAdjustments.headYawDeg)}°`}
            onChange={(v) =>
              onUpdateAnimation((prev) => ({
                ...prev,
                jointAdjustments: { ...prev.jointAdjustments, headYawDeg: v },
              }))
            }
          />
          <P3Slider
            label="Head Tilt"
            value={animation.jointAdjustments.headRollDeg}
            min={-25}
            max={25}
            step={1}
            displayValue={`${Math.round(animation.jointAdjustments.headRollDeg)}°`}
            onChange={(v) =>
              onUpdateAnimation((prev) => ({
                ...prev,
                jointAdjustments: { ...prev.jointAdjustments, headRollDeg: v },
              }))
            }
          />
          <P3Slider
            label="Spine Lean"
            value={animation.jointAdjustments.spineLeanDeg}
            min={-25}
            max={25}
            step={1}
            displayValue={`${Math.round(animation.jointAdjustments.spineLeanDeg)}°`}
            onChange={(v) =>
              onUpdateAnimation((prev) => ({
                ...prev,
                jointAdjustments: { ...prev.jointAdjustments, spineLeanDeg: v },
              }))
            }
          />
          <P3Slider
            label="Left Arm Raise"
            value={animation.jointAdjustments.leftShoulderRaiseDeg}
            min={-40}
            max={55}
            step={1}
            displayValue={`${Math.round(animation.jointAdjustments.leftShoulderRaiseDeg)}°`}
            onChange={(v) =>
              onUpdateAnimation((prev) => ({
                ...prev,
                jointAdjustments: { ...prev.jointAdjustments, leftShoulderRaiseDeg: v },
              }))
            }
          />
          <P3Slider
            label="Right Arm Raise"
            value={animation.jointAdjustments.rightShoulderRaiseDeg}
            min={-40}
            max={55}
            step={1}
            displayValue={`${Math.round(animation.jointAdjustments.rightShoulderRaiseDeg)}°`}
            onChange={(v) =>
              onUpdateAnimation((prev) => ({
                ...prev,
                jointAdjustments: { ...prev.jointAdjustments, rightShoulderRaiseDeg: v },
              }))
            }
          />
        </section>
      </div>
    </aside>
  );
}

/* ============================================================================
 * 3. SAVE & EXPORT WORKSPACE SIDEBARS
 * ============================================================================ */

export function ExportLeftSidebar({
  projectName,
  savedProjects,
  activeProjectId,
  onChangeProjectName,
  onSaveToLibrary,
  onDownloadProjectJson,
  onImportProjectJson,
  onLoadSavedProject,
  onDeleteSavedProject,
}: {
  projectName: string;
  savedProjects: SavedCharacterProjectEntry[];
  activeProjectId: string | null;
  onChangeProjectName: (name: string) => void;
  onSaveToLibrary: () => void;
  onDownloadProjectJson: () => void;
  onImportProjectJson: (jsonText: string) => void;
  onLoadSavedProject: (entry: SavedCharacterProjectEntry) => void;
  onDeleteSavedProject: (id: string) => void;
}) {
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <aside className="w-[300px] xl:w-[325px] shrink-0 border-r border-slate-800 bg-[#121622] flex flex-col min-h-0">
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json,application/json"
        data-testid="import-json-input"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") onImportProjectJson(reader.result);
          };
          reader.readAsText(f);
        }}
      />

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Project Save / JSON I/O */}
        <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
            Save & Project File (.json)
          </div>

          <label className="block space-y-1 text-[10px] text-slate-400">
            <span>Character Name</span>
            <input
              type="text"
              data-testid="project-name-input"
              value={projectName}
              onChange={(e) => onChangeProjectName(e.target.value)}
              className="w-full rounded border border-slate-700 bg-[#141926] px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
          </label>

          <button
            type="button"
            data-testid="save-project-library-btn"
            onClick={onSaveToLibrary}
            className="flex w-full items-center justify-center gap-1.5 rounded-md bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 transition-colors"
          >
            <Save className="h-3.5 w-3.5" />
            Save to Browser Library
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-testid="export-json-btn"
              onClick={onDownloadProjectJson}
              className="inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-cyan-400/60"
            >
              <FileJson className="h-3.5 w-3.5 text-cyan-400" />
              Save .JSON
            </button>
            <button
              type="button"
              data-testid="import-json-btn"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-slate-800/80 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-indigo-400/60"
            >
              <FolderOpen className="h-3.5 w-3.5 text-indigo-400" />
              Load .JSON
            </button>
          </div>
        </section>

        {/* Browser Saved Library */}
        <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Saved Characters ({savedProjects.length})
            </span>
          </div>

          {savedProjects.length === 0 ? (
            <div className="rounded border border-dashed border-slate-700 p-3 text-center text-[11px] text-slate-500">
              No saved 3D character projects yet. Click &quot;Save to Browser Library&quot; above.
            </div>
          ) : (
            <div className="space-y-1.5">
              {savedProjects.map((entry) => {
                const isActive = activeProjectId === entry.id;
                return (
                  <div
                    key={entry.id}
                    data-testid={`saved-project-${entry.id}`}
                    className={`flex items-center gap-2 rounded-lg border p-2 ${
                      isActive
                        ? "border-cyan-400/70 bg-cyan-500/10"
                        : "border-slate-800 bg-[#141926]"
                    }`}
                  >
                    {entry.thumbnailDataUrl ? (
                      <img
                        src={entry.thumbnailDataUrl}
                        alt={entry.name}
                        className="h-10 w-10 rounded object-cover border border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded bg-slate-800 shrink-0 flex items-center justify-center text-[10px] text-slate-500">
                        3D
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-slate-100 truncate">
                        {entry.name}
                      </div>
                      <div className="text-[9px] text-slate-400 truncate">
                        {entry.modelName} · {new Date(entry.updatedAt).toLocaleTimeString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLoadSavedProject(entry)}
                      className="rounded bg-slate-700 px-2 py-1 text-[10px] font-semibold text-white hover:bg-cyan-500 hover:text-slate-950"
                    >
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSavedProject(entry.id)}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}

export function ExportRightSidebar({
  vrmMeta,
  exportBusy,
  lastExportResult,
  exportError,
  onUpdateVrmMeta,
  onExportBinary,
  onSendToPoseStage,
}: {
  vrmMeta: VrmExportMeta;
  exportBusy: boolean;
  lastExportResult: ExportCharacterResult | null;
  exportError: string | null;
  onUpdateVrmMeta: (patch: Partial<VrmExportMeta>) => void;
  onExportBinary: (format: ExportFormat) => void;
  onSendToPoseStage: () => void;
}) {
  return (
    <aside className="w-[300px] xl:w-[325px] shrink-0 border-l border-slate-800 bg-[#121622] flex flex-col min-h-0">
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Hero MangakaDesk Integration CTA */}
        <section className="rounded-lg border border-indigo-500/40 bg-gradient-to-br from-indigo-500/15 to-cyan-500/10 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white">MangakaDesk Stage Integration</span>
            <span className="rounded bg-indigo-500/30 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-200">
              1-Click
            </span>
          </div>
          <p className="text-[11px] text-slate-300 leading-relaxed">
            Bakes your custom body, 2048px face/skin texture, 3D hair, outfit &amp; accessories into
            a rigged GLB avatar and opens it inside{" "}
            <span className="text-cyan-300">Pose &amp; Stage</span>.
          </p>
          <button
            type="button"
            disabled={exportBusy}
            data-testid="send-to-pose-stage-btn"
            onClick={onSendToPoseStage}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-400 disabled:opacity-50 transition-colors shadow-lg"
          >
            <Send className="h-3.5 w-3.5" />
            {exportBusy ? "Baking 3D Avatar…" : "Send to Pose & Stage"}
          </button>
        </section>

        {/* VRM / GLB Export Metadata */}
        <section className="rounded-lg border border-slate-800 bg-[#0f131e] p-2.5 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            GLB &amp; VRM Export Settings
          </div>

          <label className="block space-y-1 text-[10px] text-slate-400">
            <span>VRM Title</span>
            <input
              type="text"
              value={vrmMeta.title}
              onChange={(e) => onUpdateVrmMeta({ title: e.target.value })}
              className="w-full rounded border border-slate-700 bg-[#141926] px-2 py-1 text-xs text-slate-100"
            />
          </label>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="block space-y-1 text-[10px] text-slate-400">
              <span>Author</span>
              <input
                type="text"
                value={vrmMeta.author}
                onChange={(e) => onUpdateVrmMeta({ author: e.target.value })}
                className="w-full rounded border border-slate-700 bg-[#141926] px-2 py-1 text-xs text-slate-100"
              />
            </label>
            <label className="block space-y-1 text-[10px] text-slate-400">
              <span>License</span>
              <select
                value={vrmMeta.licenseName}
                onChange={(e) =>
                  onUpdateVrmMeta({ licenseName: e.target.value as VrmExportMeta["licenseName"] })
                }
                className="w-full rounded border border-slate-700 bg-[#141926] px-2 py-1 text-xs text-slate-100"
              >
                <option value="CC-BY">CC-BY</option>
                <option value="CC0">CC0 Public</option>
                <option value="Personal">Personal Only</option>
                <option value="Other">Other</option>
              </select>
            </label>
          </div>

          <label className="flex items-center justify-between rounded border border-slate-800 bg-[#151b2a] px-2.5 py-1.5 text-[11px] cursor-pointer">
            <span className="text-slate-200">Normalize Bind T-Pose on Export</span>
            <input
              type="checkbox"
              checked={vrmMeta.normalizeToRestPose}
              onChange={(e) => onUpdateVrmMeta({ normalizeToRestPose: e.target.checked })}
              className="h-3.5 w-3.5 accent-cyan-400"
            />
          </label>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              disabled={exportBusy}
              data-testid="export-glb-btn"
              onClick={() => onExportBinary("glb")}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export .GLB
            </button>
            <button
              type="button"
              disabled={exportBusy}
              data-testid="export-vrm-btn"
              onClick={() => onExportBinary("vrm")}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-emerald-400/70 bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export .VRM
            </button>
          </div>
        </section>

        {/* Export Result / Diagnostics */}
        {exportError && (
          <div className="rounded-lg border border-rose-500/50 bg-rose-950/70 p-2.5 text-[11px] text-rose-100">
            {exportError}
          </div>
        )}

        {lastExportResult && (
          <section
            data-testid="export-status-banner"
            className="rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-2.5 space-y-1.5 text-[11px]"
          >
            <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              Exported {lastExportResult.fileName}
            </div>
            <div className="grid grid-cols-2 gap-1 font-mono text-[10px] text-slate-300">
              <span>Size: {(lastExportResult.byteLength / (1024 * 1024)).toFixed(2)} MB</span>
              <span>Meshes: {lastExportResult.meshCount}</span>
              <span>Rig Bones: {lastExportResult.boneCount}</span>
              {lastExportResult.format === "vrm" && (
                <span>VRM Mapped: {lastExportResult.mappedVrmBones}</span>
              )}
            </div>
            <ul className="space-y-1 text-[10px] text-slate-400 list-disc pl-3.5">
              {lastExportResult.caveats.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </aside>
  );
}

export const PHASE3_DEFAULT_RENDERING = DEFAULT_RENDERING_SETTINGS;
