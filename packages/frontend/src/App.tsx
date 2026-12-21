import { MantineProvider } from "@mantine/core";
import { Navigate, Route, Routes } from "react-router";
import BookingPage from "./pages/BookingPage";
import OwnerPage from "./pages/OwnerPage";
import WelcomePage from "./pages/WelcomePage";
import { theme } from "./theme";

export default function App() {
  return (
    <MantineProvider theme={theme}>
      <Routes>
        <Route path="/" element={<WelcomePage />} />
        <Route path="/booking" element={<BookingPage />} />
        <Route path="/owner" element={<OwnerPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MantineProvider>
  );
}
