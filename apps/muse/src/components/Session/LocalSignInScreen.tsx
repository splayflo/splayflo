import { useStore } from "@nanostores/react";
import {
  AnimatePresence,
  Button,
  Checkbox,
  cn,
  ExpandBlock,
  Input,
  Label,
} from "@splayflo/uikit";
import * as React from "react";
import {
  LEAVE_ANYWAY_LABEL,
  SIGN_IN_FAILED_TEXT,
  UNSAVED_LEAVE_TEXT,
} from "@/session/constants";
import type {
  createLocalSignIn,
  LocalSignInResult,
} from "@/session/createLocalSignIn";
import { SessionCard } from "./SessionCard";

const USERNAME_HINT =
  "Use 3–32 letters (A–Z), digits, dashes or underscores. Start with a letter or digit.";
const PASSWORD_HINT = "Use 12–128 characters.";
const ERRORS = {
  invalid: "Check the username and password format.",
  denied: "Incorrect username or password.",
  "invalid-setup":
    "This setup link is invalid or expired. Restart Muse and open the new setup link from the server.",
  "already-created": "The local account already exists. Sign in to continue.",
  limited: "Too many attempts. Wait a few minutes and try again.",
  failed: SIGN_IN_FAILED_TEXT,
  unsaved: UNSAVED_LEAVE_TEXT,
} satisfies Record<Exclude<LocalSignInResult, "left">, string>;

function FieldHint({
  id,
  show,
  invalid,
  text,
}: {
  id: string;
  show: boolean;
  invalid: boolean;
  text: string;
}) {
  return (
    <AnimatePresence initial={false}>
      {show || invalid ? (
        <ExpandBlock key={id}>
          <p
            className={cn(
              "text-xs transition-colors",
              invalid ? "text-destructive" : "text-muted-foreground"
            )}
            id={id}
            role={invalid ? "alert" : undefined}
          >
            {text}
          </p>
        </ExpandBlock>
      ) : null}
    </AnimatePresence>
  );
}

type LocalSignInScreenProps = {
  auth: ReturnType<typeof createLocalSignIn>;
};

export function LocalSignInScreen({ auth }: LocalSignInScreenProps) {
  const mode = useStore(auth.$mode);
  const setup = mode === "setup";
  const local =
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "localhost";
  const action = setup ? "Create local account" : "Sign in";
  const [issue, setIssue] = React.useState<
    keyof typeof ERRORS | "username" | "password" | null
  >(null);
  const [busy, setBusy] = React.useState(false);
  const [remember, setRemember] = React.useState(true);
  const username = React.useRef<HTMLInputElement>(null);
  const password = React.useRef<HTMLInputElement>(null);
  const request = React.useRef<AbortController | null>(null);

  React.useLayoutEffect(() => () => request.current?.abort(), []);

  const submit = async (skipSave: boolean) => {
    const user = username.current;
    const pass = password.current;
    if (!(user && pass) || request.current) {
      return;
    }
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/.test(user.value)) {
      user.focus();
      setIssue("username");
      return;
    }
    if (pass.value.length < 12 || pass.value.length > 128) {
      pass.focus();
      setIssue("password");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setIssue(null);
    setBusy(true);
    const result = await auth.submit(
      { username: user.value, password: pass.value, rememberMe: remember },
      controller.signal,
      { skipSave }
    );
    if (controller.signal.aborted) {
      return;
    }
    request.current = null;
    if (result !== "unsaved") {
      pass.value = "";
    }
    if (result !== "left") {
      setIssue(result);
      setBusy(false);
    }
  };

  return (
    <SessionCard>
      <form
        aria-busy={busy}
        aria-label={action}
        className="flex flex-col gap-5"
        method="post"
        noValidate
        onInput={() => setIssue(null)}
        onSubmit={(event) => {
          event.preventDefault();
          submit(false);
        }}
      >
        <AnimatePresence initial={false}>
          {setup ? (
            <ExpandBlock key="setup">
              <p className="text-muted-foreground text-sm">
                Choose a username and password for this copy of Muse.
              </p>
            </ExpandBlock>
          ) : null}
          {mode === "authorize" ? (
            <ExpandBlock key="authorize">
              <p className="text-muted-foreground text-sm">
                Sign in to review this agent’s access request.
              </p>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
        <div className="grid gap-2">
          <Label htmlFor="local-username">Username</Label>
          <Input
            aria-describedby={
              setup || issue === "username" ? "username-hint" : undefined
            }
            aria-invalid={issue === "username"}
            autoCapitalize="none"
            autoComplete="username"
            autoCorrect="off"
            data-local-credential=""
            id="local-username"
            name="username"
            readOnly={busy}
            ref={username}
            required
            spellCheck={false}
            type="text"
          />
          <FieldHint
            id="username-hint"
            invalid={issue === "username"}
            show={setup}
            text={USERNAME_HINT}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="local-password">Password</Label>
          <Input
            aria-describedby={
              setup || issue === "password" ? "password-hint" : undefined
            }
            aria-invalid={issue === "password"}
            autoComplete={setup ? "new-password" : "current-password"}
            data-local-credential=""
            id="local-password"
            name="password"
            readOnly={busy}
            ref={password}
            required
            type="password"
          />
          <FieldHint
            id="password-hint"
            invalid={issue === "password"}
            show={setup}
            text={PASSWORD_HINT}
          />
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            checked={remember}
            disabled={busy}
            id="local-remember"
            onCheckedChange={(checked) => setRemember(checked === true)}
          />
          <Label htmlFor="local-remember">Remember this device</Label>
        </div>
        <Button loading={busy} type="submit">
          {action}
        </Button>
        <AnimatePresence initial={false}>
          {issue && issue !== "username" && issue !== "password" ? (
            <ExpandBlock className="grid gap-3" key={issue}>
              <p className="text-destructive text-sm" role="alert">
                {ERRORS[issue]}
              </p>
              {issue === "unsaved" ? (
                <Button
                  onClick={() => submit(true)}
                  type="button"
                  variant="outline"
                >
                  {LEAVE_ANYWAY_LABEL}
                </Button>
              ) : null}
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
        <AnimatePresence initial={false}>
          {mode === "sign-in" && local ? (
            <ExpandBlock key="first-use">
              <p className="text-muted-foreground text-sm">
                <strong className="font-semibold text-foreground">
                  New installation?
                </strong>{" "}
                Open the private link in the setup file listed in your terminal.
                <code className="mt-1 block break-all text-xs">
                  apps/server/sqlite.db.setup.txt
                </code>
              </p>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
      </form>
    </SessionCard>
  );
}
