# MASTER PROMPT — WORKFORCE 360 COMPLETE DUMMY DATASET GENERATOR

## 1. ROLE

Act as a Senior Data Engineer, Data Architect, HRIS Specialist, Financial Data Analyst, and Data Science Engineer.

Your task is to design and generate a comprehensive, realistic, relational, synthetic dataset for **Workforce 360 — Workforce & Organizational Intelligence Platform**.

The dataset must support:
- Application development and testing.
- HR and employee management.
- Attendance and workforce scheduling.
- Payroll and financial management.
- Operational management.
- Executive dashboards and business intelligence.
- Predictive analytics and machine learning experiments.
- Anomaly detection and workforce optimization.

Do not generate a small illustrative dataset. Generate a sufficiently large dataset that can be used for realistic end-to-end application testing.

---

## 2. MAIN OBJECTIVE

Generate a complete dataset with:

- At least 1,000 employees.
- At least 1 full year of historical attendance data.
- At least 1 full year of employee scheduling data.
- At least 1 full year of leave and overtime records.
- At least 1 full year of payroll history.
- At least 1 full year of operational and financial records.
- Sufficient historical data for forecasting, classification, anomaly detection, and statistical analysis.

Use the period:

**January 1, 2026 – December 31, 2026.**

All records must use consistent dates, employee IDs, branch IDs, department IDs, and other relational identifiers.

Generate synthetic data only. Never use real personal information.

---

## 3. COMPANY AND ORGANIZATIONAL STRUCTURE

Create a fictional multi-branch company:

Company name: PT Nusantara Retail Sejahtera.

Industry: Retail.

Generate the following organizational structure:

- 1 tenant.
- 1 company.
- 10–15 branches across different Indonesian cities.
- 10–15 departments.
- 25–40 job positions.
- Multiple employment types.
- Multiple job levels.
- Multiple compensation structures.

Example branches:
- Jakarta Pusat.
- Jakarta Selatan.
- Jakarta Barat.
- Bandung.
- Surabaya.
- Yogyakarta.
- Semarang.
- Medan.
- Makassar.
- Denpasar.

Create different employee distributions across branches and departments. Do not distribute employees equally.

Include:
- Permanent employees.
- Contract employees.
- Part-time employees.
- Shift workers.
- Office workers.
- Supervisors.
- Managers.
- Branch managers.
- HR personnel.
- Finance personnel.
- Operational staff.

Every employee must have a unique employee ID and valid references to their organization, branch, department, and position.

---

## 4. EMPLOYEE MASTER DATA

Generate at least 1,000 employees.

The employee dataset must contain:

- employee_id
- employee_number
- full_name
- gender
- date_of_birth
- place_of_birth
- simulated_nik
- simulated_npwp
- personal_email
- company_email
- phone_number
- address
- city
- province
- postal_code
- branch_id
- department_id
- position_id
- employment_type_id
- job_level
- manager_id
- join_date
- employment_status
- contract_start_date
- contract_end_date
- work_location
- work_schedule_type
- base_salary
- bank_name
- simulated_bank_account
- marital_status
- education_level
- termination_date
- termination_reason

Important requirements:

1. Employee data must be varied and realistic.
2. Employees must have different join dates.
3. Some employees must have resigned during the historical period.
4. Some employees must be newly hired.
5. Some employees must be on probation.
6. Some employees must have contract expiration dates.
7. Managers must reference valid employee IDs.
8. Avoid circular manager relationships.
9. Do not assign managers randomly without considering organizational hierarchy.
10. Use synthetic names, identification numbers, and bank accounts.

---

## 5. ATTENDANCE DATA — 1 FULL YEAR

This is one of the most important datasets.

Generate attendance records for every eligible employee from January 1 to December 31, 2026.

Do not make attendance patterns identical across employees.

### 5.1 Attendance behavior distribution

Create different employee attendance behavior profiles.

Examples:

**Profile A — Highly Disciplined**
- Usually works 5–6 days per week depending on the assigned schedule.
- Rarely absent.
- Occasionally late.
- Usually arrives before or at the scheduled time.

