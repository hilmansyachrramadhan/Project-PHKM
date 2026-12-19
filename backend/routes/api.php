<?php

use App\Http\Controllers\Api\V1\AdminRbacController;
use App\Http\Controllers\Api\V1\AttendanceLeaveController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CandidateController;
use App\Http\Controllers\Api\V1\DataScienceController;
use App\Http\Controllers\Api\V1\EmployeeController;
use App\Http\Controllers\Api\V1\IntelligenceController;
use App\Http\Controllers\Api\V1\MasterDataController;
use App\Http\Controllers\Api\V1\OrganizationController;
use App\Http\Controllers\Api\V1\PayrollFinanceController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:15,1');

    Route::middleware(['auth:sanctum', 'tenant'])->group(function () {
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/tenants/active', [AuthController::class, 'switchTenant']);

        // HR: Employees & Organization
        Route::get('/employees', [EmployeeController::class, 'index'])->middleware('permission:hr.employee.view');
        Route::post('/employees', [EmployeeController::class, 'store'])->middleware('permission:hr.employee.create');
        Route::get('/employees/{id}', [EmployeeController::class, 'show'])->middleware('permission:hr.employee.view');
        Route::patch('/employees/{id}', [EmployeeController::class, 'update'])->middleware('permission:hr.employee.update');
        Route::delete('/employees/{id}', [EmployeeController::class, 'destroy'])->middleware('permission:hr.employee.delete');

        Route::get('/organization/units', [OrganizationController::class, 'units'])->middleware('permission:hr.organization.view');
        Route::get('/positions', [OrganizationController::class, 'positions'])->middleware('permission:hr.organization.view');
        Route::post('/positions', [OrganizationController::class, 'storePosition'])->middleware('permission:hr.organization.manage');
        Route::get('/requisitions', [OrganizationController::class, 'requisitions'])->middleware('permission:hr.recruitment.view');
        Route::post('/requisitions', [OrganizationController::class, 'storeRequisition'])->middleware('permission:hr.recruitment.manage');
        Route::get('/candidates', [CandidateController::class, 'index'])->middleware('permission:hr.recruitment.view');
        Route::post('/candidates', [CandidateController::class, 'store'])->middleware('permission:hr.recruitment.manage');
        Route::patch('/candidates/{id}', [CandidateController::class, 'update'])->whereNumber('id')->middleware('permission:hr.recruitment.manage');
        Route::post('/candidates/{id}/advance', [CandidateController::class, 'advanceStage'])->whereNumber('id')->middleware('permission:hr.recruitment.manage');
        Route::get('/candidates/template', [CandidateController::class, 'template'])->middleware('permission:hr.recruitment.view');
        Route::post('/candidates/import', [CandidateController::class, 'import'])->middleware('permission:hr.recruitment.manage');
        Route::get('/candidates/export', [CandidateController::class, 'export'])->middleware('permission:hr.recruitment.view');
        Route::get('/candidates/{id}/cv', [CandidateController::class, 'downloadCv'])->whereNumber('id')->middleware('permission:hr.recruitment.view');
        Route::post('/candidates/{id}/cv', [CandidateController::class, 'uploadCv'])->whereNumber('id')->middleware('permission:hr.recruitment.manage');
        Route::delete('/candidates/{id}/cv', [CandidateController::class, 'deleteCv'])->whereNumber('id')->middleware('permission:hr.recruitment.manage');
        Route::get('/trainings', [OrganizationController::class, 'trainings'])->middleware('permission:hr.training.view');

        // Master Data: Dynamic Menus, Patients, Branches, Departments, Positions, Shifts, Leave Types, Products, Suppliers
        Route::get('/master-data/menus', [MasterDataController::class, 'menus']);
        Route::post('/master-data/menus', [MasterDataController::class, 'storeMenu'])->middleware('permission:admin.role.manage');
        Route::patch('/master-data/menus/{id}', [MasterDataController::class, 'updateMenu'])->middleware('permission:admin.role.manage');
        Route::delete('/master-data/menus/{id}', [MasterDataController::class, 'destroyMenu'])->middleware('permission:admin.role.manage');
        Route::get('/master-data/overview', [MasterDataController::class, 'overview'])->middleware('permission:admin.system.manage');
        Route::post('/master-data/branches', [MasterDataController::class, 'storeBranch'])->middleware('permission:admin.system.manage');
        Route::patch('/master-data/branches/{id}', [MasterDataController::class, 'updateBranch'])->middleware('permission:admin.system.manage');
        Route::post('/master-data/departments', [MasterDataController::class, 'storeDepartment'])->middleware('permission:admin.system.manage');
        Route::patch('/master-data/departments/{id}', [MasterDataController::class, 'updateDepartment'])->middleware('permission:admin.system.manage');
        Route::patch('/master-data/positions/{id}', [MasterDataController::class, 'updatePosition'])->middleware('permission:admin.system.manage');
        Route::post('/master-data/shifts', [MasterDataController::class, 'storeShift'])->middleware('permission:admin.system.manage');
        Route::patch('/master-data/shifts/{id}', [MasterDataController::class, 'updateShift'])->middleware('permission:admin.system.manage');
        Route::post('/master-data/leave-types', [MasterDataController::class, 'storeLeaveType'])->middleware('permission:admin.system.manage');
        Route::patch('/master-data/leave-types/{id}', [MasterDataController::class, 'updateLeaveType'])->middleware('permission:admin.system.manage');
        Route::post('/master-data/products', [MasterDataController::class, 'storeProduct'])->middleware('permission:admin.system.manage');
        Route::patch('/master-data/products/{id}', [MasterDataController::class, 'updateProduct'])->middleware('permission:admin.system.manage');
        Route::post('/master-data/suppliers', [MasterDataController::class, 'storeSupplier'])->middleware('permission:admin.system.manage');
        Route::patch('/master-data/suppliers/{id}', [MasterDataController::class, 'updateSupplier'])->middleware('permission:admin.system.manage');

        // HR: Attendance, Leave, Shifts
        Route::get('/attendance', [AttendanceLeaveController::class, 'attendanceIndex'])->middleware('permission:hr.attendance.view');
        Route::post('/attendance/corrections', [AttendanceLeaveController::class, 'attendanceCorrection'])->middleware('permission:hr.attendance.correct');
        Route::get('/leaves', [AttendanceLeaveController::class, 'leaveIndex'])->middleware('permission:hr.leave.view');
        Route::post('/leaves', [AttendanceLeaveController::class, 'leaveStore'])->middleware('permission:hr.leave.view');
        Route::post('/leaves/{id}/review', [AttendanceLeaveController::class, 'leaveReview'])->middleware('permission:hr.leave.approve');
        Route::get('/schedules', [AttendanceLeaveController::class, 'shiftsIndex'])->middleware('permission:hr.schedule.view');
        Route::post('/schedules/generate', [AttendanceLeaveController::class, 'shiftsGenerate'])->middleware('permission:hr.schedule.manage');
        Route::post('/schedules/upsert', [AttendanceLeaveController::class, 'shiftsUpsert'])->middleware('permission:hr.schedule.manage');
        Route::post('/schedules/publish', [AttendanceLeaveController::class, 'publishShifts'])->middleware('permission:hr.schedule.publish');

        // Finance: Payroll (Separation of Duties), Payslips, Budgets, Expenses, Reports
        Route::get('/payroll/periods', [PayrollFinanceController::class, 'periods'])->middleware('permission:finance.payroll.view');
        Route::get('/payroll/runs', [PayrollFinanceController::class, 'runs'])->middleware('permission:finance.payroll.view');
        Route::post('/payroll/runs', [PayrollFinanceController::class, 'createRun'])->middleware('permission:finance.payroll.prepare');
        Route::post('/payroll/runs/{id}/calculate', [PayrollFinanceController::class, 'calculateRun'])->middleware('permission:finance.payroll.calculate');
        Route::post('/payroll/runs/{id}/approve', [PayrollFinanceController::class, 'approveRun'])->middleware('permission:finance.payroll.approve');
        Route::post('/payroll/runs/{id}/payments', [PayrollFinanceController::class, 'payRun'])->middleware('permission:finance.payroll.pay');
        Route::get('/payroll/runs/{id}/export', [PayrollFinanceController::class, 'exportRun'])->middleware('permission:finance.payroll.export');
        Route::get('/payslips', [PayrollFinanceController::class, 'payslips'])->middleware('permission:finance.payroll.view');
        Route::post('/payslips/distribute', [PayrollFinanceController::class, 'distributePayslips'])->middleware('permission:finance.payroll.pay');
        Route::get('/budgets', [PayrollFinanceController::class, 'budgets'])->middleware('permission:finance.budget.view');
        Route::post('/expenses', [PayrollFinanceController::class, 'createExpense'])->middleware('permission:finance.expense.create');
        Route::post('/expenses/{id}/review', [PayrollFinanceController::class, 'reviewExpense'])->middleware('permission:finance.expense.approve');
        Route::get('/reimbursements', [PayrollFinanceController::class, 'reimbursements'])->middleware('permission:finance.budget.view');
        Route::get('/financial-reports', [PayrollFinanceController::class, 'financialReports'])->middleware('permission:finance.report.view');

        // BI, Data Platform, Controlled AI Analyst & Python Data Science Engine Bridge
        Route::get('/analytics/executive', [IntelligenceController::class, 'executive'])->middleware('permission:analytics.dashboard.view');
        Route::get('/operations/overview', [IntelligenceController::class, 'operationsOverview'])->middleware('permission:analytics.dashboard.view');
        Route::get('/performance', [IntelligenceController::class, 'performance'])->middleware('permission:hr.performance.view');
        Route::get('/overtime', [IntelligenceController::class, 'overtime'])->middleware('permission:hr.attendance.view');
        Route::get('/documents-workflows', [IntelligenceController::class, 'documentsWorkflows'])->middleware('permission:analytics.dashboard.view');
        Route::get('/integrations', [IntelligenceController::class, 'integrations'])->middleware('permission:admin.system.manage');
        Route::post('/integrations/sync', [IntelligenceController::class, 'syncIntegrations'])->middleware('permission:admin.system.manage');
        Route::get('/imports', [IntelligenceController::class, 'importBatches'])->middleware('permission:admin.system.manage');
        Route::get('/imports/template', [IntelligenceController::class, 'importTemplate'])->middleware('permission:admin.system.manage');
        Route::post('/imports/stage', [IntelligenceController::class, 'stageImport'])->middleware('permission:admin.system.manage');
        Route::post('/imports/{id}/commit', [IntelligenceController::class, 'commitImport'])->middleware('permission:admin.system.manage');
        Route::post('/ai/ask', [IntelligenceController::class, 'aiAsk'])->middleware('permission:analytics.dashboard.view');
        Route::get('/ai/details', [IntelligenceController::class, 'aiDetails'])->middleware('permission:analytics.dashboard.view');

        Route::get('/intelligence/workforce-forecast', [DataScienceController::class, 'workforceForecast'])->middleware('permission:admin.system.manage');
        Route::get('/intelligence/payroll-forecast', [DataScienceController::class, 'payrollForecast'])->middleware('permission:admin.system.manage');
        Route::get('/intelligence/anomalies', [DataScienceController::class, 'anomalies'])->middleware('permission:admin.system.manage');
        Route::get('/intelligence/turnover-risk', [DataScienceController::class, 'turnoverRisk'])->middleware('permission:admin.system.manage');
        Route::get('/intelligence/productivity-forecast', [DataScienceController::class, 'productivityForecast'])->middleware('permission:admin.system.manage');
        Route::get('/intelligence/branch-performance', [DataScienceController::class, 'branchPerformance'])->middleware('permission:admin.system.manage');
        Route::get('/intelligence/segmentation', [DataScienceController::class, 'segmentation'])->middleware('permission:admin.system.manage');
        Route::get('/intelligence/data-warehouse', [DataScienceController::class, 'dataWarehouse'])->middleware('permission:admin.system.manage');
        Route::get('/intelligence/models', [DataScienceController::class, 'models'])->middleware('permission:admin.system.manage');
        Route::post('/intelligence/models/{modelKey}/retrain', [DataScienceController::class, 'retrainModel'])->middleware('permission:admin.system.manage');

        // Administration: RBAC, Users, Roles, Permissions, Audit Logs (rate-limited)
        Route::middleware('throttle:30,1')->group(function () {
            Route::get('/admin/summary', [AdminRbacController::class, 'summary'])->middleware('permission:admin.role.view');
            Route::get('/admin/users', [AdminRbacController::class, 'users'])->middleware('permission:admin.user.view');
            Route::post('/admin/users', [AdminRbacController::class, 'storeUser'])->middleware('permission:admin.user.manage');
            Route::patch('/admin/users/{id}/access', [AdminRbacController::class, 'updateUserAccess'])->middleware('permission:admin.user.manage');
            Route::get('/admin/roles', [AdminRbacController::class, 'roles'])->middleware('permission:admin.role.view');
            Route::get('/admin/permissions', [AdminRbacController::class, 'permissions'])->middleware('permission:admin.permission.view');
            Route::patch('/admin/roles/{id}/permissions', [AdminRbacController::class, 'updateRolePermissions'])->middleware('permission:admin.role.manage');
            Route::get('/admin/audit-logs', [AdminRbacController::class, 'auditLogs'])->middleware('permission:admin.audit.view');
            Route::get('/admin/audit-logs/export', [AdminRbacController::class, 'exportAuditLogs'])->middleware('permission:admin.audit.view');
        });
    });
});
