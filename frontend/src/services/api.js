import axios from "axios";

const TOKEN_KEY = "habitflow.token";

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Token ${token}`;
  return config;
});

// One place handles expired/invalid sessions: clear the token and tell the auth context.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && tokenStore.get()) {
      tokenStore.clear();
      window.dispatchEvent(new Event("habitflow:unauthorized"));
    }
    return Promise.reject(error);
  },
);

/** Turn any failed request into a message a person can act on. */
export function errorMessage(error) {
  if (!error) return "";
  if (!error.response) {
    return error.code === "ECONNABORTED"
      ? "The server took too long to respond. Try again."
      : "Can't reach the server. Check your connection and that the backend is running.";
  }
  const { status, data } = error.response;
  if (status === 429) return "Too many attempts. Wait a minute and try again.";
  if (data?.detail) return data.detail;
  if (status >= 500) return "The server hit a problem. Try again in a moment.";
  return "Something went wrong. Try again.";
}

/** Per-field validation errors from the API, e.g. { name: "…" }. */
export function fieldErrors(error) {
  const raw = error?.response?.data?.errors;
  if (!raw || typeof raw !== "object") return {};
  return Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : String(value)]),
  );
}

export default api;
