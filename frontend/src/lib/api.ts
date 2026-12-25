import axios, { type AxiosError, type AxiosResponse } from "axios";
import type { Pagination, Paged } from "./types";

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000/api/v1";

export interface FieldError { field: string; message: string }
interface Envelope<T> {
  success: boolean; message?: string; code?: string; data: T; pagination?: Pagination; errors?: FieldError[];
  [extra: string]: unknown;
}

export class ApiError extends Error {
  status: number; code?: string; errors?: FieldError[];
  constructor(message: string, status = 0, code?: string, errors?: FieldError[]) {
    super(message);
    this.name = "ApiError";
    this.status = status; this.code = code; this.errors = errors;
  }
}

// The auth store plugs itself in here, so this file never imports the store (no cycles).
let getToken: () => string | null = () => null;
let onUnauthorized: () => void = () => {};
export const bindAuth = (token: () => string | null, unauthorized: () => void) => {
  getToken = token; onUnauthorized = unauthorized;
};

const http = axios.create({ baseURL: API_BASE_URL, timeout: 30000 });

http.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (res) => res,
  (err: AxiosError<Envelope<unknown>>) => {
    const body = err.response?.data;
    if (err.response?.status === 401 && getToken()) onUnauthorized();
    if (!err.response) return Promise.reject(new ApiError("Cannot reach the server. Check your connection and try again.", 0, "NETWORK"));
    const first = body?.errors?.[0];
    const message = first ? `${first.field ? `${first.field}: ` : ""}${first.message}` : body?.message ?? `Request failed (${err.response.status})`;
    return Promise.reject(new ApiError(message, err.response.status, body?.code, body?.errors));
  }
);

const clean = (params?: Record<string, unknown>) =>
  params ? Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "")) : undefined;

const data = async <T>(p: Promise<AxiosResponse<Envelope<T>>>) => (await p).data.data;

export const get = <T>(url: string, params?: Record<string, unknown>) => data<T>(http.get(url, { params: clean(params) }));
export const post = <T>(url: string, body?: unknown) => data<T>(http.post(url, body));
export const put = <T>(url: string, body?: unknown) => data<T>(http.put(url, body));
export const patch = <T>(url: string, body?: unknown) => data<T>(http.patch(url, body));
export const del = <T = null>(url: string) => data<T>(http.delete(url));

/** For list endpoints: returns the rows plus pagination. */
export async function getPaged<T>(url: string, params?: Record<string, unknown>): Promise<Paged<T>> {
  const res = await http.get<Envelope<T[]>>(url, { params: clean(params) });
  const rows = res.data.data ?? [];
  return {
    items: rows,
    pagination: res.data.pagination ?? { total: rows.length, page: 1, limit: rows.length || 1, totalPages: 1 },
    serviceable: res.data.serviceable as boolean | undefined,
  };
}

/** For list endpoints that also return extra top-level fields (e.g. unreadCount, balance). */
export async function getRaw<R>(url: string, params?: Record<string, unknown>) {
  return (await http.get<R>(url, { params: clean(params) })).data;
}

export async function uploadImages(files: File[], folder: "products" | "stores" | "categories" | "cms" | "reviews" | "documents") {
  const form = new FormData();
  files.forEach((f) => form.append("images", f));
  const res = await http.post<Envelope<{ url: string; public_id: string }[]>>(`/uploads?folder=${folder}`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data.data;
}

export const errorMessage = (e: unknown, fallback = "Something went wrong. Please try again.") =>
  e instanceof Error ? e.message : fallback;
