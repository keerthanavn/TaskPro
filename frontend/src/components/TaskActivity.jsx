import { useEffect, useState } from "react";

import { Timeline, message } from "antd";
import dayjs from "dayjs";

import api from "../services/api";
import { errorText } from "../services/teamService";

function TaskActivity({ taskId }) {
  const [entries, setEntries] = useState(null);

  useEffect(() => {
    api
      .get(`/tasks/${taskId}/activity`)
      .then((response) => setEntries(response.data))
      .catch((error) =>
        message.error(errorText(error, "Unable to load history"))
      );
  }, [taskId]);

  if (!entries) return null;
  if (!entries.length) return <p className="tp-muted">No activity yet</p>;

  return (
    <Timeline
      style={{ marginTop: 8 }}
      items={entries.map((entry) => ({
        key: entry._id,
        children: (
          <>
            <div>
              <strong>{entry.name}</strong> {entry.text}
            </div>
            <small className="tp-muted">
              {dayjs(entry.created_at).format("D MMM, h:mm A")}
            </small>
          </>
        ),
      }))}
    />
  );
}

export default TaskActivity;
