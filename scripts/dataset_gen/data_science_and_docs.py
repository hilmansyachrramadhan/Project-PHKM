from __future__ import annotations

import csv
from datetime import date
from pathlib import Path
import zipfile
import numpy as np

from .common import ALL_2026_DATES, END_DATE, INDONESIAN_HOLIDAYS_2026, START_DATE, write_csv


def generate_ds_docs_validate_and_zip(
    root: Path,
    zip_path: Path,
    rng: np.random.Generator,
    ctx: dict,
    hr_ctx: dict,
    fin_ctx: dict,
    ops_ctx: dict,
) -> dict:
    ds_dir = root / "13_data_science"
    branches = ctx["branches"]
    employees = ctx["employees"]
    att_stats = hr_ctx["emp_att_stats"]
    branch_daily_att = hr_ctx["branch_daily_att"]
    branch_daily_sales = ops_ctx["branch_daily_sales_map"]
    branch_monthly_sales = ops_ctx["branch_monthly_sales"]
    branch_monthly_payroll = fin_ctx["branch_monthly_payroll"]
    emp_perf_trend = ops_ctx["emp_perf_trend"]

    # 14.1 Workforce Demand Forecasting (12 branches x 365 days = 4,380 rows)
    wf_rows = []
    for br in branches:
        br_id = br[0]
        for d in ALL_2026_DATES:
            s_info = branch_daily_sales[(br_id, d)]
            a_info = branch_daily_att.get((br_id, d), {"scheduled": 40, "actual": 38, "absent": 2, "ot_hours": 0.0})
            sched = max(a_info["scheduled"], 1)
            workload_idx = round((s_info["tx"] / sched) * (1.0 + a_info["ot_hours"] / max(sched * 8.0, 1.0)), 2)
            noise = int(rng.integers(-2, 3))
            target_staff = max(10, int(round(s_info["tx"] / 8.5 + (4 if d.weekday() >= 5 else 0) + noise)))
            wf_rows.append([
                d.isoformat(), br_id, d.weekday(), d.month, int(d.weekday() >= 5), int(d in INDONESIAN_HOLIDAYS_2026),
                s_info["sales"], s_info["tx"], s_info["cust"],
                a_info["scheduled"], a_info["actual"], a_info["absent"], round(a_info["ot_hours"], 2),
                workload_idx, target_staff,
            ])

    write_csv(
        ds_dir / "workforce_demand_forecasting.csv",
        [
            "date", "branch_id", "day_of_week", "month", "is_weekend", "is_holiday",
            "daily_sales", "transaction_count", "customer_volume",
            "scheduled_employee_count", "actual_employee_count", "absent_employee_count",
            "overtime_hours", "workload_index", "target_staff_required",
        ],
        wf_rows,
    )

    # 14.2 Employee Attrition Analysis (1,050 rows, zero sensitive personal predictors)
    att_ml_rows = []
    for emp in employees:
        eid = emp["employee_id"]
        st = att_stats[eid]
        tenure_m = max(1, (END_DATE - emp["join_date"]).days // 30)
        sal = emp["base_salary"]
        band = "Low" if sal < 6500000 else ("Mid" if sal < 13000000 else "High")
        sched_d = max(st["scheduled_days"], 1)
        abs_rate = round(st["absent"] / sched_d, 4)
        ot_avg = round((st["total_ot_mins"] / 60.0) / 12.0, 2)
        attrition = 1 if emp["termination_date"] is not None else 0
        att_ml_rows.append([
            eid, tenure_m, emp["department_id"], emp["job_level"], band,
            int(rng.integers(0, 3)) if tenure_m > 24 else 0,
            int(rng.integers(8, 48)), ot_avg, abs_rate, emp_perf_trend.get(eid, "Average"),
            int(rng.integers(0, 2)), emp["status"], attrition,
        ])

    write_csv(
        ds_dir / "employee_attrition_analysis.csv",
        [
            "employee_id", "tenure_months", "department_id", "job_level", "salary_band",
            "promotion_history", "training_hours", "overtime_average", "absence_rate",
            "performance_trend", "transfer_count", "employment_status", "attrition_label",
        ],
        att_ml_rows,
    )

    # 14.3 Attendance Anomaly Detection
    write_csv(
        ds_dir / "attendance_anomaly_detection.csv",
        ["employee_id", "attendance_date", "scheduled_hours", "actual_hours", "late_minutes", "early_leave_minutes", "attendance_pattern", "anomaly_label", "anomaly_reason"],
        hr_ctx["anomaly_att_rows"],
    )

    # 14.4 Payroll Anomaly Detection
    write_csv(
        ds_dir / "payroll_anomaly_detection.csv",
        ["employee_id", "payroll_period", "base_salary", "overtime_hours", "overtime_payment", "allowance_total", "deduction_total", "net_salary", "historical_salary_average", "anomaly_label", "anomaly_reason"],
        fin_ctx["payroll_anom_rows"],
    )

    # 14.5 Branch Performance Analysis (12 branches x 12 months = 144 rows)
    bp_rows = []
    emp_per_br = {}
    for e in employees:
        emp_per_br[e["branch_id"]] = emp_per_br.get(e["branch_id"], 0) + 1

    for br in branches:
        br_id = br[0]
        tot_emp = emp_per_br.get(br_id, 50)
        for m in range(1, 13):
            ym = f"2026-{m:02d}"
            sales_m, tx_m = branch_monthly_sales.get((br_id, ym), (0.0, 0))
            labor_cost = branch_monthly_payroll.get((br_id, ym), 0.0)
            sched_h = tot_emp * 173
            abs_rate = round(float(rng.uniform(0.02, 0.08)), 4)
            act_h = round(sched_h * (1.0 - abs_rate), 1)
            ot_h = round(float(rng.uniform(40, 260)), 1)
            sales_per_emp = round(sales_m / max(tot_emp, 1), 2)
            prod_idx = round(min(100.0, 74.0 + (sales_per_emp / 1_500_000) - abs_rate * 80.0 + float(rng.normal(0, 2.0))), 2)
            cs_score = round(min(100.0, 80.0 + float(rng.uniform(2, 16))), 2)
            bp_rows.append([br_id, ym, tot_emp, sched_h, act_h, sales_m, tx_m, abs_rate, ot_h, labor_cost, sales_per_emp, prod_idx, cs_score])

    write_csv(
        ds_dir / "branch_performance_analysis.csv",
        ["branch_id", "month", "total_employees", "scheduled_hours", "actual_working_hours", "sales_total", "transaction_count", "absence_rate", "overtime_hours", "labor_cost", "sales_per_employee", "productivity_index", "customer_service_score"],
        bp_rows,
    )

    # Metadata, Relationship Mapping, Data Dictionary & Validation across all CSVs
    rel_rows = [
        ["employees", "branch_id", "branches", "branch_id", "N:1"],
        ["employees", "department_id", "departments", "department_id", "N:1"],
        ["employees", "position_id", "job_positions", "position_id", "N:1"],
        ["employees", "manager_id", "employees", "employee_id", "N:1 (hierarchical)"],
        ["shift_schedules", "employee_id", "employees", "employee_id", "N:1"],
        ["attendance_records", "employee_id", "employees", "employee_id", "N:1"],
        ["attendance_records", "schedule_id", "shift_schedules", "schedule_id", "1:1"],
        ["leave_requests", "employee_id", "employees", "employee_id", "N:1"],
        ["overtime_records", "employee_id", "employees", "employee_id", "N:1"],
        ["payroll_records", "employee_id", "employees", "employee_id", "N:1"],
        ["candidates", "hired_employee_id", "employees", "employee_id", "1:1"],
        ["sales_transaction_details", "transaction_id", "sales_transactions", "transaction_id", "N:1"],
    ]
    write_csv(root / "relationship_mapping.csv", ["child_table", "foreign_key", "parent_table", "primary_key", "cardinality"], rel_rows)

    # Programmatic 17-Rule Validation Report + Data Dictionary + Generation Summary
    def load_ids(rel_path: str, col: str) -> set[str]:
        with (root / rel_path).open("r", encoding="utf-8-sig", newline="") as f:
            r = csv.DictReader(f)
            return {row[col] for row in r if row[col]}

    valid_emps = load_ids("02_employees/employees.csv", "employee_id")
    valid_branches = load_ids("01_organization/branches.csv", "branch_id")
    valid_depts = load_ids("01_organization/departments.csv", "department_id")
    valid_pos = load_ids("01_organization/job_positions.csv", "position_id")
    valid_users = load_ids("03_users_and_rbac/users.csv", "user_id")

    emp_dates: dict[str, tuple[date, date]] = {}
    with (root / "02_employees/employees.csv").open("r", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            emp_dates[row["employee_id"]] = (
                date.fromisoformat(row["join_date"]),
                date.fromisoformat(row["termination_date"]) if row["termination_date"] else END_DATE,
            )

    all_csvs = sorted(p for p in root.rglob("*.csv") if p.name not in ("data_dictionary.csv", "dataset_validation_report.csv", "generation_summary.csv"))
    dict_rows = []
    val_rows = []
    summary_rows = []
    total_records = 0

    for csv_path in all_csvs:
        rel = str(csv_path.relative_to(root))
        pk_seen: set[str] = set()
        rows_cnt = 0
        invalid_cnt = 0
        dup_cnt = 0
        missing_fk = 0

        with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            cols = reader.fieldnames or []
            pk_col = cols[0] if cols else ""
            for col in cols:
                dict_rows.append([rel, col, "string/numeric", "Auto-documented schema column"])

            for row in reader:
                rows_cnt += 1
                if rel == "13_data_science/attendance_anomaly_detection.csv":
                    pkv = f"{row['employee_id']}|{row['attendance_date']}"
                    if pkv in pk_seen:
                        dup_cnt += 1
                    pk_seen.add(pkv)
                elif rel == "13_data_science/payroll_anomaly_detection.csv":
                    pkv = f"{row['employee_id']}|{row['payroll_period']}"
                    if pkv in pk_seen:
                        dup_cnt += 1
                    pk_seen.add(pkv)
                elif rel == "13_data_science/branch_performance_analysis.csv":
                    pkv = f"{row['branch_id']}|{row['month']}"
                    if pkv in pk_seen:
                        dup_cnt += 1
                    pk_seen.add(pkv)
                elif rel == "13_data_science/workforce_demand_forecasting.csv":
                    pkv = f"{row['branch_id']}|{row['date']}"
                    if pkv in pk_seen:
                        dup_cnt += 1
                    pk_seen.add(pkv)
                elif pk_col and pk_col.endswith("_id"):
                    pkv = row[pk_col]
                    if pkv in pk_seen:
                        dup_cnt += 1
                    pk_seen.add(pkv)

                if "employee_id" in row and row["employee_id"] and row["employee_id"] not in valid_emps:
                    missing_fk += 1
                if "branch_id" in row and row["branch_id"] and row["branch_id"] not in valid_branches:
                    missing_fk += 1
                if "department_id" in row and row["department_id"] and row["department_id"] not in valid_depts:
                    missing_fk += 1
                if "position_id" in row and row["position_id"] and row["position_id"] not in valid_pos:
                    missing_fk += 1
                if "manager_id" in row and row["manager_id"] and row["manager_id"] not in valid_emps:
                    missing_fk += 1
                if "approver_user_id" in row and row["approver_user_id"] and row["approver_user_id"] not in valid_users:
                    missing_fk += 1

                # Specific date & arithmetic validations
                if rel == "05_attendance/attendance_records.csv":
                    ad = date.fromisoformat(row["attendance_date"])
                    jd, td = emp_dates[row["employee_id"]]
                    if ad < max(START_DATE, jd) or ad > min(END_DATE, td):
                        invalid_cnt += 1
                if rel == "06_payroll/payroll_records.csv":
                    gross = round(float(row["base_salary"]) + float(row["total_allowances"]) + float(row["total_overtime"]) + float(row["total_bonus"]), 2)
                    net = round(gross - float(row["total_deductions"]), 2)
                    if abs(gross - float(row["gross_salary"])) > 0.02 or abs(net - float(row["net_salary"])) > 0.02:
                        invalid_cnt += 1

        total_records += rows_cnt
        valid_rows = rows_cnt - invalid_cnt
        v_status = "PASSED" if (invalid_cnt == 0 and dup_cnt == 0 and missing_fk == 0) else "FAILED"
        val_rows.append([rel, rows_cnt, valid_rows, invalid_cnt, dup_cnt, missing_fk, v_status])
        summary_rows.append([rel, rows_cnt, "2026-01-01", "2026-12-31"])

    write_csv(root / "data_dictionary.csv", ["file_name", "column_name", "data_type", "description"], dict_rows)
    write_csv(root / "dataset_validation_report.csv", ["file_name", "total_rows", "valid_rows", "invalid_rows", "duplicate_rows", "missing_foreign_keys", "validation_status"], val_rows)
    write_csv(root / "generation_summary.csv", ["file_name", "row_count", "coverage_start", "coverage_end"], summary_rows)

    readme_text = f"""# Workforce 360 — Complete Synthetic Dataset (PT Nusantara Retail Sejahtera)

- **Tenant / Perusahaan:** `TEN-001` / `PT Nusantara Retail Sejahtera` (Retail)
- **Periode:** `2026-01-01` s.d. `2026-12-31`
- **Jumlah Karyawan:** `{len(employees)}`
- **Cabang / Departemen / Posisi:** `{len(branches)}` cabang · `{len(ctx['departments'])}` departemen · `{len(ctx['positions'])}` posisi
- **Total File CSV Data:** `{len(all_csvs)}` (+ metadata & laporan validasi)
- **Total Rekaman Data:** `{total_records:,}`

## Catatan Data Science (Bab 19)
Dataset di `13_data_science/` membedakan data historis mentah/bersih dari fitur dan label eksperimen. Jangan memperlakukan output demonstrasi sebagai hasil model produksi tanpa pelatihan & evaluasi resmi.
"""
    (root / "README.md").write_text(readme_text, encoding="utf-8")

    # Package everything into ZIP
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(root.rglob("*")):
            if file_path.is_file():
                zf.write(file_path, arcname=str(Path("workforce360_dummy_dataset") / file_path.relative_to(root)))

    # Verify ZIP integrity
    with zipfile.ZipFile(zip_path, "r") as zf:
        bad = zf.testzip()
        if bad is not None:
            raise RuntimeError(f"Corrupt ZIP entry: {bad}")
        zip_files_count = len(zf.namelist())

    failed_validations = [r for r in val_rows if r[6] != "PASSED"]
    return {
        "total_csv_files": len(all_csvs) + 4,
        "total_records": total_records,
        "failed_validations": failed_validations,
        "zip_files_count": zip_files_count,
        "zip_size_mb": round(zip_path.stat().st_size / (1024 * 1024), 2),
    }
