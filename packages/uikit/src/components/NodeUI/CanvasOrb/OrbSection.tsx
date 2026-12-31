import type { ReactNode } from "react";

/**
 * One labelled group of rows in the orb menu. The menu holds several unrelated
 * canvas settings, and a header per group is what keeps them from reading as
 * one long undifferentiated list.
 */
export function OrbSection({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <>
      <div className="px-[10px] pt-[7px] pb-[5px] text-muted-foreground text-section uppercase">
        {label}
      </div>
      {children}
    </>
  );
}
