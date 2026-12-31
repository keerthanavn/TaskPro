import { useEffect, useState } from "react";
import { Alert, Button, Input, QRCode, Spin, Typography } from "antd";
import { Link, Navigate, Outlet } from "react-router-dom";

import api from "../../services/api";
import { errorText, getAccess } from "../../services/adminService";
import AdminLayout from "./AdminLayout";
import "./admin.css";

// The server checks every request; this only decides which screen to show
function RequireAdmin() {
  const [access, setAccess] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getAccess(true).then(setAccess, (e) => setError(errorText(e)));
  }, []);

  if (error) return <Alert type="error" message={error} showIcon />;
  if (!access) return <Spin size="large" style={{ margin: "40px auto", display: "block" }} />;
  if (access.role === "user") return <Navigate to="/dashboard" replace />;

  if (!access.code_entered) {
    return <CodeStep setUp={access.code_set_up} onDone={() => getAccess(true).then(setAccess)} />;
  }

  return (
    <AdminLayout access={access}>
      <Outlet context={access} />
    </AdminLayout>
  );
}

function CodeStep({ setUp, onDone }) {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState(null);
  const [emailed, setEmailed] = useState(false);
  const [emailCode, setEmailCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const askPassword = !setUp && !setup;

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      if (askPassword) {
        const { data } = await api.post("/admin/code/setup", {
          password,
          email_code: emailCode || undefined,
        });
        if (data.email_sent) setEmailed(true);
        else setSetup(data);
      } else {
        const { data } = await api.post("/admin/code/verify", { code });
        localStorage.setItem("access_token", data.access_token);
        await onDone();
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tp-admin-gate">
      <div>
        <Typography.Title level={3}>Admin login</Typography.Title>

        {askPassword && !emailed && <p>First time: enter your password to set up the login code.</p>}
        {askPassword && emailed && <p>We emailed you a setup code. Type it below. It works for 10 minutes.</p>}
        {setup && (
          <>
            <p>Scan this with Google Authenticator or Microsoft Authenticator, then type the 6 numbers.</p>
            <QRCode value={setup.uri} style={{ margin: "0 auto 8px" }} />
            <p>
              Cannot scan? Type this key: <Typography.Text code copyable>{setup.secret}</Typography.Text>
            </p>
          </>
        )}
        {setUp && <p>Type the 6 numbers from your authenticator app.</p>}

        {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 12 }} />}

        <form onSubmit={submit}>
          {askPassword && !emailed && (
            <Input.Password
              aria-label="Password"
              placeholder="Your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
            />
          )}
          {askPassword && emailed && (
            <Input
              aria-label="Email code"
              placeholder="6-digit code from the email"
              inputMode="numeric"
              maxLength={6}
              value={emailCode}
              onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ""))}
              autoFocus
            />
          )}
          {!askPassword && (
            <Input
              aria-label="6-digit code"
              placeholder="6-digit code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              autoFocus
            />
          )}
          <Button
            type="primary"
            htmlType="submit"
            block
            loading={busy}
            disabled={askPassword ? (emailed ? emailCode.length !== 6 : !password) : code.length !== 6}
            style={{ marginTop: 12 }}
          >
            Continue
          </Button>
        </form>

        <p style={{ marginBottom: 0 }}>
          <Link to="/dashboard">Back to TaskPro</Link>
        </p>
      </div>
    </div>
  );
}

export default RequireAdmin;
