import { AxiosResponse } from "axios";
import { apiClient } from "@/services/api-client";
import { ApiResponse } from "@/types/api";
import { LiteUser } from "@/types/domain";

export async function loginByPassword(payload: {
  email: string;
  password: string;
}): Promise<AxiosResponse<ApiResponse<LiteUser>>> {
  return apiClient.request<LiteUser>({
    url: "/v1/user/login",
    method: "POST",
    data: payload,
  });
}
