import { apiClient } from "@/services/api-client";
import { LiteTenantInfo, LiteUser } from "@/types/domain";

export async function fetchUserInfo(): Promise<LiteUser> {
  const { data } = await apiClient.request<LiteUser>({
    url: "/v1/user/info",
    method: "GET",
  });
  if (data.code !== 0) {
    throw new Error(data.message || "获取用户信息失败");
  }
  return data.data;
}

export async function fetchTenantInfo(): Promise<LiteTenantInfo> {
  const { data } = await apiClient.request<LiteTenantInfo>({
    url: "/v1/user/tenant_info",
    method: "GET",
  });
  if (data.code !== 0) {
    throw new Error(data.message || "获取租户信息失败");
  }
  return data.data;
}

export async function updateTenantInfo(payload: LiteTenantInfo): Promise<void> {
  const { data } = await apiClient.request<boolean>({
    url: "/v1/user/set_tenant_info",
    method: "POST",
    data: payload,
  });
  if (data.code !== 0) {
    throw new Error(data.message || "更新租户信息失败");
  }
}
