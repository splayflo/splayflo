import { useIsPresent } from "motion/react";
import * as React from "react";
import {
  ImageComparison,
  type ImageComparisonProps,
} from "@/components/ImageComparison";
import { useViewerDensity } from "./ViewerDensityContext";
import { ViewerMediaSizeContext } from "./ViewerMediaSizeContext";

/** Only the live presentation acknowledges leases; closing overlay copies are inert. */
export function ViewerComparisonImage(props: ImageComparisonProps) {
  const present = useIsPresent();
  const density = useViewerDensity();
  const report = React.useContext(ViewerMediaSizeContext);
  const pane = React.useRef<HTMLDivElement>(null);
  const [presented, setPresented] = React.useState({
    width: props.after.width,
    height: props.after.height,
  });
  const { width, height } = presented;
  const acknowledge = React.useCallback(
    (key: string) => {
      if (!present || key !== props.pairKey) {
        return;
      }
      setPresented((previous) =>
        previous.width === props.after.width &&
        previous.height === props.after.height
          ? previous
          : { width: props.after.width, height: props.after.height }
      );
      props.onPairReady?.(key);
    },
    [
      present,
      props.pairKey,
      props.after.width,
      props.after.height,
      props.onPairReady,
    ]
  );
  React.useLayoutEffect(() => {
    if (density === "node" && pane.current && report) {
      report({ width, height }, pane.current);
    }
  }, [density, report, width, height]);
  return (
    <div className="h-full min-h-0 w-full" ref={pane}>
      <ImageComparison {...props} fit onPairReady={acknowledge} />
    </div>
  );
}
