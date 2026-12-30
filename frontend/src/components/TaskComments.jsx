import { useCallback, useEffect, useState } from "react";

import { Avatar, Button, Input, Popconfirm, message } from "antd";
import { DeleteOutlined, SendOutlined } from "@ant-design/icons";
import dayjs from "dayjs";

import api from "../services/api";
import { errorText } from "../services/teamService";

function TaskComments({ taskId }) {
  const [data, setData] = useState(null);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const url = `/tasks/${taskId}/comments`;

  const load = useCallback(
    () =>
      api
        .get(url)
        .then((response) => setData(response.data))
        .catch((error) =>
          message.error(errorText(error, "Unable to load comments"))
        ),
    [url]
  );

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action) => {
    try {
      setSaving(true);
      await action();
      await load();
      return true;
    } catch (error) {
      message.error(errorText(error, "Something went wrong"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const post = async () => {
    if (!text.trim()) return;
    if (await run(() => api.post(url, { text }))) setText("");
  };

  if (!data) return null;

  return (
    <div>
      {data.items.length === 0 && (
        <p className="tp-muted">No comments yet</p>
      )}

      {data.items.map((comment) => (
        <div key={comment._id} className="tp-comment">
          <Avatar style={{ background: "#2563EB", flexShrink: 0 }}>
            {comment.name.charAt(0).toUpperCase()}
          </Avatar>
          <div className="tp-comment-body">
            <div>
              <strong>{comment.name}</strong>{" "}
              <small>
                {dayjs(comment.created_at).format("D MMM, h:mm A")}
              </small>
            </div>
            <div className="tp-comment-text">{comment.text}</div>
          </div>
          {comment.mine && (
            <Popconfirm
              title="Delete this comment?"
              okText="Yes"
              cancelText="No"
              onConfirm={() => run(() => api.delete(`${url}/${comment._id}`))}
            >
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                aria-label="Delete comment"
              />
            </Popconfirm>
          )}
        </div>
      ))}

      {data.can_post ? (
        <>
          <Input.TextArea
            value={text}
            maxLength={2000}
            autoSize={{ minRows: 2, maxRows: 6 }}
            placeholder="Write a comment"
            onChange={(event) => setText(event.target.value)}
          />
          <Button
            type="primary"
            icon={<SendOutlined />}
            loading={saving}
            disabled={!text.trim()}
            onClick={post}
            style={{ marginTop: 8 }}
          >
            Comment
          </Button>
        </>
      ) : (
        <p className="tp-muted">
          Only people working on this task can comment.
        </p>
      )}
    </div>
  );
}

export default TaskComments;
