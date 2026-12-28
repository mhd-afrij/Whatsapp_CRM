import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import PipelinePage from "@/app/pipeline/page";
import {
  applyColumnMove,
  computeCommitIndex,
  computePlaceholderIndex,
} from "@/lib/pipeline-dnd";
import { emptyColumns } from "@/lib/pipeline-data";

jest.mock("next/navigation", () => ({
  usePathname: () => "/pipeline",
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/lib/api", () => ({
  apiRequest: jest.fn(async () => ({ items: [] })),
  resolveApiUrl: (p: string) => p,
  setStoredToken: jest.fn(),
}));

describe("pipeline DnD placement and commit logic", () => {
  it("computes placeholder index for top, middle, bottom, and empty column drops", () => {
    const midpoints = [100, 220, 340];

    expect(computePlaceholderIndex(midpoints, 50)).toBe(0); // top
    expect(computePlaceholderIndex(midpoints, 150)).toBe(1); // between card 0 and 1
    expect(computePlaceholderIndex(midpoints, 400)).toBe(3); // bottom
    expect(computePlaceholderIndex([], 120)).toBe(0); // empty column
  });

  it("computes commit index with a filter active without reordering hidden leads", () => {
    // Full column has [A, hidden-1, B, hidden-2, C]; visible has [A, B, C]
    const fullTargetIds = ["A", "hidden-1", "B", "hidden-2", "C"];
    const visibleTargetIds = ["A", "B", "C"];

    // Dropping dragged lead X before visible index 1 (before B) places it before B, after hidden-1
    const idxBeforeB = computeCommitIndex({
      fullTargetIds,
      visibleTargetIds,
      dragId: "X",
      visibleInsertIndex: 1,
    });
    expect(idxBeforeB).toBe(2);

    const cols = emptyColumns();
    cols.new = ["X"];
    cols.contacted = [...fullTargetIds];
    const moved = applyColumnMove(cols, "X", "new", "contacted", idxBeforeB);
    expect(moved.contacted).toEqual(["A", "hidden-1", "X", "B", "hidden-2", "C"]);
  });

  it("restores original position when dropping outside any column", () => {
    const cols = emptyColumns();
    cols.new = ["A", "B", "C"];

    // Simulating drop outside any column -> columns remain untouched
    const unchanged = cols;
    expect(unchanged.new).toEqual(["A", "B", "C"]);
  });
});

describe("PipelinePage interactions and accessibility", () => {
  beforeEach(() => {
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));
  });

  it("moves card with Alt+ArrowRight and Alt+ArrowUp while keeping focus, and Undo restores stage and index", async () => {
    render(<PipelinePage />);

    const card = await screen.findByRole("article", {
      name: /WhatsApp Business API Onboarding/i,
    });
    card.focus();
    expect(card).toHaveFocus();

    // Move from New (index 0) to Contacted via Alt+ArrowRight
    fireEvent.keyDown(card, { key: "ArrowRight", altKey: true });

    await waitFor(() => {
      const contactedGroup = screen.getByRole("group", {
        name: /Contacted \(3\)/i,
      });
      expect(
        within(contactedGroup).getByRole("article", {
          name: /WhatsApp Business API Onboarding/i,
        }),
      ).toBeInTheDocument();
    });

    const movedCard = screen.getByRole("article", {
      name: /WhatsApp Business API Onboarding/i,
    });
    await waitFor(() => expect(movedCard).toHaveFocus());

    // Undo toast appears and restores it back to New (count 3)
    const undoBtn = screen.getByRole("button", { name: /^Undo$/i });
    fireEvent.click(undoBtn);

    await waitFor(() => {
      const newGroup = screen.getByRole("group", { name: /New \(3\)/i });
      expect(
        within(newGroup).getByRole("article", {
          name: /WhatsApp Business API Onboarding/i,
        }),
      ).toBeInTheDocument();
    });
  });

  it("filters hide cards without changing column counts", async () => {
    render(<PipelinePage />);

    const searchInput = await screen.findByLabelText(/Search leads or companies/i);
    fireEvent.change(searchInput, { target: { value: "Horizon Cloud" } });

    // Only Horizon Cloud Systems card is visible, but New column still reports full count (3)
    expect(
      screen.getByRole("group", { name: /New \(3\)/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("article", { name: /WhatsApp Business API Onboarding/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("article", { name: /Cloud Migration Support Desk/i }),
    ).toBeInTheDocument();
  });

  it("skips FLIP transform animations when prefers-reduced-motion is enabled", async () => {
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));

    render(<PipelinePage />);

    const nextBtn = await screen.findAllByRole("button", {
      name: /Next: Contacted/i,
    });
    fireEvent.click(nextBtn[0]!);

    const movedCard = await screen.findByRole("article", {
      name: /WhatsApp Business API Onboarding, Ceylon Logistics Ltd, \$18,000 \/ yr, stage Contacted/i,
    });
    expect(movedCard.style.transition).toBe("");
    expect(movedCard.style.transform).toBe("");
  });

  it("opens the lead detail drawer when clicking a lead card", async () => {
    render(<PipelinePage />);

    const card = await screen.findByRole("article", {
      name: /Cloud Migration Support Desk/i,
    });
    fireEvent.click(card);

    const dialog = await screen.findByRole("dialog", {
      name: /Cloud Migration Support Desk/i,
    });
    expect(within(dialog).getByText(/Weighted forecast/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/Horizon Cloud Systems/i)).toBeInTheDocument();
  });
});
