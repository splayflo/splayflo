import * as React from "react";

type PromptBindingBoundaryProps = {
  /** The stored string, read-only: what the field shows if binding throws. */
  fallback: React.ReactNode;
  children: React.ReactNode;
};

/**
 * Keeps a prompt field's failure to bind inside the field (Yjs editor model
 * spec §5, "Guards"): it logs the error and shows the stored string
 * read-only, and the canvas stays up.
 */
export class PromptBindingBoundary extends React.Component<
  PromptBindingBoundaryProps,
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    console.error("Prompt: the editor could not bind to its text", error);
  }

  render(): React.ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
