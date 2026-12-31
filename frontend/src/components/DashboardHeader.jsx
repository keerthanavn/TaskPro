

import { useEffect, useState } from "react";

import {
  Typography,
  Avatar,
  Space,
  message,
  Grid,
  Input,
  Button,
} from "antd";

import {
  UserOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";

import { getProfilePicture } from "../services/userService";

const { Title, Paragraph, Text } = Typography;

function DashboardHeader({ dueToday = 0, highToday = 0, search, onSearch, onNewTask }) {
  const primaryColor = "#2563EB";
  const screens = Grid.useBreakpoint();
const isMobile = !screens.md;

  const [user, setUser] = useState(() => {
    return JSON.parse(localStorage.getItem("user") || "{}");
  });

  const [profileImage, setProfileImage] = useState(null);

  // Update user details
  useEffect(() => {
    const updateUser = () => {
      const updatedUser = JSON.parse(
        localStorage.getItem("user") || "{}"
      );

      setUser(updatedUser);
    };

    window.addEventListener("userUpdated", updateUser);

    return () => {
      window.removeEventListener("userUpdated", updateUser);
    };
  }, []);

  // Load profile picture from backend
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
        if (isMounted) {
          setProfileImage(null);

          if (error.response?.status !== 404) {
            message.error("Failed to load profile picture");
          }
        }
      }
    };

    loadProfilePicture();

    window.addEventListener(
      "profileImageUpdated",
      loadProfilePicture
    );

    return () => {
      isMounted = false;

      window.removeEventListener(
        "profileImageUpdated",
        loadProfilePicture
      );
    };
  }, []);

  // Release temporary image URL
  useEffect(() => {
    return () => {
      if (profileImage) {
        URL.revokeObjectURL(profileImage);
      }
    };
  }, [profileImage]);

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = (user?.name || "").split(" ")[0];
  const summary =
    dueToday === 0
      ? "No tasks are due today."
      : `${dueToday} ${dueToday === 1 ? "task is" : "tasks are"} due today, ${highToday} of them high priority.`;

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 16,
        marginBottom: 20,
      }}
    >
      <div style={{ minWidth: 0 }}>
        <Title level={2} style={{ margin: 0, fontSize: isMobile ? 22 : 28 }}>
          {firstName ? `${greeting}, ${firstName}` : greeting}
        </Title>
        <Paragraph style={{ color: "#1F2937", margin: 0 }}>{summary}</Paragraph>
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
          width: isMobile ? "100%" : "auto",
        }}
      >
        {onSearch && (
          <Input
            size="large"
            aria-label="Search tasks"
            placeholder="Search tasks..."
            prefix={<SearchOutlined />}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            allowClear
            style={{ width: isMobile ? "100%" : 260, borderRadius: 22 }}
          />
        )}
        {!isMobile && (
          <Button
            type="primary"
            size="large"
            shape="round"
            icon={<PlusOutlined />}
            onClick={onNewTask}
          >
            New task
          </Button>
        )}
        <Space size="small" align="center">
          <Avatar
            size={42}
            src={profileImage}
            style={{ backgroundColor: primaryColor, flexShrink: 0 }}
            icon={!profileImage && <UserOutlined />}
          />
          <Text strong>{user?.name || "User"}</Text>
        </Space>
      </div>
    </div>
  );
}

export default DashboardHeader;
