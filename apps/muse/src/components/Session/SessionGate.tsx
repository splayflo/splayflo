import { useStore } from "@nanostores/react";
import * as React from "react";
import { SIGNING_OUT_LABEL } from "@/components/SignOut/constants";
import { SigningOutScreen } from "@/components/SignOut/SigningOutScreen";
import { museSession } from "@/session/museSession";
import type { MuseSession, SessionState } from "@/session/types";
import { museSignOut } from "@/signOut/museSignOut";
import type { MuseSignOut } from "@/signOut/types";
import { LocalSignInScreen } from "./LocalSignInScreen";
import { PersonChangedScreen } from "./PersonChangedScreen";
import { SessionOverlay } from "./SessionOverlay";
import { SignedOutScreen } from "./SignedOutScreen";
import { UnreachableScreen } from "./UnreachableScreen";

type SessionGateProps = {
  children: React.ReactNode;
  session?: MuseSession;
  /** The page's sign-outs; tests pass their own. */
  signOut?: MuseSignOut;
};

/** The screen a state shows, or null when the app shows alone. */
function screenFor(
  state: SessionState,
  session: MuseSession,
  signOut: MuseSignOut
) {
  if (state.kind === "signed-out") {
    if (session.localSignIn) {
      return <LocalSignInScreen auth={session.localSignIn} />;
    }
    return (
      <SignedOutScreen error={state.error} onSignIn={session.startSignIn} />
    );
  }
  if (state.kind === "person-changed") {
    const { current } = state;
    return (
      <PersonChangedScreen
        current={current}
        onContinue={session.continueAsCurrent}
        onSignOut={(options) => signOut.signOutCurrent(current.id, options)}
        stored={state.stored}
      />
    );
  }
  if (state.kind === "unreachable") {
    return (
      <UnreachableScreen
        onRetry={() => {
          // retry() never rejects: fetchMe answers every failure as a value.
          session.retry();
        }}
      />
    );
  }
  if (state.kind === "access-denied") {
    return (
      <UnreachableScreen
        message="Access to Muse was denied."
        onRetry={session.retry}
      />
    );
  }
  return null;
}

const OVERLAY_LABELS = {
  "signed-out": "Signed out",
  "person-changed": "Someone else signed in",
  "access-denied": "Access denied",
  unreachable: "Can't reach the server",
};

/**
 * Renders the app only once `GET /api/me` has named a person. Until then the
 * page shows the check, the signed-out screen, "Can't reach the server" or
 * "last used by". From then on the app stays mounted, and a lost session
 * puts its screen over the canvas instead. "Signing out…" (sync spec §12)
 * goes over the app while this tab signs out (`signOut.$state`, with step
 * 3's stop) and while another tab's sign-out parks this one
 * (`signOut.$signingOut`): over the closed canvases, or over nothing on a
 * page whose loader waits behind that sign-out. It takes the place of a
 * lost session's screen, since a sign-out ends the session before it
 * reloads.
 */
export function SessionGate({
  children,
  session = museSession,
  signOut = museSignOut,
}: SessionGateProps) {
  const state = useStore(session.$state);
  const localAccount = useStore(session.$localAccount);
  const ownSignOut = useStore(signOut.$state);
  const parked = useStore(signOut.$signingOut);
  const masked = useStore(session.$privateMasked);

  React.useLayoutEffect(() => {
    const body = document.body;
    const inerted = new Set<Element>();
    const hiddenFromAccessibility = new Map<Element, string | null>();
    const exempt = (child: Element) =>
      child.hasAttribute("data-muse-session-overlay");
    const hidePortals = () => {
      for (const child of Array.from(body.children)) {
        if (exempt(child)) {
          continue;
        }
        if (!child.hasAttribute("inert")) {
          child.setAttribute("inert", "");
          inerted.add(child);
        }
        const prior = child.getAttribute("aria-hidden");
        if (prior !== "true") {
          if (!hiddenFromAccessibility.has(child)) {
            hiddenFromAccessibility.set(child, prior);
          }
          child.setAttribute("aria-hidden", "true");
        }
      }
    };
    const observer = new MutationObserver(hidePortals);
    const release = () => {
      observer.disconnect();
      body.removeAttribute("data-muse-private-masked");
      for (const child of inerted) {
        child.removeAttribute("inert");
      }
      inerted.clear();
      for (const [child, prior] of hiddenFromAccessibility) {
        if (prior === null) {
          child.removeAttribute("aria-hidden");
        } else {
          child.setAttribute("aria-hidden", prior);
        }
      }
      hiddenFromAccessibility.clear();
    };
    const syncMask = () => {
      const hasPrivateView = session.$localAccount.get() !== null;
      const shouldMask =
        hasPrivateView &&
        (session.$privateMasked.get() ||
          signOut.$state.get().kind !== "idle" ||
          signOut.$signingOut.get());
      if (!shouldMask) {
        release();
        return;
      }
      body.setAttribute("data-muse-private-masked", "");
      hidePortals();
      observer.observe(body, { childList: true });
    };
    const stopOutsideKeys = (event: Event) => {
      if (
        body.hasAttribute("data-muse-private-masked") &&
        !(
          event.target instanceof Element &&
          event.target.closest("[data-muse-session-overlay]")
        )
      ) {
        if (event.type === "paste") {
          event.preventDefault();
        }
        event.stopImmediatePropagation();
      }
    };
    const subscriptions = [
      session.$privateMasked.listen(syncMask),
      session.$localAccount.listen(syncMask),
      signOut.$state.listen(syncMask),
      signOut.$signingOut.listen(syncMask),
    ];
    window.addEventListener("keydown", stopOutsideKeys, true);
    window.addEventListener("paste", stopOutsideKeys, true);
    syncMask();
    return () => {
      for (const unsubscribe of subscriptions) {
        unsubscribe();
      }
      release();
      window.removeEventListener("keydown", stopOutsideKeys, true);
      window.removeEventListener("paste", stopOutsideKeys, true);
    };
  }, [session, signOut]);

  React.useEffect(() => session.start(), [session]);
  // A page whose person never resolves (signed out, or "This browser was
  // last used by …") never starts its storage, so the storage's own recover
  // never runs there: this runs it, once per page (sync spec §12).
  React.useEffect(() => {
    signOut.recoverWithoutPerson();
  }, [signOut]);

  if (localAccount === null) {
    return (
      <div className="grid h-full w-full place-items-center overflow-y-auto p-4">
        {screenFor(state, session, signOut) ?? (
          <output className="sr-only">Checking sign-in…</output>
        )}
      </div>
    );
  }
  let overlay: React.ReactNode = null;
  if (ownSignOut.kind !== "idle" || parked) {
    overlay = (
      // Keyed by the step: the stop's buttons take the focus as they appear.
      <SessionOverlay
        key={`signing-out:${ownSignOut.kind}`}
        label={SIGNING_OUT_LABEL}
      >
        <SigningOutScreen onAnswer={signOut.answer} state={ownSignOut} />
      </SessionOverlay>
    );
  } else if (
    state.kind === "signed-out" ||
    state.kind === "person-changed" ||
    state.kind === "access-denied" ||
    state.kind === "unreachable"
  ) {
    overlay = (
      <SessionOverlay key={state.kind} label={OVERLAY_LABELS[state.kind]}>
        {screenFor(state, session, signOut)}
      </SessionOverlay>
    );
  } else if (masked) {
    overlay = (
      <SessionOverlay label="Checking sign-in">
        <output className="sr-only">Checking sign-in…</output>
      </SessionOverlay>
    );
  }
  return (
    <>
      {children}
      {overlay}
    </>
  );
}
