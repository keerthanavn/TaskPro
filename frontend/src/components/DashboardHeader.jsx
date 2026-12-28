

import { useEffect, useState } from "react";

import {
  Typography,
  Avatar,
  Space,
  message,
  Grid,
} from "antd";

import {
  UserOutlined,
  BellOutlined,
} from "@ant-design/icons";

import { getProfilePicture } from "../services/userService";

const { Title, Paragraph, Text } = Typography;

function DashboardHeader() {
  const primaryColor = "#8B6FD6";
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

 
return (
  <div
    style={{
      display: "flex",
      flexDirection: isMobile ? "column" : "row",
      justifyContent: "space-between",
      alignItems: isMobile ? "stretch" : "center",
      gap: 16,
      marginBottom: 30,
      width: "100%",
      minWidth: 0,
    }}
  >
    {/* LEFT SECTION */}

    <div style={{ minWidth: 0 }}>
      <Title
        level={2}
        style={{
          color: "#33264F",
          marginBottom: 5,
          fontSize: isMobile ? 22 : 30,
        }}
      >
        Welcome Back!
      </Title>

      <Paragraph
        style={{
          color: "#777084",
          margin: 0,
          fontSize: isMobile ? 13 : 15,
        }}
      >
        Here's what's happening with your tasks today.
      </Paragraph>
    </div>

    {/* RIGHT SECTION */}

    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        width: isMobile ? "100%" : "auto",
        gap: 16,
      }}
    >
      <BellOutlined
        style={{
          fontSize: 22,
          color: primaryColor,
          cursor: "pointer",
        }}
      />

      <Space size="small" align="center">
        <Avatar
          size={42}
          src={profileImage}
          style={{
            backgroundColor: primaryColor,
            flexShrink: 0,
          }}
          icon={!profileImage && <UserOutlined />}
        />

        <div>
          <Text strong style={{ color: "#33264F" }}>
            {user?.name || "User"}
          </Text>

          <br />

          <Text
            style={{
              fontSize: 12,
              color: "#777084",
            }}
          >
            Welcome
          </Text>
        </div>
      </Space>
    </div>
  </div>
);

}

export default DashboardHeader;
