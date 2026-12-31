import { useStore } from "@nanostores/react";
import { useEffect, useState } from "react";
import { Moon, Sun } from "@/icons";
import { themeStore, toggleTheme } from "../../stores/theme";

const toggleButtonStyles =
  "inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2";

const iconStyles = "h-5 w-5";

export function ThemeToggle() {
  const $theme = useStore(themeStore);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const resolvedTheme = mounted
    ? $theme === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : $theme
    : undefined;

  return (
    <button
      aria-label="Toggle theme"
      className={toggleButtonStyles}
      onClick={toggleTheme}
      type="button"
    >
      {resolvedTheme === "light" ? (
        <Moon className={iconStyles} />
      ) : resolvedTheme === "dark" ? (
        <Sun className={iconStyles} />
      ) : (
        <div className={iconStyles} />
      )}
    </button>
  );
}
