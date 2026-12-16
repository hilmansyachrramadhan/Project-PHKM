from __future__ import annotations

import calendar
from datetime import date
from pathlib import Path
import numpy as np

from .common import write_csv


def generate_payroll_and_finance(root: Path, rng: np.random.Generator, ctx: dict, hr_ctx: dict) -> dict:
    employees = ctx["employees"]
    comp_map = ctx["comp_structures"]
    ot_monthly = hr_ctx["ot_monthly_paid"]
    att_stats = hr_ctx["emp_att_stats"]
    finance_users = [u[0] for u in ctx["users"] if u[5] in ("ROL-05", "ROL-06")] or ["USR-0001"]

    payroll_rows = []
    approval_rows = []
    payroll_anom_rows = []
    branch_monthly_payroll: dict[tuple[str, str], float] = {}
    emp_avg_salary: dict[str, list[float]] = {}

    pay_idx = 1
    for month in range(1, 13):
        ym = f"2026-{month:02d}"
        last_day = calendar.monthrange(2026, month)[1]
        m_start = date(2026, month, 1)
        m_end = date(2026, month, last_day)
        pay_date = date(2026, month, 25).isoformat()

        run_id = f"PR-2026-{month:02d}"
        prep_u = finance_users[0]
        appr_u = finance_users[-1] if len(finance_users) > 1 else finance_users[0]
        approval_rows.append([f"PAPR-{month:02d}", run_id, ym, prep_u, appr_u, date(2026, month, 22).isoformat(), date(2026, month, 23).isoformat(), "approved", "Validasi payroll bulanan selesai"])

        for emp in employees:
            j_dt = emp["join_date"]
            t_dt = emp["termination_date"]
            if j_dt > m_end:
                continue
            if t_dt is not None and t_dt < m_start:
                continue

            active_start = max(m_start, j_dt)
            active_end = min(m_end, t_dt or m_end)
            active_days = (active_end - active_start).days + 1
            prorate = round(active_days / last_day, 4)

            comp = comp_map[emp["job_level"]]
            base = round(emp["base_salary"] * prorate, 2)
            pos_allow = round(comp[2] * prorate, 2)
            trans_allow = round(comp[3] * prorate, 2)
            meal_allow = round(comp[4] * prorate, 2)
            att_inc = round((comp[5] if att_stats[emp["employee_id"]]["absent"] <= 5 else 0) * prorate, 2)

            thr = round(emp["base_salary"] if month == 3 else 0.0, 2)  # Holiday allowance Lebaran Mar 2026
            perf_bonus = round(emp["base_salary"] * float(rng.choice([0.0, 0.1, 0.2], p=[0.75, 0.20, 0.05])), 2) if month in (6, 12) else 0.0
            _, ot_pay = ot_monthly.get((emp["employee_id"], ym), (0.0, 0.0))
            ot_pay = round(ot_pay, 2)

            total_allow = round(pos_allow + trans_allow + meal_allow + att_inc + thr, 2)
            total_bonus = round(perf_bonus, 2)
            gross = round(base + total_allow + ot_pay + total_bonus, 2)

            tax_ded = round(gross * (0.05 if gross > 6000000 else 0.015), 2)
            soc_sec = round(base * 0.02, 2)
            ins_ded = round(base * 0.01, 2)
            other_ded = 0.0

            # Inject ~1.5% realistic payroll anomalies for ML anomaly detection dataset
            anom_flag = 0
            anom_reason = "Normal"
            if pay_idx % 73 == 0:
                total_allow = round(total_allow + 750000, 2)
                gross = round(base + total_allow + ot_pay + total_bonus, 2)
                anom_flag = 1
                anom_reason = "Duplikasi komponen tunjangan"
            elif ot_pay > base * 0.35:
                anom_flag = 1
                anom_reason = "Lonjakan pembayaran lembur >35% gaji pokok"

            total_ded = round(tax_ded + soc_sec + ins_ded + other_ded, 2)
            net = round(gross - total_ded, 2)

            payroll_rows.append([
                f"PAY-{pay_idx:06d}", emp["employee_id"], ym,
                base, pos_allow, trans_allow, meal_allow, att_inc, perf_bonus, ot_pay, thr,
                tax_ded, soc_sec, ins_ded, other_ded,
                total_allow, ot_pay, total_bonus, total_ded, gross, net,
                "paid", pay_date, f"SLP-{ym}-{emp['employee_id']}",
            ])

            branch_monthly_payroll[(emp["branch_id"], ym)] = round(branch_monthly_payroll.get((emp["branch_id"], ym), 0.0) + gross, 2)
            emp_avg_salary.setdefault(emp["employee_id"], []).append(net)

            if anom_flag == 1 or (pay_idx % 45 == 0):
                hist_avg = round(float(np.mean(emp_avg_salary[emp["employee_id"]])), 2)
                ot_hrs, _ = ot_monthly.get((emp["employee_id"], ym), (0.0, 0.0))
                payroll_anom_rows.append([emp["employee_id"], ym, base, ot_hrs, ot_pay, total_allow, total_ded, net, hist_avg, anom_flag, anom_reason])

            pay_idx += 1

    write_csv(
        root / "06_payroll" / "payroll_records.csv",
        [
            "payroll_id", "employee_id", "payroll_period",
            "base_salary", "position_allowance", "transport_allowance", "meal_allowance",
            "attendance_incentive", "performance_bonus", "overtime_payment", "holiday_allowance",
            "tax_deduction", "social_security_deduction", "insurance_deduction", "other_deductions",
            "total_allowances", "total_overtime", "total_bonus", "total_deductions", "gross_salary", "net_salary",
            "payroll_status", "payment_date", "payslip_reference",
        ],
        payroll_rows,
    )
    write_csv(
        root / "06_payroll" / "payroll_approval_history.csv",
        ["approval_id", "payroll_run_id", "payroll_period", "prepared_by", "approved_by", "prepared_date", "approved_date", "status", "notes"],
        approval_rows,
    )

    # 07_finance
    fin_dir = root / "07_finance"
    br_budgets = []
    dept_budgets = []
    expenses_rows = []
    reimb_rows = []
    pr_rows = []
    vp_rows = []
    ft_rows = []

    for b_idx, br in enumerate(ctx["branches"], 1):
        alloc = round(float(rng.integers(18, 45)) * 100_000_000, 2)
        spent = round(alloc * float(rng.uniform(0.68, 0.96)), 2)
        br_budgets.append([f"BGT-BR-{b_idx:03d}", br[0], 2026, alloc, spent, round(alloc - spent, 2), "active"])

    for d_idx, dp in enumerate(ctx["departments"], 1):
        alloc = round(float(rng.integers(10, 35)) * 100_000_000, 2)
        spent = round(alloc * float(rng.uniform(0.65, 0.95)), 2)
        dept_budgets.append([f"BGT-DP-{d_idx:03d}", dp[0], 2026, alloc, spent, round(alloc - spent, 2), "active"])

    exp_cats = ["Utilitas Toko", "Pemeliharaan POS & IT", "Perlengkapan Display", "Keamanan & Kebersihan", "Promosi Lokal"]
    for i in range(1, 361):
        br = ctx["branches"][int(rng.integers(0, len(ctx["branches"])))]
        dp = ctx["departments"][int(rng.integers(0, len(ctx["departments"])))]
        m = ((i - 1) % 12) + 1
        d_str = date(2026, m, int(rng.integers(1, 28))).isoformat()
        amt = round(float(rng.integers(5, 85)) * 100_000, 2)
        st = str(rng.choice(["paid", "approved", "submitted", "rejected"], p=[0.65, 0.15, 0.12, 0.08]))
        eid = f"EXP-2026-{i:04d}"
        expenses_rows.append([eid, f"REF-EXP-{i:04d}", d_str, exp_cats[i % len(exp_cats)], amt, br[0], dp[0], st, finance_users[0]])
        if st == "paid":
            ft_rows.append([f"FTX-EXP-{i:04d}", eid, d_str, "expense", amt, br[0], dp[0], "posted"])

    for i in range(1, 241):
        emp = employees[int(rng.integers(0, len(employees)))]
        m = ((i - 1) % 12) + 1
        d_str = date(2026, m, int(rng.integers(1, 28))).isoformat()
        amt = round(float(rng.integers(15, 180)) * 10_000, 2)
        st = str(rng.choice(["paid", "approved", "pending", "rejected"], p=[0.68, 0.14, 0.10, 0.08]))
        rid = f"RMB-2026-{i:04d}"
        reimb_rows.append([rid, emp["employee_id"], emp["branch_id"], emp["department_id"], d_str, "Transport & Operasional", amt, st, finance_users[0]])
        if st == "paid":
            ft_rows.append([f"FTX-RMB-{i:04d}", rid, d_str, "reimbursement", amt, emp["branch_id"], emp["department_id"], "posted"])

    for i in range(1, 121):
        br = ctx["branches"][int(rng.integers(0, len(ctx["branches"])))]
        m = ((i - 1) % 12) + 1
        d_str = date(2026, m, int(rng.integers(1, 25))).isoformat()
        amt = round(float(rng.integers(20, 250)) * 100_000, 2)
        pr_id = f"PRQ-2026-{i:04d}"
        pr_rows.append([pr_id, br[0], "DEPT-12", d_str, "Pengadaan Perlengkapan & Stok", amt, "approved", finance_users[0]])
        vp_rows.append([f"VP-2026-{i:04d}", pr_id, f"SUP-{(i % 15) + 1:03d}", d_str, amt, "paid", finance_users[-1]])
        ft_rows.append([f"FTX-VP-{i:04d}", f"VP-2026-{i:04d}", d_str, "vendor_payment", amt, br[0], "DEPT-12", "posted"])

    write_csv(fin_dir / "branch_budgets.csv", ["budget_id", "branch_id", "fiscal_year", "allocated_amount", "actual_spent", "remaining_amount", "status"], br_budgets)
    write_csv(fin_dir / "department_budgets.csv", ["budget_id", "department_id", "fiscal_year", "allocated_amount", "actual_spent", "remaining_amount", "status"], dept_budgets)
    write_csv(fin_dir / "operational_expenses.csv", ["expense_id", "reference_no", "expense_date", "category", "amount", "branch_id", "department_id", "status", "approver_user_id"], expenses_rows)
    write_csv(fin_dir / "employee_reimbursements.csv", ["reimbursement_id", "employee_id", "branch_id", "department_id", "claim_date", "category", "amount", "status", "approver_user_id"], reimb_rows)
    write_csv(fin_dir / "purchase_requests.csv", ["purchase_request_id", "branch_id", "department_id", "request_date", "category", "amount", "status", "approver_user_id"], pr_rows)
    write_csv(fin_dir / "vendor_payments.csv", ["payment_id", "purchase_request_id", "supplier_id", "payment_date", "amount", "status", "approver_user_id"], vp_rows)
    write_csv(fin_dir / "financial_transactions.csv", ["transaction_id", "reference_id", "transaction_date", "category", "amount", "branch_id", "department_id", "status"], ft_rows)

    return {
        "payroll_count": len(payroll_rows),
        "branch_monthly_payroll": branch_monthly_payroll,
        "payroll_anom_rows": payroll_anom_rows,
        "finance_counts": {
            "branch_budgets": len(br_budgets),
            "department_budgets": len(dept_budgets),
            "expenses": len(expenses_rows),
            "reimbursements": len(reimb_rows),
            "purchase_requests": len(pr_rows),
            "vendor_payments": len(vp_rows),
            "financial_transactions": len(ft_rows),
        },
    }
