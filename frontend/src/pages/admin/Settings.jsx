import { useState } from "react";
import { Button, Input, InputNumber, Popconfirm, Switch, message } from "antd";

import api from "../../services/api";
import { errorText } from "../../services/adminService";
import { Chip, Head, Loading } from "../../components/admin/parts";
import useLoad from "../../components/admin/useLoad";

function Settings() {
  const { data, error, reload } = useLoad("/admin/settings");

  if (!data) return <Loading error={error} />;

  return <Form key={JSON.stringify(data)} saved={data} reload={reload} />;
}

function Form({ saved, reload }) {
  const [values, setValues] = useState(saved);
  const set = (key) => (value) => setValues((old) => ({ ...old, [key]: value }));
  const { status } = saved;

  const save = async () => {
    const { signups, ai_enabled, max_upload_mb, banner_on, banner_text } = values;

    try {
      await api.put("/admin/settings", { signups, ai_enabled, max_upload_mb, banner_on, banner_text });
      message.success("Settings saved");
      reload();
    } catch (e) {
      message.error(errorText(e));
    }
  };

  const retry = async () => {
    try {
      const { data } = await api.post("/admin/emails/retry");
      message.success(`${data.retried} email(s) will be sent again`);
      reload();
    } catch (e) {
      message.error(errorText(e));
    }
  };

  const toggle = (key, label, note) => (
    <div className="tp-line">
      <span>{label}<br /><small>{note}</small></span>
      <Switch checked={values[key]} onChange={set(key)} aria-label={label} />
    </div>
  );
  const fixed = (label, value) => (
    <div className="tp-line">
      <span>{label}</span>
      <Chip>{value}</Chip>
    </div>
  );

  return (
    <>
      <Head title="Settings" note="Passwords and secret keys are never shown here">
        <Button type="primary" onClick={save}>Save changes</Button>
      </Head>

      <div className="tp-cols">
        <section className="tp-panel">
          <h2>General</h2>
          {toggle("signups", "Allow new sign-ups", "When off, no new account can be made")}
          {toggle("banner_on", "Show announcement", "A blue bar on every page after login")}
          <Input.TextArea
            aria-label="Announcement text"
            placeholder="Announcement text"
            maxLength={200}
            showCount
            value={values.banner_text}
            onChange={(e) => set("banner_text")(e.target.value)}
          />
        </section>

        <section className="tp-panel">
          <h2>Security</h2>
          {fixed("Second login step for admins", "Always on")}
          {fixed("Lock account after wrong passwords", "5, for 15 minutes")}
          {fixed("A login lasts", "24 hours")}
          {fixed("Admin panel stays open", "1 hour")}
        </section>

        <section className="tp-panel">
          <h2>Files and services</h2>
          <div className="tp-line">
            <span>Largest upload (MB)</span>
            <InputNumber min={1} max={10} value={values.max_upload_mb} onChange={(v) => set("max_upload_mb")(v ?? 10)} aria-label="Largest upload in MB" />
          </div>
          {toggle("ai_enabled", "AI features", "Ask TaskPro and Smart Capture")}
          <div className="tp-line">
            <span>Email sending</span>
            <Chip tone={status.email_configured ? "good" : "bad"}>{status.email_configured ? "Set up" : "Not set up"}</Chip>
          </div>
          <div className="tp-line">
            <span>{status.email_pending} waiting, {status.email_failed} failed</span>
            <Popconfirm title="Send the failed emails again?" onConfirm={retry} disabled={!status.email_failed}>
              <Button size="small" disabled={!status.email_failed}>Retry failed</Button>
            </Popconfirm>
          </div>
        </section>
      </div>
    </>
  );
}

export default Settings;
