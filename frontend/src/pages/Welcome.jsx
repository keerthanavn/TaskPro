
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
  const primaryColor = "#8B6FD6";
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        minHeight: "100vh",
        background: "#faf8ff",
        fontFamily: "Arial, sans-serif",
      }}
    >
      {/* NAVBAR */}

      <Box
        sx={{
          padding: "20px 7%",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center">
          <AppsIcon
            sx={{ fontSize: 50, color: primaryColor }}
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
            sx={{ color: "#33264F", borderColor: "#D8CDED" }}
          >
            Login
          </Button>

          <Button
            variant="contained"
            onClick={() => navigate("/signup")}
            sx={{
              backgroundColor: primaryColor,
              "&:hover": { backgroundColor: "#7659C0" },
            }}
          >
            Sign Up
          </Button>
        </Stack>
      </Box>

      {/* HERO SECTION */}

      <Box
        sx={{
          padding: "35px 7% 85px",
          background:
            "linear-gradient(135deg, #F2ECFF, #FFFFFF, #EDE5FF)",
        }}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "1fr",
              md: "13fr 11fr",
            },
            gap: 6,
            alignItems: "center",
          }}
        >
          {/* LEFT CONTENT */}

          <Box>
            <Typography
              variant="h2"
              sx={{
                fontSize: "clamp(38px, 5vw, 58px)",
                lineHeight: 1.2,
                color: "#33264F",
                marginTop: 3,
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
                color: "#777084",
                maxWidth: 500,
                lineHeight: 1.9,
                marginTop: 2,
                marginBottom: 3,
              }}
            >
              Welcome to TaskPro! Manage your tasks,
              plan your schedule and stay productive
              every day.
            </Typography>

            <Stack direction="row" spacing={2}>
              <Button
                variant="contained"
                size="large"
                endIcon={<ArrowForwardIcon />}
                onClick={() => navigate("/signup")}
                sx={{
                  backgroundColor: primaryColor,
                  "&:hover": {
                    backgroundColor: "#7659C0",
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
                maxWidth: 480,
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
