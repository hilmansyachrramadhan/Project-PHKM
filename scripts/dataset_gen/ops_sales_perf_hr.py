from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path
import numpy as np
from faker import Faker

from .common import ALL_2026_DATES, INDONESIAN_HOLIDAYS_2026, write_csv


def generate_ops_sales_perf_recruitment(root: Path, rng: np.random.Generator, fake: Faker, ctx: dict, hr_ctx: dict) -> dict:
    branches = ctx["branches"]
    employees = ctx["employees"]
    att_stats = hr_ctx["emp_att_stats"]
    approvers = [u[0] for u in ctx["users"] if u[5] in ("ROL-01", "ROL-02", "ROL-03", "ROL-07")] or ["USR-0001"]

    # 08_operations
    ops_dir = root / "08_operations"
    suppliers = [[f"SUP-{i:03d}", f"PT Pemasok Nusantara {i}", "Jakarta", "active"] for i in range(1, 16)]
    categories = [
        ["CAT-01", "Kebutuhan Pokok & Minuman"],
        ["CAT-02", "Perawatan Pribadi"],
        ["CAT-03", "Elektronik & Aksesoris"],
        ["CAT-04", "Pakaian & Gaya Hidup"],
        ["CAT-05", "Peralatan Rumah Tangga"],
    ]
    products = []
    inv_items = []
    for i in range(1, 51):
        pid = f"PRD-{i:04d}"
        cat = categories[(i - 1) % len(categories)][0]
        price = int(rng.choice([15000, 29000, 45000, 85000, 149000, 299000, 499000]))
        products.append([pid, cat, f"Produk Retail {i:02d}", price, round(price * 0.68, 2), f"SUP-{((i - 1) % 15) + 1:03d}"])
        inv_items.append([f"INV-{i:04d}", pid, f"SKU-NRS-{i:04d}", 25, "pcs"])

    inv_balances = []
    inv_movements = []
    stock_adj = []
    po_rows = []
    tasks = []
    assets = []

    mov_idx = 1
    for b_idx, br in enumerate(branches):
        for p_idx in range(1, 21):
            qty = int(rng.integers(30, 350))
            inv_balances.append([f"BAL-{br[0]}-{p_idx:03d}", br[0], f"INV-{p_idx:04d}", qty, "2026-12-31"])
            inv_movements.append([f"MOV-{mov_idx:05d}", br[0], f"INV-{p_idx:04d}", "2026-12-10", "inbound_po", int(rng.integers(10, 60)), "Restock rutin"])
            mov_idx += 1
        stock_adj.append([f"ADJ-{b_idx+1:03d}", br[0], "INV-0001", "2026-11-20", -2, "Stock opname akhir bulan", approvers[0]])
        po_rows.append([f"PO-2026-{b_idx+1:03d}", br[0], f"SUP-{(b_idx % 15) + 1:03d}", "2026-12-01", round(float(rng.integers(15, 80)) * 1_000_000, 2), "received"])
        assets.append([f"AST-{b_idx+1:03d}", br[0], "POS Terminal & Scanner", "2024-06-01", "operational"])

    for i in range(1, 201):
        emp = employees[int(rng.integers(0, len(employees)))]
        tasks.append([f"TSK-{i:04d}", emp["branch_id"], emp["employee_id"], "Audit Display & Stok Harian", "2026-12-15", str(rng.choice(["completed", "in_progress", "pending"], p=[0.75, 0.15, 0.10]))])

    write_csv(ops_dir / "suppliers.csv", ["supplier_id", "supplier_name", "city", "status"], suppliers)
    write_csv(ops_dir / "product_categories.csv", ["category_id", "category_name"], categories)
    write_csv(ops_dir / "products.csv", ["product_id", "category_id", "product_name", "unit_price", "unit_cost", "supplier_id"], products)
    write_csv(ops_dir / "inventory_items.csv", ["inventory_item_id", "product_id", "sku", "reorder_point", "unit"], inv_items)
    write_csv(ops_dir / "inventory_balances.csv", ["balance_id", "branch_id", "inventory_item_id", "quantity_on_hand", "as_of_date"], inv_balances)
    write_csv(ops_dir / "inventory_movements.csv", ["movement_id", "branch_id", "inventory_item_id", "movement_date", "movement_type", "quantity_delta", "notes"], inv_movements)
    write_csv(ops_dir / "stock_adjustments.csv", ["adjustment_id", "branch_id", "inventory_item_id", "adjustment_date", "quantity_delta", "reason", "approved_by"], stock_adj)
    write_csv(ops_dir / "purchase_orders.csv", ["po_id", "branch_id", "supplier_id", "order_date", "total_amount", "status"], po_rows)
    write_csv(ops_dir / "operational_tasks.csv", ["task_id", "branch_id", "assigned_employee_id", "title", "due_date", "status"], tasks)
    write_csv(ops_dir / "equipment_assets.csv", ["asset_id", "branch_id", "asset_name", "acquired_date", "status"], assets)

    # 09_sales — 365 days x 12 branches = 4,380 daily_sales + sample sales_transactions & details
    sales_dir = root / "09_sales"
    daily_sales_rows = []
    branch_daily_sales_map: dict[tuple[str, date], dict] = {}
    branch_monthly_sales: dict[tuple[str, str], tuple[float, int]] = {}

    for b_idx, br in enumerate(branches):
        br_id = br[0]
        base_daily_tx = 220 + (12 - b_idx) * 28
        for d in ALL_2026_DATES:
            is_wknd = d.weekday() >= 5
            is_hol = d in INDONESIAN_HOLIDAYS_2026
            is_promo = (d.day in (1, 2, 25, 26, 27)) or (d.month in (3, 12))
            mult = 1.0 + (0.28 if is_wknd else 0.0) + (0.22 if is_hol else 0.0) + (0.15 if is_promo else 0.0)
            tx_cnt = max(60, int(round(base_daily_tx * mult * float(rng.uniform(0.88, 1.14)))))
            avg_basket = float(rng.uniform(115000, 165000))
            rev = round(tx_cnt * avg_basket, 2)
            cust_vol = int(round(tx_cnt * float(rng.uniform(1.15, 1.40))))
            daily_sales_rows.append([f"SLS-{br_id}-{d.strftime('%Y%m%d')}", br_id, d.isoformat(), tx_cnt, cust_vol, rev, int(is_promo)])
            branch_daily_sales_map[(br_id, d)] = {"sales": rev, "tx": tx_cnt, "cust": cust_vol}
            ym = d.strftime("%Y-%m")
            ps, pt = branch_monthly_sales.get((br_id, ym), (0.0, 0))
            branch_monthly_sales[(br_id, ym)] = (round(ps + rev, 2), pt + tx_cnt)

    tx_rows = []
    tx_detail_rows = []
    for i in range(1, 1501):
        br = branches[int(rng.integers(0, len(branches)))]
        d = ALL_2026_DATES[int(rng.integers(0, 365))]
        prod = products[int(rng.integers(0, len(products)))]
        qty = int(rng.integers(1, 5))
        total = round(prod[3] * qty, 2)
        tx_id = f"TRX-2026-{i:05d}"
        tx_rows.append([tx_id, br[0], d.isoformat(), total, str(rng.choice(["QRIS", "Debit", "Cash", "Credit"]))])
        tx_detail_rows.append([f"TRXD-{i:05d}", tx_id, prod[0], qty, prod[3], total])

    write_csv(sales_dir / "daily_sales.csv", ["daily_sales_id", "branch_id", "sales_date", "transaction_count", "customer_volume", "total_sales", "is_promo"], daily_sales_rows)
    write_csv(sales_dir / "sales_transactions.csv", ["transaction_id", "branch_id", "transaction_date", "total_amount", "payment_method"], tx_rows)
    write_csv(sales_dir / "sales_transaction_details.csv", ["detail_id", "transaction_id", "product_id", "quantity", "unit_price", "line_total"], tx_detail_rows)

    # 10_performance — monthly employee performance (NOT computed solely from attendance)
    perf_dir = root / "10_performance"
    kpi_defs = [
        ["KPI-01", "sales_target_achievement", "Pencapaian Target Penjualan", "%"],
        ["KPI-02", "customer_service_score", "Skor Layanan Pelanggan", "skor"],
        ["KPI-03", "productivity_score", "Indeks Produktivitas Unit", "skor"],
        ["KPI-04", "inventory_accuracy", "Akurasi Stok & Opname", "%"],
    ]
    perf_rows = []
    perf_idx = 1
    perf_profiles = rng.choice(["High", "Consistent", "Average", "Declining", "Improving"], size=len(employees), p=[0.20, 0.35, 0.25, 0.10, 0.10])
    emp_perf_trend: dict[str, str] = {}

    for emp_i, emp in enumerate(employees):
        p_prof = str(perf_profiles[emp_i])
        emp_perf_trend[emp["employee_id"]] = p_prof
        for m in range(1, 13):
            ym = f"2026-{m:02d}"
            m_end = date(2026, m, 28)
            if emp["join_date"] > m_end or (emp["termination_date"] and emp["termination_date"] < date(2026, m, 1)):
                continue
            base_score = {"High": 92.0, "Consistent": 86.0, "Average": 79.0, "Declining": 84.0 - m * 1.1, "Improving": 75.0 + m * 1.2}[p_prof]
            actual = round(float(np.clip(base_score + float(rng.normal(0, 3.2)), 58.0, 108.0)), 2)
            kpi_id = kpi_defs[emp_i % len(kpi_defs)][0]
            perf_rows.append([f"PRF-{perf_idx:06d}", emp["employee_id"], emp["branch_id"], ym, kpi_id, 90.0, actual, round((actual / 90.0) * 100, 2), actual, emp["manager_id"] or "EMP-0001", "finalized"])
            perf_idx += 1

    write_csv(perf_dir / "kpi_definitions.csv", ["kpi_id", "kpi_code", "kpi_name", "unit"], kpi_defs)
    write_csv(perf_dir / "employee_performance.csv", ["performance_id", "employee_id", "branch_id", "evaluation_period", "kpi_id", "target_value", "actual_value", "achievement_percentage", "evaluation_score", "reviewer_id", "evaluation_status"], perf_rows)

    # 11_recruitment — openings, candidates (linked to hired 2026 employees!), applications, interviews, onboarding, contracts, transfers, promotions, resignations
    rec_dir = root / "11_recruitment"
    openings = []
    candidates = []
    apps = []
    interviews = []
    onboarding = []
    contracts = []
    transfers = []
    promotions = []
    resignations = []

    for i in range(1, 31):
        br = branches[i % len(branches)]
        openings.append([f"JOB-{i:03d}", br[0], f"POS-{((i - 1) % 30) + 1:02d}", int(rng.integers(2, 10)), "2026-02-01", "open" if i > 20 else "filled"])

    hired_2026 = [e for e in employees if e["join_date"].year == 2026][:120]
    for i, emp in enumerate(hired_2026, 1):
        cid = f"CND-{i:04d}"
        candidates.append([cid, emp["full_name"], f"cand{i}@example.net", "S1", "hired", emp["employee_id"]])
        apps.append([f"APP-{i:04d}", f"JOB-{((i - 1) % 20) + 1:03d}", cid, (emp["join_date"] - timedelta(days=20)).isoformat(), "hired"])
        interviews.append([f"INT-{i:04d}", f"APP-{i:04d}", (emp["join_date"] - timedelta(days=12)).isoformat(), approvers[0], "passed"])
        onboarding.append([f"ONB-{i:04d}", emp["employee_id"], "Orientasi POS & K3", emp["join_date"].isoformat(), "completed"])

    for i, emp in enumerate(employees, 1):
        if emp["employment_type_id"] == "ET-CONT":
            contracts.append([f"CNT-{i:04d}", emp["employee_id"], "contract", emp["join_date"].isoformat(), (emp["join_date"] + timedelta(days=365)).isoformat(), "active"])
        if emp["termination_date"] is not None:
            resignations.append([f"RSG-{len(resignations)+1:04d}", emp["employee_id"], emp["termination_date"].isoformat(), "Resign / Kontrak Selesai", "completed"])

    for i in range(1, 45):
        emp = employees[i * 10]
        transfers.append([f"TRF-{i:03d}", emp["employee_id"], emp["branch_id"], branches[(i + 1) % len(branches)][0], "2026-07-01", "Rotasi cabang"])
    for i in range(1, 35):
        emp = employees[i * 15]
        promotions.append([f"PRM-{i:03d}", emp["employee_id"], emp["job_level"], "JL-3", "2026-09-01", "Kinerja baik"])

    write_csv(rec_dir / "job_openings.csv", ["job_opening_id", "branch_id", "position_id", "headcount_needed", "opened_date", "status"], openings)
    write_csv(rec_dir / "candidates.csv", ["candidate_id", "full_name", "email", "education", "status", "hired_employee_id"], candidates)
    write_csv(rec_dir / "applications.csv", ["application_id", "job_opening_id", "candidate_id", "applied_date", "status"], apps)
    write_csv(rec_dir / "interview_schedules.csv", ["interview_id", "application_id", "interview_date", "interviewer_user_id", "result"], interviews)
    write_csv(rec_dir / "onboarding_tasks.csv", ["onboarding_id", "employee_id", "task_name", "due_date", "status"], onboarding)
    write_csv(rec_dir / "employee_contract_history.csv", ["contract_id", "employee_id", "contract_type", "start_date", "end_date", "status"], contracts)
    write_csv(rec_dir / "employee_transfers.csv", ["transfer_id", "employee_id", "from_branch_id", "to_branch_id", "effective_date", "reason"], transfers)
    write_csv(rec_dir / "promotions.csv", ["promotion_id", "employee_id", "from_level", "to_level", "effective_date", "reason"], promotions)
    write_csv(rec_dir / "resignations.csv", ["resignation_id", "employee_id", "termination_date", "reason", "status"], resignations)

    # 12_documents_and_workflows
    doc_dir = root / "12_documents_and_workflows"
    wf_defs = [
        ["WFD-01", "leave_approval", "Persetujuan Cuti", 1],
        ["WFD-02", "overtime_approval", "Persetujuan Lembur", 1],
        ["WFD-03", "payroll_approval", "Persetujuan Payroll", 2],
        ["WFD-04", "reimbursement_approval", "Persetujuan Reimbursement", 1],
        ["WFD-05", "purchase_request_approval", "Persetujuan Pengadaan", 2],
    ]
    docs = [[f"DOC-{i:04d}", employees[i]["employee_id"], "contract_pdf", f"kontrak_{employees[i]['employee_id']}.pdf", "private_storage", "2026-01-15"] for i in range(1, 101)]
    wf_inst = [[f"WFI-{i:04d}", f"WFD-{((i - 1) % 5) + 1:02d}", "completed", "2026-12-01"] for i in range(1, 201)]
    wf_appr = [[f"WFA-{i:04d}", f"WFI-{i:04d}", approvers[i % len(approvers)], "approved", "2026-12-02"] for i in range(1, 201)]
    notif = [[f"NTF-{i:04d}", ctx["users"][i % len(ctx["users"])][0], "approval_completed", "delivered", "2026-12-02"] for i in range(1, 201)]

    write_csv(doc_dir / "document_metadata.csv", ["document_id", "employee_id", "doc_type", "file_name", "storage_tier", "uploaded_date"], docs)
    write_csv(doc_dir / "workflow_definitions.csv", ["workflow_def_id", "code", "name", "steps_count"], wf_defs)
    write_csv(doc_dir / "workflow_instances.csv", ["instance_id", "workflow_def_id", "status", "created_date"], wf_inst)
    write_csv(doc_dir / "workflow_approvals.csv", ["approval_id", "instance_id", "approver_user_id", "decision", "decided_date"], wf_appr)
    write_csv(doc_dir / "notification_logs.csv", ["notification_id", "user_id", "event_type", "delivery_status", "sent_date"], notif)

    # 14_audit_and_integrations
    aud_dir = root / "14_audit_and_integrations"
    audit_rows = [[f"AUD-{i:05d}", "TEN-001", ctx["users"][i % len(ctx["users"])][0], "record.approved", "workflow_instance", f"WFI-{((i - 1) % 200) + 1:04d}", "2026-12-02T09:00:00Z"] for i in range(1, 301)]
    int_rows = [
        ["INTG-01", "ZKTeco Biometric Retail", "attendance", "connected", "2026-12-31T23:55:00Z", hr_ctx["attendance_count"]],
        ["INTG-02", "Workforce POS Cloud", "sales", "connected", "2026-12-31T23:59:00Z", len(daily_sales_rows)],
        ["INTG-03", "Bank Payroll Gateway", "payroll", "connected", "2026-12-25T10:00:00Z", 12],
    ]
    write_csv(aud_dir / "audit_logs.csv", ["audit_id", "tenant_id", "actor_user_id", "action", "resource_type", "resource_id", "created_at"], audit_rows)
    write_csv(aud_dir / "integration_logs.csv", ["integration_id", "provider", "domain", "status", "last_sync_at", "records_synced"], int_rows)

    return {
        "branch_daily_sales_map": branch_daily_sales_map,
        "branch_monthly_sales": branch_monthly_sales,
        "emp_perf_trend": emp_perf_trend,
        "counts": {
            "daily_sales": len(daily_sales_rows),
            "employee_performance": len(perf_rows),
            "audit_logs": len(audit_rows),
        },
    }
