import { Router } from "express";
import { z } from "zod";

import { routeParam } from "../../http/params";
import { requireAuth, requirePermission } from "../auth/auth.middleware";
import { createRole, listRoles, updateRole } from "./roles.service";

const permissionList = z.array(z.string()).max(100);

export function createRolesRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get("/", requirePermission("roles.read"), async (_request, response) => {
    response.json({ roles: await listRoles() });
  });

  router.post(
    "/",
    requirePermission("roles.manage"),
    async (request, response) => {
      const body = z
        .object({
          name: z.string().trim().min(1).max(80),
          permissions: permissionList.default([]),
        })
        .parse(request.body);
      const auth = request.auth!;
      const role = await createRole(auth.permissions, body);
      response.status(201).json({ role });
    },
  );

  router.patch(
    "/:id",
    requirePermission("roles.manage"),
    async (request, response) => {
      const body = z
        .object({
          name: z.string().trim().min(1).max(80).optional(),
          permissions: permissionList.optional(),
        })
        .refine(
          (value) => value.name !== undefined || value.permissions !== undefined,
          { message: "Provide name or permissions" },
        )
        .parse(request.body);
      const auth = request.auth!;
      const role = await updateRole(auth.permissions, routeParam(request, "id"), {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.permissions !== undefined
          ? { permissions: body.permissions }
          : {}),
      });
      response.json({ role });
    },
  );

  return router;
}
