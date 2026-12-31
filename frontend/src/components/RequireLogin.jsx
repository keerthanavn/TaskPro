import { Navigate, Outlet } from "react-router-dom";
import { clearSession, hasSession } from "../services/session";
import AppBanner from "./AppBanner";

// Pages inside this route are only for logged-in users
function RequireLogin() {
  if (!hasSession()) {
    clearSession();
    return <Navigate to="/login" replace />;
  }

  return (
    <>
      <AppBanner />
      <Outlet />
    </>
  );
}

export default RequireLogin;
