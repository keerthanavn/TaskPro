import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { Badge, Button, Drawer, Empty } from "antd";
import { BellOutlined } from "@ant-design/icons";
import dayjs from "dayjs";

import api from "../services/api";

const EVERY = 30000;

function NotificationBell({ className }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [data, setData] = useState({ items: [], unread: 0 });
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    if (!localStorage.getItem("access_token")) return;

    api
      .get("/notifications")
      .then((response) => setData(response.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, EVERY);
    return () => clearInterval(timer);
  }, [load]);

  const markRead = (id) =>
    api.post("/notifications/read", id ? { id } : {}).then(load, () => {});

  const show = (item) => {
    markRead(item._id);
    setOpen(false);

    if (item.task_id) {
      // My Tasks listens for this when it is already on screen
      if (location.pathname === "/tasks") {
        window.dispatchEvent(
          new CustomEvent("openTask", { detail: item.task_id })
        );
      } else {
        navigate("/tasks", { state: { openTaskId: item.task_id } });
      }
    } else {
      navigate("/teams");
    }
  };

  return (
    <span className={className}>
      <Badge count={data.unread} size="small" overflowCount={9}>
        <Button
          shape="circle"
          icon={<BellOutlined />}
          aria-label={`Notifications, ${data.unread} unread`}
          onClick={() => {
            setOpen(true);
            load();
          }}
        />
      </Badge>

      <Drawer
        title="Notifications"
        placement="right"
        width={Math.min(400, window.innerWidth)}
        open={open}
        onClose={() => setOpen(false)}
        extra={
          data.unread > 0 && (
            <Button type="link" onClick={() => markRead()}>
              Mark all as read
            </Button>
          )
        }
      >
        {data.items.length === 0 ? (
          <Empty description="No notifications yet" />
        ) : (
          data.items.map((item) => (
            <button
              type="button"
              key={item._id}
              className={`tp-notice ${item.read ? "" : "tp-unread"}`}
              onClick={() => show(item)}
            >
              <span>{item.text}</span>
              <small>{dayjs(item.created_at).format("D MMM, h:mm A")}</small>
            </button>
          ))
        )}
      </Drawer>
    </span>
  );
}

export default NotificationBell;
