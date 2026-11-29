import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FormField } from "@/components/molecules/form-field";

describe("FormField", () => {
  it("associates the label with the input", () => {
    render(<FormField label="Email" type="email" />);

    expect(screen.getByLabelText("Email")).toBe(
      screen.getByRole("textbox", { name: "Email" }),
    );
  });

  it("renders an error and describes the invalid input", () => {
    const error = "Enter an email address";
    render(<FormField label="Email" type="email" error={error} />);

    const input = screen.getByRole("textbox", {
      name: "Email",
      description: error,
    });

    expect(screen.getByText(error).id).toBe(
      input.getAttribute("aria-describedby"),
    );
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });
});
