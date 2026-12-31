import type { ComponentPropsWithRef } from "react";

type IconProps = ComponentPropsWithRef<"svg"> & { size?: number | string };

export function createIcon(path: string) {
  return function Icon({ size = 24, children, ...props }: IconProps) {
    const labeled = props["aria-label"] || props["aria-labelledby"];
    return (
      <svg
        aria-hidden={labeled ? undefined : true}
        data-ui-icon=""
        fill="none"
        focusable="false"
        height={size}
        role={labeled ? "img" : undefined}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        viewBox="0 0 24 24"
        width={size}
        {...props}
      >
        <path d={path} />
        {children}
      </svg>
    );
  };
}
