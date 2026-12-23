import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SecuritySettings from "./SecuritySettings";

describe("SecuritySettings", () => {
  it("informa o acesso master e não permite abrir o cadastro", () => {
    render(<SecuritySettings />);
    expect(screen.getByText(/admin@example.com/)).toBeInTheDocument();
    expect(screen.getByText(/Convidar pessoa/)).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
  });
});
