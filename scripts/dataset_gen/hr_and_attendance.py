from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path
import numpy as np

from .common import ALL_2026_DATES, END_DATE, INDONESIAN_HOLIDAYS_2026, START_DATE, write_csv


def generate_hr_and_attendance(root: Path, rng: np.random.Generator, ctx: dict) -> dict:
    employees = ctx["employees"]
    approvers = [u[0] for u in ctx["users"] if u[5] in ("ROL-03", "ROL-07", "ROL-08", "ROL-09")]

    shifts_master = [
        ["SHF-MORN", "Morning Shift", "07:00", "15:00", 60, 420],
        ["SHF-DAY", "Day Office Shift", "09:00", "17:00", 60, 420],
        ["SHF-AFT", "Afternoon Shift", "14:00", "22:00", 60, 420],
        ["SHF-NIGHT", "Night Operational Shift", "22:00", "06:00", 60, 420],
        ["SHF-FLEX", "Flexible Office Hours", "08:30", "16:30", 60, 420],
        ["SHF-PART", "Part-Time Shift", "10:00", "16:00", 30, 330],
    ]
    shift_lookup = {s[0]: s for s in shifts_master}
    write_csv(root / "04_hr" / "shifts.csv", ["shift_id", "shift_name", "start_time", "end_time", "break_duration", "expected_working_minutes"], shifts_master)

    # Generate >= 1,200 non-overlapping leave requests respecting employee dates
    leave_types = ["annual_leave", "sick_leave", "maternity_leave", "paternity_leave", "unpaid_leave", "emergency_leave", "special_leave"]
    leave_probs = [0.50, 0.25, 0.02, 0.03, 0.08, 0.07, 0.05]
    leave_rows = []
    approved_leave_days: dict[str, dict[date, str]] = {}
    leave_idx = 1

    # Ensure >= 1,250 leave requests
    eligible_indices = np.arange(len(employees))
    for _ in range(1350):
        emp = employees[int(rng.choice(eligible_indices))]
        emp_start = max(START_DATE, emp["join_date"])
        emp_end = min(END_DATE, emp["termination_date"] or END_DATE)
        span = (emp_end - emp_start).days
        if span < 5:
            continue

        s_date = emp_start + timedelta(days=int(rng.integers(0, span - 2)))
        dur = int(rng.choice([1, 2, 3, 4], p=[0.50, 0.30, 0.14, 0.06]))
        e_date = min(emp_end, s_date + timedelta(days=dur - 1))
        actual_days = (e_date - s_date).days + 1

        ltype = str(rng.choice(leave_types, p=leave_probs))
        status = str(rng.choice(["approved", "rejected", "pending", "cancelled"], p=[0.74, 0.12, 0.08, 0.06]))

        # Prevent overlapping approved leaves
        emp_approved = approved_leave_days.setdefault(emp["employee_id"], {})
        days_list = [s_date + timedelta(days=k) for k in range(actual_days)]
        if status == "approved" and any(d in emp_approved for d in days_list):
            continue

        req_date = max(emp_start, s_date - timedelta(days=int(rng.integers(1, 10))))
        appr_date = (req_date + timedelta(days=int(rng.integers(1, 3)))).isoformat() if status in ("approved", "rejected") else ""
        appr_by = approvers[int(rng.integers(0, len(approvers)))] if status in ("approved", "rejected") else ""

        if status == "approved":
            att_tag = "sick" if ltype == "sick_leave" else ("unpaid_leave" if ltype == "unpaid_leave" else "approved_leave")
            for d in days_list:
                emp_approved[d] = att_tag

        leave_rows.append([
            f"LV-{leave_idx:05d}", emp["employee_id"], ltype, s_date.isoformat(), e_date.isoformat(),
            actual_days, f"Keperluan {ltype.replace('_', ' ')}", status, appr_by, req_date.isoformat(), appr_date,
        ])
        leave_idx += 1

    write_csv(
        root / "04_hr" / "leave_requests.csv",
        ["leave_id", "employee_id", "leave_type", "start_date", "end_date", "total_days", "reason", "approval_status", "approved_by", "request_date", "approval_date"],
        leave_rows,
    )

    # Generate >= 2,400 overtime records
    ot_rows = []
    ot_approved_map: dict[tuple[str, date], dict] = {}
    ot_monthly_paid: dict[tuple[str, str], tuple[float, float]] = {}  # (emp_id, YYYY-MM) -> (hours, cost)
    ot_idx = 1

    for _ in range(2600):
        emp = employees[int(rng.choice(eligible_indices))]
        emp_start = max(START_DATE, emp["join_date"])
        emp_end = min(END_DATE, emp["termination_date"] or END_DATE)
        span = (emp_end - emp_start).days
        if span < 3:
            continue

        o_date = emp_start + timedelta(days=int(rng.integers(0, span)))
        if (emp["employee_id"], o_date) in ot_approved_map:
            continue

        hrs = float(rng.choice([1.5, 2.0, 2.5, 3.0, 4.0], p=[0.25, 0.35, 0.15, 0.18, 0.07]))
        is_hol = o_date in INDONESIAN_HOLIDAYS_2026
        is_wknd = o_date.weekday() >= 5
        otype = "holiday" if is_hol else ("weekend" if is_wknd else "weekday")
        status = str(rng.choice(["approved", "rejected", "pending"], p=[0.78, 0.14, 0.08]))
        hourly_rate = emp["base_salary"] / 173.0
        mult = 2.0 if is_hol or is_wknd else 1.5
        est_cost = round(hrs * hourly_rate * mult, 2)
        act_cost = est_cost if status == "approved" else 0.0
        appr_by = approvers[int(rng.integers(0, len(approvers)))] if status in ("approved", "rejected") else ""

        start_hr = 17
        end_hr = int(start_hr + hrs)
        ot_rows.append([
            f"OT-{ot_idx:05d}", emp["employee_id"], emp["branch_id"], o_date.isoformat(),
            f"{start_hr:02d}:00", f"{end_hr:02d}:{int((hrs % 1) * 60):02d}", hrs, otype,
            "Dukungan operasional toko & stok", status, appr_by, est_cost, act_cost,
        ])
        if status == "approved":
            ot_approved_map[(emp["employee_id"], o_date)] = {"minutes": int(round(hrs * 60)), "cost": act_cost}
            ym = o_date.strftime("%Y-%m")
            prev_h, prev_c = ot_monthly_paid.get((emp["employee_id"], ym), (0.0, 0.0))
            ot_monthly_paid[(emp["employee_id"], ym)] = (round(prev_h + hrs, 2), round(prev_c + act_cost, 2))
        ot_idx += 1

    write_csv(
        root / "04_hr" / "overtime_records.csv",
        ["overtime_id", "employee_id", "branch_id", "overtime_date", "start_time", "end_time", "total_hours", "overtime_type", "reason", "approval_status", "approved_by", "estimated_overtime_cost", "actual_overtime_cost"],
        ot_rows,
    )

    # Assign attendance profiles (A:35%, B:35%, C:20%, D:10%) + generate full-year schedules & attendance
    profiles = rng.choice(["A", "B", "C", "D"], size=len(employees), p=[0.35, 0.35, 0.20, 0.10])

    sched_cols = ["schedule_id", "employee_id", "branch_id", "shift_id", "schedule_date", "scheduled_start", "scheduled_end", "break_duration", "schedule_status", "assigned_by"]
    att_cols = ["attendance_id", "employee_id", "branch_id", "schedule_id", "attendance_date", "scheduled_start_time", "scheduled_end_time", "actual_check_in", "actual_check_out", "attendance_status", "late_minutes", "early_leave_minutes", "working_minutes", "overtime_minutes", "attendance_source", "remarks"]

    sched_path = root / "04_hr" / "shift_schedules.csv"
    att_path = root / "05_attendance" / "attendance_records.csv"
    sched_path.parent.mkdir(parents=True, exist_ok=True)
    att_path.parent.mkdir(parents=True, exist_ok=True)

    import csv
    sched_count = 0
    att_count = 0
    emp_att_stats: dict[str, dict] = {}
    branch_daily_att: dict[tuple[str, date], dict] = {}
    anomaly_att_rows: list[list] = []

    with sched_path.open("w", encoding="utf-8-sig", newline="") as sf, att_path.open("w", encoding="utf-8-sig", newline="") as af:
        sw = csv.writer(sf)
        aw = csv.writer(af)
        sw.writerow(sched_cols)
        aw.writerow(att_cols)

        for idx, emp in enumerate(employees):
            emp_id = emp["employee_id"]
            br_id = emp["branch_id"]
            prof = str(profiles[idx])
            sched_type = emp["schedule_type"]
            emp_start = max(START_DATE, emp["join_date"])
            emp_end = min(END_DATE, emp["termination_date"] or END_DATE)
            rest_offset = idx % 7
            emp_leaves = approved_leave_days.get(emp_id, {})

            stats = {"present": 0, "late": 0, "absent": 0, "leave": 0, "scheduled_days": 0, "total_ot_mins": 0, "profile": prof}
            assigner = approvers[idx % len(approvers)]

            for day_idx, d in enumerate(ALL_2026_DATES):
                if d < emp_start or d > emp_end:
                    continue

                wd = d.weekday()
                is_rest = False
                if sched_type == "office_5d":
                    is_rest = wd >= 5
                    sh_id = "SHF-DAY" if idx % 3 != 0 else "SHF-FLEX"
                elif sched_type == "part_time_3d":
                    is_rest = wd not in (0, 2, 4) if idx % 2 == 0 else wd not in (1, 3, 5)
                    sh_id = "SHF-PART"
                elif sched_type == "shift_6d":
                    is_rest = (day_idx % 7) == rest_offset
                    week_num = day_idx // 7
                    sh_id = ["SHF-MORN", "SHF-AFT", "SHF-MORN"][(week_num + idx) % 3]
                else:  # shift_7d_rot
                    is_rest = (day_idx % 7) == rest_offset
                    week_num = day_idx // 7
                    sh_id = ["SHF-MORN", "SHF-AFT", "SHF-NIGHT"][(week_num + idx) % 3]

                sh = shift_lookup[sh_id]
                sched_id = f"SCH-{idx+1:04d}-{d.strftime('%Y%m%d')}"
                sw.writerow([sched_id, emp_id, br_id, sh_id, d.isoformat(), sh[2], sh[3], sh[4], "rest_day" if is_rest else "published", assigner])
                sched_count += 1

                # Attendance evaluation
                ot_info = ot_approved_map.get((emp_id, d))
                ot_mins = ot_info["minutes"] if ot_info else 0
                is_hol = d in INDONESIAN_HOLIDAYS_2026

                if is_rest and ot_mins == 0:
                    aw.writerow([f"ATT-{idx+1:04d}-{d.strftime('%Y%m%d')}", emp_id, br_id, sched_id, d.isoformat(), sh[2], sh[3], "", "", "rest_day", 0, 0, 0, 0, "system_schedule", "Hari istirahat mingguan"])
                    att_count += 1
                    continue

                if d in emp_leaves:
                    lv_tag = emp_leaves[d]
                    stats["leave"] += 1
                    aw.writerow([f"ATT-{idx+1:04d}-{d.strftime('%Y%m%d')}", emp_id, br_id, sched_id, d.isoformat(), sh[2], sh[3], "", "", lv_tag, 0, 0, 0, 0, "leave_workflow", "Cuti disetujui"])
                    att_count += 1
                    continue

                if is_hol and sched_type == "office_5d" and ot_mins == 0:
                    aw.writerow([f"ATT-{idx+1:04d}-{d.strftime('%Y%m%d')}", emp_id, br_id, sched_id, d.isoformat(), sh[2], sh[3], "", "", "holiday", 0, 0, 0, 0, "holiday_calendar", INDONESIAN_HOLIDAYS_2026[d]])
                    att_count += 1
                    continue

                stats["scheduled_days"] += 1
                bd = branch_daily_att.setdefault((br_id, d), {"scheduled": 0, "actual": 0, "absent": 0, "ot_hours": 0.0})
                bd["scheduled"] += 1

                # Profile probabilities
                r = float(rng.random())
                if prof == "A":
                    status = "late" if r < 0.04 else ("absent" if r < 0.05 else "present")
                elif prof == "B":
                    status = "late" if r < 0.12 else ("absent" if r < 0.15 else ("work_from_home" if r < 0.17 and sched_type == "office_5d" else "present"))
                elif prof == "C":
                    status = "late" if r < 0.26 else ("absent" if r < 0.36 else ("half_day" if r < 0.39 else "present"))
                else:
                    status = "late" if r < 0.25 else ("absent" if r < 0.45 else ("sick" if r < 0.49 else "present"))

                s_h, s_m = map(int, sh[2].split(":"))
                e_h, e_m = map(int, sh[3].split(":"))

                if status in ("absent", "sick"):
                    stats["absent"] += 1
                    bd["absent"] += 1
                    aw.writerow([f"ATT-{idx+1:04d}-{d.strftime('%Y%m%d')}", emp_id, br_id, sched_id, d.isoformat(), sh[2], sh[3], "", "", status, 0, 0, 0, 0, "biometric", "Tidak hadir"])
                    att_count += 1
                    if len(anomaly_att_rows) < 600 and prof == "D":
                        anomaly_att_rows.append([emp_id, d.isoformat(), round(sh[5] / 60.0, 2), 0.0, 0, 0, f"Profile-{prof}", 1, "Ketidakhadiran berulang"])
                    continue

                stats["present"] += 1
                bd["actual"] += 1
                bd["ot_hours"] += round(ot_mins / 60.0, 2)
                stats["total_ot_mins"] += ot_mins

                late_m = int(rng.integers(6, 48)) if status == "late" else 0
                if status == "late":
                    stats["late"] += 1
                early_m = int(rng.integers(5, 30)) if (status == "half_day" or float(rng.random()) < 0.03) else 0
                missing_checkout = float(rng.random()) < 0.015

                in_total = s_h * 60 + s_m + late_m - (int(rng.integers(1, 10)) if late_m == 0 else 0)
                in_total = max(0, in_total)
                cin = f"{(in_total // 60) % 24:02d}:{in_total % 60:02d}"

                out_total = e_h * 60 + e_m + ot_mins - early_m
                cout = "" if missing_checkout else f"{(out_total // 60) % 24:02d}:{out_total % 60:02d}"
                work_m = 0 if missing_checkout else max(180, sh[5] - late_m - early_m + ot_mins)

                src = "wfh_portal" if status == "work_from_home" else "biometric"
                remark = "Missing check-out log" if missing_checkout else ("Lembur disetujui" if ot_mins > 0 else "")
                aw.writerow([f"ATT-{idx+1:04d}-{d.strftime('%Y%m%d')}", emp_id, br_id, sched_id, d.isoformat(), sh[2], sh[3], cin, cout, status, late_m, early_m, work_m, ot_mins, src, remark])
                att_count += 1

                if len(anomaly_att_rows) < 1200 and (missing_checkout or late_m >= 35 or ot_mins >= 180):
                    reason = "Missing check-out" if missing_checkout else ("Keterlambatan ekstrem" if late_m >= 35 else "Lonjakan jam lembur")
                    anomaly_att_rows.append([emp_id, d.isoformat(), round(sh[5] / 60.0, 2), round(work_m / 60.0, 2), late_m, early_m, f"Profile-{prof}", 1, reason])
                elif len(anomaly_att_rows) < 2500 and idx % 30 == 0 and d.day == 15:
                    anomaly_att_rows.append([emp_id, d.isoformat(), round(sh[5] / 60.0, 2), round(work_m / 60.0, 2), late_m, early_m, f"Profile-{prof}", 0, "Normal"])

            emp_att_stats[emp_id] = stats

    return {
        "schedule_count": sched_count,
        "attendance_count": att_count,
        "leave_count": len(leave_rows),
        "overtime_count": len(ot_rows),
        "ot_monthly_paid": ot_monthly_paid,
        "emp_att_stats": emp_att_stats,
        "branch_daily_att": branch_daily_att,
        "anomaly_att_rows": anomaly_att_rows,
    }
