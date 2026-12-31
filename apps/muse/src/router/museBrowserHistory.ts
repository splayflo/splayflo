import {
  createBrowserHistory,
  type RouterHistory,
} from "@tanstack/react-router";
import { isMuseShellObject } from "@/offline/museShellProtocol";
import {
  MUSE_UPDATE_ENTRY_KEY,
  MUSE_UPDATE_TAB_MARKER,
} from "@/offline/museUpdateTab";

const nativeEntryRepairs = new WeakMap<RouterHistory, (href: string) => void>();

/** Apply at consent, before capturing the route and entry for the handoff. */
export function markMuseUpdateHistoryEntry(
  history: RouterHistory,
  href: string
): void {
  nativeEntryRepairs.get(history)?.(href);
}

export function carryMuseHistoryMarker(
  history: RouterHistory,
  marker: string,
  createEntryKey = () => window.crypto.randomUUID()
): RouterHistory {
  const { push, replace } = history;
  const mark = (state: unknown, entry: string) => ({
    ...(isMuseShellObject(state) ? state : {}),
    [MUSE_UPDATE_TAB_MARKER]: marker,
    [MUSE_UPDATE_ENTRY_KEY]: entry,
  });
  history.push = (path, state: unknown, options) => {
    push(path, mark(state, createEntryKey()), options);
  };
  history.replace = (path, state: unknown, options) => {
    const current: unknown = history.location.state;
    const key = isMuseShellObject(current)
      ? current[MUSE_UPDATE_ENTRY_KEY]
      : undefined;
    replace(
      path,
      mark(state, typeof key === "string" ? key : createEntryKey()),
      options
    );
  };
  return history;
}

/** Native fragment navigation can push a same-document entry with null state. */
export function createMuseBrowserHistory(marker: string): RouterHistory {
  const native = window.history;
  const nativeReplace = native.replaceState.bind(native);
  const navigation = window.navigation;
  const pathAndSearch = () => window.location.pathname + window.location.search;
  let previousPath = pathAndSearch();
  let previousLength = native.length;
  let previousIndex = 0;

  function rememberEntry(): void {
    const state: unknown = native.state;
    previousPath = pathAndSearch();
    previousLength = native.length;
    if (isMuseShellObject(state) && typeof state.__TSR_index === "number") {
      previousIndex = state.__TSR_index;
    }
  }

  function stampUnmarkedEntry(href: string) {
    const key = window.crypto.randomUUID();
    const state = {
      key,
      __TSR_key: key,
      __TSR_index: previousIndex + 1,
      [MUSE_UPDATE_TAB_MARKER]: marker,
      [MUSE_UPDATE_ENTRY_KEY]: key,
    };
    try {
      nativeReplace(state, "", href);
      const actual: unknown = native.state;
      if (
        isMuseShellObject(actual) &&
        actual[MUSE_UPDATE_TAB_MARKER] === marker &&
        actual[MUSE_UPDATE_ENTRY_KEY] === key
      ) {
        return state;
      }
    } catch {
      // An unavailable history write leaves the entry in ordinary startup.
    }
  }

  function markNativePush(): void {
    if (native.state === null && previousPath === pathAndSearch()) {
      // Stamp before TanStack reads popstate, without another navigation.
      stampUnmarkedEntry(window.location.href);
    }
  }

  function onEntryChange(event: NavigationCurrentEntryChangeEvent): void {
    if (event.navigationType === "push") {
      markNativePush();
    }
    rememberEntry();
  }

  function onPop(): void {
    // History length also detects a native append in browsers without the
    // Navigation API. Traversing to a pre-feature entry never adds one.
    if (native.length > previousLength) {
      markNativePush();
    }
    rememberEntry();
  }

  rememberEntry();
  navigation?.addEventListener("currententrychange", onEntryChange);
  window.addEventListener("popstate", onPop);
  const history = carryMuseHistoryMarker(createBrowserHistory(), marker);
  nativeEntryRepairs.set(history, (href) => {
    const current = history.location;
    if (
      native.state === null &&
      window.location.href === href &&
      current.href === pathAndSearch() + window.location.hash
    ) {
      const state = stampUnmarkedEntry(href);
      if (state) {
        // TanStack already observed this URL. Update its same entry quietly
        // so interleaved router subscribers cannot cancel this consent.
        Object.assign(current.state, state);
        rememberEntry();
      }
    }
  });
  const unsubscribe = history.subscribe(({ action }) => {
    if (action.type === "PUSH" || action.type === "REPLACE") {
      queueMicrotask(rememberEntry);
    }
  });
  const destroy = history.destroy;
  history.destroy = () => {
    nativeEntryRepairs.delete(history);
    unsubscribe();
    window.removeEventListener("popstate", onPop);
    navigation?.removeEventListener("currententrychange", onEntryChange);
    destroy();
  };
  return history;
}
