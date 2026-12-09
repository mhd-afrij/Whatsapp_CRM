import { AppError } from "./errors";
import { signSessionToken } from "./auth.service";
import { authenticateRawToken } from "./authenticate";

const ALEX = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "alex@synthetix.io",
  fullName: "Alex Rivera",
  role: "Senior Agent",
  initials: "AR",
  status: "Active",
};

describe("authenticateRawToken", () => {
  it("accepts the legacy workspace session token and maps the role", async () => {
    const session = await authenticateRawToken(signSessionToken(ALEX));

    expect(session.user.id).toBe(ALEX.id);
    expect(session.user.email).toBe(ALEX.email);
    expect(session.role.slug).toBe("agent");
  });

  it("maps team leads and owners to system roles", async () => {
    const lead = await authenticateRawToken(
      signSessionToken({ ...ALEX, role: "Team Lead" }),
    );
    expect(lead.role.slug).toBe("team_lead");

    const owner = await authenticateRawToken(
      signSessionToken({ ...ALEX, role: "Owner" }),
    );
    expect(owner.role.slug).toBe("owner");
  });

  it("rejects missing and tampered tokens", async () => {
    await expect(authenticateRawToken(undefined)).rejects.toMatchObject({
      status: 401,
    });

    const token = signSessionToken(ALEX);
    await expect(authenticateRawToken(`${token}x`)).rejects.toBeInstanceOf(
      AppError,
    );
  });
});
