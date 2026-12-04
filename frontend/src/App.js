import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import "@/App.css";

import { AuthProvider } from "@/lib/auth";
import ProtectedRoute from "@/components/ProtectedRoute";
import RequirePerm from "@/components/RequirePerm";
import Layout from "@/components/Layout";

import Login from "@/pages/Login";
import Register from "@/pages/Register";
import Dashboard from "@/pages/Dashboard";
import Customers from "@/pages/Customers";
import CustomerDetail from "@/pages/CustomerDetail";
import LastContacts from "@/pages/LastContacts";
import LeadFinder from "@/pages/LeadFinder";
import Trainings from "@/pages/Trainings";
import TrainingDetail from "@/pages/TrainingDetail";
import ENRCatalog from "@/pages/ENRCatalog";
import Notes from "@/pages/Notes";
import Reports from "@/pages/Reports";
import ReportDetail from "@/pages/ReportDetail";
import Users from "@/pages/Users";

function App() {
  return (
    <div className="App">
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<Dashboard />} />
              <Route path="/customers" element={<RequirePerm perm="customers"><Customers /></RequirePerm>} />
              <Route path="/customers/:id" element={<RequirePerm perm="customers"><CustomerDetail /></RequirePerm>} />
              <Route path="/last-contacts" element={<RequirePerm perm="last_contacts"><LastContacts /></RequirePerm>} />
              <Route path="/lead-finder" element={<RequirePerm perm="lead_finder"><LeadFinder /></RequirePerm>} />
              <Route path="/trainings" element={<RequirePerm perm="trainings"><Trainings /></RequirePerm>} />
              <Route path="/trainings/:id" element={<RequirePerm perm="trainings"><TrainingDetail /></RequirePerm>} />
              <Route path="/catalog" element={<RequirePerm perm="catalog"><ENRCatalog /></RequirePerm>} />
              <Route path="/notes" element={<RequirePerm perm="notes"><Notes /></RequirePerm>} />
              <Route path="/reports" element={<RequirePerm perm="reports"><Reports /></RequirePerm>} />
              <Route path="/reports/:id" element={<RequirePerm perm="reports"><ReportDetail /></RequirePerm>} />
              <Route path="/users" element={<RequirePerm perm="users"><Users /></RequirePerm>} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </div>
  );
}

export default App;
