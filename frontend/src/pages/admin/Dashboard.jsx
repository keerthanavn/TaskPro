import { useState } from "react";
import { Button } from "antd";
import { useNavigate, useOutletContext } from "react-router-dom";

import { Bars, Chip, Head, Loading, Stats } from "../../components/admin/parts";
import useLoad from "../../components/admin/useLoad";
import { date, dateTime, day } from "../../components/admin/dates";

function Dashboard() {
  const access = useOutletContext();
  const navigate = useNavigate();
  const { data, error } = useLoad("/admin/dashboard");
  const can = (permission) => access.permissions.includes(permission);
  const [card, setCard] = useState("users");

  if (!data) return <Loading error={error} />;

  const s = data.status;
  const system = [
    ["API", true, "Running"],
    ["Database", s.database, s.database ? "Connected" : "Not reachable"],
    ["Reminder worker", s.worker, s.worker ? "Running" : "Stopped"],
    ["Email", s.email_configured && !s.email_failed,
      !s.email_configured ? "Not set up" : s.email_failed ? `${s.email_failed} failed` : "Working"],
    ["Last backup", Boolean(s.last_backup), s.last_backup ? dateTime(s.last_backup) : "No backup yet"],
  ];

  return (
    <>
      <Head title="Dashboard" note="How TaskPro is doing today" />

      <Stats
        selected={card}
        onSelect={setCard}
        items={[
          ["users", "Total users", data.users, `${data.new_users} new this week`],
          ["active", "Active this week", data.active_week, "Logged in during the last 7 days"],
          ["tasks", "Open tasks", data.open_tasks, `${data.overdue_tasks} overdue`],
          ["failed", "Failed logins today", data.failed_logins_today, `${data.locked} account(s) locked`],
        ]}
      />

      <CardDetails card={card} data={data} can={can} navigate={navigate} />

      <div className="tp-cols">
        <section className="tp-panel">
          <h2>Sign-ups, last 7 days</h2>
          <Bars items={data.signups.map((d) => ({ label: day(d.date), count: d.count }))} />
        </section>

        <section className="tp-panel">
          <h2>System status</h2>
          {system.map(([name, ok, text]) => (
            <div className="tp-line" key={name}>
              <span>{name}</span>
              <Chip tone={ok ? "good" : "bad"}>{text}</Chip>
            </div>
          ))}
        </section>

        {can("logs.view") && (
          <section className="tp-panel">
            <h2>Recent admin activity</h2>
            {data.recent.map((e) => (
              <div className="tp-line" key={e.id}>
                <span>
                  {e.actor}: {e.action} <small>{e.target}</small>
                </span>
                <small>{dateTime(e.at)}</small>
              </div>
            ))}
            {!data.recent.length && <p>Nothing yet.</p>}
          </section>
        )}

        <section className="tp-panel">
          <h2>Quick actions</h2>
          <div className="tp-admin-actions">
            <Button type="primary" onClick={() => navigate("/admin/users")}>Find a user</Button>
            {can("settings.change") && (
              <Button onClick={() => navigate("/admin/settings")}>Send announcement</Button>
            )}
            {can("reports.export") && <Button onClick={() => navigate("/admin/reports")}>Export report</Button>}
          </div>
        </section>
      </div>
    </>
  );
}

// What is behind the chosen card
function CardDetails({ card, data, can, navigate }) {
  const people = (list, when) =>
    list.map((u) => (
      <div className="tp-line" key={u.id}>
        <span>{u.name} <small>{u.email}</small></span>
        <small>{when === "joined" ? `Joined ${date(u.joined)}` : dateTime(u.last_login)}</small>
      </div>
    ));

  const views = {
    users: ["Newest users", people(data.newest, "joined"), "users.view", "/admin/users", "See all users"],
    active: ["Logged in recently", people(data.logged_in), "users.view", "/admin/users", "See all users"],
    tasks: [
      "Open tasks by priority",
      data.by_priority.map((p) => (
        <div className="tp-line" key={p.label}>
          <span>{p.label}</span>
          <b>{p.count}</b>
        </div>
      )),
      "dashboard.view", "/admin/reports", "Open reports",
    ],
    failed: [
      "Failed logins today",
      data.failed.map((item, index) => (
        <div className="tp-line" key={index}>
          <span>{item.email}</span>
          <small>{dateTime(item.at)}</small>
        </div>
      )),
      "logs.view", "/admin/security", "Open security",
    ],
  };
  const [title, rows, permission, to, button] = views[card];

  return (
    <section className="tp-panel" aria-live="polite">
      <div className="tp-admin-head" style={{ marginBottom: 4 }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        {can(permission) && <Button size="small" onClick={() => navigate(to)}>{button}</Button>}
      </div>
      {!can(permission) ? <p>Your role cannot see this list.</p> : rows.length ? rows : <p>Nothing to show.</p>}
    </section>
  );
}

export default Dashboard;
