import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell, RequirePermission } from './components/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import {
  AnomalyDetectionPage,
  BranchPerformancePredPage,
  DataWarehousePage,
  ModelMonitoringPage,
  PayrollForecastPage,
  ProductivityForecastPage,
  TurnoverRiskPage,
  WorkforceForecastPage,
  WorkforceSegmentationPage,
} from './pages/DataSciencePages';
import { EmployeeProfilePage } from './pages/EmployeeProfilePage';
import { EmployeesDirectoryPage } from './pages/EmployeesDirectoryPage';
import { ExecutiveSummaryPage } from './pages/ExecutiveSummaryPage';
import { PayrollValidationPage, PayslipsPage, SalaryStructurePage } from './pages/FinancePayrollPages';
import { LoginPage } from './pages/LoginPage';
import { MasterDataPage } from './pages/MasterDataPage';
import { OrganizationStructurePage, PositionsPage, RecruitmentPage, TrainingPage } from './pages/OrganizationPages';
import {
  AiDataAnalystPage,
  BranchIntelligencePage,
  BranchRootCausePage,
  ImportWizardPage,
  IntegrationsPage,
} from './pages/PlatformAndIntelligencePages';
import { RbacAdminPage } from './pages/RbacAdminPage';
import { AttendancePage, LeaveManagementPage, ShiftCalendarPage } from './pages/WorkforceOpsPages';
import { LoadingSpinner } from './components/UiPrimitives';

function ProtectedRoutes() {
  const { token, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-background p-4">
        <div className="inline-flex items-center gap-3 px-5 py-3.5 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant shadow-sm text-sm font-medium text-light-on-surface">
          <LoadingSpinner size="sm" />
          <span>Memuat sesi Workforce 360...</span>
        </div>
      </div>
    );
  }
  if (!token) {
    return <LoginPage />;
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<RequirePermission permission="analytics.dashboard.view"><ExecutiveSummaryPage /></RequirePermission>} />
        <Route path="/intelijen-cabang" element={<RequirePermission permission="analytics.dashboard.view"><BranchIntelligencePage /></RequirePermission>} />
        <Route path="/akar-masalah-cabang" element={<RequirePermission permission="analytics.dashboard.view"><BranchRootCausePage /></RequirePermission>} />
        <Route path="/analis-ai" element={<RequirePermission permission="analytics.dashboard.view"><AiDataAnalystPage /></RequirePermission>} />

        <Route path="/deteksi-anomali" element={<RequirePermission permission="admin.system.manage"><AnomalyDetectionPage /></RequirePermission>} />
        <Route path="/prediksi-turnover" element={<RequirePermission permission="admin.system.manage"><TurnoverRiskPage /></RequirePermission>} />
        <Route path="/peramalan-sdm" element={<RequirePermission permission="admin.system.manage"><WorkforceForecastPage /></RequirePermission>} />
        <Route path="/peramalan-gaji" element={<RequirePermission permission="admin.system.manage"><PayrollForecastPage /></RequirePermission>} />
        <Route path="/peramalan-produktivitas" element={<RequirePermission permission="admin.system.manage"><ProductivityForecastPage /></RequirePermission>} />
        <Route path="/prediksi-kinerja-cabang" element={<RequirePermission permission="admin.system.manage"><BranchPerformancePredPage /></RequirePermission>} />
        <Route path="/segmentasi-tenaga-kerja" element={<RequirePermission permission="admin.system.manage"><WorkforceSegmentationPage /></RequirePermission>} />

        <Route path="/karyawan" element={<RequirePermission permission="hr.employee.view"><EmployeesDirectoryPage /></RequirePermission>} />
        <Route path="/profil-karyawan" element={<RequirePermission permission="hr.employee.view"><EmployeeProfilePage /></RequirePermission>} />
        <Route path="/struktur-organisasi" element={<RequirePermission permission="hr.organization.view"><OrganizationStructurePage /></RequirePermission>} />
        <Route path="/posisi-jabatan" element={<RequirePermission permission="hr.organization.view"><PositionsPage /></RequirePermission>} />
        <Route path="/rekrutmen" element={<RequirePermission permission="hr.recruitment.view"><RecruitmentPage /></RequirePermission>} />
        <Route path="/penjadwalan-shift" element={<RequirePermission permission="hr.schedule.view"><ShiftCalendarPage /></RequirePermission>} />
        <Route path="/kehadiran-lembur" element={<RequirePermission permission="hr.attendance.view"><AttendancePage /></RequirePermission>} />
        <Route path="/manajemen-cuti" element={<RequirePermission permission="hr.leave.view"><LeaveManagementPage /></RequirePermission>} />
        <Route path="/pelatihan-kompetensi" element={<RequirePermission permission="hr.training.view"><TrainingPage /></RequirePermission>} />

        <Route path="/proses-penggajian" element={<RequirePermission permission="finance.payroll.view"><PayrollValidationPage /></RequirePermission>} />
        <Route path="/struktur-gaji" element={<RequirePermission permission="finance.budget.view"><SalaryStructurePage /></RequirePermission>} />
        <Route path="/slip-gaji" element={<RequirePermission permission="finance.payroll.view"><PayslipsPage /></RequirePermission>} />

        <Route path="/integrasi-api" element={<RequirePermission permission="admin.system.manage"><IntegrationsPage /></RequirePermission>} />
        <Route path="/wizard-impor" element={<RequirePermission permission="admin.system.manage"><ImportWizardPage /></RequirePermission>} />
        <Route path="/gudang-data" element={<RequirePermission permission="admin.system.manage"><DataWarehousePage /></RequirePermission>} />
        <Route path="/pemantauan-model" element={<RequirePermission permission="admin.system.manage"><ModelMonitoringPage /></RequirePermission>} />

        <Route path="/pengaturan-akses" element={<RequirePermission permission="admin.role.view"><RbacAdminPage /></RequirePermission>} />
        <Route path="/master-data" element={<RequirePermission permission="admin.system.manage"><MasterDataPage defaultTab="menus" /></RequirePermission>} />
        <Route path="/master-karyawan" element={<RequirePermission permission="admin.system.manage"><MasterDataPage defaultTab="employees" /></RequirePermission>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <ProtectedRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
