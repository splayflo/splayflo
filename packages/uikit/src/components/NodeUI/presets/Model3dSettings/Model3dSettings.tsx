import { AnimatePresence } from "motion/react";
import * as React from "react";
import { Button } from "@/components/Button";
import { ExpandBlock } from "@/components/ExpandBlock";
import {
  InlineExpand,
  type InlineExpandHandle,
} from "@/components/InlineExpand";
import { Input } from "@/components/Input";
import { NodeRow, type NodeRowProps } from "@/components/NodeUI/Node/NodeRow";
import type { NodeSocketModality } from "@/components/NodeUI/NodeSocket";
import { SegmentedControl } from "@/components/SegmentedControl";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/Select";
import { Switch } from "@/components/Switch";
import { Settings2 } from "@/icons";
import { cn } from "@/utils/cn";
import {
  MODEL3D_AXIS_OPTIONS,
  MODEL3D_AXIS_UNSET,
  MODEL3D_FIELD_LABEL_CLASS,
  MODEL3D_TEXTURE_LABELS,
} from "./constants";
import type {
  MeshyTextureModel,
  Model3dAxis,
  Model3dSettingsValues,
  Model3dTexture,
} from "./types";

export type Model3dSettingsProps = {
  /** Which model's rows show: SAM's give way to Tripo's when it changes, and back. */
  model: "sam" | "tripo" | "meshy" | "unlisted";
  values: Model3dSettingsValues;
  onChange: (patch: Partial<Model3dSettingsValues>) => void;
  /** Lines under the rows (why Run is off, a small picture); each appears and leaves on its own. */
  notices: readonly string[];
  disabled?: boolean;
  objectSocket?: NodeSocketModality &
    Pick<NodeRowProps, "socketState" | "wiredValue"> & {
      handleId: string;
      wired: boolean;
    };
};

function isTexture(value: string): value is Model3dTexture {
  return Object.hasOwn(MODEL3D_TEXTURE_LABELS, value);
}

function axisOf(value: string): Model3dAxis | null {
  return MODEL3D_AXIS_OPTIONS.find((axis) => axis === value) ?? null;
}

function Field({
  label,
  children,
  inline = false,
}: {
  label: string;
  children: React.ReactNode;
  inline?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex gap-1.5",
        inline ? "items-center justify-between" : "flex-col"
      )}
    >
      <span className={MODEL3D_FIELD_LABEL_CLASS}>{label}</span>
      {children}
    </div>
  );
}

/** The face limit as typed: blank is adaptive, any other number is kept, and text that is no number is not. */
function FacesField({
  value,
  disabled,
  onCommit,
}: {
  value: number | null;
  disabled: boolean;
  onCommit: (value: number | null) => void;
}) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const shown = draft ?? (value === null ? "" : String(value));
  const commit = () => {
    if (draft === null) {
      return;
    }
    const text = draft.trim();
    const parsed = Number(text);
    if (text === "") {
      onCommit(null);
    } else if (Number.isFinite(parsed)) {
      onCommit(parsed);
    }
    setDraft(null);
  };
  return (
    <Input
      aria-label="Faces"
      className="h-7 text-xs"
      disabled={disabled}
      inputMode="numeric"
      onBlur={commit}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          commit();
        }
      }}
      placeholder="Adaptive"
      value={shown}
    />
  );
}

