import { createContext, type ReactNode } from "react";
import { getPack } from "./registry";
import type { AnimationPack } from "./types";

export const AnimationPackContext = createContext<AnimationPack | null>(null);

type AnimationPackProviderProps = {
  packId: string;
  children: ReactNode;
};

export function AnimationPackProvider({
  packId,
  children,
}: AnimationPackProviderProps) {
  return (
    <AnimationPackContext.Provider value={getPack(packId)}>
      {children}
    </AnimationPackContext.Provider>
  );
}
