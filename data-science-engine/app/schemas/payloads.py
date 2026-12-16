from typing import Any
from pydantic import BaseModel, Field


class BranchRecord(BaseModel):
    branch_id: int
    branch_name: str
    city: str = ""
    region: str = ""
    headcount: int = 1
    kpi_score: float = 85.0
    overtime_minutes: float = 0.0
    late_events: int = 0
    attendance_rate: float = 95.0
    monthly_payroll_idr: float = 0.0


class EmployeeMetricRecord(BaseModel):
    employee_id: int
    full_name: str
    branch_name: str
    tenure_months: float = 12.0
    overtime_hours_month: float = 0.0
    late_count: int = 0
    kpi_score: float = 85.0
    base_salary: float = 0.0
    work_pattern: str = "fixed"


class ForecastRequest(BaseModel):
    tenant_id: int
    horizon_months: int = Field(default=4, ge=1, le=12)
    region: str | None = None
    branches: list[BranchRecord] = Field(default_factory=list)
    historical_payroll_total: float = 0.0


class AnomalyRequest(BaseModel):
    tenant_id: int
    branches: list[BranchRecord] = Field(default_factory=list)


class PredictionRequest(BaseModel):
    tenant_id: int
    horizon_days: int = Field(default=90, ge=7, le=365)
    region: str | None = None
    branches: list[BranchRecord] = Field(default_factory=list)
    employees: list[EmployeeMetricRecord] = Field(default_factory=list)


class SegmentationRequest(BaseModel):
    tenant_id: int
    n_clusters: int = Field(default=4, ge=2, le=6)
    employees: list[EmployeeMetricRecord] = Field(default_factory=list)


class TrainingJobRequest(BaseModel):
    tenant_id: int
    model_key: str
    requested_by: str = "system"
    extra: dict[str, Any] = Field(default_factory=dict)
