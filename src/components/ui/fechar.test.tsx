import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "./sheet";

describe("o X das janelas (TRV-14)", () => {
  it("o leitor de tela diz Fechar, na janela e na gaveta", () => {
    const { unmount } = render(<Dialog open><DialogContent><DialogTitle>A</DialogTitle><DialogDescription>B</DialogDescription></DialogContent></Dialog>);
    expect(screen.getByRole("button", { name: "Fechar" })).toBeInTheDocument();
    unmount();
    render(<Sheet open><SheetContent><SheetTitle>A</SheetTitle><SheetDescription>B</SheetDescription></SheetContent></Sheet>);
    expect(screen.getByRole("button", { name: "Fechar" })).toBeInTheDocument();
  });
});
