
import { useEffect, useState } from "react";

import {
  AppstoreOutlined,
  UnorderedListOutlined,
  CalendarOutlined,
  SettingOutlined,
  LogoutOutlined,
  TagsOutlined,
  ThunderboltOutlined,
  MenuOutlined,
  BarChartOutlined,
  CarryOutOutlined,
  RobotOutlined,
  TeamOutlined,
} from "@ant-design/icons";

import { Typography, Menu, Button, Drawer, Grid } from "antd";

import { useNavigate, useLocation } from "react-router-dom";

import api from "../services/api";
import NotificationBell from "./NotificationBell";
import { clearSession } from "../services/session";

const { Title } = Typography;

function Sidebar() {
  const primaryColor = "#2563EB";

  const navigate = useNavigate();
  const location = useLocation();

  // Reminders are sent by the user's clock, so tell the server the time zone
  useEffect(() => {
    if (!localStorage.getItem("access_token")) return;

    api
      .put("/settings/timezone", { offset: new Date().getTimezoneOffset() })
      .catch(() => {});
  }, []);

  // Control mobile drawer
  const [open, setOpen] = useState(false);

  // Detect screen size

  const screens = Grid.useBreakpoint();
  const isCompact = screens.lg === false;

  const menuItems = [
    { key: "dashboard", icon: <AppstoreOutlined />, label: "Dashboard" },
    { key: "tasks", icon: <UnorderedListOutlined />, label: "My Tasks" },
    { key: "teams", icon: <TeamOutlined />, label: "Teams" },
    { key: "calendar", icon: <CalendarOutlined />, label: "Calendar" },
    { key: "categories", icon: <TagsOutlined />, label: "Categories" },
    { key: "smart-capture", icon: <ThunderboltOutlined />, label: "Smart Capture" },
    { key: "ask-taskpro", icon: <RobotOutlined />, label: "Ask TaskPro" },
    { key: "reports", icon: <BarChartOutlined />, label: "Reports" },
    { key: "settings", icon: <SettingOutlined />, label: "Settings" },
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
      : location.pathname.startsWith("/teams")
      ? "teams"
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
      teams: "/teams",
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
          onClick={() => {
            clearSession();
            navigate("/login");
          }}
          style={{ border: "none" }}
        />
      </div>
    </>
  );

  // PHONE AND TABLET: bottom menu, "More" opens the full list
  if (isCompact) {
    const tabs = [
      ["dashboard", "Home", <AppstoreOutlined />],
      ["tasks", "Tasks", <UnorderedListOutlined />],
      ["smart-capture", "Capture", <ThunderboltOutlined />],
      ["ask-taskpro", "Ask", <RobotOutlined />],
    ];

    return (
      <>
        <NotificationBell className="tp-bell-floating" />

        <nav className="tp-bottom-nav" aria-label="Main">
          {tabs.map(([key, label, icon]) => (
            <button
              type="button"
              key={key}
              className={selectedKey === key ? "active" : ""}
              onClick={() => handleMenuClick({ key })}
            >
              {icon}
              {label}
            </button>
          ))}
          <button type="button" onClick={() => setOpen(true)}>
            <MenuOutlined />
            More
          </button>
        </nav>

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
        width: 210,
        minWidth: 210,
        flexShrink: 0,
        height: "calc(100vh - 32px)",
        margin: "16px 0 16px 16px",
        background: "#FFFFFF",
        borderRadius: 24,
        padding: "20px 8px",
        position: "sticky",
        top: 16,
        overflowY: "auto",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 12px 22px" }}>
        <span
          style={{
            width: 32,
            height: 32,
            borderRadius: 10,
            background: primaryColor,
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontWeight: 700,
          }}
        >
          <CarryOutOutlined style={{ fontSize: 20 }} />
        </span>
        <strong style={{ fontSize: 18, color: "#0B1B3F", flex: 1 }}>
          TaskPro
        </strong>
        <NotificationBell />
      </div>

      {sidebarContent}
    </div>
  );
}

export default Sidebar;
