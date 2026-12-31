import { useStore } from "@nanostores/react";
import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import {
  CANVAS_THEMES,
  resolveCanvasScheme,
} from "@/components/NodeUI/CanvasTheme";
import { Sparkle, X } from "@/icons";
import { MOTION_PATTERNS, MOTION_SPRING, useMotionReduced } from "@/motion";
import { canvasThemeStore, getCanvasThemeFamily } from "@/stores/canvasTheme";
import {
  type EdgeStyle,
  edgeStyleStore,
  useEdgeStyle,
} from "@/stores/edgeStyle";
import { $llmMock } from "@/stores/llmMock";
import { themeStore, useResolvedAppTheme } from "@/stores/theme";
import type { CanvasOrbProps } from "./CanvasOrb.types";
import { OrbAccount } from "./OrbAccount";
import { OrbAction } from "./OrbAction";
import { OrbOption } from "./OrbOption";
import { OrbSection } from "./OrbSection";
import { OrbToggle } from "./OrbToggle";

const APPEARANCE_OPTIONS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
] as const;

const WIRE_OPTIONS: readonly { value: EdgeStyle; label: string }[] = [
  { value: "curved", label: "Curved" },
  { value: "orthogonal", label: "Orthogonal" },
];

export function CanvasOrb({
  triggerRef,
  onOpenChange,
  onShowShortcuts,
  account,
  actions = [],
  systemAction,
  socketZones,
}: CanvasOrbProps) {
  const [open, setOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const mode = useResolvedAppTheme();
  useStore(canvasThemeStore);
  const family = getCanvasThemeFamily();
  const appTheme = useStore(themeStore);
  const edgeStyle = useEdgeStyle();
  const llmMock = useStore($llmMock);
  const reduced = useMotionReduced();

  React.useEffect(() => {
    if (open && onOpenChange) {
      onOpenChange(true);
      return () => onOpenChange(false);
    }
  }, [open, onOpenChange]);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !menuRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={menuRef}>
      <AnimatePresence>
        {open ? (
          <motion.div
            {...MOTION_PATTERNS.popover}
            className="absolute right-[20px] bottom-[68px] z-[11] max-h-[calc(100dvh-5rem)] min-w-[196px] origin-bottom-right select-none overflow-y-auto overscroll-contain rounded-[14px] border border-[var(--chip-border)] bg-[linear-gradient(var(--chip),var(--chip))] bg-[var(--glass-bg-opaque)] p-[6px] shadow-glass"
            initial={reduced ? false : MOTION_PATTERNS.popover.initial}
          >
            <OrbSection label="Canvas Theme">
              {CANVAS_THEMES.map((entry) => {
                const scheme = resolveCanvasScheme(entry.familyId, mode);
                return (
                  <OrbOption
                    active={entry.familyId === family}
                    key={entry.familyId}
                    label={scheme.label}
                    onSelect={() => {
                      canvasThemeStore.set(entry.familyId);
                      setOpen(false);
                    }}
                    swatch={
                      <svg
                        aria-hidden="true"
                        className="h-[10px] w-[10px] shrink-0"
                        viewBox="0 0 10 10"
                      >
                        <title>{scheme.label} swatch</title>
                        <rect
                          fill={scheme.swatch}
                          height="10"
                          rx="4"
                          width="10"
                        />
                      </svg>
                    }
                  />
                );
              })}
            </OrbSection>
            <OrbSection label="Wires">
              {WIRE_OPTIONS.map((option) => (
                <OrbOption
                  active={edgeStyle === option.value}
                  key={option.value}
                  label={option.label}
                  onSelect={() => edgeStyleStore.set(option.value)}
                />
              ))}
            </OrbSection>
            <OrbSection label="Appearance">
              {APPEARANCE_OPTIONS.map((option) => (
                <OrbOption
                  active={appTheme === option.value}
                  key={option.value}
                  label={option.label}
                  onSelect={() => themeStore.set(option.value)}
                />
              ))}
            </OrbSection>
            {socketZones ? (
              <OrbSection label="Experimental">
                <OrbToggle
                  checked={socketZones.enabled}
                  label="Socket zones"
                  onCheckedChange={socketZones.onChange}
                />
              </OrbSection>
            ) : null}
            <OrbSection label="System Settings">
              <OrbToggle
                checked={llmMock}
                label="Mock LLM"
                onCheckedChange={(next) => $llmMock.set(next)}
              />
              {systemAction && (
                <OrbAction
                  label={systemAction.label}
                  onSelect={() => {
                    setOpen(false);
                    systemAction.onSelect();
                  }}
                />
              )}
              {account === undefined ? null : (
                <OrbAccount
                  account={account}
                  closeMenu={() => setOpen(false)}
                />
              )}
            </OrbSection>
            {actions.length === 0 ? null : (
              <OrbSection label="Actions">
                {actions.map((action) => (
                  <OrbAction
                    key={action.label}
                    label={action.label}
                    onSelect={() => {
                      setOpen(false);
                      action.onSelect();
                    }}
                  />
                ))}
              </OrbSection>
            )}
            <OrbSection label="Help">
              <OrbAction
                keys="⌘ K"
                label="Keyboard shortcuts"
                onSelect={() => {
                  setOpen(false);
                  onShowShortcuts();
                }}
              />
            </OrbSection>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {/* Match the canvas overlays and the zoom controls' 36px width. */}
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Canvas settings"
        className="absolute right-[20px] bottom-[20px] z-[12] h-9 w-9 rounded-full border border-[var(--chip-border)] bg-[var(--chip)] text-foreground shadow-glass backdrop-blur-[10px] hover:bg-overlay-hover"
        onClick={() => setOpen((value) => !value)}
        ref={triggerRef}
        type="button"
      >
        <AnimatePresence initial={false}>
          <motion.span
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            className="absolute inset-0 grid place-items-center"
            exit={{ opacity: 0, rotate: 90, scale: 0.5 }}
            initial={{ opacity: 0, rotate: -90, scale: 0.5 }}
            key={open ? "close" : "sparkle"}
            transition={MOTION_SPRING.settle}
          >
            {open ? (
              <X size={15} />
            ) : (
              <Sparkle fill="currentColor" size={15} stroke="none" />
            )}
          </motion.span>
        </AnimatePresence>
      </button>
    </div>
  );
}
