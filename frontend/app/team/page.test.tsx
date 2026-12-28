import { render, screen, waitFor } from "@testing-library/react";
import TeamPage from "./page";
import { apiRequest } from "@/lib/api";

jest.mock("next/navigation", () => ({
  usePathname: () => "/team",
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/lib/api", () => ({
  apiRequest: jest.fn(),
  getStoredToken: jest.fn(() => "mock-token"),
  setStoredToken: jest.fn(),
}));

jest.mock("@/lib/settings-api", () => ({
  settingsApi: {
    listRoles: jest.fn(async () => [
      { id: "r1", name: "Owner", slug: "owner", isSystem: true, permissions: [] },
    ]),
    listInvitations: jest.fn(async () => []),
  },
}));

jest.mock("@/lib/socket", () => ({
  getWhatsAppSocket: () => null,
  closeWhatsAppSocket: jest.fn(),
}));

const mockedApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;

describe("TeamPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders dashboard KPIs and employee directory", async () => {
    mockedApiRequest.mockImplementation(async (path: string) => {
      if (path === "/api/v1/auth/me") {
        return {
          user: {
            id: "u1",
            email: "admin@synthetix.io",
            fullName: "MBM Afrij",
            role: "Owner",
            initials: "MA",
            status: "Active",
          },
        };
      }
      if (path === "/api/v1/team/overview") {
        return {
          data: {
            summary: {
              totalEmployees: 2,
              activeMembers: 2,
              onlineAgents: 1,
              offlineAgents: 1,
              activeConversations: 4,
              pendingInvitations: 1,
              organizationTimezone: "UTC",
            },
            employees: [
              {
                id: "u1",
                email: "admin@synthetix.io",
                name: "MBM Afrij",
                employeeCode: "EMP-0101",
                status: "active",
                role: { id: "r1", name: "Owner", slug: "owner", permissions: [] },
                departmentId: "d1",
                departmentName: "Customer Operations",
                teams: [{ id: "t1", name: "Support", isLeader: true }],
                availability: "online",
                maxActiveChats: 10,
                activeConversations: 2,
                pendingConversations: 0,
                unreadMessages: 1,
                assignedTasks: 1,
                completedTasks: 3,
                whatsappAccess: [],
                workingSchedule: { timezone: "UTC", weekly: {} as never },
                holidays: [],
                lastActiveAt: new Date().toISOString(),
                createdAt: new Date().toISOString(),
              },
            ],
            teams: [],
            departments: [],
          },
        };
      }
      if (path === "/api/v1/auth/roles") {
        return { data: [{ id: "r1", name: "Owner", slug: "owner", isSystem: true, permissions: [] }] };
      }
      if (path === "/api/v1/auth/invitations") {
        return { data: [] };
      }
      return { data: [] };
    });

    render(<TeamPage />);

    await waitFor(() => {
      expect(screen.getByText("EMP-0101")).toBeInTheDocument();
    });
    expect(screen.getByText("Total Employees")).toBeInTheDocument();
    expect(screen.getByText("Teams & Departments")).toBeInTheDocument();
  });

  it("shows Admins only state when access is forbidden", async () => {
    mockedApiRequest.mockImplementation(async (path: string) => {
      if (path === "/api/v1/auth/me") {
        return {
          user: {
            id: "u2",
            email: "alex@synthetix.io",
            fullName: "Alex Rivera",
            role: "Agent",
            initials: "AR",
            status: "Active",
          },
        };
      }
      const err = Object.assign(new Error("Insufficient permission"), { status: 403 });
      throw err;
    });

    render(<TeamPage />);

    await waitFor(() => {
      expect(screen.getByText("Admins only")).toBeInTheDocument();
    });
  });
});
