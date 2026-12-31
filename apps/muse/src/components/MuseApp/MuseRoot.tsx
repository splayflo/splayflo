import { MotionProvider } from "@splayflo/uikit";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { queryClient } from "@/lib/queryClient";

type MuseRootProps = {
  children: ReactNode;
  /** The page's query client; tests pass their own. */
  client?: typeof queryClient;
};

/**
 * The providers the whole page sits under, in the order `main.tsx` mounts
 * them: queries first, then the motion setting (the person's "Reduce
 * motion"), so every animation under `children` follows it.
 */
export function MuseRoot({ children, client = queryClient }: MuseRootProps) {
  return (
    <QueryClientProvider client={client}>
      <MotionProvider>{children}</MotionProvider>
    </QueryClientProvider>
  );
}
