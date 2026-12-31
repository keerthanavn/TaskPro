import { useState } from "react";
import { CheckOutlined, LockOutlined } from "@ant-design/icons";
import { Button, Checkbox, Input, Modal, Table, message } from "antd";
import { Link, useOutletContext } from "react-router-dom";

import api from "../../services/api";
import { errorText } from "../../services/adminService";
import { Head, Loading, Stats } from "../../components/admin/parts";
import useLoad from "../../components/admin/useLoad";

const EDITABLE_ROLES = ["admin", "support"];
const NEEDS_USER_LIST = ["users.reset", "users.block"];

// {admin: [permission keys], support: [...]}
const choicesFrom = (permissions) =>
  Object.fromEntries(
    EDITABLE_ROLES.map((role) => [
      role,
      permissions.filter((p) => p.editable && p.roles.includes(role)).map((p) => p.key),
    ])
  );

function Roles() {
  const { data, error, reload } = useLoad("/admin/roles");

  if (!data) return <Loading error={error} />;

  return <Matrix key={JSON.stringify(data.permissions)} data={data} reload={reload} />;
}

function Matrix({ data, reload }) {
  const access = useOutletContext();
  const mayEdit = access.permissions.includes("roles.give");
  const saved = choicesFrom(data.permissions);
  const [choices, setChoices] = useState(saved);
  const [card, setCard] = useState("admin");
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(choices) !== JSON.stringify(saved);
  const chosen = data.roles.find((r) => r.key === card);

  const toggle = (role, key, on) =>
    setChoices((old) => {
      let list = on ? [...old[role], key] : old[role].filter((item) => item !== key);
      // Resetting or blocking is not possible without the user list
      if (on && NEEDS_USER_LIST.includes(key) && !list.includes("users.view")) list.push("users.view");
      if (!on && key === "users.view") list = list.filter((item) => !NEEDS_USER_LIST.includes(item));
      // Same order as the table, so "changed" stays right
      return { ...old, [role]: data.permissions.map((p) => p.key).filter((k) => list.includes(k)) };
    });

  const save = async () => {
    setBusy(true);
    try {
      await api.put("/admin/roles", { ...choices, code });
      message.success("Permissions saved");
      setAsking(false);
      reload();
    } catch (e) {
      message.error(errorText(e));
    } finally {
      setBusy(false);
      setCode("");
    }
  };

  const columns = [
    { title: "Permission", dataIndex: "name" },
    ...data.roles.map((role) => ({
      title: role.name,
      key: role.key,
      align: "center",
      onCell: () => ({ style: role.key === card ? { background: "#dce7ff" } : {} }),
      render: (_, row) => {
        const editable = mayEdit && row.editable && EDITABLE_ROLES.includes(role.key);

        if (editable) {
          return (
            <Checkbox
              aria-label={`${role.name}: ${row.name}`}
              checked={choices[role.key].includes(row.key)}
              onChange={(e) => toggle(role.key, row.key, e.target.checked)}
            />
          );
        }

        return row.roles.includes(role.key) ? (
          <CheckOutlined aria-label="Yes" style={{ color: "#1d4ed8" }} />
        ) : (
          <span aria-label="No">—</span>
        );
      },
    })),
  ];
  const people = data.people.filter((p) => p.role === card);

  return (
    <>
      <Head
        title="Roles"
        note={mayEdit ? "Tick or untick a box, then Save" : "Only a Super Admin can change these"}
      >
        {changed && <Button onClick={() => setChoices(saved)}>Undo</Button>}
        {mayEdit && (
          <Button type="primary" disabled={!changed} onClick={() => setAsking(true)}>
            Save permissions
          </Button>
        )}
      </Head>

      <Stats
        selected={card}
        onSelect={setCard}
        items={data.roles.map((r) => [r.key, r.name, r.people, "people"])}
      />

      <section className="tp-panel">
        <h2>{chosen.name}</h2>
        {card === "user" ? (
          <p>Normal users. They have no admin access.</p>
        ) : (
          <>
            {people.map((p) => (
              <div className="tp-line" key={p.id}>
                <span>{p.name} <small>{p.email}</small></span>
              </div>
            ))}
            {!people.length && <p>Nobody has this role yet.</p>}
            <p><Link to="/admin/users">Give this role to someone in Users</Link></p>
          </>
        )}
      </section>

      <section className="tp-panel">
        <Table rowKey="key" columns={columns} dataSource={data.permissions} pagination={false} scroll={{ x: 600 }} />
        <p style={{ marginBottom: 0 }}>
          <LockOutlined /> Super Admin always has everything. Giving roles and changing settings
          stay with the Super Admin, so nobody can raise their own power.
        </p>
      </section>

      <Modal
        title="Confirm with your login code"
        open={asking}
        onOk={save}
        okText="Save"
        okButtonProps={{ disabled: code.length !== 6, loading: busy }}
        onCancel={() => setAsking(false)}
      >
        <p>Type a new 6-digit code from your authenticator app.</p>
        <Input
          aria-label="6-digit code"
          inputMode="numeric"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        />
      </Modal>
    </>
  );
}

export default Roles;
