import { useState } from "react";
import { AudioOutlined, CloseOutlined, RobotOutlined } from "@ant-design/icons";
import { useLocation } from "react-router-dom";

import ChatPanel from "./ChatPanel";

const PUBLIC_PAGES = ["/forgot-password", "/reset-password", "/", "/login", "/signup"];

// The pop-up is removed on public pages, which also clears the conversation
function ChatWidget() {
  const { pathname } = useLocation();

  if (PUBLIC_PAGES.includes(pathname) || !localStorage.getItem("access_token")) {
    return null;
  }

  // The Ask TaskPro page already shows the chat
  return <Popup hidden={pathname === "/ask-taskpro"} />;
}

function Popup({ hidden }) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false); // load the chat on first open

  const show = () => {
    setUsed(true);
    setOpen(true);
  };

  return (
    <div style={{ display: hidden ? "none" : "block" }}>
      {!open && (
        <button type="button" className="tp-chat-bar" onClick={show}>
          <RobotOutlined />
          <span style={{ flex: 1, textAlign: "left" }}>Ask TaskPro…</span>
          <AudioOutlined />
        </button>
      )}

      {used && (
        <section
          className="tp-chat-window"
          role="dialog"
          aria-label="Ask TaskPro chat"
          style={{ display: open ? "flex" : "none" }}
        >
          <div className="tp-chat-head">
            <strong>
              <RobotOutlined /> Ask TaskPro
            </strong>
            <button type="button" aria-label="Close chat" onClick={() => setOpen(false)}>
              <CloseOutlined />
            </button>
          </div>
          <ChatPanel compact active={open && !hidden} />
        </section>
      )}
    </div>
  );
}

export default ChatWidget;
