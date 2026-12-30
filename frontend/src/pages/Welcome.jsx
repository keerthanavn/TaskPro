
import { useNavigate } from "react-router-dom";

import {
  Box,
  Button,
  Typography,
  Stack,
} from "@mui/material";

import {
  Apps as AppsIcon,
  ArrowForward as ArrowForwardIcon,
} from "@mui/icons-material";

function Welcome() {
  const primaryColor = "#2563EB";
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        minHeight: "100svh",
        display: "flex",
        flexDirection: "column",
        background: "#F6F9FF",
        fontFamily: "Arial, sans-serif",
      }}
    >
      {/* NAVBAR */}

      <Box
        sx={{
          width: "100%",
          maxWidth: 1600,
          mx: "auto",
          boxSizing: "border-box",
          padding: { xs: "12px 5%", sm: "20px 7%" },
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <AppsIcon
            sx={{ fontSize: { xs: 36, sm: 50 }, color: primaryColor }}
          />

          <Typography
            variant="h5"
            sx={{ margin: 0, color: primaryColor, fontWeight: 600 }}
          >
            TaskPro
          </Typography>
        </Stack>

        <Stack direction="row" spacing={2}>
          <Button
            variant="outlined"
            onClick={() => navigate("/login")}
            sx={{ color: "#0B1B3F", borderColor: "#C7D7FE" }}
          >
            Login
          </Button>

          <Button
            variant="contained"
            onClick={() => navigate("/signup")}
            sx={{
              backgroundColor: primaryColor,
              "&:hover": { backgroundColor: "#1E40AF" },
            }}
          >
            Sign Up
          </Button>
        </Stack>
      </Box>

      {/* HERO SECTION */}

      <Box
        sx={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          padding: { xs: "24px 5% 40px", sm: "35px 7% 60px" },
          background:
            "linear-gradient(135deg, #DCE7FF, #FFFFFF, #DCE7FF)",
        }}
      >
        <Box
          sx={{
            width: "100%",
            maxWidth: 1376,
            mx: "auto",
            display: "grid",
            gridTemplateColumns: {
              xs: "minmax(0, 1fr)",
              md: "minmax(0, 13fr) minmax(0, 11fr)",
            },
            gap: { xs: 4, md: 6 },
            alignItems: "center",
          }}
        >
          {/* LEFT CONTENT */}

          <Box sx={{ textAlign: "center" }}>
            <Typography
              variant="h2"
              sx={{
                fontSize: "clamp(32px, 5vw, 68px)",
                lineHeight: 1.2,
                color: "#0B1B3F",
                marginTop: { xs: 0, md: 3 },
                fontWeight: 700,
              }}
            >
              Organize Your Day,
              <br />

              <Box
                component="span"
                sx={{ color: primaryColor }}
              >
                Achieve More.
              </Box>
            </Typography>

            <Typography
              component="p"
              sx={{
                fontSize: 17,
                color: "#1F2937",
                maxWidth: 500,
                mx: "auto",
                textAlign: "center",
                lineHeight: 1.9,
                marginTop: 2,
                marginBottom: 3,
              }}
            >
              Welcome to TaskPro! Manage your tasks,
              plan your schedule and stay productive
              every day.
            </Typography>

            <Stack direction="row" spacing={2} sx={{ justifyContent: "center" }}>
              <Button
                variant="contained"
                size="large"
                endIcon={<ArrowForwardIcon />}
                onClick={() => navigate("/signup")}
                sx={{
                  backgroundColor: primaryColor,
                  "&:hover": {
                    backgroundColor: "#1E40AF",
                  },
                }}
              >
                Get Started
              </Button>
            </Stack>
          </Box>

          {/* RIGHT IMAGE */}

          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Box
              component="img"
              src="/taskpro-hero.png"
              alt="Task management illustration"
              sx={{
                width: "100%",
                maxWidth: { xs: 420, md: 480, xl: 600 },
                height: "auto",
                objectFit: "contain",
              }}
            />
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

export default Welcome;
