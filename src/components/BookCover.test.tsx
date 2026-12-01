import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Évite de charger Firebase dans ce test.
vi.mock("../utils/bookApi", () => ({ fetchBookMetadata: vi.fn() }));
import BookCover from "./BookCover";

const resolveCover = vi.fn<(isbn: string) => Promise<string | null>>();

vi.mock("../utils/coverResolver", async (importOriginal) => {
  const original = await importOriginal<typeof import("../utils/coverResolver")>();
  return { ...original, resolveCover: (isbn: string) => resolveCover(isbn), forgetCover: vi.fn() };
});

describe("BookCover", () => {
  beforeEach(() => {
    resolveCover.mockReset();
  });
  afterEach(cleanup);

  it("affiche tout de suite une couverture composée lisible, avec un indicateur de recherche", () => {
    resolveCover.mockReturnValue(new Promise(() => {}));
    render(<BookCover title="Ça" authors={["Stephen King"]} isbn="9782253151340" />);
    expect(screen.getByText("Ça")).toBeTruthy();
    expect(screen.getByText("Stephen King")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Recherche de la couverture");
  });

  it("retire l'indicateur quand aucune couverture n'existe", async () => {
    resolveCover.mockResolvedValue(null);
    render(<BookCover title="Hypérion" authors={["Dan Simmons"]} isbn="9782266111560" />);
    await act(async () => {});
    expect(resolveCover).toHaveBeenCalledWith("9782266111560");
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("utilise l'image enregistrée sans rien chercher", () => {
    render(<BookCover title="Dune" isbn="9782266320481" customCoverUrl="data:image/jpeg;base64,AAAA" />);
    expect(resolveCover).not.toHaveBeenCalled();
    expect(screen.getByAltText("Couverture de Dune").getAttribute("src")).toContain("data:image/jpeg");
  });

  it("ne cherche pas pour un livre sans ISBN exploitable", () => {
    render(<BookCover title="Carnet perso" isbn="manuel-42" />);
    expect(resolveCover).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
  });
});
