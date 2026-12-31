import { useEffect, useState } from "react";
import { CloseOutlined } from "@ant-design/icons";
import { useLocation } from "react-router-dom";

import api from "../services/api";
import "./admin/admin.css";

// Remembered for each person on this browser
const closedKey = () => {
  try {
    return `tp_banner_closed_${JSON.parse(localStorage.getItem("user"))?.email || ""}`;
  } catch {
    return "tp_banner_closed_";
  }
};

// The announcement a Super Admin turned on. Once closed it stays closed.
function AppBanner() {
  const [banner, setBanner] = useState(null);
  const { pathname } = useLocation();

  useEffect(() => {
    api.get("/app/banner").then(({ data }) => {
      const closed = localStorage.getItem(closedKey()) === String(data.id);
      setBanner(data.text && !closed ? data : null);
    }, () => {});
  }, [pathname]); // checked again on each page

  if (!banner) return null;

  const close = () => {
    localStorage.setItem(closedKey(), String(banner.id));
    setBanner(null);
  };

  return (
    <div className="tp-banner" role="status">
      <span>{banner.text}</span>
      <button type="button" aria-label="Close announcement" title="Close" onClick={close}>
        <CloseOutlined />
      </button>
    </div>
  );
}

export default AppBanner;
