import api from "./api";

let cached = { token: null, request: null };

// Who am I in the admin panel. Asked once for each login.
export function getAccess(fresh = false) {
  const token = localStorage.getItem("access_token");

  if (fresh || cached.token !== token) {
    cached = { token, request: api.get("/admin/me").then((response) => response.data) };
    cached.request.catch(() => {
      cached = { token: null, request: null };
    });
  }

  return cached.request;
}

export async function download(kind, days = 30) {
  const response = await api.get(`/admin/export/${kind}`, { params: { days }, responseType: "blob" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(response.data);
  link.download = `${kind}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export const errorText = (error) =>
  error.response?.data?.detail === "code_needed"
    ? "Please enter your login code again"
    : error.response?.data?.detail || "Something went wrong";
