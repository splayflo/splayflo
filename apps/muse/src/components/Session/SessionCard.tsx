import { Card } from "@splayflo/uikit";
import type * as React from "react";

/** The card every session screen sits in: a SplayFlo eyebrow over Muse's name, then its own lines. */
export function SessionCard({ children }: { children: React.ReactNode }) {
  return (
    <Card className="w-full max-w-sm" variant="elevated">
      <Card.Header className="gap-3">
        <span className="font-medium text-muted-foreground text-xs tracking-[-0.01em]">
          SplayFlo
        </span>
        <Card.Title>Muse</Card.Title>
      </Card.Header>
      <Card.Content className="flex flex-col gap-4">{children}</Card.Content>
    </Card>
  );
}
