import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell, RequirePermission } from './components/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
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

function ProtectedRoutes() {
  const { token, loading } = useAuth();

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-light-on-surface-variant">Memuat sesi Workforce 360...</div>;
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

        <Route path="/deteksi-anomali" element={<RequirePermission permission="analytics.dashboard.view"><AnomalyDetectionPage /></RequirePermission>} />
        <Route path="/prediksi-turnover" element={<RequirePermission permission="analytics.dashboard.view"><TurnoverRiskPage /></RequirePermission>} />
        <Route path="/peramalan-sdm" element={<RequirePermission permission="analytics.dashboard.view"><WorkforceForecastPage /></RequirePermission>} />
        <Route path="/peramalan-gaji" element={<RequirePermission permission="finance.payroll.view"><PayrollForecastPage /></RequirePermission>} />
        <Route path="/peramalan-produktivitas" element={<RequirePermission permission="analytics.dashboard.view"><ProductivityForecastPage /></RequirePermission>} />
        <Route path="/prediksi-kinerja-cabang" element={<RequirePermission permission="analytics.dashboard.view"><BranchPerformancePredPage /></RequirePermission>} />
        <Route path="/segmentasi-tenaga-kerja" element={<RequirePermission permission="analytics.dashboard.view"><WorkforceSegmentationPage /></RequirePermission>} />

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

        <Route path="/integrasi-api" element={<RequirePermission permission="analytics.dashboard.view"><IntegrationsPage /></RequirePermission>} />
        <Route path="/wizard-impor" element={<RequirePermission permission="hr.employee.create"><ImportWizardPage /></RequirePermission>} />
        <Route path="/gudang-data" element={<RequirePermission permission="analytics.dashboard.view"><DataWarehousePage /></RequirePermission>} />
        <Route path="/pemantauan-model" element={<RequirePermission permission="analytics.dashboard.view"><ModelMonitoringPage /></RequirePermission>} />

        <Route path="/pengaturan-akses" element={<RequirePermission permission="admin.role.view"><RbacAdminPage /></RequirePermission>} />
        <Route path="/master-data" element={<RequirePermission permission="hr.organization.view"><MasterDataPage defaultTab="menus" /></RequirePermission>} />
        <Route path="/master-karyawan" element={<RequirePermission permission="hr.employee.view"><MasterDataPage defaultTab="employees" /></RequirePermission>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ProtectedRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
