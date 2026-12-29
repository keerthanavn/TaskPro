
import { useState } from "react";

import {
  AppstoreOutlined,
  UnorderedListOutlined,
  CalendarOutlined,
  SettingOutlined,
  LogoutOutlined,
  TagsOutlined,
  ThunderboltOutlined,
  MenuOutlined,
  MessageOutlined,
  BarChartOutlined,
} from "@ant-design/icons";

import { Typography, Menu, Button, Drawer, Grid } from "antd";

import { useNavigate, useLocation } from "react-router-dom";

const { Title } = Typography;

function Sidebar() {
  const primaryColor = "#8B6FD6";

  const navigate = useNavigate();
  const location = useLocation();

  // Control mobile drawer
  const [open, setOpen] = useState(false);

  // Detect screen size

  const screens = Grid.useBreakpoint();
  const isCompact = screens.lg === false;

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
      key: "smart-capture",
      icon: <ThunderboltOutlined />,
      label: "Smart Capture",
    },
    {
      key: "ask-taskpro",
      icon: <MessageOutlined />,
      label: "Ask TaskPro",
    },
    {
      key: "reports",
      icon: <BarChartOutlined />,
      label: (
        <span
          style={{
            display: "inline-block",
            verticalAlign: "middle",
            whiteSpace: "normal",
            lineHeight: "18px",
          }}
        >
          Productivity Reports
        </span>
      ),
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

  const selectedKey =
    location.pathname === "/dashboard"
      ? "dashboard"
      : location.pathname === "/tasks"
      ? "tasks"
      : location.pathname === "/smart-capture"
      ? "smart-capture"
      : location.pathname === "/ask-taskpro"
      ? "ask-taskpro"
      : location.pathname === "/reports"
      ? "reports"
      : location.pathname === "/calendar"
      ? "calendar"
      : location.pathname === "/categories"
      ? "categories"
      : location.pathname === "/settings"
      ? "settings"
      : "";

  // Navigate to selected page
  const handleMenuClick = ({ key }) => {
    const routes = {
      dashboard: "/dashboard",
      tasks: "/tasks",
      "smart-capture": "/smart-capture",
      "ask-taskpro": "/ask-taskpro",
      reports: "/reports",
      calendar: "/calendar",
      categories: "/categories",
      settings: "/settings",
    };

    navigate(routes[key]);
    setOpen(false);
  };

  // Reusable menu content
  const sidebarContent = (
    <>
      <Menu
        mode="inline"
        selectedKeys={[selectedKey]}
        items={menuItems}
        onClick={handleMenuClick}
        style={{ border: "none" }}
      />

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
          style={{ border: "none" }}
        />
      </div>
    </>
  );

  // MOBILE SIDEBAR
  if (isCompact) {
    return (
      <>
        <Button
          icon={<MenuOutlined />}
          onClick={() => setOpen(true)}
          style={{
            position: "fixed",
            top: 15,
            left: 15,
            zIndex: 1000,
            color: primaryColor,
          }}
        />

        <Drawer
          title={
            <Title level={4} style={{ color: primaryColor, margin: 0 }}>
              TaskPro
            </Title>
          }
          placement="left"
          width={250}
          open={open}
          onClose={() => setOpen(false)}
        >
          {sidebarContent}
        </Drawer>
      </>
    );
  }

  // DESKTOP SIDEBAR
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

      {sidebarContent}
    </div>
  );
}

export default Sidebar;
