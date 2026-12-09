import type { RoleRecord, UserRecord } from "../data/types";

declare global {
  namespace Express {
    interface Request {
      auth?: {
        user: UserRecord;
        role: RoleRecord;
        familyId: string;
        permissions: string[];
      };
    }
  }
}

export {};
