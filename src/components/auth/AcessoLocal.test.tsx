import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AcessoLocal } from "./AcessoLocal";

const signIn = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ signIn }) }));

it("restringe o login local ao usuário admin e valida a senha no banco", async () => {
  render(<AcessoLocal />);
  const entrar = screen.getByTestId("auth-entrar");
  const usuario = screen.getByTestId("auth-email");
  fireEvent.change(usuario, { target: { value: "outro" } });
  fireEvent.change(screen.getByTestId("auth-senha"), { target: { value: "incorreta" } });
  fireEvent.click(entrar);
  expect(signIn).not.toHaveBeenCalled();
  signIn.mockResolvedValueOnce({ error: new Error("senha") });
  fireEvent.change(usuario, { target: { value: "admin" } });
  fireEvent.click(entrar);
  expect(await screen.findByRole("alert")).toHaveTextContent("Confira o usuário e a senha.");
  expect(signIn).toHaveBeenCalledWith("admin@example.com", "incorreta");
});
