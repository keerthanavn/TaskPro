import { Card, Typography } from "antd";

import Logo from "./Logo";

const { Title, Paragraph } = Typography;

// The plain centred card used by the password pages
function AuthCard({ title, text, children }) {
  return (
    <div
      style={{
        minHeight: "100svh",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        padding: 20,
        background: "linear-gradient(135deg, #DCE7FF, #FFFFFF, #DCE7FF)",
      }}
    >
      <Card style={{ width: "100%", maxWidth: 430, borderRadius: 16 }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <Logo size={44} />
          <Title level={3} style={{ margin: "8px 0", color: "#0B1B3F" }}>
            {title}
          </Title>
          <Paragraph style={{ color: "#1F2937" }}>{text}</Paragraph>
        </div>
        {children}
      </Card>
    </div>
  );
}

export default AuthCard;