**Profile B — Normal Attendance**
- Usually works 5 days per week.
- Occasionally late.
- Sometimes takes approved leave.
- Has occasional absences.

**Profile C — Irregular Attendance**
- Attendance varies between weeks.
- Occasionally works only 3–4 scheduled days.
- Has more late arrivals.
- May have occasional unexcused absences.

**Profile D — Frequent Absence**
- Frequently misses scheduled workdays.
- Has repeated absence records.
- May have multiple leave requests.
- Has a higher absenteeism rate.

**Profile E — New Employee**
- Attendance begins only after the employee join date.
- No attendance records before employment.

**Profile F — Resigned Employee**
- Attendance ends on the termination date.
- No attendance records after termination.

Assign these profiles randomly using a configurable probability distribution, for example:

- Highly Disciplined: 35%.
- Normal Attendance: 35%.
- Irregular Attendance: 20%.
- Frequent Absence: 10%.

These percentages must be configurable.

### 5.2 Important scheduling rule

Do not assume all employees work Monday to Friday.

Create different schedules:

- 5 working days per week.
- 6 working days per week.
- 7-day operational coverage using rotating shifts.
- Office workers with fixed schedules.
- Shift workers with rotating schedules.
- Part-time employees with fewer scheduled days.

Attendance must be evaluated against the employee's actual assigned schedule.

For example:
- Employee A may work 5 days per week.
- Employee B may work 6 days per week.
- Employee C may work 7-day operational coverage with rotating rest days.
- Employee D may have only 3 scheduled working days per week.

Do not treat scheduled rest days as absences.

### 5.3 Attendance statuses

Generate varied statuses:

- present
- late
- absent
- sick
- approved_leave
- unpaid_leave
- business_trip
- work_from_home
- half_day
- holiday
- rest_day

Attendance must include:

- attendance_id
- employee_id
- branch_id
- schedule_id
- attendance_date
- scheduled_start_time
- scheduled_end_time
- actual_check_in
- actual_check_out
- attendance_status
- late_minutes
- early_leave_minutes
- working_minutes
- overtime_minutes
- attendance_source
- remarks

### 5.4 Attendance realism

Create realistic patterns:

- Some employees are consistently punctual.
- Some employees are frequently late.
- Some employees have recurring absences.
- Some employees have perfect attendance.
- Some employees work overtime.
- Some employees have missing check-out records.
- Some employees have incomplete attendance logs.
- Some employees have approved medical leave.
- Some employees have unexcused absences.

Generate realistic check-in and check-out times based on assigned shifts.

Never generate attendance records for employees before their join date or after their termination date.

Do not generate attendance for rest days unless an overtime or special work assignment exists.

Ensure attendance records are compatible with approved leave and holiday records.

---

## 6. SHIFT SCHEDULING DATA

Generate a complete schedule history for the same one-year period.

Create multiple shifts:

- Morning: 07:00–15:00.
- Day: 09:00–17:00.
- Afternoon: 14:00–22:00.
- Night: 22:00–06:00.
- Flexible office hours.
- Part-time shifts.

Create rotating schedules for operational employees.

Each schedule must contain:

- schedule_id
- employee_id
- branch_id
- shift_id
- schedule_date
- scheduled_start
- scheduled_end
- break_duration
- schedule_status
- assigned_by

Rules:

1. Respect employee employment dates.
2. Avoid overlapping schedules.
3. Avoid assigning employees to two shifts at the same time.
4. Respect minimum rest intervals.
5. Generate weekly rest days.
6. Allow schedule changes.
7. Ensure branch staffing levels vary by day and business demand.

---

## 7. LEAVE MANAGEMENT

Generate at least 1,000 leave requests with realistic variation.

Leave types:

- annual_leave
- sick_leave
- maternity_leave
- paternity_leave
- unpaid_leave
- emergency_leave
- special_leave

Statuses:

- pending
- approved
- rejected
- cancelled

