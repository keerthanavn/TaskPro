import api from "./api";

// Both calls return drafts only; nothing is saved by them
export const captureFromText = async (text, today) => {
  const response = await api.post("/smart-capture/text", { text, today });
  return response.data.drafts;
};

export const captureFromFile = async (file, today) => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("today", today);

  const response = await api.post("/smart-capture/file", formData);
  return response.data.drafts;
};

// Save one confirmed draft through the existing task creation endpoint
export const saveDraft = async (draft) => {
  const formData = new FormData();
  formData.append("title", draft.title.trim());
  formData.append("description", draft.description);
  formData.append("category_id", draft.category_id);
  formData.append("due_date", draft.due_date);
  formData.append("priority", draft.priority);
  formData.append("status_value", draft.status);

  const response = await api.post("/tasks/", formData);
  return response.data;
};
