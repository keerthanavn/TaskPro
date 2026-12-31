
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
  RobotOutlined,
  TeamOutlined,
  SafetyOutlined,
} from "@ant-design/icons";

import { Typography, Menu, Button, Drawer, Grid } from "antd";

import { useNavigate, useLocation } from "react-router-dom";

import api from "../services/api";
import Logo from "./Logo";
import NotificationBell from "./NotificationBell";
import { clearSession } from "../services/session";
import { getAccess } from "../services/adminService";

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

  // The Admin link is shown to admins only
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    getAccess().then((access) => setIsAdmin(access.role !== "user"), () => {});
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
    ...(isAdmin ? [{ key: "admin", icon: <SafetyOutlined />, label: "Admin" }] : []),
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
      admin: "/admin",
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
          onClick={async () => {
            // End the login on the server too; leave even if it cannot be reached
            await api.post("/auth/logout").catch(() => {});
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
            <Title level={4} style={{ color: primaryColor, margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
              <Logo size={28} />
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
      className={isAdmin ? "tp-sidebar tp-sidebar-admin" : "tp-sidebar"}
      style={{
        width: 224,
        minWidth: 224,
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
        <Logo size={34} />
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
