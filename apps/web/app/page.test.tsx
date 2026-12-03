import { render, screen } from "@testing-library/react";

import Home from "./page";

describe("foundation page", () => {
  it("renders the project heading and integration status", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { name: "WhatsApp CRM" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("WhatsApp connection is not configured yet."),
    ).toBeInTheDocument();
  });
});
