import axios, { AxiosError, AxiosHeaders, AxiosRequestConfig, AxiosResponse } from "axios";
import { Authorization } from "@/constants/auth";
import { authStorage, redirectToLogin } from "@/lib/auth-storage";
import { readSseStream, SsePacket } from "@/lib/sse";
import { ApiResponse } from "@/types/api";

const client = axios.create({
  timeout: 300_000,
});

client.interceptors.request.use((config) => {
  const token = authStorage.getAuthorization();
  if (token) {
    if (!config.headers) {
      config.headers = new AxiosHeaders();
    }
    if (config.headers instanceof AxiosHeaders) {
      config.headers.set(Authorization, token);
    } else {
      (config.headers as Record<string, string>)[Authorization] = token;
    }
  }
  return config;
});

client.interceptors.response.use(
  (response) => {
    if (response.data?.code === 401) {
      authStorage.clear();
      redirectToLogin();
    }
    return response;
  },
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      authStorage.clear();
      redirectToLogin();
    }
    return Promise.reject(error);
  },
);

export const apiClient = {
  async request<T = unknown>(config: AxiosRequestConfig): Promise<AxiosResponse<ApiResponse<T>>> {
    return client.request<ApiResponse<T>>(config);
  },
  async upload<T = unknown>(
    url: string,
    formData: FormData,
    config?: AxiosRequestConfig,
  ): Promise<AxiosResponse<ApiResponse<T>>> {
    return client.request<ApiResponse<T>>({
      ...config,
      url,
      method: "POST",
      data: formData,
      headers: {
        "Content-Type": "multipart/form-data",
        ...(config?.headers ?? {}),
      },
    });
  },
  async ssePost<T = unknown>(
    url: string,
    body: Record<string, unknown>,
    onEvent: (packet: SsePacket<T>) => void,
    signal?: AbortSignal,
  ): Promise<ApiResponse<unknown> | undefined> {
    const token = authStorage.getAuthorization();
    const response = await fetch(url, {
      method: "POST",
      headers: {
        [Authorization]: token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal,
    });

    if (response.status === 401) {
      authStorage.clear();
      redirectToLogin();
      return undefined;
    }

    if (!response.ok) {
      throw new Error(`流式请求失败: ${response.status}`);
    }

    const clone = response.clone();
    await readSseStream<T>(response, onEvent);
    try {
      return (await clone.json()) as ApiResponse<unknown>;
    } catch {
      return undefined;
    }
  },
};
