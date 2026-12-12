/**
 * A new release used to reload every open tab the moment its service worker
 * activated (vite-plugin-pwa's autoUpdate default), throwing visitors back to
 * the top mid-read. Instead the update is noted here and applied on the
 * visitor's next link click, when a fresh page load is expected anyway.
 */
let pending = false;

export const markUpdatePending = (): void => {
  pending = true;
};

/** True once per pending update; the caller reloads into the new release. */
export const takePendingUpdate = (): boolean => {
  const was = pending;
  pending = false;
  return was;
};
