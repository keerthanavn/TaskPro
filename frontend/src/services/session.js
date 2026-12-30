import axios from "axios";
import api from "./api";

export function clearSession() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("user");
}

// True while there is a login that has not expired. The server still checks it.
export function hasSession() {
  const token = localStorage.getItem("access_token");

  if (!token) return false;

  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload)).exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

function handleError(error) {
  const url = error.config?.url || "";

  if (error.response?.status === 401 && !url.includes("/auth/login")) {
    clearSession();

    if (window.location.pathname !== "/login") {
      window.location.assign("/login");
    }
  }

  // Validation errors arrive as a list; screens expect one sentence
  const detail = error.response?.data?.detail;

  if (Array.isArray(detail)) {
    error.response.data.detail =
      detail[0]?.msg?.replace("Value error, ", "") ||
      "Please check what you entered";
  }

  return Promise.reject(error);
}

[axios, api].forEach((client) =>
  client.interceptors.response.use((response) => response, handleError)
);
