import api from "./api";

// Upload profile picture
export const uploadProfilePicture = async (file) => {
  const formData = new FormData();

  formData.append("file", file);

  const response = await api.post(
    "/users/profile-picture",
    formData
  );

  return response.data;
};

// Delete profile picture
export const deleteProfilePicture = async () => {
  const response = await api.delete(
    "/users/profile-picture"
  );

  return response.data;
};

// Get profile picture
export const getProfilePicture = async () => {
  const response = await api.get(
    "/users/profile-picture",
    {
      responseType: "blob",
    }
  );

  return URL.createObjectURL(response.data);
};