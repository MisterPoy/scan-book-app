import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router";
import ScrollManager from "./ScrollManager";

let go: ReturnType<typeof useNavigate>;
function Capture() {
  go = useNavigate();
  return null;
}

/** Simule un défilement de la page jusqu'à `y`. */
function scrollPageTo(y: number) {
  Object.defineProperty(window, "scrollY", { value: y, configurable: true, writable: true });
  window.dispatchEvent(new Event("scroll"));
}

describe("défilement entre les pages", () => {
  const scrollTo = vi.fn((options: ScrollToOptions) => scrollPageTo(options.top ?? 0));

  beforeEach(() => {
    sessionStorage.clear();
    scrollPageTo(0);
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(0);
      return 0;
    });
    scrollTo.mockClear();
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("ouvre un livre en haut, puis Retour revient à l'endroit quitté", () => {
    render(
      <MemoryRouter initialEntries={["/collection"]}>
        <ScrollManager />
        <Capture />
        <Routes>
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>,
    );

    act(() => scrollPageTo(1800));
    act(() => {
      void go("/collection/9782070612758");
    });
    expect(window.scrollY).toBe(0);

    act(() => {
      void go(-1);
    });
    expect(window.scrollY).toBe(1800);
  });

  it("ne bouge pas quand seule la recherche ou un filtre change sur la même page", () => {
    render(
      <MemoryRouter initialEntries={["/collection"]}>
        <ScrollManager />
        <Capture />
        <Routes>
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>,
    );
    act(() => scrollPageTo(600));
    scrollTo.mockClear();
    act(() => {
      void go("/collection?bibliotheque=salon", { replace: true });
    });
    expect(scrollTo).not.toHaveBeenCalled();
    expect(window.scrollY).toBe(600);
  });
});
