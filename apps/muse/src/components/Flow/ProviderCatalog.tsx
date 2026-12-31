import { useStore } from "@nanostores/react";
import {
  $modelCatalog,
  modelRecoveryAction,
  type UseModelCatalogResult,
} from "@splayflo/flow";
import { providerWithoutEndpoints } from "@splayflo/models";
import {
  $llmMock,
  AnimatePresence,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  ExpandBlock,
  Input,
  SegmentedControl,
} from "@splayflo/uikit";
import * as React from "react";
import { providerCatalogNotes } from "./providerCatalogNotes";
import { providerCatalogRows } from "./providerCatalogRows";
import { providerDirectoryRows } from "./providerDirectoryRows";

type Mode = UseModelCatalogResult["providerMode"];
type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  providerMode: Mode;
  getTrigger: () => HTMLButtonElement | null;
};

function Setup({ owner }: { owner: boolean }) {
  const local =
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "localhost";
  const port = window.location.port;
  if (!owner) {
    return <p>Ask the server owner to connect a provider for live results.</p>;
  }
  return (
    <div className="space-y-2">
      <p>
        <strong className="font-semibold text-foreground">
          Start with Kie.ai.
        </strong>{" "}
        One key covers images, video and Replace. It also covers Sound and Music
        when listed for this session. Text and Chat need another provider.
      </p>
      {local ? (
        <div className="space-y-1">
          <p>
            Using the local launcher? After syncing, sign out and stop Muse.
            Export <code>KIE_API_KEY</code> privately in your terminal, then
            restart on the same port.
          </p>
          <code className="block select-all break-words text-foreground">
            sh scripts/start-local.sh{" "}
            <span className="whitespace-nowrap">
              --kie{port && port !== "3001" ? ` ${port}` : ""}
            </span>
          </code>
        </div>
      ) : (
        <p>
          Set <code>KIE_API_KEY</code> and <code>LLM_PROVIDER=kie</code> on the
          server, then restart Muse.
        </p>
      )}
      <p>Live runs send content to the provider and may cost money.</p>
    </div>
  );
}

