import { useState } from "react";
import { Button, Drawer, Input, Modal, Popconfirm, Select, Table, message } from "antd";
import { useOutletContext } from "react-router-dom";

import api from "../../services/api";
import { download, errorText } from "../../services/adminService";
import { Chip, Head, Loading, Stats } from "../../components/admin/parts";
import useLoad from "../../components/admin/useLoad";
import { date, dateTime } from "../../components/admin/dates";

const ROLES = [
  { value: "super_admin", label: "Super Admin" },
  { value: "admin", label: "Admin" },
  { value: "support", label: "Support" },
  { value: "user", label: "User" },
];
const roleName = (key) => ROLES.find((r) => r.value === key)?.label;
const Status = ({ value }) => (
  <Chip tone={value === "blocked" ? "bad" : "good"}>{value === "blocked" ? "Blocked" : "Active"}</Chip>
);

function Users() {
  const access = useOutletContext();
  const can = (permission) => access.permissions.includes(permission);
  const [filters, setFilters] = useState({ search: "", role: "", status: "", page: 1 });
  const { data, error, reload } = useLoad(`/admin/users?${new URLSearchParams(filters)}`);
  const [open, setOpen] = useState(null); // id of the user in the side panel
  const [inviting, setInviting] = useState(false);
  const [email, setEmail] = useState("");

  const change = (values) => setFilters((old) => ({ ...old, page: 1, ...values }));

  const invite = async () => {
    try {
      await api.post("/admin/invite", { email });
      message.success("Invitation sent");
      setInviting(false);
      setEmail("");
    } catch (e) {
      message.error(errorText(e));
    }
  };

  const columns = [
    { title: "Name", dataIndex: "name" },
    { title: "Email", dataIndex: "email" },
    { title: "Role", dataIndex: "role", render: roleName },
    { title: "Status", dataIndex: "status", render: (value) => <Status value={value} /> },
    { title: "Last login", dataIndex: "last_login", render: dateTime },
    {
      title: "",
      key: "manage",
      render: (_, user) => <Button size="small" onClick={() => setOpen(user.id)}>Manage</Button>,
    },
  ];

  return (
    <>
      <Head title="Users" note="Find people and control their access">
        {can("reports.export") && (
          <Button onClick={() => download("users").catch((e) => message.error(errorText(e)))}>Export CSV</Button>
        )}
        {can("users.block") && <Button type="primary" onClick={() => setInviting(true)}>Invite user</Button>}
      </Head>

      {!data ? (
        <Loading error={error} />
      ) : (
        <>
          <Stats
            selected={filters.status || "all"}
            onSelect={(key) => change({ status: key === "all" ? "" : key })}
            items={[
              ["all", "All users", data.counts.all, "Click to show everyone"],
              ["active", "Active", data.counts.all - data.counts.blocked, "Can log in"],
              ["blocked", "Blocked", data.counts.blocked, "Cannot log in"],
              ["never", "Never logged in", data.counts.never, "Since the admin panel started"],
            ]}
          />
          <section className="tp-panel">
            <div className="tp-admin-actions" style={{ marginBottom: 12 }}>
              <Input.Search
                placeholder="Search name or email"
                allowClear
                onSearch={(search) => change({ search })}
                style={{ maxWidth: 280 }}
              />
              <Select
                value={filters.role}
                onChange={(role) => change({ role })}
                options={[{ value: "", label: "Role: All" }, ...ROLES]}
                style={{ width: 160 }}
                aria-label="Role"
              />
              <Select
                value={filters.status}
                onChange={(status) => change({ status })}
                options={[
                  { value: "", label: "Status: All" },
                  { value: "active", label: "Active" },
                  { value: "blocked", label: "Blocked" },
                  { value: "never", label: "Never logged in" },
                ]}
                style={{ width: 160 }}
                aria-label="Status"
              />
            </div>
            <Table
              rowKey="id"
              className="tp-clickable"
              onRow={(user) => ({ onClick: () => setOpen(user.id) })}
              columns={columns}
              dataSource={data.items}
              scroll={{ x: 700 }}
              pagination={{
                current: filters.page,
                pageSize: data.page_size,
                total: data.total,
                showSizeChanger: false,
                onChange: (page) => setFilters((old) => ({ ...old, page })),
              }}
            />
          </section>
        </>
      )}

      <Drawer title="User details" open={Boolean(open)} onClose={() => setOpen(null)} destroyOnHidden>
        {open && <Details key={open} id={open} can={can} myRole={access.role} onChange={reload} />}
      </Drawer>

      <Modal
        title="Invite user"
        open={inviting}
        onOk={invite}
        okText="Send invitation"
        onCancel={() => setInviting(false)}
      >
        <Input type="email" placeholder="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Modal>
    </>
  );
}

