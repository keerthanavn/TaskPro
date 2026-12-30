import { Navigate, Outlet } from "react-router-dom";
import { clearSession, hasSession } from "../services/session";

// Pages inside this route are only for logged-in users
function RequireLogin() {
  if (!hasSession()) {
    clearSession();
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}

export default RequireLogin;