function CatalogBody({ providerMode }: { providerMode: Mode }) {
  const samples = useStore($llmMock);
  const catalog = useStore($modelCatalog);
  const [query, setQuery] = React.useState("");
  const [view, setView] = React.useState("all");
  const [showProviders, setShowProviders] = React.useState(false);
  const directoryId = React.useId();
  const disconnected =
    providerMode === "mock-only" || providerMode === "unconfigured";
  const unknown = !providerMode || providerMode === "unknown";
  const rows = React.useMemo(
    () => providerCatalogRows(catalog, providerMode, samples),
    [catalog, providerMode, samples]
  );
  const notes =
    providerMode === "configured" && !catalog.isLoading
      ? providerCatalogNotes(catalog.access, rows, samples)
      : [];
  const filter = query.trim().toLowerCase();
  const direct = view === "all" ? providerWithoutEndpoints(filter) : undefined;
  const matches = rows.filter(
    (row) =>
      (view !== "defaults" || row.defaults.length > 0) &&
      (view !== "available" || row.available) &&
      [
        row.name,
        row.id,
        row.host,
        row.vendor,
        ...row.uses,
        ...row.defaults,
      ].some((value) => value.toLowerCase().includes(filter))
  );
  const directory = providerDirectoryRows(catalog, providerMode);
  const hosts = directory.filter((row) => row.configured);
  const refresh = modelRecoveryAction(false);
  const configured =
    hosts.length === 1
      ? `${hosts[0]?.label} is configured.`
      : hosts.length > 1
        ? `${hosts.length} providers configured.`
        : "Check each model.";
  return (
    <>
      <div className="pr-5">
        <DialogHeader>
          <DialogTitle>Models &amp; providers</DialogTitle>
          <div className="min-h-10 sm:min-h-5">
            <DialogDescription>
              {catalog.isLoading
                ? "Checking model availability…"
                : unknown
                  ? "Couldn’t load the model list. Try refreshing."
                  : disconnected
                    ? samples
                      ? "No AI providers connected. Samples only."
                      : "No AI providers connected. Local tools still work."
                    : samples
                      ? "Mock LLM is on. Showing samples only."
                      : `${configured} Live runs may cost money.`}
            </DialogDescription>
          </div>
        </DialogHeader>
      </div>
      <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-1 pb-1 text-muted-foreground text-sm">
        <AnimatePresence initial={false}>
          {notes.length > 0 ? (
            <ExpandBlock key="guidance">
              <div className="space-y-1.5 rounded-field border border-border p-3 text-xs leading-relaxed">
                {notes.map((note) => (
                  <p key={note}>{note}</p>
                ))}
              </div>
            </ExpandBlock>
          ) : null}
          {disconnected ? (
            <ExpandBlock key="setup">
              <section className="space-y-3 rounded-field border border-border p-3 text-xs leading-relaxed">
                <Setup owner={catalog.access?.owner === true} />
                <Button
                  className="disabled:text-muted-foreground disabled:opacity-100"
                  disabled={samples || catalog.isLoading}
                  onClick={modelRecoveryAction(true).onClick}
                  size="sm"
                  type="button"
                  variant="surface"
                >
                  {samples ? "Samples enabled" : "Use sample results"}
                </Button>
              </section>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button
              aria-controls={showProviders ? directoryId : undefined}
              aria-expanded={showProviders}
              onClick={() => setShowProviders((shown) => !shown)}
              size="sm"
              type="button"
              variant={showProviders ? "surface" : "outline"}
            >
              Providers
            </Button>
            <Button
              disabled={catalog.isLoading}
              onClick={refresh.onClick}
              size="sm"
              type="button"
              variant="outline"
            >
              {refresh.label}
            </Button>
          </div>
          <AnimatePresence initial={false}>
            {showProviders ? (
              <ExpandBlock key="providers">
                <ul
                  aria-label="Providers"
                  className="space-y-2 rounded-field border border-border p-3 text-xs"
                  id={directoryId}
                >
                  {directory.map((row) => (
                    <li
                      className="flex flex-wrap items-center justify-between gap-1"
                      key={row.id}
                    >
                      <span className="font-semibold text-foreground">
                        {row.label}
                      </span>
                      <span>{row.status}</span>
                    </li>
                  ))}
                </ul>
              </ExpandBlock>
            ) : null}
            {catalog.isStale && !unknown && !catalog.isLoading ? (
              <ExpandBlock key="stale">
                <p className="text-xs">Some details may be out of date.</p>
              </ExpandBlock>
            ) : null}
          </AnimatePresence>
        </div>
        <div className="space-y-2">
          <Input
            aria-label="Search models and providers"
            autoComplete="off"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Model, provider or task"
            type="search"
            value={query}
          />
          <SegmentedControl
            items={[
              { value: "all", label: "All" },
              { value: "defaults", label: "Defaults" },
              { value: "available", label: samples ? "Samples" : "Available" },
            ]}
            onValueChange={setView}
            value={view}
          />
        </div>
        <div className="space-y-2">
          <AnimatePresence initial={false}>
            {direct ? (
              <ExpandBlock key={direct.id}>
                <p className="text-xs leading-relaxed">{direct.reason}</p>
              </ExpandBlock>
            ) : null}
          </AnimatePresence>
          <p aria-live="polite" className="text-xs">
            {matches.length === 0
              ? view === "available" && !filter
                ? samples
                  ? "No samples available."
                  : "No live models available."
                : "No models match these filters."
              : `${matches.length} ${matches.length === 1 ? "model" : "models"}`}
          </p>
          <ul aria-label="Models" className="divide-y divide-border">
            {matches.map((row) => (
              <li className="space-y-1 py-3" key={row.id}>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-semibold text-foreground">
                    {row.name}
                  </span>
                  <Badge
                    colorScheme={
                      row.available ? (samples ? "info" : "success") : "neutral"
                    }
                    size="md"
                  >
                    {row.status}
                  </Badge>
                </div>
                <p className="text-xs">{[row.host, ...row.uses].join(" · ")}</p>
                {row.defaults.length > 0 ? (
                  <p className="text-foreground text-xs">
                    Default for {row.defaults.join(", ")}
                  </p>
                ) : null}
                <code className="block select-all break-all text-xs">
                  {row.id}
                </code>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

export function ProviderCatalog({
  open,
  onOpenChange,
  providerMode,
  getTrigger,
}: Props) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        layout="list"
        onCloseAutoFocus={(event) => {
          const trigger = getTrigger();
          if (trigger) {
            event.preventDefault();
            trigger.focus({ preventScroll: true });
          }
        }}
      >
        <CatalogBody providerMode={providerMode} />
      </DialogContent>
    </Dialog>
  );
}
