
import { ConfigProvider,  } from "antd";// common design settings to AntD components
import { BrowserRouter, Routes, Route } from "react-router-dom";

import theme from "./theme";
import Welcome from "./pages/Welcome";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Dashboard from "./pages/Dashboard";
import MyTasks from "./pages/MyTasks";
import Calendar from "./pages/Calendar";
import Settings from "./pages/Settings";
import Categories from "./pages/Categories";
import SmartCapture from "./pages/SmartCapture";
function App() {
  return (
    <ConfigProvider theme={theme}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Welcome />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/tasks" element={<MyTasks />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/smart-capture" element={<SmartCapture />} />
        </Routes>
      </BrowserRouter>

     
    </ConfigProvider>
  );
}

export default App;