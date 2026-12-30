import { useEffect, useState } from "react";

import {
  Alert,
  Button,
  Card,
  Checkbox,
  Select,
  Switch,
  Typography,
  message,
} from "antd";

import api from "../../services/api";

const { Title, Text } = Typography;

const CHOICES = [
  ["assigned", "When a task is assigned to me or moved away from me"],
  ["changes", "When a task is changed or cancelled"],
  ["reminders", "Deadline reminders"],
];

const DAYS = [
  { label: "On the due date", value: 0 },
  { label: "1 day before", value: 1 },
  { label: "2 days before", value: 2 },
  { label: "3 days before", value: 3 },
  { label: "1 week before", value: 7 },
];
const HOURS = Array.from({ length: 24 }, (_, hour) => ({
  label: `${hour % 12 || 12}:00 ${hour < 12 ? "AM" : "PM"}`,
  value: hour,
}));

function NotificationCard() {
  const [prefs, setPrefs] = useState(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    api
      .get("/settings/notifications")
      .then((response) => setPrefs(response.data))
      .catch(() => message.error("Unable to load email choices"));
  }, []);

  const change = async (name, value) => {
    const next = { ...prefs, [name]: value };
    setPrefs(next);

    try {
      await api.put("/settings/notifications", next);
      message.success("Choices saved");
    } catch {
      setPrefs(prefs);
      message.error("Unable to save email choices");
    }
  };

  const sendTest = async () => {
    try {
      setTesting(true);
      const response = await api.post("/settings/notifications/test");
      message.success(response.data.message, 6);
    } catch (error) {
      message.error(
        error.response?.data?.detail || "Unable to send the test email",
        10
      );
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card variant="borderless" style={{ marginBottom: 24 }}>
      <Title level={4} style={{ marginTop: 0 }}>
        Notifications and Reminders
      </Title>

      {prefs && !prefs.email_configured && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          title="Email is not set up on the server, so no emails are sent."
        />
      )}

      {CHOICES.map(([name, label]) => (
        <div
          key={name}
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 16,
            padding: "8px 0",
          }}
        >
          <Text>{label}</Text>
          <Switch
            checked={prefs?.[name]}
            loading={!prefs}
            aria-label={label}
            onChange={(value) => change(name, value)}
          />
        </div>
      ))}

      {prefs?.reminders && (
        <div className="tp-reminder-box">
          <Text strong>Remind me</Text>
          <Checkbox.Group
            options={DAYS}
            value={prefs.reminder_days}
            onChange={(value) => change("reminder_days", value)}
          />
          <div>
            <Text>From this time: </Text>
            <Select
              value={prefs.reminder_hour}
              options={HOURS}
              aria-label="Reminder time"
              style={{ width: 140 }}
              onChange={(value) => change("reminder_hour", value)}
            />
          </div>
          <Text type="secondary">
            Reminders show under the bell, and by email when email is set up.
          </Text>
        </div>
      )}

      <Button onClick={sendTest} loading={testing} style={{ marginTop: 12 }}>
        Send me a test email
      </Button>
    </Card>
  );
}

export default NotificationCard;
