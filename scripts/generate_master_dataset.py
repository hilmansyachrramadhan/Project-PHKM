from __future__ import annotations

from pathlib import Path
import shutil
import sys

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent
sys.path.insert(0, str(SCRIPT_DIR))

from dataset_gen.common import make_rng  # noqa: E402
from dataset_gen.data_science_and_docs import generate_ds_docs_validate_and_zip  # noqa: E402
from dataset_gen.hr_and_attendance import generate_hr_and_attendance  # noqa: E402
from dataset_gen.org_and_employees import generate_org_employees_rbac  # noqa: E402
from dataset_gen.ops_sales_perf_hr import generate_ops_sales_perf_recruitment  # noqa: E402
from dataset_gen.payroll_and_finance import generate_payroll_and_finance  # noqa: E402


def main() -> None:
    dataset_root = ROOT_DIR / "workforce360_dummy_dataset"
    zip_path = ROOT_DIR / "Workforce360_Dummy_Dataset.zip"

    if dataset_root.exists():
        shutil.rmtree(dataset_root)
    dataset_root.mkdir(parents=True, exist_ok=True)

    rng, fake = make_rng()
    ctx = generate_org_employees_rbac(dataset_root, rng, fake)
    hr_ctx = generate_hr_and_attendance(dataset_root, rng, ctx)
    fin_ctx = generate_payroll_and_finance(dataset_root, rng, ctx, hr_ctx)
    ops_ctx = generate_ops_sales_perf_recruitment(dataset_root, rng, fake, ctx, hr_ctx)
    summary = generate_ds_docs_validate_and_zip(dataset_root, zip_path, rng, ctx, hr_ctx, fin_ctx, ops_ctx)

    print("GENERATION COMPLETE")
    print(f"Employees: {len(ctx['employees'])}")
    print(f"Branches: {len(ctx['branches'])} | Departments: {len(ctx['departments'])} | Positions: {len(ctx['positions'])}")
    print(f"Schedules: {hr_ctx['schedule_count']} | Attendance: {hr_ctx['attendance_count']}")
    print(f"Leaves: {hr_ctx['leave_count']} | Overtime: {hr_ctx['overtime_count']} | Payroll: {fin_ctx['payroll_count']}")
    print(f"Total CSV Files: {summary['total_csv_files']} | Total Records: {summary['total_records']}")
    print(f"Failed Validations: {len(summary['failed_validations'])}")
    print(f"ZIP: {zip_path} ({summary['zip_size_mb']} MB, {summary['zip_files_count']} entries)")

    if summary["failed_validations"]:
        raise SystemExit(f"Validation failures: {summary['failed_validations']}")


if __name__ == "__main__":
    main()
