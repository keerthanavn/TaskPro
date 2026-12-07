

import {
  AppstoreOutlined,
  UnorderedListOutlined,
  CalendarOutlined,
  SettingOutlined,
  LogoutOutlined,
  TagsOutlined,
} from "@ant-design/icons";

import { Typography, Menu } from "antd";

import { useNavigate, useLocation } from "react-router-dom";

const { Title } = Typography;

function Sidebar() {
  const primaryColor = "#8B6FD6";

  const navigate = useNavigate();
  const location = useLocation();

  // Sidebar menu items
  const menuItems = [
    {
      key: "dashboard",
      icon: <AppstoreOutlined />,
      label: "Dashboard",
    },
    {
      key: "tasks",
      icon: <UnorderedListOutlined />,
      label: "My Tasks",
    },
    {
      key: "calendar",
      icon: <CalendarOutlined />,
      label: "Calendar",
    },
    {
      key: "categories",
      icon: <TagsOutlined />,
      label: "Categories",
    },
    {
      key: "settings",
      icon: <SettingOutlined />,
      label: "Settings",
    },
  ];

  // Identify the currently active page
  const selectedKey =
    location.pathname === "/dashboard"
      ? "dashboard"
      : location.pathname === "/tasks"
      ? "tasks"
      : location.pathname === "/calendar"
      ? "calendar"
      : location.pathname === "/categories"
      ? "categories"
      : location.pathname === "/settings"
      ? "settings"
      : "";

  return (
    <div
      style={{
        width: 180,
        minWidth: 180,
        maxWidth: 180,
        flexShrink: 0,
        height: "100vh",
        boxSizing: "border-box",
        background: "#FFFFFF",
        padding: "25px 1px",
        boxShadow: "2px 0 10px rgba(0,0,0,0.05)",
        position: "sticky",
        top: 0,
        margin: 0,
        overflowY: "auto",
      }}
    >
      {/* LOGO */}
      <Title
        level={3}
        style={{
          color: primaryColor,
          textAlign: "center",
          marginBottom: 40,
        }}
      >
        TaskPro
      </Title>

      {/* MAIN MENU */}
      <Menu
        mode="inline"
        selectedKeys={[selectedKey]}
        items={menuItems}
        onClick={({ key }) => {
          if (key === "dashboard") {
            navigate("/dashboard");
          }

          if (key === "tasks") {
            navigate("/tasks");
          }

          if (key === "calendar") {
            navigate("/calendar");
          }

          if (key === "categories") {
            navigate("/categories");
          }

          if (key === "settings") {
            navigate("/settings");
          }
        }}
        style={{
          border: "none",
        }}
      />

      {/* LOGOUT */}
      <div style={{ marginTop: 40 }}>
        <Menu
          mode="inline"
          selectable={false}
          items={[
            {
              key: "logout",
              icon: <LogoutOutlined />,
              label: "Logout",
            },
          ]}
          onClick={() => navigate("/login")}
          style={{
            border: "none",
          }}
        />
      </div>
    </div>
  );
}

export default Sidebar;
