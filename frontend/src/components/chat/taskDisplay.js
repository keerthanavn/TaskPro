export const PRIORITIES = ["High", "Medium", "Low"];
export const STATUSES = ["Pending", "In Progress", "Completed"];

export const STATUS_COLORS = {
  Completed: "success",
  Pending: "warning",
  "In Progress": "processing",
};

export const PRIORITY_COLORS = { High: "red", Medium: "orange", Low: "green" };

export const toOptions = (values) =>
  values.map((value) => ({ label: value, value }));

export const errorText = (error, fallback) => {
  if (error.response?.status === 401) {
    return "Your session has expired. Please log in again.";
  }

  const detail = error.response?.data?.detail;
  return typeof detail === "string" ? detail : fallback;
};
