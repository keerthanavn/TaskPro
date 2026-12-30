
import { ConfigProvider,  } from "antd";// common design settings to AntD components
import { BrowserRouter, Routes, Route } from "react-router-dom";

import theme from "./theme";
import ChatWidget from "./components/chat/ChatWidget";
import RequireLogin from "./components/RequireLogin";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Welcome from "./pages/Welcome";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Dashboard from "./pages/Dashboard";
import MyTasks from "./pages/MyTasks";
import Calendar from "./pages/Calendar";
import Settings from "./pages/Settings";
import Categories from "./pages/Categories";
import SmartCapture from "./pages/SmartCapture";
import AskTaskPro from "./pages/AskTaskPro";
import ProductivityReports from "./pages/ProductivityReports";
import Teams from "./pages/Teams";
import TeamDetail from "./pages/TeamDetail";
function App() {
  return (
    <ConfigProvider theme={theme}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Welcome />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route element={<RequireLogin />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/tasks" element={<MyTasks />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/smart-capture" element={<SmartCapture />} />
            <Route path="/ask-taskpro" element={<AskTaskPro />} />
            <Route path="/reports" element={<ProductivityReports />} />
            <Route path="/teams" element={<Teams />} />
            <Route path="/teams/:teamId" element={<TeamDetail />} />
          </Route>
        </Routes>
        <ChatWidget />
      </BrowserRouter>

     
    </ConfigProvider>
  );
}

export default App;