import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Marca } from "./Marca";

describe("Marca", () => {
  it("mostra a marca RN e o nome do CRM", () => {
    render(<Marca testId="assinatura" />);
    expect(screen.getByRole("img", { name: "RN Design" })).toHaveAttribute("src", expect.stringContaining("rn-icon"));
    expect(screen.getByTestId("assinatura")).toHaveTextContent("Flow CRM");
  });
});
