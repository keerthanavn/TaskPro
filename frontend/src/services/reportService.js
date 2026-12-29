import api from "./api";

export const getReport = async (period, params) => {
  const response = await api.get(`/reports/${period}`, { params });
  return response.data;
};

export const getInsights = async (period, params) => {
  const response = await api.post("/reports/insights", { period, ...params });
  return response.data;
};
