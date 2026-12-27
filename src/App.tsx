import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from '@/context/AuthContext';
import { ConfirmProvider } from '@/context/ConfirmContext';

// Pages
import Login from '@/pages/Login';
import UserProfile from '@/pages/UserProfile';
import Dashboard from '@/pages/Dashboard';
import AiAssistant from '@/pages/AiAssistant';

// Address reference pages (admin only)
import Countries from '@/pages/masters/Countries';
import Provinces from '@/pages/masters/Provinces';
import Cities from '@/pages/masters/Cities';
import Areas from '@/pages/masters/Areas';

// Budget master data pages (admin only)
import Clients from '@/pages/masters/Clients';
import ContractTypes from '@/pages/masters/ContractTypes';
import CostTypes from '@/pages/masters/CostTypes';
import OperationalCostTypes from '@/pages/masters/OperationalCostTypes';
import DeductionTypes from '@/pages/masters/DeductionTypes';
import ImportMappings from '@/pages/masters/ImportMappings';
import ProjectGroups from '@/pages/masters/ProjectGroups';

// Projects (open to any authenticated user)
import Projects from '@/pages/operationals/Projects';
import ProjectDetail from '@/pages/operationals/ProjectDetail';
import Transactions from '@/pages/operationals/Transactions';
import Invoices from '@/pages/operationals/Invoices';

// Operational pages
import Users from '@/pages/operationals/Users';
import UserAddresses from '@/pages/operationals/UserAddresses';

// Reports
import ReportSample from '@/pages/reports/ReportSample';
import YearlyReport from '@/pages/reports/YearlyReport';
import InvoiceMonitoring from '@/pages/reports/InvoiceMonitoring';
import ForecastList from '@/pages/reports/ForecastList';
import ForecastDetail from '@/pages/reports/ForecastDetail';

// Layout
import Layout from '@/components/Layout';
import ProtectedRoute from '@/components/ProtectedRoute';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Toaster />
      <AuthProvider>
        <ConfirmProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<Login />} />

              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <Dashboard />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <Dashboard />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/assistant"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <AiAssistant />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <UserProfile />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              {/* Address reference — admin only */}
              <Route
                path="/countries"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <Countries />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/provinces"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <Provinces />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/cities"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <Cities />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/areas"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <Areas />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              {/* Projects — open to any authenticated user */}
              <Route
                path="/projects"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <Projects />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/projects/:projectId"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <ProjectDetail />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/invoices"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <Invoices />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/transactions"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <Transactions />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              {/* Budget master data — admin only */}
              <Route
                path="/clients"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <Clients />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/contract-types"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <ContractTypes />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/cost-types"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <CostTypes />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/operational-cost-types"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <OperationalCostTypes />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/deduction-types"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <DeductionTypes />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/import-mappings"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <ImportMappings />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/project-groups"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <ProjectGroups />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              {/* Users management — admin only */}
              <Route
                path="/users"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <Users />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              {/* Current user's addresses */}
              <Route
                path="/my-addresses"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <UserAddresses />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              {/* Reports */}
              <Route
                path="/reports/sample"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <ReportSample />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              {/* Yearly report — admin only */}
              <Route path="/reports/monthly" element={<Navigate to="/reports/yearly" replace />} />
              <Route
                path="/reports/yearly"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <YearlyReport />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              {/* Invoice monitoring — any signed-in user (no fee/margin figures) */}
              <Route
                path="/reports/invoice-monitoring"
                element={
                  <ProtectedRoute>
                    <Layout>
                      <InvoiceMonitoring />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              {/* Forecast Kas — admin only (holds the company balance) */}
              <Route
                path="/reports/forecast"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <ForecastList />
                    </Layout>
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports/forecast/:id"
                element={
                  <ProtectedRoute adminOnly>
                    <Layout>
                      <ForecastDetail />
                    </Layout>
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </ConfirmProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
