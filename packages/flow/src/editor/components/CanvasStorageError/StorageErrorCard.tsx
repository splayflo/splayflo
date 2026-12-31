import { Card } from "@splayflo/uikit";
import type * as React from "react";

/** The card both storage error screens sit in, centred over the stage. */
export function StorageErrorCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid h-full w-full place-items-center p-4">
      <Card className="w-full max-w-sm" variant="elevated">
        <Card.Header>
          <Card.Title>{title}</Card.Title>
        </Card.Header>
        <Card.Content className="flex flex-col gap-4">{children}</Card.Content>
      </Card>
    </div>
  );
}
