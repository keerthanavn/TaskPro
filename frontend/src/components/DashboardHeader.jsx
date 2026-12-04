
import { useEffect, useState } from "react";

import {
  Typography,
  Avatar,
  Space,
} from "antd";

import {
  UserOutlined,
  BellOutlined,
} from "@ant-design/icons";

const { Title, Paragraph, Text } = Typography;

function DashboardHeader() {
  const primaryColor = "#8B6FD6";

  const [user, setUser] = useState(() => {
    return JSON.parse(localStorage.getItem("user") || "{}");
  });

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

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 20,
        marginBottom: 30,
      }}
    >
      {/* LEFT SECTION */}

      <div>
        <Title
          level={2}
          style={{
            color: "#33264F",
            marginBottom: 5,
          }}
        >
          Welcome Back!
        </Title>

        <Paragraph
          style={{
            color: "#777084",
            margin: 0,
            fontSize: 15,
          }}
        >
          Here's what's happening with your tasks today.
        </Paragraph>
      </div>

      {/* RIGHT SECTION */}

      <Space size="large" align="center">
        <BellOutlined
          style={{
            fontSize: 22,
            color: primaryColor,
            cursor: "pointer",
          }}
        />

        <Space size="small">
          <Avatar
            size={42}
            style={{
              backgroundColor: primaryColor,
            }}
            icon={<UserOutlined />}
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
      </Space>
    </div>
  );
}

export default DashboardHeader;
