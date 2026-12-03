"use client";

export function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  if (method === "GET" || method === "HEAD") {
    return fetch(input, init);
  }
  const headers = new Headers(init?.headers);
  if (!headers.has("x-requested-with")) {
    headers.set("x-requested-with", "rotabase");
  }
  return fetch(input, { ...init, headers });
}