function MoreRows({
  values,
  disabled,
  onChange,
}: Pick<Model3dSettingsProps, "values" | "onChange"> & { disabled: boolean }) {
  return (
    <div className="flex flex-col gap-3 p-4">
      <Field inline label="Remove baked light">
        <Switch
          aria-label="Remove baked light"
          checked={values.delight}
          disabled={disabled}
          onCheckedChange={(delight) => onChange({ delight })}
          size="sm"
        />
      </Field>
      <Field inline label="Real-world size">
        <Switch
          aria-label="Real-world size"
          checked={values.autoSize}
          disabled={disabled}
          onCheckedChange={(autoSize) => onChange({ autoSize })}
          size="sm"
        />
      </Field>
      <Field label="Forward axis">
        <Select
          disabled={disabled}
          onValueChange={(next) => onChange({ forwardAxis: axisOf(next) })}
          value={values.forwardAxis ?? MODEL3D_AXIS_UNSET}
        >
          <SelectTrigger aria-label="Forward axis" size="xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={MODEL3D_AXIS_UNSET}>Unset</SelectItem>
            {MODEL3D_AXIS_OPTIONS.map((axis) => (
              <SelectItem key={axis} value={axis}>
                {axis}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field inline label="UV map">
        <Switch
          aria-label="UV map"
          checked={values.uvMap}
          disabled={disabled}
          onCheckedChange={(uvMap) => onChange({ uvMap })}
          size="sm"
        />
      </Field>
    </div>
  );
}

const MESHY_TEXTURES = [
  ["default", "Default"],
  ["meshy-7", "Meshy 7"],
  ["meshy-n1", "Meshy N1"],
  ["meshy-6-lite", "Meshy 6 Lite"],
] satisfies readonly [MeshyTextureModel, string][];

function MeshyRows({
  values,
  disabled,
  onChange,
}: Pick<Model3dSettingsProps, "values" | "onChange"> & { disabled: boolean }) {
  const more = React.useRef<InlineExpandHandle>(null);
  const shouldTexture = values.shouldTexture ?? true;
  return (
    <ExpandBlock className="flex flex-col gap-3">
      <Field label="Target triangles">
        <Input
          aria-label="Target triangles"
          className="h-7 text-xs"
          disabled={disabled}
          inputMode="numeric"
          onChange={(event) => {
            const text = event.target.value;
            onChange({
              targetPolycount: /^\d+$/.test(text) ? Number(text) : text,
            });
          }}
          value={values.targetPolycount ?? 15_000}
        />
      </Field>
      <Field inline label="Generate textures">
        <Switch
          aria-label="Generate textures"
          checked={shouldTexture}
          disabled={disabled}
          onCheckedChange={(next) => onChange({ shouldTexture: next })}
          size="sm"
        />
      </Field>
      <div className="flex items-center justify-between gap-2">
        <span className={MODEL3D_FIELD_LABEL_CLASS}>More</span>
        <Button
          aria-label="More options"
          disabled={disabled}
          onClick={() => more.current?.open()}
          size="xs"
          variant="ghost"
        >
          <Settings2 aria-hidden />
          Options
        </Button>
      </div>
      <InlineExpand
        className="overflow-visible"
        disabled={disabled}
        handle={more}
        manual
        popMinSize={{ w: 280, h: 220 }}
      >
        {({ popped }) =>
          popped ? (
            <div className="flex flex-col gap-3 p-4">
              <Field label="Texture model">
                <Select
                  disabled={disabled || !shouldTexture}
                  onValueChange={(next) => {
                    const textureModel = MESHY_TEXTURES.find(
                      ([id]) => id === next
                    )?.[0];
                    if (textureModel !== undefined) {
                      onChange({ textureModel });
                    }
                  }}
                  value={values.textureModel ?? "default"}
                >
                  <SelectTrigger aria-label="Texture model" size="xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MESHY_TEXTURES.map(([id, label]) => (
                      <SelectItem key={id} value={id}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Texture prompt">
                <Input
                  aria-label="Texture prompt"
                  className="h-7 text-xs"
                  disabled={
                    disabled ||
                    !shouldTexture ||
                    values.textureModel === "meshy-n1"
                  }
                  onChange={(event) =>
                    onChange({ texturePrompt: event.target.value })
                  }
                  placeholder="Optional"
                  value={values.texturePrompt ?? ""}
                />
              </Field>
              <Field label="Pose">
                <Select
                  disabled={disabled}
                  onValueChange={(next) =>
                    onChange({
                      poseMode:
                        next === "a-pose" || next === "t-pose" ? next : "",
                    })
                  }
                  value={values.poseMode || "pictured"}
                >
                  <SelectTrigger aria-label="Pose" size="xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pictured">As pictured</SelectItem>
                    <SelectItem value="a-pose">A-pose</SelectItem>
                    <SelectItem value="t-pose">T-pose</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
          ) : (
            <span className="sr-only">Meshy options</span>
          )
        }
      </InlineExpand>
    </ExpandBlock>
  );
}

/**
 * The 3D Model card's settings rows. SAM 3D Objects: what to cut out, and
 * whether to bake a texture. Tripo P2: mesh, faces, texture, PBR, and a More row
 * that pops out in place with the rest. One component, the model picking the
 * rows; the card keeps one settings object, so each model's values survive a
 * switch. Rules between settings (which Faces a mesh allows) are the node's:
 * its notices appear under the rows.
 */
export function Model3dSettings({
  model,
  values,
  onChange,
  notices,
  disabled = false,
  objectSocket,
}: Model3dSettingsProps) {
  const more = React.useRef<InlineExpandHandle>(null);
  const { wired, ...socket } = objectSocket ?? {
    wired: false,
    shape: "circle",
    subtype: "text",
  };
  return (
    <div
      className="nodrag nokey nopan flex flex-col"
      data-slot="model3d-settings"
    >
      <AnimatePresence initial={false}>
        {model === "sam" || wired ? (
          <ExpandBlock className="pb-3" key="object" reveal="whole">
            <NodeRow
              {...socket}
              binding={wired ? "wired" : "inline"}
              isConnectable={model === "sam"}
              label={
                model === "sam"
                  ? "What to cut out"
                  : "What to cut out (SAM 3D only)"
              }
              required={model === "sam"}
            >
              <Input
                aria-label="What to cut out"
                className="h-[var(--node-row-line,2.5rem)] text-xs"
                disabled={disabled}
                onChange={(event) => onChange({ object: event.target.value })}
                placeholder="the ship"
                value={values.object}
              />
            </NodeRow>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {model === "unlisted" ? null : model === "meshy" ? (
          <MeshyRows
            disabled={disabled}
            key="meshy"
            onChange={onChange}
            values={values}
          />
        ) : model === "sam" ? (
          <ExpandBlock className="flex flex-col gap-3" key="sam">
            <Field inline label="Textured">
              <Switch
                aria-label="Textured"
                checked={values.textured}
                disabled={disabled}
                onCheckedChange={(textured) => onChange({ textured })}
                size="sm"
              />
            </Field>
          </ExpandBlock>
        ) : (
          <ExpandBlock className="flex flex-col gap-3" key="tripo">
            <Field label="Mesh">
              <SegmentedControl
                disabled={disabled}
                items={[
                  { value: "quads", label: "Quads" },
                  { value: "triangles", label: "Triangles" },
                ]}
                onValueChange={(mesh) =>
                  onChange({ mesh: mesh === "quads" ? "quads" : "triangles" })
                }
                value={values.mesh}
              />
            </Field>
            <Field label="Faces">
              <FacesField
                disabled={disabled}
                onCommit={(faces) => onChange({ faces })}
                value={values.faces}
              />
            </Field>
            <Field label="Texture">
              <Select
                disabled={disabled}
                onValueChange={(next) => {
                  if (isTexture(next)) {
                    onChange({ texture: next });
                  }
                }}
                value={values.texture}
              >
                <SelectTrigger aria-label="Texture" size="xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(MODEL3D_TEXTURE_LABELS).map(
                    ([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </Field>
            <Field inline label="PBR">
              <Switch
                aria-label="PBR"
                checked={values.pbr && values.texture !== "none"}
                disabled={disabled || values.texture === "none"}
                onCheckedChange={(pbr) => onChange({ pbr })}
                size="sm"
              />
            </Field>
            <div className="flex items-center justify-between gap-2">
              <span className={MODEL3D_FIELD_LABEL_CLASS}>More</span>
              <Button
                disabled={disabled}
                onClick={() => more.current?.open()}
                size="xs"
                variant="ghost"
              >
                <Settings2 aria-hidden />
                Options
              </Button>
            </div>
            <InlineExpand
              className="overflow-visible"
              disabled={disabled}
              handle={more}
              manual
              popMinSize={{ w: 280, h: 220 }}
            >
              {({ popped }) =>
                popped ? (
                  <MoreRows
                    disabled={disabled}
                    onChange={onChange}
                    values={values}
                  />
                ) : (
                  <span className="sr-only">More options</span>
                )
              }
            </InlineExpand>
          </ExpandBlock>
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {notices.map((notice) => (
          <ExpandBlock className="pt-3" key={notice}>
            <output className="block text-meta text-muted-foreground">
              {notice}
            </output>
          </ExpandBlock>
        ))}
      </AnimatePresence>
    </div>
  );
}
