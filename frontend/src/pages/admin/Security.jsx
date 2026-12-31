import { useState } from "react";
import { Button, Popconfirm, message } from "antd";
import { useOutletContext } from "react-router-dom";

import api from "../../services/api";
import { errorText } from "../../services/adminService";
import { Bars, Chip, Head, Loading, Stats } from "../../components/admin/parts";
import useLoad from "../../components/admin/useLoad";
import { dateTime, day } from "../../components/admin/dates";

function Security() {
  const access = useOutletContext();
  const { data, error, reload } = useLoad("/admin/security");
  const [card, setCard] = useState("failed");

  if (!data) return <Loading error={error} />;

  const run = async (request) => {
    try {
      message.success((await request()).data.message);
      reload();
    } catch (e) {
      message.error(errorText(e));
    }
  };
  const mayAct = access.permissions.includes("users.block");

  return (
    <>
      <Head title="Security" note="Logins and locked accounts" />
      <Stats
        selected={card}
        onSelect={setCard}
        items={[
          ["failed", "Failed logins", data.failed_24h, "Last 24 hours"],
          ["locked", "Locked and blocked", data.locked.length + data.blocked.length, "Cannot log in now"],
          ["admins", "Admins with second step", `${data.admins_with_code} of ${data.admins}`],
          ["roles", "Role changes", data.role_changes_30d, "Last 30 days"],
        ]}
      />

      {card === "failed" && (
        <section className="tp-panel">
          <h2>Failed logins, last 7 days</h2>
          <Bars items={data.failed_by_day.map((d) => ({ label: day(d.date), count: d.count }))} />
        </section>
      )}

      {card === "locked" && (
        <section className="tp-panel">
          <h2>Locked and blocked accounts</h2>
          {data.locked.map((email) => (
            <div className="tp-line" key={email}>
              <span>{email} <Chip tone="bad">Locked</Chip></span>
              {mayAct && <Button size="small" onClick={() => run(() => api.post("/admin/unlock", { email }))}>Unlock</Button>}
            </div>
          ))}
          {data.blocked.map((user) => (
            <div className="tp-line" key={user.id}>
              <span>{user.email} <Chip tone="bad">Blocked</Chip></span>
              {mayAct && (
                <Popconfirm
                  title="Let this user log in again?"
                  onConfirm={() => run(() => api.put(`/admin/users/${user.id}/blocked`, { blocked: false }))}
                >
                  <Button size="small">Unblock</Button>
                </Popconfirm>
              )}
            </div>
          ))}
          {!data.locked.length && !data.blocked.length && <p>No locked or blocked accounts.</p>}
        </section>
      )}

      {card === "admins" && (
        <section className="tp-panel">
          <h2>Admin accounts</h2>
          {data.staff.map((user) => (
            <div className="tp-line" key={user.id}>
              <span>{user.name} <small>{user.email}</small></span>
              <Chip tone={user.code_set_up ? "good" : "bad"}>{user.code_set_up ? "Set up" : "Not set up"}</Chip>
            </div>
          ))}
        </section>
      )}

      {card === "roles" && (
        <section className="tp-panel">
          <h2>Role changes</h2>
          {data.role_changes.map((e) => (
            <div className="tp-line" key={e.id}>
              <span>{e.actor}: {e.action} <small>{e.target}</small></span>
              <small>{dateTime(e.at)}</small>
            </div>
          ))}
          {!data.role_changes.length && <p>No role changes in the last 30 days.</p>}
        </section>
      )}

      <section className="tp-panel">
        <h2>Recent login attempts</h2>
        {data.attempts.map((item, index) => (
          <div className="tp-line" key={index}>
            <span>{item.email}</span>
            <span>
              <Chip tone={item.ok ? "good" : "bad"}>{item.ok ? "Success" : "Failed"}</Chip>{" "}
              <small>{dateTime(item.at)}</small>
            </span>
          </div>
        ))}
        {!data.attempts.length && <p>No logins recorded yet.</p>}
      </section>
    </>
  );
}

export default Security;
