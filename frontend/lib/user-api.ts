import { apiFetch, authedFetch, ApiError } from "./api";

export async function updateProfile(name: string) {
  const data = await apiFetch<{ user: any }>("/api/users/profile", {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
  return data.user;
}

export async function uploadAvatar(file: File) {
  const formData = new FormData();
  formData.append("avatar", file);
  const res = await authedFetch("/api/users/avatar", { method: "POST", body: formData });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(body?.message || `Upload failed (${res.status})`, res.status);
  return body.user;
}
