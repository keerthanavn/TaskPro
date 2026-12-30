
import { useEffect, useState } from "react";

import {
  Layout,
  Typography,
  Card,
  Input,
  Button,
  Form,
  Divider,
  Avatar,
  Space,
  Upload,
  message,
} from "antd";

import {
  UserOutlined,
  LockOutlined,
  SaveOutlined,
  CameraOutlined,
} from "@ant-design/icons";

import Sidebar from "../components/Sidebar";
import NotificationCard from "../components/settings/NotificationCard";
import GoogleCalendarCard from "../components/settings/GoogleCalendarCard";
import api from "../services/api";

import {
  uploadProfilePicture,
  deleteProfilePicture,
  getProfilePicture,
} from "../services/userService";

const { Content } = Layout;
const { Title, Text } = Typography;

function Settings() {
  const [profileForm] = Form.useForm();
  const [passwordForm] = Form.useForm();
  const typedEmail = Form.useWatch("email", profileForm);

  const [profileImage, setProfileImage] = useState(null);

  const [profileLoading, setProfileLoading] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);

  // Get logged-in user details
  const storedUser = JSON.parse(
    localStorage.getItem("user") || "{}"
  );

  // Load saved profile picture when Settings page opens
  useEffect(() => {
    let isMounted = true;

    const loadProfilePicture = async () => {
      try {
        const imageUrl = await getProfilePicture();

        if (isMounted) {
          setProfileImage(imageUrl);
        } else {
          URL.revokeObjectURL(imageUrl);
        }
      } catch (error) {
        // No saved profile picture yet
        if (error.response?.status !== 404) {
          message.error("Failed to load profile picture");
        }
      }
    };

    loadProfilePicture();

    return () => {
      isMounted = false;
    };
  }, []);

  // Release temporary browser image URLs
  useEffect(() => {
    return () => {
      if (profileImage) {
        URL.revokeObjectURL(profileImage);
      }
    };
  }, [profileImage]);

  // Upload profile picture
  const handleImageUpload = async (file) => {
    const isImage = file.type.startsWith("image/");

    if (!isImage) {
      message.error("Please upload an image file!");
      return Upload.LIST_IGNORE;
    }

    const isSmallEnough = file.size < 5 * 1024 * 1024;

    if (!isSmallEnough) {
      message.error("Image must be smaller than 5 MB!");
      return Upload.LIST_IGNORE;
    }

    try {
      setProfileLoading(true);
      

      // Send image to backend
      await uploadProfilePicture(file);

      // Retrieve saved image from backend
      const imageUrl = await getProfilePicture();

      setProfileImage(imageUrl);
      window.dispatchEvent(new Event("profileImageUpdated"));

      message.success("Profile picture uploaded successfully!");
    } catch (error) {
      message.error(
        error.response?.data?.detail ||
        "Failed to upload profile picture"
      );
    } finally {
      setProfileLoading(false);
    }

    return false;
  };

  // Remove profile picture
  const removeProfileImage = async () => {
    try {
      setProfileLoading(true);

      await deleteProfilePicture();

      setProfileImage(null);
      window.dispatchEvent(new Event("profileImageUpdated"));

      message.success("Profile picture removed successfully!");
    } catch (error) {
      message.error(
        error.response?.data?.detail ||
        "Failed to remove profile picture"
      );
    } finally {
      setProfileLoading(false);
    }
  };

  // Update profile information
  const handleProfileSave = async (values) => {
    try {
      setProfileLoading(true);

      const response = await api.put("/settings/profile", {
        name: values.name,
        email: values.email,
        current_password: values.currentPassword,
      });

      // Update user details in localStorage (never the password)
      const updatedUser = {
        ...JSON.parse(localStorage.getItem("user") || "{}"),
        ...response.data.user,
      };
      profileForm.setFieldValue("currentPassword", undefined);

      localStorage.setItem(
        "user",
        JSON.stringify(updatedUser)
      );

      // Notify other components about profile changes
      window.dispatchEvent(new Event("userUpdated"));

      message.success(response.data.message);

    } catch (error) {
      message.error(
        error.response?.data?.detail ||
        "Failed to update profile"
      );
    } finally {
      setProfileLoading(false);
    }
  };

  // Change password
  const handlePasswordChange = async (values) => {
    try {
      setPasswordLoading(true);

      const response = await api.put(
        "/settings/change-password",
        {
          current_password: values.currentPassword,
          new_password: values.newPassword,
          confirm_password: values.confirmPassword,
        }
      );

      // Other logins end now; this one continues with a new token
      localStorage.setItem("access_token", response.data.access_token);

      message.success(response.data.message);

      passwordForm.resetFields();

    } catch (error) {
      message.error(
        error.response?.data?.detail ||
        "Failed to update password"
      );
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <Layout
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "row",
        background: "#F6F9FF",
      }}
    >
      <Sidebar />

      <Layout
        style={{
          flex: 1,
          minWidth: 0,
          background: "#F6F9FF",
        }}
      >
        <Content style={{ padding: 28 }}>

          {/* Page Header */}
          <div style={{ marginBottom: 28 }}>
            <Title
              level={2}
              style={{
                color: "#0B1B3F",
                margin: 0,
              }}
            >
              Settings
            </Title>

            <Text type="secondary">
              Manage your account and preferences
            </Text>
          </div>

          {/* Profile Settings */}
          <Card
            bordered={false}
            style={{
              borderRadius: 16,
              marginBottom: 24,
              boxShadow: "0 3px 15px rgba(11,27,63,0.05)",
            }}
          >
            <Space style={{ marginBottom: 24 }}>
              <Avatar
                size={45}
                icon={<UserOutlined />}
                style={{ background: "#2563EB" }}
              />

              <div>
                <Title level={4} style={{ margin: 0 }}>
                  Profile Information
                </Title>

                <Text type="secondary">
                  Update your personal details and profile picture
                </Text>
              </div>
            </Space>

            <Divider />

            {/* Profile Picture Upload */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 22,
                marginBottom: 30,
                flexWrap: "wrap",
              }}
            >
              <Avatar
                size={100}
                src={profileImage}
                icon={!profileImage && <UserOutlined />}
                style={{
                  background: "#2563EB",
                  border: "4px solid #DCE7FF",
                }}
              />

              <div>
                <Title level={5} style={{ margin: 0 }}>
                  Profile Picture
                </Title>

                <Text type="secondary">
                  Upload a photo from your device
                </Text>

                <div style={{ marginTop: 12 }}>
                  <Space wrap>
                    <Upload
                      accept="image/*"
                      showUploadList={false}
                      beforeUpload={handleImageUpload}
                      disabled={profileLoading}
                    >
                      <Button
                        type="primary"
                        icon={<CameraOutlined />}
                        loading={profileLoading}
                      >
                        {profileImage ? "Change Photo" : "Upload Photo"}
                      </Button>
                    </Upload>

                    {profileImage && (
                      <Button
                        danger
                        loading={profileLoading}
                        disabled={profileLoading}
                        onClick={removeProfileImage}
                      >
                        Remove Photo
                      </Button>
                    )}
                  </Space>
                </div>

                <Text
                  type="secondary"
                  style={{
                    display: "block",
                    marginTop: 8,
                    fontSize: 12,
                  }}
                >
                  JPG, PNG or other image formats. Maximum 5 MB.
                </Text>
              </div>
            </div>

            <Divider />

            {/* Profile Form */}
            <Form
              form={profileForm}
              layout="vertical"
              initialValues={{
                name: storedUser.name || "",
                email: storedUser.email || "",
              }}
              onFinish={handleProfileSave}
            >
              <Form.Item
                label="Full Name"
                name="name"
                rules={[
                  {
                    required: true,
                    message: "Please enter your name",
                  },
                  {
                    min: 2,
                    message: "Name must have at least 2 characters",
                  },
                ]}
              >
                <Input
                  size="large"
                  prefix={<UserOutlined />}
                  placeholder="Enter your full name"
                />
              </Form.Item>

              <Form.Item
                label="Email Address"
                name="email"
                rules={[
                  {
                    required: true,
                    message: "Please enter your email",
                  },
                  {
                    type: "email",
                    message: "Enter a valid email address",
                  },
                ]}
              >
                <Input
                  size="large"
                  placeholder="Enter your email"
                />
              </Form.Item>

              {typedEmail &&
                typedEmail.trim().toLowerCase() !==
                  (storedUser.email || "").toLowerCase() && (
                  <Form.Item
                    label="Current Password (needed to change email)"
                    name="currentPassword"
                    rules={[
                      { required: true, message: "Enter your current password" },
                    ]}
                  >
                    <Input.Password size="large" autoComplete="current-password" />
                  </Form.Item>
                )}

              <Button
                type="primary"
                htmlType="submit"
                icon={<SaveOutlined />}
                loading={profileLoading}
              >
                Save Profile
              </Button>
            </Form>
          </Card>

          <NotificationCard />
          <GoogleCalendarCard />

          {/* Password Settings */}
          <Card
            bordered={false}
            style={{
              borderRadius: 16,
              marginBottom: 24,
              boxShadow: "0 3px 15px rgba(11,27,63,0.05)",
            }}
          >
            <Space style={{ marginBottom: 24 }}>
              <Avatar
                size={45}
                icon={<LockOutlined />}
                style={{ background: "#2563EB" }}
              />

              <div>
                <Title level={4} style={{ margin: 0 }}>
                  Change Password
                </Title>

                <Text type="secondary">
                  Update your account password
                </Text>
              </div>
            </Space>

            <Divider />

            <Form
              form={passwordForm}
              layout="vertical"
              onFinish={handlePasswordChange}
            >
              <Form.Item
                label="Current Password"
                name="currentPassword"
                rules={[
                  {
                    required: true,
                    message: "Enter your current password",
                  },
                ]}
              >
                <Input.Password
                  size="large"
                  placeholder="Enter current password"
                />
              </Form.Item>

              <Form.Item
                label="New Password"
                name="newPassword"
                extra="At least 8 characters, with a capital letter, small letter, number and symbol."
                rules={[
                  {
                    required: true,
                    message: "Enter your new password",
                  },
                  {
                    min: 8,
                    message: "Password must have at least 8 characters",
                  },
                ]}
              >
                <Input.Password
                  size="large"
                  placeholder="Enter new password"
                />
              </Form.Item>

              <Form.Item
                label="Confirm New Password"
                name="confirmPassword"
                dependencies={["newPassword"]}
                rules={[
                  {
                    required: true,
                    message: "Confirm your new password",
                  },
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (
                        !value ||
                        getFieldValue("newPassword") === value
                      ) {
                        return Promise.resolve();
                      }

                      return Promise.reject(
                        new Error("Passwords do not match")
                      );
                    },
                  }),
                ]}
              >
                <Input.Password
                  size="large"
                  placeholder="Confirm new password"
                />
              </Form.Item>

              <Button
                type="primary"
                htmlType="submit"
                icon={<LockOutlined />}
                loading={passwordLoading}
              >
                Update Password
              </Button>
            </Form>
          </Card>

        </Content>
      </Layout>
    </Layout>
  );
}

export default Settings;
