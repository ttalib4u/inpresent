import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { RequireAuth } from "./auth/RequireAuth";
import GalleryPage from "./pages/GalleryPage";
import LoginPage from "./pages/LoginPage";
import AdminLayout from "./admin/AdminLayout";
import ImagesPage from "./pages/ImagesPage";
import QuestionsPage from "./pages/QuestionsPage";
import AccountsPage from "./pages/AccountsPage";
import SettingsPage from "./pages/SettingsPage";
import UpdatePrompt from "./components/UpdatePrompt";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<GalleryPage />} />
          <Route path="/image/:id" element={<GalleryPage />} />
          <Route path="/admin/login" element={<LoginPage />} />
          <Route path="/admin" element={<RequireAuth><AdminLayout /></RequireAuth>}>
            <Route index element={<QuestionsPage />} />
            <Route path="images" element={<RequireAuth adminOnly><ImagesPage /></RequireAuth>} />
            <Route path="accounts" element={<RequireAuth adminOnly><AccountsPage /></RequireAuth>} />
            <Route path="settings" element={<RequireAuth adminOnly><SettingsPage /></RequireAuth>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <UpdatePrompt />
      </AuthProvider>
    </BrowserRouter>
  );
}