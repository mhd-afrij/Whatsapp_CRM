import type {
  DashboardOverviewResponse,
  DashboardRangePreset,
  DashboardScope,
} from "@whatsapp-crm/shared";
import { apiRequest } from "./api";

export interface DashboardQueryParams {
  range: DashboardRangePreset;
  from?: string;
  to?: string;
  accountId?: string;
  scope?: DashboardScope;
}

export async function fetchDashboardOverview(
  params: DashboardQueryParams,
  signal?: AbortSignal,
): Promise<DashboardOverviewResponse> {
  const qs = new URLSearchParams();
  qs.set("range", params.range);
  if (params.from) qs.set("from", params.from);
  if (params.to) qs.set("to", params.to);
  if (params.accountId) qs.set("accountId", params.accountId);
  if (params.scope) qs.set("scope", params.scope);

  return apiRequest<DashboardOverviewResponse>(
    `/api/v1/dashboard/overview?${qs.toString()}`,
    signal ? { signal } : {},
  );
}

export async function toggleDashboardTask(
  taskId: string,
  completed: boolean,
): Promise<void> {
  await apiRequest(`/api/v1/tasks/${encodeURIComponent(taskId)}`, {
    method: "PATCH",
    body: JSON.stringify({ completed }),
  });
}