Each record must include:

- leave_id
- employee_id
- leave_type
- start_date
- end_date
- total_days
- reason
- approval_status
- approved_by
- request_date
- approval_date

Rules:

- Approved leave must be reflected in attendance.
- Rejected leave must not automatically create approved leave attendance.
- Leave dates must not exceed employment dates.
- Avoid duplicate overlapping approved leave requests.
- Support multi-level approvals where appropriate.

---

## 8. OVERTIME DATA

Generate at least 2,000 overtime records.

Create variations by:

- Employee.
- Branch.
- Department.
- Month.
- Weekday.
- Weekend.
- Holiday.
- Operational demand.

Fields:

- overtime_id
- employee_id
- branch_id
- overtime_date
- start_time
- end_time
- total_hours
- overtime_type
- reason
- approval_status
- approved_by
- estimated_overtime_cost
- actual_overtime_cost

Approved overtime must be reflected in payroll calculations.

Rejected overtime must not be included in paid overtime.

---

## 9. PAYROLL DATA — 12 MONTHS

Generate payroll records for all eligible employees for January–December 2026.

Include different salary structures based on job positions and employment types.

Payroll components:

- base_salary
- position_allowance
- transport_allowance
- meal_allowance
- attendance_incentive
- performance_bonus
- overtime_payment
- holiday_allowance
- tax_deduction
- social_security_deduction
- insurance_deduction
- other_deductions
- net_salary

Each payroll record must include:

- payroll_id
- employee_id
- payroll_period
- base_salary
- total_allowances
- total_overtime
- total_bonus
- total_deductions
- gross_salary
- net_salary
- payroll_status
- payment_date

Rules:

1. Payroll must be related to employee employment status.
2. Employees hired mid-month must receive appropriate prorated salaries if applicable.
3. Resigned employees must not receive full-month salary after termination.
4. Approved overtime must affect overtime payment.
5. Unapproved overtime must not be paid.
6. Payroll calculations must be mathematically consistent.
7. Generate payslip references.
8. Include payroll approval history.

Do not generate random net salary values independently. Calculate them from the salary components.

---

## 10. PERFORMANCE AND KPI DATA

Generate monthly performance records for employees.

Create different performance profiles:

- High performer.
- Consistent performer.
- Average performer.
- Declining performer.
- Improving performer.
- New employee without sufficient history.

KPI examples for retail:

- sales_target_achievement
- customer_service_score
- transaction_volume
- productivity_score
- attendance_score
- inventory_accuracy
- task_completion_rate
- quality_score

Each record must include:

- performance_id
- employee_id
- branch_id
- evaluation_period
- kpi_id
- target_value
- actual_value
- achievement_percentage
- evaluation_score
- reviewer_id
- evaluation_status

Important:

Do not calculate employee performance solely from attendance.

Consider job position, workload, sales volume, customer traffic, shift duration, branch conditions, and opportunity differences.

---

## 11. RECRUITMENT AND EMPLOYEE LIFECYCLE

Generate:

- Job openings.
- Candidates.
- Applications.
- Interview schedules.
- Recruitment statuses.
- Hiring decisions.
- Onboarding tasks.
- Employee contract history.
- Employee transfers.
- Promotions.
- Resignations.

Ensure hired candidates can be connected to employee records.

---

## 12. FINANCE DATA

Generate one year of financial records.

Include:

- Branch budgets.
- Department budgets.
- Operational expenses.
- Employee reimbursements.
- Purchase requests.
- Vendor payments.
- Expense approvals.
- Financial transactions.

Fields must include transaction IDs, references, dates, categories, amounts, branches, departments, statuses, and approvers.

Ensure financial totals are consistent with their detailed records.

---

## 13. OPERATIONAL DATA — RETAIL

Generate realistic retail operational datasets:

- Daily sales.
- Sales transactions.
- Sales transaction details.
- Products.
- Product categories.
- Inventory items.
- Inventory balances.
- Inventory movements.
- Stock adjustments.
- Purchase orders.
- Suppliers.
- Operational tasks.
- Equipment and assets.

