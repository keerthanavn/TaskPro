import { useState } from "react";
import { Button, Input, Select, Table, message } from "antd";
import { useOutletContext } from "react-router-dom";

import { download, errorText } from "../../services/adminService";
import { Chip, Head, Loading } from "../../components/admin/parts";
import useLoad from "../../components/admin/useLoad";
import { dateTime } from "../../components/admin/dates";

const columns = [
  { title: "When", dataIndex: "at", render: dateTime },
  { title: "Who", dataIndex: "actor" },
  { title: "Action", dataIndex: "action" },
  { title: "On what", dataIndex: "target" },
  {
    title: "Result",
    dataIndex: "result",
    render: (value) => <Chip tone={value === "Done" ? "good" : "bad"}>{value}</Chip>,
  },
];

function AuditLogs() {
  const access = useOutletContext();
  const [days, setDays] = useState(30);
  const [search, setSearch] = useState("");
  const { data, error } = useLoad(`/admin/audit?days=${days}`);

  const words = search.trim().toLowerCase();
  const rows = (data || []).filter((e) => `${e.actor} ${e.action} ${e.target}`.toLowerCase().includes(words));

  return (
    <>
      <Head title="Audit logs" note="What admins did. These records cannot be edited.">
        {access.permissions.includes("reports.export") && (
          <Button onClick={() => download("audit").catch((e) => message.error(errorText(e)))}>Export CSV</Button>
        )}
      </Head>
      <section className="tp-panel">
        <div className="tp-admin-actions" style={{ marginBottom: 12 }}>
          <Select
            value={days}
            onChange={setDays}
            aria-label="Period"
            style={{ width: 160 }}
            options={[7, 30, 90, 365].map((value) => ({ value, label: `Last ${value} days` }))}
          />
          <Input.Search
            placeholder="Search person or action"
            allowClear
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: 280 }}
          />
        </div>
        {data ? (
          <Table rowKey="id" columns={columns} dataSource={rows} scroll={{ x: 700 }} />
        ) : (
          <Loading error={error} />
        )}
      </section>
    </>
  );
}

export default AuditLogs;
