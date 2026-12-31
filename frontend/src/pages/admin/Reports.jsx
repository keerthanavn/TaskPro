import { useState } from "react";
import { Button, Select, Table, message } from "antd";
import { useOutletContext } from "react-router-dom";

import { download, errorText } from "../../services/adminService";
import { Bars, Head, Loading, Stats } from "../../components/admin/parts";
import useLoad from "../../components/admin/useLoad";

const TITLES = {
  new_users: "New users",
  tasks_created: "Tasks created",
  tasks_completed: "Tasks completed",
  emails_sent: "Emails sent",
};

function Reports() {
  const access = useOutletContext();
  const [days, setDays] = useState(30);
  const [card, setCard] = useState("new_users");
  const { data, error } = useLoad(`/admin/reports?days=${days}`);

  return (
    <>
      <Head title="Reports" note="Use of the app. Counts only.">
        <Select
          value={days}
          onChange={setDays}
          aria-label="Period"
          style={{ width: 160 }}
          options={[7, 30, 90].map((value) => ({ value, label: `Last ${value} days` }))}
        />
        {access.permissions.includes("reports.export") && (
          <Button onClick={() => download("report", days).catch((e) => message.error(errorText(e)))}>
            Download CSV
          </Button>
        )}
        <Button type="primary" onClick={() => window.print()}>Download PDF</Button>
      </Head>

      {!data ? (
        <Loading error={error} />
      ) : (
        <>
          <Stats
            selected={card}
            onSelect={setCard}
            items={[
              ["new_users", "New users", data.new_users],
              ["tasks_created", "Tasks created", data.tasks_created],
              ["tasks_completed", "Tasks completed", data.tasks_completed],
              ["emails_sent", "Emails sent", data.emails_sent, `${data.emails_failed} failed`],
            ]}
          />
          <div className="tp-cols">
            <section className="tp-panel">
              <h2>{TITLES[card]}, by week</h2>
              <Bars items={data.weeks[card].map((w) => ({ label: w.week, count: w.count }))} />
            </section>
            <section className="tp-panel">
              <h2>AI feature use</h2>
              <Table
                rowKey="name"
                size="small"
                pagination={false}
                dataSource={data.features}
                columns={[
                  { title: "Feature", dataIndex: "name" },
                  { title: "People", dataIndex: "people" },
                  { title: "Times used", dataIndex: "times" },
                ]}
              />
            </section>
          </div>
        </>
      )}
    </>
  );
}

export default Reports;
