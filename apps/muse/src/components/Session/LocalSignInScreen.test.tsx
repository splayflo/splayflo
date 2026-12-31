import { expect, test } from "bun:test";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { createLocalSignIn } from "@/session/createLocalSignIn";
import { LocalSignInScreen } from "./LocalSignInScreen";

function renderScreen(mode: "sign-in" | "setup" | "authorize", url: string) {
  const dom = "happyDOM" in window ? window.happyDOM : null;
  if (
    !dom ||
    typeof dom !== "object" ||
    !("setURL" in dom) ||
    typeof dom.setURL !== "function"
  ) {
    throw new Error("Use the project's browser test environment");
  }
  const original = window.location.href;
  const host = document.createElement("div");
  const root = createRoot(host);
  const unexpected = () => {
    throw new Error("Only the initial view should render");
  };
  const auth = createLocalSignIn({
    fetchFn: unexpected,
    href: () => url,
    assign: unexpected,
    reload: unexpected,
    idle: unexpected,
    tabPersonId: () => null,
  });
  auth.$mode.set(mode);
  try {
    dom.setURL(url);
    flushSync(() => root.render(<LocalSignInScreen auth={auth} />));
    return {
      copy: host.textContent,
      action: host.querySelector("button[type=submit]")?.textContent,
      file: host.querySelector("code")?.textContent,
    };
  } finally {
    root.unmount();
    dom.setURL(original);
  }
}

const local = "http://127.0.0.1:3101/flow";

test("local sign-in points new installations to the setup file without changing the action", () => {
  const screen = renderScreen("sign-in", local);
  expect(screen.action).toBe("Sign in");
  expect(screen.copy).toContain("New installation?");
  expect(screen.file).toBe("apps/server/sqlite.db.setup.txt");
  expect(
    renderScreen("sign-in", "https://example.test/flow").copy
  ).not.toContain("setup file");
});

test("setup and agent approval each explain their own next step", () => {
  const setup = renderScreen("setup", local);
  expect(setup.action).toBe("Create local account");
  expect(setup.copy).toContain("Choose a username and password");
  expect(setup.file).toBeUndefined();
  const consent = renderScreen("authorize", local);
  expect(consent.copy).toContain("review this agent’s access request");
  expect(consent.file).toBeUndefined();
});
