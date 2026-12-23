import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it } from "vitest";
import NotFound from "./NotFound";

it("o endereço que não existe diz isso em português e leva ao início (CFG-18)", () => {
  render(
    <MemoryRouter initialEntries={["/nao-existe"]}>
      <Routes>
        <Route path="/" element={<p>Painel</p>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </MemoryRouter>,
  );
  expect(screen.getByText("Esta página não existe.")).toBeInTheDocument();
  // Pelo Router: volta sem recarregar o app.
  fireEvent.click(screen.getByRole("link", { name: "Voltar ao início" }));
  expect(screen.getByText("Painel")).toBeInTheDocument();
});