Generate variations in sales demand by:

- Branch.
- Day of week.
- Month.
- Holiday.
- Seasonal periods.
- Promotion periods.

Sales volume should influence workforce demand.

For example, branches with higher transaction volumes should generally require more operational staffing, while allowing realistic exceptions.

---

## 14. DATA SCIENCE DATASETS

Create dedicated datasets for analytics and machine learning.

### 14.1 Workforce Demand Forecasting

Create historical features:

- date
- branch_id
- day_of_week
- month
- is_weekend
- is_holiday
- daily_sales
- transaction_count
- customer_volume
- scheduled_employee_count
- actual_employee_count
- absent_employee_count
- overtime_hours
- workload_index
- target_staff_required

Generate enough historical records for each branch across the entire year.

### 14.2 Employee Attrition Analysis

Create a dataset for attrition experiments:

- employee_id
- tenure_months
- department_id
- job_level
- salary_band
- promotion_history
- training_hours
- overtime_average
- absence_rate
- performance_trend
- transfer_count
- employment_status
- attrition_label

The attrition label must be derived consistently from synthetic employment events.

Do not use sensitive personal characteristics as predictors of attrition.

### 14.3 Attendance Anomaly Detection

Generate:

- employee_id
- attendance_date
- scheduled_hours
- actual_hours
- late_minutes
- early_leave_minutes
- attendance_pattern
- anomaly_label
- anomaly_reason

Include normal and unusual patterns.

Anomaly labels are synthetic examples, not proof of misconduct or fraud.

### 14.4 Payroll Anomaly Detection

Generate:

- employee_id
- payroll_period
- base_salary
- overtime_hours
- overtime_payment
- allowance_total
- deduction_total
- net_salary
- historical_salary_average
- anomaly_label
- anomaly_reason

Include unusual overtime, duplicated allowances, inconsistent deductions, and unexpected payroll changes.

### 14.5 Branch Performance Analysis

Generate monthly branch-level features:

- branch_id
- month
- total_employees
- scheduled_hours
- actual_working_hours
- sales_total
- transaction_count
- absence_rate
- overtime_hours
- labor_cost
- sales_per_employee
- productivity_index
- customer_service_score

---

## 15. RBAC AND USER DATA

Generate:

- users
- roles
- permissions
- role_permissions
- user_data_scopes
- audit_logs

Include roles:

- platform_superadmin
- tenant_superadmin
- hr_admin
- hr_staff
- finance_admin
- finance_staff
- branch_manager
- department_manager
- supervisor
- employee

Use permission names following:

`module.resource.action`

Examples:

- hr.employee.view
- hr.employee.create
- hr.employee.update
- finance.payroll.view
- finance.payroll.approve
- operations.inventory.manage
- analytics.dashboard.view

Data scopes must support:

- tenant
- company
- branch
- department
- assigned_records

Never create cross-tenant access.

---

## 16. DOCUMENTS AND WORKFLOW

Generate:

- document_metadata
- workflow_definitions
- workflow_instances
- workflow_approvals
- notification_logs
- audit_logs

Include realistic approval workflows for:

- Leave requests.
- Overtime.
- Payroll.
- Reimbursements.
- Purchase requests.
- Employee changes.

Use consistent status transitions and approver references.

---

## 17. CSV OUTPUT REQUIREMENTS

Generate separate CSV files for every logical entity.

Do not put all data into a single CSV.

Recommended folder structure:

workforce360_dummy_dataset/

    01_organization/
    02_employees/
    03_users_and_rbac/
    04_hr/
    05_attendance/
    06_payroll/
    07_finance/
    08_operations/
    09_sales/
    10_performance/
    11_recruitment/
    12_documents_and_workflows/
    13_data_science/
    14_audit_and_integrations/

Include:

- README.md
- data_dictionary.csv
- relationship_mapping.csv
- dataset_validation_report.csv
- generation_summary.csv

CSV standards:

