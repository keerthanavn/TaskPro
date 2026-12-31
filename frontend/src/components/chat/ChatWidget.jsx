import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AudioOutlined, CloseOutlined, ExpandOutlined, RobotOutlined } from "@ant-design/icons";
import { useLocation, useNavigate } from "react-router-dom";

import ChatPanel from "./ChatPanel";

const PUBLIC_PAGES = ["/forgot-password", "/reset-password", "/", "/login", "/signup"];

// The pop-up is removed on public pages, which also clears the conversation
function ChatWidget() {
  const { pathname } = useLocation();

  if (PUBLIC_PAGES.includes(pathname) || !localStorage.getItem("access_token")) {
    return null;
  }

  return <Popup onPage={pathname === "/ask-taskpro"} />;
}

// The box the chat lives in; it is moved between the pop-up and the page
const host = document.createElement("div");

// One chat, shown in the pop-up or on the Ask TaskPro page, so the
// conversation stays the same when it is maximized
function Popup({ onPage }) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false); // load the chat on first open
  const popupSlot = useRef(null);
  const navigate = useNavigate();
  // Visiting the page counts as using the chat, so it is kept afterwards
  if (onPage && !used) setUsed(true);
  const loaded = used || onPage;

  // Move the chat to where it is being shown, without restarting it
  useLayoutEffect(() => {
    if (!loaded) return;
    const slot = onPage ? document.getElementById("tp-chat-page") : popupSlot.current;
    host.className = onPage ? "" : "tp-chat-host";
    slot?.appendChild(host);
  }, [loaded, onPage]);

  const show = () => {
    setUsed(true);
    setOpen(true);
  };

  const maximize = () => {
    setOpen(false);
    navigate("/ask-taskpro");
  };

  return (
    <div>
      {!open && !onPage && (
        <button type="button" className="tp-chat-bar" onClick={show}>
          <RobotOutlined />
          <span style={{ flex: 1, textAlign: "left" }}>Ask TaskPro…</span>
          <AudioOutlined />
        </button>
      )}

      {loaded && (
        <section
          className="tp-chat-window"
          role="dialog"
          aria-label="Ask TaskPro chat"
          style={{ display: open && !onPage ? "flex" : "none" }}
        >
          <div className="tp-chat-head">
            <strong>
              <RobotOutlined /> Ask TaskPro
            </strong>
            <span>
              <button type="button" aria-label="Maximize chat" title="Maximize" onClick={maximize}>
                <ExpandOutlined />
              </button>
              <button type="button" aria-label="Close chat" title="Close" onClick={() => setOpen(false)}>
                <CloseOutlined />
              </button>
            </span>
          </div>
          <div ref={popupSlot} className="tp-chat-host" />
        </section>
      )}
      {loaded && createPortal(<ChatPanel compact={!onPage} active={onPage || open} />, host)}
    </div>
  );
}

export default ChatWidget;
