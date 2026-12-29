import api from "./api";

// Returns a reply, matching tasks, or a preview. It never saves anything.
export const sendMessage = async (payload) => {
  const response = await api.post("/assistant/message", payload);
  return response.data;
};
