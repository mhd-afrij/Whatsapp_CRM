import { Router } from "express";
import { z } from "zod";

import { routeParam } from "../../http/params";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { forceLogout } from "../auth/auth.service";
import {
  deleteUser,
  inviteUser,
  inviteUsersFromCsv,
  listUsers,
  setUserStatus,
  updateUser,
} from "./users.service";

export function createUsersRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get("/", requirePermission("users.read"), async (_request, response) => {
    response.json({ users: await listUsers() });
  });

  router.post(
    "/invitations",
    requirePermission("users.invite"),
    async (request, response) => {
      const body = z
        .object({ email: z.string().trim().email(), roleId: z.string().uuid() })
        .parse(request.body);
      const auth = request.auth!;
      const invitation = await inviteUser(
        auth.user.id,
        auth.permissions,
        body.email,
        body.roleId,
      );
      response.status(201).json({ invitation });
    },
  );

  router.post(
    "/invitations/bulk",
    requirePermission("users.invite"),
    async (request, response) => {
      const body = z.object({ csv: z.string().min(1) }).parse(request.body);
      const auth = request.auth!;
      const result = await inviteUsersFromCsv(
        auth.user.id,
        auth.permissions,
        body.csv,
      );
      response.status(201).json(result);
    },
  );

  router.patch(
    "/:id",
    requirePermission("users.update"),
    async (request, response) => {
      const body = z
        .object({
          name: z.string().trim().min(1).max(120).optional(),
          roleId: z.string().uuid().optional(),
        })
        .refine((value) => value.name !== undefined || value.roleId !== undefined, {
          message: "Provide name or roleId",
        })
        .parse(request.body);
      const auth = request.auth!;
      const user = await updateUser(
        auth.user.id,
        auth.permissions,
        routeParam(request, "id"),
        {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.roleId !== undefined ? { roleId: body.roleId } : {}),
        },
      );
      response.json({ user });
    },
  );

  router.patch(
    "/:id/status",
    requirePermission("users.suspend"),
    async (request, response) => {
      const body = z
        .object({ status: z.enum(["active", "suspended"]) })
        .parse(request.body);
      const auth = request.auth!;
      const user = await setUserStatus(
        auth.user.id,
        routeParam(request, "id"),
        body.status,
      );
      response.json({ user });
    },
  );

  router.post(
    "/:id/force-logout",
    requirePermission("users.force_logout"),
    async (request, response) => {
      await forceLogout(routeParam(request, "id"));
      response.status(204).end();
    },
  );

  router.delete(
    "/:id",
    requirePermission("users.delete"),
    async (request, response) => {
      const auth = request.auth!;
      await deleteUser(auth.user.id, routeParam(request, "id"));
      response.status(204).end();
    },
  );

  return router;
}
