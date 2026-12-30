import { useEffect, useState } from "react";

import { Alert, Button, Card, Popconfirm, Tag, Typography, message } from "antd";

import api from "../../services/api";

const { Title, Text } = Typography;

function GoogleCalendarCard() {
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () =>
    api
      .get("/integrations/google/status")
      .then((response) => setInfo(response.data))
      .catch(() => message.error("Unable to check Google Calendar"));

  useEffect(() => {
    // Google sends the browser back with ?calendar=connected or error
    const result = new URLSearchParams(window.location.search).get("calendar");

    if (result === "connected") message.success("Google Calendar connected");
    if (result === "error") message.error("Google Calendar was not connected");
    if (result) window.history.replaceState({}, "", "/settings");

    load();
  }, []);

  const connect = async () => {
    try {
      setBusy(true);
      const response = await api.get("/integrations/google/connect");
      window.location.assign(response.data.url);
    } catch (error) {
      message.error(error.response?.data?.detail || "Unable to connect");
      setBusy(false);
    }
  };

  const disconnect = async (removeEvents) => {
    try {
      setBusy(true);
      const response = await api.delete("/integrations/google", {
        params: { remove_events: removeEvents },
      });
      if (removeEvents && !response.data.events_removed) {
        message.warning(
          "Disconnected. The TaskPro calendar could not be removed; delete it in Google Calendar.",
          8
        );
      } else {
        message.success("Google Calendar disconnected");
      }
      await load();
    } catch {
      message.error("Unable to disconnect");
    } finally {
      setBusy(false);
    }
  };

  const connected = info?.status === "connected";

  return (
    <Card variant="borderless" style={{ marginBottom: 24 }} loading={!info}>
      <Title level={4} style={{ marginTop: 0 }}>
        Google Calendar{" "}
        {connected && <Tag color="success">Connected</Tag>}
      </Title>

      <p>
        <Text type="secondary">
          Due dates of your tasks appear in a separate calendar named TaskPro.
          Changes reach Google within about a minute.
        </Text>
      </p>

      {info && !info.configured && (
        <Alert
          type="warning"
          showIcon
          title="Google Calendar is not set up on the server yet."
          style={{ marginBottom: 12 }}
        />
      )}

      {info?.status === "reconnect" && (
        <Alert
          type="warning"
          showIcon
          title="Google needs you to connect again. Syncing is paused."
          style={{ marginBottom: 12 }}
        />
      )}

      {connected && info.last_error && (
        <Alert
          type="warning"
          showIcon
          title="The last sync did not work. TaskPro will try again."
          style={{ marginBottom: 12 }}
        />
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {!connected && (
          <Button
            type="primary"
            disabled={!info?.configured}
            loading={busy}
            onClick={connect}
          >
            Connect Google Calendar
          </Button>
        )}

        {info && info.status !== "disconnected" && (
          <>
            <Button loading={busy} onClick={() => disconnect(false)}>
              Disconnect, keep events
            </Button>
            <Popconfirm
              title="Delete the TaskPro calendar and its events?"
              okText="Delete"
              cancelText="Cancel"
              onConfirm={() => disconnect(true)}
            >
              <Button danger loading={busy}>
                Disconnect and remove events
              </Button>
            </Popconfirm>
          </>
        )}
      </div>
    </Card>
  );
}

export default GoogleCalendarCard;
