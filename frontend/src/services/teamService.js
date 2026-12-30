import api from "./api";

export const getTeams = async () => (await api.get("/teams/")).data;

export const getTeam = async (teamId) =>
  (await api.get(`/teams/${teamId}`)).data;

export const createTeam = async (team) =>
  (await api.post("/teams/", team)).data;

export const updateTeam = async (teamId, team) =>
  (await api.put(`/teams/${teamId}`, team)).data;

export const deleteTeam = async (teamId) =>
  (await api.delete(`/teams/${teamId}`)).data;

export const inviteMember = async (teamId, invite) =>
  (await api.post(`/teams/${teamId}/members`, invite)).data;

export const answerInvitation = async (teamId, accept) =>
  (await api.post(`/teams/${teamId}/invitation`, { accept })).data;

export const changeMemberRole = async (teamId, userId, role) =>
  (await api.put(`/teams/${teamId}/members/${userId}`, { role })).data;

export const removeMember = async (teamId, userId) =>
  (await api.delete(`/teams/${teamId}/members/${userId}`)).data;

// The backend sends a sentence for most errors, and a list for form errors
export const errorText = (error, fallback) => {
  const detail = error.response?.data?.detail;
  return typeof detail === "string" ? detail : fallback;
};

export const getTeamTasks = async (teamId) =>
  (await api.get(`/teams/${teamId}/tasks`)).data;

export const createTeamTask = async (teamId, task) =>
  (await api.post(`/teams/${teamId}/tasks`, task)).data;

export const getTeamProgress = async (teamId, today) =>
  (await api.get(`/teams/${teamId}/progress`, { params: { today } })).data;

export const assignTask = async (taskId, teamId, assigneeId) =>
  (
    await api.put(`/tasks/${taskId}/assignment`, {
      team_id: teamId,
      assignee_id: assigneeId,
    })
  ).data;

export const cancelTask = async (taskId, cancelled) =>
  (await api.put(`/tasks/${taskId}/cancel`, { cancelled })).data;
