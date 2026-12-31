import * as React from "react";
import { cn } from "@/utils/cn";
import { Badge } from "../Badge";
import { formatVersionId } from "./utils/formatVersionId";
import type { Version, VersionDetails } from "./VersionPicker.types";

type VersionDetailsCardProps = {
  id: Version["id"];
  tag?: string;
  details: VersionDetails;
  className?: string;
};

/** Read-only facts about one generated version. The container styles it. */
export function VersionDetailsCard({
  id,
  tag,
  details,
  className,
}: VersionDetailsCardProps) {
  const rows: ReadonlyArray<readonly [string, string | undefined]> = [
    ["Model", details.model],
    ["Host", details.host],
    [
      "Operation",
      details.endpoint === undefined
        ? details.operation
        : `${details.operation} · ${details.endpoint}`,
    ],
    ["Settings", details.settings],
    ["Started", details.started],
    ["Took", details.took],
  ];

  return (
    <div
      className={cn("min-w-0 text-xs", className)}
      data-slot="version-details-card"
    >
      <div className="mb-1.5 flex items-center gap-1.5">
        <span className="font-mono text-foreground tabular-nums">
          {formatVersionId(id)}
        </span>
        {tag ? (
          <Badge colorScheme="info" size="sm">
            {tag}
          </Badge>
        ) : null}
        {details.mock ? (
          <Badge colorScheme="warning" size="sm">
            mock
          </Badge>
        ) : null}
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-0.5">
        {rows.map(([label, value]) =>
          value === undefined ? null : (
            <React.Fragment key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="min-w-0 break-words text-foreground">{value}</dd>
            </React.Fragment>
          )
        )}
      </dl>
    </div>
  );
}
