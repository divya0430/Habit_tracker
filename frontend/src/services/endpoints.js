import api from "./api";

const data = (promise) => promise.then((res) => res.data);

export const authApi = {
  register: (body) => data(api.post("/auth/register/", body)),
  login: (body) => data(api.post("/auth/login/", body)),
  logout: () => api.post("/auth/logout/"),
  me: () => data(api.get("/auth/me/")),
  updateMe: (body) => data(api.patch("/auth/me/", body)),
  changePassword: (body) => data(api.post("/auth/password/", body)),
};

export const habitsApi = {
  list: () => data(api.get("/habits/")),
  create: (body) => data(api.post("/habits/", body)),
  update: (id, body) => data(api.patch(`/habits/${id}/`, body)),
  remove: (id) => api.delete(`/habits/${id}/`),
  complete: (id, date) => data(api.post(`/habits/${id}/complete/`, date ? { date } : {})),
  undo: (id, date) => data(api.delete(`/habits/${id}/complete/`, { params: date ? { date } : {} })),
};

export const skipsApi = {
  list: (params) => data(api.get("/skips/", { params })),
  create: (body) => data(api.post("/skips/", body)),
  remove: (id) => api.delete(`/skips/${id}/`),
  /** Cancel a skip/rest day by habit (or all-habits when habit is null) and date. */
  async cancel(habit, date) {
    const found = await skipsApi.list({ from: date, to: date, ...(habit ? { habit } : { scope: "global" }) });
    await Promise.all(found.filter((s) => (habit ? s.habit === habit : s.habit === null)).map((s) => skipsApi.remove(s.id)));
  },
};

export const goalsApi = {
  list: (week) => data(api.get("/goals/", { params: week ? { week } : {} })),
  create: (body) => data(api.post("/goals/", body)),
  update: (id, body) => data(api.patch(`/goals/${id}/`, body)),
  remove: (id) => api.delete(`/goals/${id}/`),
  performance: () => data(api.get("/goals/performance/")),
};

export const remindersApi = {
  list: () => data(api.get("/reminders/")),
  create: (body) => data(api.post("/reminders/", body)),
  update: (id, body) => data(api.patch(`/reminders/${id}/`, body)),
  remove: (id) => api.delete(`/reminders/${id}/`),
  pending: () => data(api.get("/reminders/pending/")),
};

export const statsApi = {
  dashboard: () => data(api.get("/dashboard/")),
  calendar: (params) => data(api.get("/calendar/", { params })),
  streaks: () => data(api.get("/streaks/")),
  analytics: (range) => data(api.get("/analytics/", { params: { range } })),
};
