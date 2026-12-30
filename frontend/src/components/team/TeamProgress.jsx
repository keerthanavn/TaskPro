import { useEffect, useState } from "react";
import dayjs from "dayjs";

import { Card, Progress, Table, message } from "antd";

import { errorText, getTeamProgress } from "../../services/teamService";

const percent = (row) =>
  row.total ? Math.round((row.completed * 100) / row.total) : 0;

function TeamProgress({ teamId }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    getTeamProgress(teamId, dayjs().format("YYYY-MM-DD"))
      .then(setData)
      .catch((error) =>
        message.error(errorText(error, "Unable to load progress"))
      );
  }, [teamId]);

  const columns = [
    { title: "Member", dataIndex: "name" },
    { title: "Tasks", dataIndex: "total" },
    { title: "Completed", dataIndex: "completed" },
    { title: "In Progress", dataIndex: "in_progress" },
    { title: "Pending", dataIndex: "pending" },
    { title: "Overdue", dataIndex: "overdue" },
    {
      title: "Done",
      render: (_, row) => (
        <Progress percent={percent(row)} style={{ width: 160 }} />
      ),
    },
  ];

  return (
    <Card variant="borderless" title="Progress" loading={!data}>
      {data && (
        <>
          <p style={{ marginTop: 0 }}>
            {data.team.completed} of {data.team.total} tasks completed,{" "}
            {data.team.overdue} overdue, {data.unassigned} unassigned.
          </p>
          <Progress percent={percent(data.team)} />
          <Table
            columns={columns}
            dataSource={data.members}
            rowKey="user_id"
            pagination={false}
            scroll={{ x: "max-content" }}
          />
        </>
      )}
    </Card>
  );
}

export default TeamProgress;
