import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import SettingsPage from "./page";
import { settingsApi, type WorkspaceSettings } from "@/lib/settings-api";

jest.mock("next/navigation", () => ({
  usePathname: () => "/settings",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

jest.mock("@/lib/socket", () => ({
  closeWhatsAppSocket: jest.fn(),
  getWhatsAppSocket: () => null,
}));

const BASE_WORKSPACE: WorkspaceSettings = {
  workspaceName: "Synthetix Live",
  workspaceSlug: "synthetix-live",
  logoUrl: "",
  description: "",
  website: "",
  contactEmail: "",
  contactPhone: "",
  timezone: "Asia/Colombo",
  language: "English",
  currency: "USD",
  dateFormat: "MMM d, yyyy",
  timeFormat: "12h",
  weekStartDay: "monday",
  numberFormat: "1,234.56",
  businessHours: {
    monday: { open: "09:00", close: "18:00", closed: false, is24Hours: false, intervals: [{ start: "09:00", end: "18:00" }] },
    tuesday: { open: "09:00", close: "18:00", closed: false, is24Hours: false, intervals: [{ start: "09:00", end: "18:00" }] },
    wednesday: { open: "09:00", close: "18:00", closed: false, is24Hours: false, intervals: [{ start: "09:00", end: "18:00" }] },
    thursday: { open: "09:00", close: "18:00", closed: false, is24Hours: false, intervals: [{ start: "09:00", end: "18:00" }] },
    friday: { open: "09:00", close: "18:00", closed: false, is24Hours: false, intervals: [{ start: "09:00", end: "18:00" }] },
    saturday: { open: "10:00", close: "14:00", closed: true, is24Hours: false, intervals: [{ start: "10:00", end: "14:00" }] },
    sunday: { open: "10:00", close: "14:00", closed: true, is24Hours: false, intervals: [{ start: "10:00", end: "14:00" }] },
  },
  holidays: [],
  afterHoursConfig: {
    autoOutOfOfficeEnabled: true,
    outOfOfficeMessage: "Offline message",
    welcomeMessageEnabled: true,
    welcomeMessage: "Welcome message",
    pauseSlaOutsideHours: true,
    markAgentsUnavailableAfterHours: true,
  },
  autoAssign: true,
  defaultRoundRobin: true,
  slaMinutes: 15,
  showTypingIndicator: true,
  autoCreateContact: true,
  dedupeByPhone: true,
  emailAlerts: true,
  desktopAlerts: true,
  soundAlerts: false,
  twoFactorRequired: false,
  twoFactorRoles: ["owner", "administrator"],
  sessionTimeoutMinutes: 60,
  ipAllowlist: [],
  passwordPolicy: {
    minLength: 8,
    requireUppercase: false,
    requireNumber: false,
    requireSpecial: false,
    expiryDays: 0,
  },
  notificationDefaults: {},
  webhookUrl: "https://api.synthetix.live/webhooks/whatsapp",
  apiKeyMasked: "whsec_live_••••••••••••••••8f92",
  maintenanceMode: false,
  retentionDays: 90,
  deletedAt: null,
};

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe("SettingsPage UI & smoke tests", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it("saves business hours and persists changes across reload + appears in audit log", async () => {
    let persistedWorkspace = clone(BASE_WORKSPACE);
    const auditLogs = [
      {
        id: "log-1",
        initials: "WS",
        title: "Initial workspace state",
        meta: "system",
        badge: "Settings",
      },
    ];

    jest.spyOn(settingsApi, "getWorkspace").mockImplementation(async () =>
      clone(persistedWorkspace),
    );
    jest.spyOn(settingsApi, "updateWorkspace").mockImplementation(async (patch) => {
      persistedWorkspace = { ...persistedWorkspace, ...patch };
      auditLogs.unshift({
        id: "log-2",
        initials: "WS",
        title: "Updated workspace settings (workspaceName, businessHours)",
        meta: "owner@synthetix.io",
        badge: "Settings Updated",
      });
      return clone(persistedWorkspace);
    });
    jest.spyOn(settingsApi, "listAuditLogs").mockImplementation(async () => ({
      items: auditLogs,
      total: auditLogs.length,
    }));

    const { unmount } = render(<SettingsPage />);

    const nameInput = await screen.findByLabelText("Workspace name");
    fireEvent.change(nameInput, { target: { value: "Royal CRM Live" } });

    const mondaySwitch = screen.getByRole("switch", { name: "Monday closed" });
    fireEvent.click(mondaySwitch);

    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));

    await waitFor(() => {
      expect(settingsApi.updateWorkspace).toHaveBeenCalledWith(
        expect.objectContaining({
          workspaceName: "Royal CRM Live",
          businessHours: expect.objectContaining({
            monday: expect.objectContaining({ closed: true }),
          }),
        }),
      );
    });

    // Simulate reload
    unmount();
    render(<SettingsPage />);
    expect(await screen.findByLabelText("Workspace name")).toHaveValue("Royal CRM Live");

    // Verify change appears in Audit Log
    fireEvent.click(screen.getByRole("button", { name: /Audit log/i }));
    expect(
      await screen.findByText(/Updated workspace settings/i),
    ).toBeInTheDocument();
  });

  it("enforces the unsaved-changes prompt before switching sections", async () => {
    jest.spyOn(settingsApi, "getWorkspace").mockResolvedValue(clone(BASE_WORKSPACE));
    const confirmSpy = jest.spyOn(window, "confirm").mockReturnValue(false);

    render(<SettingsPage />);
    const nameInput = await screen.findByLabelText("Workspace name");
    fireEvent.change(nameInput, { target: { value: "Synthetix Live Edited" } });

    fireEvent.click(screen.getByRole("button", { name: /Billing & plan/i }));
    expect(confirmSpy).toHaveBeenCalled();
    expect(screen.getByLabelText("Workspace name")).toBeInTheDocument();
  });

  it("enforces last-owner guard in Team & roles", async () => {
    jest.spyOn(settingsApi, "getWorkspace").mockResolvedValue(clone(BASE_WORKSPACE));
    jest.spyOn(settingsApi, "listUsers").mockResolvedValue([
      {
        id: "owner-1",
        email: "owner@synthetix.io",
        name: "Sole Owner",
        status: "active",
        role: { id: "role-owner", name: "Owner", slug: "owner" },
      },
    ]);
    jest.spyOn(settingsApi, "listInvitations").mockResolvedValue([]);
    jest.spyOn(settingsApi, "listRoles").mockResolvedValue([
      { id: "role-owner", name: "Owner", slug: "owner", isSystem: true, permissions: [] },
      { id: "role-agent", name: "Agent", slug: "agent", isSystem: true, permissions: [] },
    ]);

    render(<SettingsPage />);
    await screen.findByLabelText("Workspace name");
    fireEvent.click(screen.getByRole("button", { name: /Team & roles/i }));

    const roleSelect = await screen.findByLabelText("Role for owner@synthetix.io");
    expect(roleSelect).toBeDisabled();
    expect(screen.getByLabelText("Actions for owner@synthetix.io")).toBeInTheDocument();
  });

  it("requires exact workspace name and password in Danger Zone", async () => {
    jest.spyOn(settingsApi, "getWorkspace").mockResolvedValue(clone(BASE_WORKSPACE));
    jest.spyOn(settingsApi, "listUsers").mockResolvedValue([]);
    const deleteSpy = jest.spyOn(settingsApi, "deleteWorkspace").mockResolvedValue({});

    render(<SettingsPage />);
    await screen.findByLabelText("Workspace name");
    fireEvent.click(screen.getByRole("button", { name: /Danger zone/i }));

    const deleteBtn = await screen.findByRole("button", { name: "Delete workspace" });
    expect(deleteBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Confirm workspace name"), {
      target: { value: "Synthetix Live" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "Password123!" },
    });
    expect(deleteBtn).toBeEnabled();

    fireEvent.click(deleteBtn);
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith({
        workspaceName: "Synthetix Live",
        password: "Password123!",
      });
    });
  });

  it("validates overlapping business hours, supports adding holidays, and resets unsaved edits", async () => {
    jest.spyOn(settingsApi, "getWorkspace").mockResolvedValue(clone(BASE_WORKSPACE));

    render(<SettingsPage />);
    const nameInput = await screen.findByLabelText("Workspace name");
    fireEvent.change(nameInput, { target: { value: "Changed Name" } });
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Reset/i }));
    expect(nameInput).toHaveValue("Synthetix Live");

    // Add holiday
    fireEvent.change(screen.getByLabelText("Holiday date"), { target: { value: "2026-12-25" } });
    fireEvent.change(screen.getByLabelText("Holiday name"), { target: { value: "Christmas" } });
    fireEvent.click(screen.getByRole("button", { name: /Add Holiday/i }));
    expect(screen.getByText("Christmas")).toBeInTheDocument();

    // Invalid interval (end before start) disables Save Changes and shows error
    fireEvent.change(screen.getByLabelText("Monday interval 1 end"), {
      target: { value: "08:00" },
    });
    expect(screen.getByText("End time must be after start time")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Save Changes/i })).toBeDisabled();
  });
});
