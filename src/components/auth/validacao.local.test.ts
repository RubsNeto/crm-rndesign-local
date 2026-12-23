import { expect, it, vi } from "vitest";
import { esquemaEntrar } from "./validacao";

vi.mock("@/lib/instalacao", () => ({ previaLocal: true }));

it("o formulário original aceita o acesso da demonstração local", () => {
  expect(esquemaEntrar.parse({ email: "admin", password: "admin" })).toEqual({
    email: "admin@example.com",
    password: "admin",
  });
  expect(esquemaEntrar.safeParse({ email: "admin", password: "" }).success).toBe(false);
  expect(esquemaEntrar.safeParse({ email: "outro", password: "admin" }).success).toBe(false);
});
