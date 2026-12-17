// jsdom lacks a few browser APIs the app touches.
window.matchMedia ||= (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
globalThis.ResizeObserver ||= class { observe() {} unobserve() {} disconnect() {} };
window.HTMLElement.prototype.scrollIntoView ||= () => {};

import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
// Vitest has no globals by default, so Testing Library can't register cleanup itself.
afterEach(() => {
  cleanup();
  document.documentElement.classList.remove("dark");
});
