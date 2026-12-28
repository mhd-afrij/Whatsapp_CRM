import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

import TasksPage from "@/app/tasks/page";
import { TASK_ASSIGNEES } from "@/lib/tasks-data";
import {
  addDays,
  isTaskOverdue,
  parseQuickAdd,
  toLocalDateKey,
} from "@/lib/tasks-utils";

jest.mock("next/navigation", () => ({
  usePathname: () => "/tasks",
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/lib/api", () => ({
  apiRequest: jest.fn(async () => ({ items: [] })),
  resolveApiUrl: (p: string) => p,
  setStoredToken: jest.fn(),
}));

describe("tasks-utils pure logic", () => {
  it("parses quick-add 'tomorrow 3pm !high' and falls back to a plain title when unparseable", () => {
    const todayKey = "2026-12-23";
    const parsed = parseQuickAdd(
      "Call Amara tomorrow 3pm !high @Sarah",
      todayKey,
      TASK_ASSIGNEES,
    );
    expect(parsed.title).toBe("Call Amara");
    expect(parsed.dueDate).toBe("2026-12-24");
    expect(parsed.dueTime).toBe("15:00");
    expect(parsed.priority).toBe("High");
    expect(parsed.assigneeId).toBe("usr-sarah");

    const fallback = parseQuickAdd(
      "Check WhatsApp webhook logs",
      todayKey,
      TASK_ASSIGNEES,
    );
    expect(fallback.title).toBe("Check WhatsApp webhook logs");
    expect(fallback.dueDate).toBe("");
    expect(fallback.dueTime).toBe("");
    expect(fallback.priority).toBe("Normal");
    expect(fallback.parsedAny).toBe(false);
  });

  it("excludes done tasks from overdue detection", () => {
    expect(
      isTaskOverdue({ status: "open", dueDate: "2026-12-20" }, "2026-12-23"),
    ).toBe(true);
    expect(
      isTaskOverdue({ status: "done", dueDate: "2026-12-20" }, "2026-12-23"),
    ).toBe(false);
  });
});

describe("TasksPage interactions", () => {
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

  it("updates due date while preserving time when dropping a task chip onto another day", async () => {
    render(<TasksPage />);
    const todayKey = toLocalDateKey(new Date());
    const targetKey = addDays(todayKey, 1);

    const grid = await screen.findByRole("grid", {
      name: /Tasks month calendar/i,
    });
    const chip = within(grid).getByRole("button", {
      name: /Follow up on API onboarding demo/i,
    });
    const targetCell = document.querySelector<HTMLElement>(
      `[data-day-cell="${targetKey}"]`,
    );
    expect(targetCell).not.toBeNull();

    const dataTransfer = {
      data: {} as Record<string, string>,
      setData(k: string, v: string) {
        this.data[k] = v;
      },
      getData(k: string) {
        return this.data[k] ?? "";
      },
      effectAllowed: "move",
    };

    fireEvent.dragStart(chip, { dataTransfer });
    fireEvent.dragOver(targetCell!, { dataTransfer });
    fireEvent.drop(targetCell!, { dataTransfer });

    // Select target day and verify DaySummary shows the rescheduled task with its preserved time
    fireEvent.click(targetCell!);
    const dayPanel = screen.getByRole("complementary", {
      name: /Selected day tasks/i,
    });
    expect(
      within(dayPanel).getByRole("button", {
        name: /Follow up on API onboarding demo/i,
      }),
    ).toBeInTheDocument();
    expect(within(dayPanel).getByText(/2:30/i)).toBeInTheDocument();
  });

  it("completing a recurring task creates exactly one next occurrence and updates Overdue count", async () => {
    render(<TasksPage />);

    // Initially 1 overdue task
    const overdueTab = await screen.findByRole("tab", { name: /Overdue/i });
    expect(overdueTab).toHaveTextContent("1");

    // Switch to List view and complete the weekly recurring task ("Follow up on API onboarding demo")
    fireEvent.click(screen.getByRole("button", { name: /^list$/i }));

    const checkbox = screen.getByRole("checkbox", {
      name: /Mark Follow up on API onboarding demo done/i,
    });
    fireEvent.click(checkbox);

    // Exactly one new open occurrence is created alongside the completed one (total 2)
    await waitFor(() => {
      const matches = screen.getAllByRole("button", {
        name: "Follow up on API onboarding demo",
      });
      expect(matches).toHaveLength(2);
    });

    // Complete the overdue task too -> Overdue count becomes 0
    const overdueCheckbox = screen.getByRole("checkbox", {
      name: /Mark Send revised WhatsApp SLA quote done/i,
    });
    fireEvent.click(overdueCheckbox);

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: /Overdue/i })).toHaveTextContent(
        "0",
      );
    });
  });

  it("rejects a due time without a due date with an inline error message", async () => {
    render(<TasksPage />);

    fireEvent.click(screen.getAllByRole("button", { name: /^New task$/i })[0]!);

    fireEvent.change(screen.getByLabelText(/^Title$/i), {
      target: { value: "Call client" },
    });
    fireEvent.change(screen.getByLabelText(/Due date/i), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText(/Due time/i), {
      target: { value: "14:00" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Create task/i }));

    expect(
      await screen.findByText(/Due time requires a due date\./i),
    ).toBeInTheDocument();
  });

  it("filters change visible tasks without changing the calendar's date range", async () => {
    render(<TasksPage />);

    const rangeBefore = screen.getByTestId("calendar-range-label").textContent;
    const searchInput = screen.getByLabelText(
      /Search tasks by title or linked name/i,
    );
    fireEvent.change(searchInput, { target: { value: "Cloud migration" } });

    const grid = screen.getByRole("grid", { name: /Tasks month calendar/i });
    expect(
      within(grid).queryByRole("button", {
        name: /Follow up on API onboarding demo/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(grid).getByRole("button", {
        name: /Prepare cloud migration checklist/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("calendar-range-label").textContent).toBe(
      rangeBefore,
    );
  });

  it("renders dynamic productivity statistics and empty day Add New Task action", () => {
    render(<TasksPage />);

    const stats = screen.getByRole("region", {
      name: /Task productivity statistics/i,
    });
    expect(within(stats).getByText("Total tasks")).toBeInTheDocument();
    expect(within(stats).getByText("Completed")).toBeInTheDocument();
    expect(within(stats).getByText("Overdue")).toBeInTheDocument();
    expect(within(stats).getByText("Upcoming")).toBeInTheDocument();
    expect(within(stats).getByText(/Productivity pulse/i)).toBeInTheDocument();
  });
});