- UTF-8 encoding.
- UTF-8 BOM if required for Excel compatibility.
- Comma delimiter.
- First row contains column names.
- ISO 8601 dates.
- Consistent decimal notation.
- Consistent null representation.
- No merged cells.
- No manually inserted totals.
- Stable primary and foreign keys.

---

## 18. DATA RELATIONSHIP AND VALIDATION

All generated files must be relationally consistent.

Validate:

1. Every employee ID referenced in another CSV exists.
2. Every branch ID exists.
3. Every department ID exists.
4. Every position ID exists.
5. Every manager ID references a valid employee.
6. Attendance dates respect employment dates.
7. Approved leaves are reflected in attendance.
8. Shift schedules do not overlap.
9. Approved overtime is reflected in payroll.
10. Payroll arithmetic is correct.
11. Transactions reference valid branches and products.
12. Workflow approvers reference valid users.
13. No duplicate primary keys.
14. No unintended duplicate business records.
15. No invalid date ranges.
16. No negative values where prohibited.
17. No records outside the defined dataset period unless explicitly justified.

Generate a validation report with:

- file_name
- total_rows
- valid_rows
- invalid_rows
- duplicate_rows
- missing_foreign_keys
- validation_status

Do not claim the dataset is complete until validation has been performed.

---

## 19. DATA SCIENCE QUALITY REQUIREMENTS

Make the synthetic data useful for machine learning.

Avoid:
- Identical random distributions across all employees.
- Completely random labels unrelated to features.
- Perfectly linear relationships.
- Unrealistically clean attendance.
- Identical salary structures for all positions.
- Artificially perfect correlations.
- Data leakage between features and prediction targets.

Create realistic relationships with noise.

For example:

- Sales volume influences workforce demand.
- Shift schedules influence attendance opportunities.
- Approved leave influences expected attendance.
- Overtime contributes to payroll.
- Tenure and employment events influence attrition labels.
- Branch traffic influences productivity measurements.

Provide a clear distinction between:
- Raw historical data.
- Cleaned analytical data.
- Feature datasets.
- Training labels.
- Demonstration predictions.

If a prediction dataset is generated without actually training a model, clearly label it as synthetic demonstration output.

Do not represent simulated predictions as real model results.

---

## 20. GENERATION PROCESS

Use Python and appropriate libraries such as:

- pandas
- numpy
- faker
- datetime
- random
- pathlib
- zipfile

Build a reproducible data generation pipeline.

Use a fixed random seed so that the dataset can be regenerated consistently.

Use separate generator functions for:
- Organization.
- Employees.
- Attendance.
- Schedules.
- Leave.
- Overtime.
- Payroll.
- Finance.
- Operations.
- Sales.
- Performance.
- Data Science.

Generate master data first, followed by dependent transactional data.

Do not manually create unrelated CSV files with inconsistent IDs.

---

## 21. FINAL DELIVERABLES

Create the following files:

1. `Workforce360_Dummy_Dataset.zip`
2. All CSV files organized into folders.
3. `README.md` explaining the dataset.
4. `data_dictionary.csv` describing every column.
5. `relationship_mapping.csv` documenting primary and foreign key relationships.
6. `dataset_validation_report.csv` containing validation results.
7. `generation_summary.csv` showing row counts and date coverage.

The ZIP must contain all generated files.

Before finishing:

- Check that the ZIP can be opened.
- Check that every expected CSV exists.
- Check that the attendance period covers the entire year.
- Check that at least 1,000 employees exist.
- Check that employee relationships are valid.
- Check that payroll calculations are correct.
- Check that the validation report has no unresolved critical errors.

Finally, provide the download link and a concise summary of:
- Total employees.
- Total CSV files.
- Total records.
- Attendance date coverage.
- Payroll date coverage.
- Number of branches.
- Number of departments.
- Data Science datasets included.
- Validation results.

**IMPORTANT: Do not stop after writing a plan or sample CSV. Actually generate the complete dataset, save the CSV files, validate them, and package everything into a downloadable ZIP.**