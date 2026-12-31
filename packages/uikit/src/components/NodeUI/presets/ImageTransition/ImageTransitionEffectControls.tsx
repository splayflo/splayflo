import { SegmentedControl } from "@/components/SegmentedControl";
import type { ImageTransitionSettings } from "./ImageTransition.types";
import { ImageTransitionParameter } from "./ImageTransitionParameter";

/** Every transition uses this same stack; a preset only fills some of its values. */
export function ImageTransitionEffectControls({
  settings,
  onChange,
  onCommit,
}: {
  settings: ImageTransitionSettings;
  onChange: (patch: Partial<ImageTransitionSettings>) => void;
  onCommit: () => void;
}) {
  return (
    <div
      className="flex flex-col gap-6"
      data-slot="image-transition-effect-controls"
    >
      <section className="flex flex-col gap-4">
        <h3 className="font-medium text-sm">Travel</h3>
        <ImageTransitionParameter
          help="How close the camera gets to the connection point. Keep this deep for the tunnel illusion."
          label="Zoom depth"
          logarithmic
          max={256}
          min={1}
          onChange={(depth) => onChange({ depth })}
          onCommit={onCommit}
          step={0.1}
          unit="×"
          value={settings.depth}
        />
        <ImageTransitionParameter
          help="Rotate into the first point and out of the second while the camera approaches."
          label="Rotation"
          max={180}
          min={-180}
          onChange={(spin) => onChange({ spin })}
          onCommit={onCommit}
          step={1}
          unit="°"
          value={settings.spin ?? 0}
        />
        <ImageTransitionParameter
          help="Higher values keep the full image visible longer and shorten the closest passage."
          label="Zoom concentration"
          max={16}
          min={1}
          onChange={(focus) => onChange({ focus })}
          onCommit={onCommit}
          step={0.1}
          unit=""
          value={settings.focus ?? 1}
        />
      </section>
      <section className="flex flex-col gap-4">
        <h3 className="font-medium text-sm">Join alignment</h3>
        <ImageTransitionParameter
          help="Match the incoming feature's size at the closest point. The final image framing stays the same."
          label="Join scale"
          logarithmic
          max={4}
          min={0.25}
          onChange={(arrivalScale) => onChange({ arrivalScale })}
          onCommit={onCommit}
          step={0.01}
          unit="×"
          value={settings.arrivalScale ?? 1}
        />
        <ImageTransitionParameter
          help="Line up the incoming edge at the connection, then release it into the final image."
          label="Join angle"
          max={180}
          min={-180}
          onChange={(arrivalAngle) => onChange({ arrivalAngle })}
          onCommit={onCommit}
          step={1}
          unit="°"
          value={settings.arrivalAngle ?? 0}
        />
      </section>
      <section className="flex flex-col gap-4">
        <h3 className="font-medium text-sm">Deformation</h3>
        <ImageTransitionParameter
          help="Bend the source image around the connection without replacing the camera move."
          label="Bend"
          max={100}
          min={0}
          onChange={(distortion) => onChange({ distortion: distortion / 100 })}
          onCommit={onCommit}
          step={1}
          unit="%"
          value={(settings.distortion ?? 0) * 100}
        />
        <ImageTransitionParameter
          help="Pull opposite sides of the image past one another. Negative values reverse the fold."
          label="Shear"
          max={100}
          min={-100}
          onChange={(shear) => onChange({ shear: shear / 100 })}
          onCommit={onCommit}
          step={1}
          unit="%"
          value={(settings.shear ?? 0) * 100}
        />
        <ImageTransitionParameter
          help="Orient the bend and shear. It does not slide the image off the screen."
          label="Bend direction"
          max={180}
          min={-180}
          onChange={(angle) => onChange({ angle })}
          onCommit={onCommit}
          step={1}
          unit="°"
          value={settings.angle ?? 0}
        />
      </section>
      <section className="flex flex-col gap-4">
        <h3 className="font-medium text-sm">At the connection</h3>
        <p className="text-meta text-muted-foreground">
          Layer these on the same move. Zero turns an effect off.
        </p>
        <ImageTransitionParameter
          help="Break the image into displaced slices as it passes through the connection."
          label="Glitch"
          max={100}
          min={0}
          onChange={(glitch) => onChange({ glitch: glitch / 100 })}
          onCommit={onCommit}
          step={1}
          unit="%"
          value={(settings.glitch ?? 0) * 100}
        />
        <ImageTransitionParameter
          help="Separate color channels around the connection. Combine with glitch or use it alone."
          label="Color split"
          max={100}
          min={0}
          onChange={(chromatic) => onChange({ chromatic: chromatic / 100 })}
          onCommit={onCommit}
          step={1}
          unit="%"
          value={(settings.chromatic ?? 0) * 100}
        />
        <ImageTransitionParameter
          help="Hold and release the camera in steps near the changeover; the full transition stays in order."
          label="Stutter"
          max={100}
          min={0}
          onChange={(stutter) => onChange({ stutter: stutter / 100 })}
          onCommit={onCommit}
          step={1}
          unit="%"
          value={(settings.stutter ?? 0) * 100}
        />
        <ImageTransitionParameter
          help="Spread impact effects farther before and after the connection. Lower values keep them brief."
          label="Impact reach"
          max={50}
          min={2}
          onChange={(impactWidth) =>
            onChange({ impactWidth: impactWidth / 100 })
          }
          onCommit={onCommit}
          step={1}
          unit="%"
          value={(settings.impactWidth ?? 0.18) * 100}
        />
      </section>
      <section className="flex flex-col gap-4">
        <h3 className="font-medium text-sm">Timing</h3>
        <ImageTransitionParameter
          help="Move the handoff earlier or later. The departure and arrival retain their own motion."
          label="Changeover"
          max={90}
          min={10}
          onChange={(handoff) => onChange({ handoff: handoff / 100 })}
          onCommit={onCommit}
          step={1}
          unit="%"
          value={settings.handoff * 100}
        />
        <ImageTransitionParameter
          help="How long the two close views overlap at the connection."
          label="Blend span"
          max={100}
          min={1}
          onChange={(softness) => onChange({ softness: softness / 100 })}
          onCommit={onCommit}
          step={1}
          unit="%"
          value={settings.softness * 100}
        />
        <div className="flex flex-col gap-2">
          <span className="text-meta text-muted-foreground">Pace</span>
          <SegmentedControl
            items={[
              { value: "linear", label: "Even" },
              { value: "smooth", label: "Smooth" },
              { value: "punch", label: "Punch" },
            ]}
            onValueChange={(easing) => {
              if (
                easing === "linear" ||
                easing === "smooth" ||
                easing === "punch"
              ) {
                onChange({ easing });
                onCommit();
              }
            }}
            value={settings.easing ?? "smooth"}
          />
        </div>
      </section>
    </div>
  );
}
