import { useState } from "react";
import {
  ApartmentOutlined,
  ArrowLeftOutlined,
  BarChartOutlined,
  DashboardOutlined,
  FileSearchOutlined,
  MenuOutlined,
  SafetyOutlined,
  SettingOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { Drawer } from "antd";
import { Link, NavLink } from "react-router-dom";

import Logo from "../Logo";

const GROUPS = [
  ["OVERVIEW", [
    ["/admin", "Dashboard", <DashboardOutlined />, "dashboard.view"],
    ["/admin/reports", "Reports", <BarChartOutlined />, "dashboard.view"],
  ]],
  ["PEOPLE", [
    ["/admin/users", "Users", <TeamOutlined />, "users.view"],
    ["/admin/roles", "Roles", <ApartmentOutlined />, "users.view"],
  ]],
  ["CONTROL", [
    ["/admin/security", "Security", <SafetyOutlined />, "logs.view"],
    ["/admin/audit", "Audit logs", <FileSearchOutlined />, "logs.view"],
    ["/admin/settings", "Settings", <SettingOutlined />, "settings.change"],
  ]],
];

function AdminLayout({ access, children }) {
  const [open, setOpen] = useState(false);
  const can = ([, , , permission]) => access.permissions.includes(permission);
  const all = GROUPS.flatMap(([, links]) => links).filter(can);
  const phone = ["/admin", "/admin/users", "/admin/security", "/admin/audit"]
    .map((to) => all.find((link) => link[0] === to))
    .filter(Boolean);

  const link = ([to, label, icon]) => (
    <NavLink key={to} to={to} end={to === "/admin"} onClick={() => setOpen(false)}>
      {icon}
      {label}
    </NavLink>
  );

  const menu = (
    <>
      {GROUPS.map(([name, links]) =>
        links.some(can) ? (
          <div key={name}>
            <div className="tp-admin-group">{name}</div>
            {links.filter(can).map(link)}
          </div>
        ) : null
      )}
      <div style={{ marginTop: 24 }}>
        <Link to="/dashboard">
          <ArrowLeftOutlined /> Back to TaskPro
        </Link>
      </div>
    </>
  );

  return (
    <div className="tp-admin">
      <aside className="tp-admin-side">
        <div className="tp-admin-brand">
          <Logo size={30} />
          TaskPro Admin
        </div>
        {menu}
        <div style={{ marginTop: "auto", padding: "16px 12px 0", fontSize: 13 }}>
          <strong>{access.name}</strong>
          <br />
          {access.role_name}
        </div>
      </aside>

      <main className="tp-admin-main">{children}</main>

      <nav className="tp-admin-nav" aria-label="Admin">
        {phone.map(link)}
        <button type="button" onClick={() => setOpen(true)}>
          <MenuOutlined />
          More
        </button>
      </nav>

      <Drawer title="TaskPro Admin" placement="left" width={250} open={open} onClose={() => setOpen(false)}>
        <div className="tp-admin-side" style={{ display: "flex", position: "static", height: "auto", border: 0, padding: 0, width: "100%" }}>
          {menu}
        </div>
      </Drawer>
    </div>
  );
}

export default AdminLayout;
