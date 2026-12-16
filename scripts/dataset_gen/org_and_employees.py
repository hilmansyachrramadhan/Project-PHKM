from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path
import numpy as np
from faker import Faker

from .common import END_DATE, START_DATE, write_csv


def generate_org_employees_rbac(root: Path, rng: np.random.Generator, fake: Faker) -> dict:
    # 01_organization
    tenants = [["TEN-001", "PT Nusantara Retail Sejahtera", "Retail", "Asia/Jakarta", "IDR", "active"]]
    companies = [["COMP-001", "TEN-001", "PT Nusantara Retail Sejahtera", "01.234.567.8-011.000", "Retail", "Jakarta Pusat"]]

    branches_meta = [
        ("BR-01", "Jakarta Pusat Flagship", "Jakarta Pusat", "DKI Jakarta", "10110", 0.14),
        ("BR-02", "Jakarta Selatan Mall", "Jakarta Selatan", "DKI Jakarta", "12190", 0.12),
        ("BR-03", "Jakarta Barat Hub", "Jakarta Barat", "DKI Jakarta", "11470", 0.10),
        ("BR-04", "Bandung Dago", "Bandung", "Jawa Barat", "40135", 0.10),
        ("BR-05", "Surabaya Tunjungan", "Surabaya", "Jawa Timur", "60261", 0.11),
        ("BR-06", "Yogyakarta Malioboro", "Yogyakarta", "DI Yogyakarta", "55271", 0.06),
        ("BR-07", "Semarang Simpang Lima", "Semarang", "Jawa Tengah", "50241", 0.06),
        ("BR-08", "Medan Merdeka", "Medan", "Sumatera Utara", "20111", 0.07),
        ("BR-09", "Makassar Panakkukang", "Makassar", "Sulawesi Selatan", "90231", 0.06),
        ("BR-10", "Denpasar Sunset", "Denpasar", "Bali", "80361", 0.06),
        ("BR-11", "Bekasi Summarecon", "Bekasi", "Jawa Barat", "17142", 0.07),
        ("BR-12", "Tangerang BSD", "Tangerang", "Banten", "15345", 0.05),
    ]
    branches = [[b[0], "COMP-001", b[1], b[2], b[3], b[4], "active"] for b in branches_meta]

    depts_meta = [
        ("DEPT-01", "Store Operations", "Operasional Toko", 0.24),
        ("DEPT-02", "Cashier & Frontline", "Layanan Pelanggan", 0.18),
        ("DEPT-03", "Merchandising & Display", "Komersial", 0.10),
        ("DEPT-04", "Warehouse & Logistics", "Rantai Pasok", 0.12),
        ("DEPT-05", "Inventory Control", "Rantai Pasok", 0.07),
        ("DEPT-06", "Sales & Promotion", "Komersial", 0.08),
        ("DEPT-07", "Customer Service", "Layanan Pelanggan", 0.06),
        ("DEPT-08", "Human Resources", "Korporat", 0.04),
        ("DEPT-09", "Finance & Accounting", "Korporat", 0.04),
        ("DEPT-10", "IT & POS Support", "Teknologi", 0.03),
        ("DEPT-11", "Store Security & Loss Prev", "Keamanan", 0.02),
        ("DEPT-12", "Procurement & Vendor", "Rantai Pasok", 0.02),
    ]
    departments = [[d[0], "COMP-001", d[1], d[2], "active"] for d in depts_meta]

    emp_types = [
        ["ET-PERM", "Permanent", 1.0, 5],
        ["ET-CONT", "Contract", 1.0, 6],
        ["ET-PART", "Part-Time", 0.55, 3],
        ["ET-SHIFT", "Shift Worker", 1.0, 6],
    ]

    job_levels = [
        ["JL-1", "Staff / Associate", 1, 4800000, 6500000],
        ["JL-2", "Senior Associate", 2, 6500000, 8800000],
        ["JL-3", "Supervisor", 3, 9000000, 12500000],
        ["JL-4", "Assistant Manager", 4, 13000000, 17000000],
        ["JL-5", "Branch / Dept Manager", 5, 18000000, 26000000],
        ["JL-6", "Head / Executive", 6, 28000000, 40000000],
    ]

    positions = [
        ["POS-01", "DEPT-01", "Store Manager", "JL-5", "office_5d", 19000000],
        ["POS-02", "DEPT-01", "Assistant Store Manager", "JL-4", "shift_6d", 14000000],
        ["POS-03", "DEPT-01", "Floor Supervisor", "JL-3", "shift_6d", 10200000],
        ["POS-04", "DEPT-01", "Retail Sales Associate", "JL-1", "shift_7d_rot", 5300000],
        ["POS-05", "DEPT-01", "Senior Retail Associate", "JL-2", "shift_6d", 7100000],
        ["POS-06", "DEPT-01", "Part-Time Floor Crew", "JL-1", "part_time_3d", 3400000],
        ["POS-07", "DEPT-02", "Head Cashier", "JL-3", "shift_6d", 9600000],
        ["POS-08", "DEPT-02", "Cashier", "JL-1", "shift_7d_rot", 5200000],
        ["POS-09", "DEPT-02", "Part-Time Cashier", "JL-1", "part_time_3d", 3300000],
        ["POS-10", "DEPT-03", "Visual Merchandising Lead", "JL-3", "office_5d", 10800000],
        ["POS-11", "DEPT-03", "Merchandiser", "JL-2", "office_5d", 7400000],
        ["POS-12", "DEPT-04", "Warehouse Supervisor", "JL-3", "shift_6d", 10400000],
        ["POS-13", "DEPT-04", "Warehouse Operator", "JL-1", "shift_6d", 5500000],
        ["POS-14", "DEPT-04", "Receiving & Dispatch Staff", "JL-2", "shift_6d", 6900000],
        ["POS-15", "DEPT-05", "Inventory Controller", "JL-2", "office_5d", 7800000],
        ["POS-16", "DEPT-05", "Stock Audit Specialist", "JL-3", "office_5d", 9800000],
        ["POS-17", "DEPT-06", "Sales & Promo Coordinator", "JL-3", "office_5d", 10500000],
        ["POS-18", "DEPT-06", "Promoter", "JL-1", "shift_6d", 5400000],
        ["POS-19", "DEPT-07", "Customer Service Lead", "JL-3", "shift_6d", 9500000],
        ["POS-20", "DEPT-07", "Customer Service Officer", "JL-2", "shift_7d_rot", 6800000],
        ["POS-21", "DEPT-08", "HR Manager", "JL-5", "office_5d", 20500000],
        ["POS-22", "DEPT-08", "HR Specialist", "JL-3", "office_5d", 10600000],
        ["POS-23", "DEPT-08", "HR Admin & Payroll Prep", "JL-2", "office_5d", 7600000],
        ["POS-24", "DEPT-09", "Finance Manager", "JL-5", "office_5d", 22000000],
        ["POS-25", "DEPT-09", "Payroll & Tax Analyst", "JL-3", "office_5d", 11200000],
        ["POS-26", "DEPT-09", "Accounting Staff", "JL-2", "office_5d", 7900000],
        ["POS-27", "DEPT-10", "IT & POS Support Engineer", "JL-3", "office_5d", 11800000],
        ["POS-28", "DEPT-10", "IT Operations Head", "JL-6", "office_5d", 31000000],
        ["POS-29", "DEPT-11", "Loss Prevention Supervisor", "JL-3", "shift_6d", 9700000],
        ["POS-30", "DEPT-12", "Procurement Officer", "JL-2", "office_5d", 8400000],
    ]

    comp_structures = [
        ["COMP-STR-1", "JL-1", 0, 350000, 300000, 200000],
        ["COMP-STR-2", "JL-2", 400000, 450000, 350000, 250000],
        ["COMP-STR-3", "JL-3", 900000, 600000, 450000, 350000],
        ["COMP-STR-4", "JL-4", 1800000, 800000, 600000, 500000],
        ["COMP-STR-5", "JL-5", 3000000, 1100000, 750000, 700000],
        ["COMP-STR-6", "JL-6", 5000000, 1500000, 1000000, 1000000],
    ]

    org_dir = root / "01_organization"
    write_csv(org_dir / "tenants.csv", ["tenant_id", "tenant_name", "industry", "timezone", "currency", "status"], tenants)
    write_csv(org_dir / "companies.csv", ["company_id", "tenant_id", "company_name", "tax_id", "industry", "headquarters_city"], companies)
    write_csv(org_dir / "branches.csv", ["branch_id", "company_id", "branch_name", "city", "province", "postal_code", "status"], branches)
    write_csv(org_dir / "departments.csv", ["department_id", "company_id", "department_name", "division", "status"], departments)
    write_csv(org_dir / "employment_types.csv", ["employment_type_id", "employment_type_name", "fte_factor", "default_work_days"], emp_types)
    write_csv(org_dir / "job_levels.csv", ["job_level", "level_name", "rank_order", "salary_min", "salary_max"], job_levels)
    write_csv(org_dir / "job_positions.csv", ["position_id", "department_id", "position_title", "job_level", "default_schedule_type", "benchmark_base_salary"], positions)
    write_csv(org_dir / "compensation_structures.csv", ["structure_id", "job_level", "position_allowance", "transport_allowance", "meal_allowance", "attendance_incentive"], comp_structures)

    # 02_employees — 1,050 synthetic employees with unequal branch/dept distribution & clean manager tree
    n_employees = 1050
    branch_probs = np.array([b[5] for b in branches_meta])
    branch_probs /= branch_probs.sum()
    dept_probs = np.array([d[3] for d in depts_meta])
    dept_probs /= dept_probs.sum()

    pos_by_dept: dict[str, list[list]] = {}
    for p in positions:
        pos_by_dept.setdefault(p[1], []).append(p)

    # Create 1 Executive Head (EMP-0001) at BR-01 + 12 Branch Managers (EMP-0002..EMP-0013) first so manager_id is cycle-free
    employees_rows: list[list] = []
    employees_meta: list[dict] = []
    banks = ["BCA", "Mandiri", "BRI", "BNI", "CIMB Niaga"]
    edu_levels = ["SMA/SMK", "D3", "S1", "S2"]
    marital_opts = ["Lajang", "Menikah", "Cerai"]

    branch_mgr_ids: dict[str, str] = {}
    dept_sup_ids: dict[tuple[str, str], str] = {}

    for i in range(1, n_employees + 1):
        emp_id = f"EMP-{i:04d}"
        emp_num = f"NRS-2026-{i:04d}"

        if i == 1:
            br_idx = 0
            dept_id = "DEPT-10"
            pos = positions[27]  # IT Ops Head JL-6
            emp_type = "ET-PERM"
            join_dt = date(2020, 1, 15)
            status = "active"
            term_dt = ""
            term_reason = ""
            mgr_id = ""
        elif 2 <= i <= 13:
            br_idx = i - 2
            dept_id = "DEPT-01"
            pos = positions[0]  # Store Manager JL-5
            emp_type = "ET-PERM"
            join_dt = date(2021, 2, 1) + timedelta(days=int(rng.integers(0, 700)))
            status = "active"
            term_dt = ""
            term_reason = ""
            mgr_id = "EMP-0001"
            branch_mgr_ids[branches_meta[br_idx][0]] = emp_id
        elif 14 <= i <= 49:
            # 36 Supervisors / HR / Finance leads across branches
            br_idx = (i - 14) % len(branches_meta)
            dept_id = depts_meta[(i - 14) % len(depts_meta)][0]
            candidates_pos = [p for p in pos_by_dept[dept_id] if p[3] in ("JL-3", "JL-4", "JL-5")] or pos_by_dept[dept_id]
            pos = candidates_pos[0]
            emp_type = "ET-PERM"
            join_dt = date(2022, 1, 10) + timedelta(days=int(rng.integers(0, 900)))
            status = "active"
            term_dt = ""
            term_reason = ""
            mgr_id = branch_mgr_ids[branches_meta[br_idx][0]]
            dept_sup_ids.setdefault((branches_meta[br_idx][0], dept_id), emp_id)
        else:
            br_idx = int(rng.choice(len(branches_meta), p=branch_probs))
            dept_id = str(rng.choice([d[0] for d in depts_meta], p=dept_probs))
            pos_list = pos_by_dept[dept_id]
            pos = pos_list[int(rng.integers(0, len(pos_list)))]

            sched_type = pos[4]
            if sched_type == "part_time_3d":
                emp_type = "ET-PART"
            elif sched_type.startswith("shift"):
                emp_type = str(rng.choice(["ET-SHIFT", "ET-PERM", "ET-CONT"], p=[0.50, 0.30, 0.20]))
            else:
                emp_type = str(rng.choice(["ET-PERM", "ET-CONT"], p=[0.72, 0.28]))

            cohort_roll = float(rng.random())
            if cohort_roll < 0.72:
                # Existing before 2026
                join_dt = date(2020, 1, 1) + timedelta(days=int(rng.integers(0, 2150)))
                if join_dt >= START_DATE:
                    join_dt = date(2025, 11, 15)
                if cohort_roll < 0.08:
                    # Resigned/terminated during 2026
                    term_dt_obj = date(2026, 2, 15) + timedelta(days=int(rng.integers(0, 300)))
                    if term_dt_obj > END_DATE:
                        term_dt_obj = date(2026, 11, 30)
                    term_dt = term_dt_obj.isoformat()
                    term_reason = str(rng.choice(["Resign - Alasan Pribadi", "Habis Kontrak", "Relokasi Keluarga", "Peluang Karir Lain"]))
                    status = "resigned" if "Resign" in term_reason or "Relokasi" in term_reason or "Peluang" in term_reason else "terminated"
                else:
                    term_dt = ""
                    term_reason = ""
                    status = "active"
            elif cohort_roll < 0.90:
                # Newly hired in 2026
                join_dt = START_DATE + timedelta(days=int(rng.integers(5, 310)))
                term_dt = ""
                term_reason = ""
                status = "probation" if join_dt > date(2026, 10, 1) else "active"
            else:
                # Probation cohort late 2026
                join_dt = date(2026, 10, 1) + timedelta(days=int(rng.integers(0, 75)))
                term_dt = ""
                term_reason = ""
                status = "probation"

            br_code = branches_meta[br_idx][0]
            mgr_id = dept_sup_ids.get((br_code, dept_id)) or branch_mgr_ids[br_code]

        br_code, br_name, br_city, br_prov, br_zip, _ = branches_meta[br_idx]
        gender = "L" if rng.random() < 0.52 else "P"
        first_name = fake.first_name_male() if gender == "L" else fake.first_name_female()
        last_name = fake.last_name()
        full_name = f"{first_name} {last_name}"
        dob = date(1978, 1, 1) + timedelta(days=int(rng.integers(0, 9500)))
        slug = f"{first_name}.{last_name}.{i}".lower().replace(" ", "")

        sim_nik = f"3171{dob.strftime('%d%m%y')}{100000 + i:06d}"
        sim_npwp = f"{10 + (i % 89)}.{100 + (i % 899)}.{200 + (i % 799)}.{i % 9}-011.000"
        contract_start = join_dt.isoformat() if emp_type == "ET-CONT" else ""
        contract_end = (join_dt + timedelta(days=365)).isoformat() if emp_type == "ET-CONT" else ""

        base_sal = int(round(pos[5] * float(rng.uniform(0.92, 1.12)) / 50000) * 50000)
        if emp_type == "ET-PART":
            base_sal = int(round(base_sal * 0.6 / 50000) * 50000)

        row = [
            emp_id, emp_num, full_name, gender, dob.isoformat(), br_city,
            sim_nik, sim_npwp, f"{slug}@example.net", f"{slug}@nusantararetail.co.id",
            f"08{int(rng.integers(11, 59))}-{int(rng.integers(1000, 9999))}-{int(rng.integers(1000, 9999))}",
            f"Jl. Merdeka No. {int(rng.integers(1, 250))}", br_city, br_prov, br_zip,
            br_code, dept_id, pos[0], emp_type, pos[3], mgr_id,
            join_dt.isoformat(), status, contract_start, contract_end,
            br_name, pos[4], base_sal, banks[int(rng.integers(0, len(banks)))],
            f"{int(rng.integers(1000000000, 9999999999))}",
            marital_opts[int(rng.integers(0, len(marital_opts)))],
            edu_levels[int(rng.choice(len(edu_levels), p=[0.42, 0.18, 0.36, 0.04]))],
            term_dt, term_reason,
        ]
        employees_rows.append(row)
        employees_meta.append({
            "employee_id": emp_id,
            "full_name": full_name,
            "branch_id": br_code,
            "department_id": dept_id,
            "position_id": pos[0],
            "job_level": pos[3],
            "employment_type_id": emp_type,
            "schedule_type": pos[4],
            "join_date": join_dt,
            "termination_date": date.fromisoformat(term_dt) if term_dt else None,
            "status": status,
            "base_salary": base_sal,
            "manager_id": mgr_id,
        })

    emp_cols = [
        "employee_id", "employee_number", "full_name", "gender", "date_of_birth", "place_of_birth",
        "simulated_nik", "simulated_npwp", "personal_email", "company_email", "phone_number",
        "address", "city", "province", "postal_code", "branch_id", "department_id", "position_id",
        "employment_type_id", "job_level", "manager_id", "join_date", "employment_status",
        "contract_start_date", "contract_end_date", "work_location", "work_schedule_type",
        "base_salary", "bank_name", "simulated_bank_account", "marital_status", "education_level",
        "termination_date", "termination_reason",
    ]
    write_csv(root / "02_employees" / "employees.csv", emp_cols, employees_rows)

    # 03_users_and_rbac
    roles = [
        ["ROL-01", "platform_superadmin", "Platform Superadmin", "Global system administrator"],
        ["ROL-02", "tenant_superadmin", "Tenant Superadmin", "Tenant company administrator"],
        ["ROL-03", "hr_admin", "HR Admin", "Full HR & workforce management"],
        ["ROL-04", "hr_staff", "HR Staff", "Scoped HR operations"],
        ["ROL-05", "finance_admin", "Finance Admin", "Full payroll & finance authority"],
        ["ROL-06", "finance_staff", "Finance Staff", "Payroll calculation & expense processing"],
        ["ROL-07", "branch_manager", "Branch Manager", "Branch operational & approval lead"],
        ["ROL-08", "department_manager", "Department Manager", "Department oversight"],
        ["ROL-09", "supervisor", "Supervisor", "Shift & frontline supervision"],
        ["ROL-10", "employee", "Employee", "Self-service employee access"],
    ]
    perms = [
        ["PERM-01", "hr.employee.view", "hr", "employee", "view"],
        ["PERM-02", "hr.employee.create", "hr", "employee", "create"],
        ["PERM-03", "hr.employee.update", "hr", "employee", "update"],
        ["PERM-04", "hr.attendance.view", "hr", "attendance", "view"],
        ["PERM-05", "hr.attendance.manage", "hr", "attendance", "manage"],
        ["PERM-06", "hr.leave.approve", "hr", "leave", "approve"],
        ["PERM-07", "hr.schedule.manage", "hr", "schedule", "manage"],
        ["PERM-08", "finance.payroll.view", "finance", "payroll", "view"],
        ["PERM-09", "finance.payroll.calculate", "finance", "payroll", "calculate"],
        ["PERM-10", "finance.payroll.approve", "finance", "payroll", "approve"],
        ["PERM-11", "finance.payroll.pay", "finance", "payroll", "pay"],
        ["PERM-12", "operations.inventory.manage", "operations", "inventory", "manage"],
        ["PERM-13", "analytics.dashboard.view", "analytics", "dashboard", "view"],
        ["PERM-14", "admin.role.manage", "admin", "role", "manage"],
        ["PERM-15", "admin.audit.view", "admin", "audit", "view"],
    ]
    role_perm_map = {
        "ROL-01": [p[0] for p in perms],
        "ROL-02": [p[0] for p in perms],
        "ROL-03": ["PERM-01", "PERM-02", "PERM-03", "PERM-04", "PERM-05", "PERM-06", "PERM-07", "PERM-13"],
        "ROL-04": ["PERM-01", "PERM-04", "PERM-05", "PERM-07"],
        "ROL-05": ["PERM-01", "PERM-08", "PERM-09", "PERM-10", "PERM-11", "PERM-13"],
        "ROL-06": ["PERM-01", "PERM-08", "PERM-09", "PERM-13"],
        "ROL-07": ["PERM-01", "PERM-04", "PERM-06", "PERM-07", "PERM-12", "PERM-13"],
        "ROL-08": ["PERM-01", "PERM-04", "PERM-06", "PERM-13"],
        "ROL-09": ["PERM-01", "PERM-04", "PERM-07"],
        "ROL-10": ["PERM-01", "PERM-04"],
    }
    role_perms_rows = [[f"RP-{idx:03d}", rid, pid] for idx, (rid, pids) in enumerate(role_perm_map.items(), 1) for pid in pids]
    # Re-index cleanly
    role_perms_rows = [[f"RP-{i:03d}", r[1], r[2]] for i, r in enumerate(role_perms_rows, 1)]

    users_rows = []
    scopes_rows = []
    scope_idx = 1
    for i, emp in enumerate(employees_meta[:120], 1):
        uid = f"USR-{i:04d}"
        if i == 1:
            rid, stype, sid = "ROL-01", "tenant", "TEN-001"
        elif i == 2:
            rid, stype, sid = "ROL-02", "company", "COMP-001"
        elif emp["department_id"] == "DEPT-08":
            rid, stype, sid = ("ROL-03" if emp["job_level"] >= "JL-4" else "ROL-04"), "branch", emp["branch_id"]
        elif emp["department_id"] == "DEPT-09":
            rid, stype, sid = ("ROL-05" if emp["job_level"] >= "JL-4" else "ROL-06"), "company", "COMP-001"
        elif emp["job_level"] == "JL-5":
            rid, stype, sid = "ROL-07", "branch", emp["branch_id"]
        elif emp["job_level"] == "JL-4":
            rid, stype, sid = "ROL-08", "department", emp["department_id"]
        elif emp["job_level"] == "JL-3":
            rid, stype, sid = "ROL-09", "branch", emp["branch_id"]
        else:
            rid, stype, sid = "ROL-10", "assigned_records", emp["employee_id"]

        users_rows.append([uid, "TEN-001", emp["employee_id"], emp["full_name"], f"user{i:04d}@nusantararetail.co.id", rid, "active" if emp["status"] != "resigned" else "inactive"])
        scopes_rows.append([f"SCP-{scope_idx:04d}", uid, "TEN-001", stype, sid])
        scope_idx += 1

    rbac_dir = root / "03_users_and_rbac"
    write_csv(rbac_dir / "roles.csv", ["role_id", "role_name", "display_name", "description"], roles)
    write_csv(rbac_dir / "permissions.csv", ["permission_id", "permission_name", "module", "resource", "action"], perms)
    write_csv(rbac_dir / "role_permissions.csv", ["id", "role_id", "permission_id"], role_perms_rows)
    write_csv(rbac_dir / "users.csv", ["user_id", "tenant_id", "employee_id", "full_name", "email", "role_id", "status"], users_rows)
    write_csv(rbac_dir / "user_data_scopes.csv", ["scope_id", "user_id", "tenant_id", "scope_type", "scope_target_id"], scopes_rows)

    return {
        "branches": branches_meta,
        "departments": depts_meta,
        "positions": positions,
        "comp_structures": {c[1]: c for c in comp_structures},
        "employees": employees_meta,
        "users": users_rows,
    }
