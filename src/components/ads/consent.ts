"use client";

import { useSyncExternalStore } from "react";

export type ConsentState = "accepted" | "rejected" | "unset";

const KEY = "defiblaze-consent";
const EVENT = "defiblaze-consent-change";

function read(): ConsentState {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === "accepted" || v === "rejected" ? v : "unset";
  } catch {
    return "unset";
  }
}

export function setConsent(value: Exclude<ConsentState, "unset">) {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    // Storage blocked: the choice lasts for this page view only.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Cookie consent stored in this browser only. `null` while rendering on the server. */
export function useConsent(): ConsentState | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