function Details({ id, can, myRole, onChange }) {
  const { data: user, error, reload } = useLoad(`/admin/users/${id}`);
  const [role, setRole] = useState(null);
  const [code, setCode] = useState("");

  if (!user) return <Loading error={error} />;

  const run = async (request) => {
    try {
      const { data } = await request();
      message.success(data.message);
      setRole(null);
      setCode("");
      reload();
      onChange();
    } catch (e) {
      message.error(errorText(e));
    }
  };

  // The server refuses these too; the buttons are only hidden to keep it clear
  const mayAct = user.role !== "super_admin" && (user.role !== "admin" || myRole === "super_admin");
  const blocked = user.status === "blocked";

  return (
    <>
      <h3 style={{ marginTop: 0 }}>{user.name}</h3>
      {[
        ["Email", user.email],
        ["Role", roleName(user.role)],
        ["Status", <Status value={user.status} />],
        ["Joined", date(user.joined)],
        ["Last login", dateTime(user.last_login)],
        ["Tasks", user.tasks],
        ["Teams", user.teams],
      ].map(([label, value]) => (
        <div className="tp-line" key={label}>
          <small>{label}</small>
          <span>{value}</span>
        </div>
      ))}
      <p><small>Task text is never shown to admins.</small></p>

      <div className="tp-admin-actions">
        {can("users.reset") && (
          <Popconfirm
            title="Email this user a password reset link?"
            onConfirm={() => run(() => api.post(`/admin/users/${id}/password-reset`))}
          >
            <Button>Send password reset</Button>
          </Popconfirm>
        )}
        {can("users.block") && mayAct && (
          <>
            <Popconfirm
              title={blocked ? "Let this user log in again?" : "Block this user? They are logged out now."}
              onConfirm={() => run(() => api.put(`/admin/users/${id}/blocked`, { blocked: !blocked }))}
            >
              <Button danger={!blocked} type={blocked ? "primary" : "default"}>{blocked ? "Unblock" : "Block"}</Button>
            </Popconfirm>
            <Popconfirm
              title="Log this user out everywhere?"
              onConfirm={() => run(() => api.post(`/admin/users/${id}/end-logins`))}
            >
              <Button>End all logins</Button>
            </Popconfirm>
          </>
        )}
      </div>

      {can("roles.give") && (
        <div style={{ marginTop: 24 }}>
          <h4>Change role</h4>
          <Select value={role ?? user.role} onChange={setRole} options={ROLES} style={{ width: "100%" }} aria-label="New role" />
          {role && role !== user.role && (
            <>
              <p>Type a new 6-digit code from your authenticator app.</p>
              <Input
                aria-label="6-digit code"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
              <Button
                type="primary"
                block
                style={{ marginTop: 8 }}
                disabled={code.length !== 6}
                onClick={() => run(() => api.put(`/admin/users/${id}/role`, { role, code }))}
              >
                Save role
              </Button>
            </>
          )}
        </div>
      )}
    </>
  );
}

export default Users;
