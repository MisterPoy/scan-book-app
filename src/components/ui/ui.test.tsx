import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Button from "./Button";
import Dialog from "./Dialog";
import { StatusTag } from "./Display";
import { simplifyStatus } from "../../utils/readingStatus";
import { TextField } from "./Field";
import { trimFormValues } from "../../utils/forms";

afterEach(cleanup);

describe("Button", () => {
  it("bloque le bouton et l'annonce occupé pendant le chargement", () => {
    const onClick = vi.fn();
    render(
      <Button loading loadingLabel="Ajout…" onClick={onClick}>
        Ajouter
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Ajout…" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("TextField", () => {
  it("relie le libellé, l'aide et l'erreur au champ", () => {
    render(<TextField label="Titre" hint="Espaces retirés" error="Indiquez le titre." required />);
    const input = screen.getByLabelText(/Titre/);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input.getAttribute("aria-describedby")).toBeTruthy();
    expect(screen.getByRole("alert")).toHaveTextContent("Indiquez le titre.");
  });

  it("retire les espaces au début et à la fin", () => {
    expect(trimFormValues({ titre: "  Dune ", pages: 3 })).toEqual({ titre: "Dune", pages: 3 });
  });
});

describe("Dialog", () => {
  it("se ferme avec Échap et avec le bouton Retour du téléphone", () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Dialog open onClose={onClose} title="Modifier le livre">
        <button>Dedans</button>
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Modifier le livre" });
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    act(() => {
      window.history.replaceState({}, "");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(onClose).toHaveBeenCalledTimes(2);
    rerender(<Dialog open={false} onClose={onClose} title="Modifier le livre" />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("ne se ferme pas pendant une action en cours", () => {
    const onClose = vi.fn();
    render(<Dialog open busy onClose={onClose} title="Suppression" />);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("statuts de lecture", () => {
  it("fusionne « Non lu » avec « À lire » sans toucher aux données", () => {
    expect(simplifyStatus("non_lu")).toBe("a_lire");
    expect(simplifyStatus(undefined, true)).toBe("lu");
    expect(simplifyStatus("abandonne")).toBe("abandonne");
    render(<StatusTag status="non_lu" />);
    expect(screen.getByText("À lire")).toBeTruthy();
  });
});

describe("Notice", () => {
  it("annonce une information sans alerte et une erreur comme alerte", async () => {
    const { Notice } = await import("./Display");
    render(
      <>
        <Notice>Limite atteinte</Notice>
        <Notice tone="error">Échec</Notice>
      </>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Limite atteinte");
    expect(screen.getByRole("alert")).toHaveTextContent("Échec");
  });
});
