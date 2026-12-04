import { render, screen } from "@testing-library/react";

import Home from "./page";

jest.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/lib/api", () => ({
  apiRequest: jest.fn(() => new Promise(() => {})),
  setStoredToken: jest.fn(),
}));

describe("overview page", () => {
  it("renders the dashboard summary", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { name: "Welcome back, Alex" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Active Conversations")).toBeInTheDocument();
  });
});
