import { Toaster as SonnerToaster, type ToasterProps } from "sonner";
import { useResolvedAppTheme } from "@/stores/theme";

/** Align the bottom of the toast with the orb and zoom controls. */
const CHROME_INSET_PX = 20;

/**
 * Where toasts appear. The cards themselves are `ToastCard`s raised by
 * `toast` (see `./toast.tsx`); sonner only places, stacks, times and swipes
 * them, so none of its own toast styling is in play.
 *
 * Bottom-center keeps a toast off the canvas corners: bottom-right is the orb,
 * bottom-left the history and zoom stack. `expand` keeps the stack fanned
 * out: sonner collapses it until hover, and a touch has no hover.
 */
function Toaster(props: ToasterProps) {
  const theme = useResolvedAppTheme();

  return (
    <SonnerToaster
      expand
      offset={CHROME_INSET_PX}
      position="bottom-center"
      theme={theme}
      {...props}
    />
  );
}

export { Toaster };
export { toast } from "./toast";
