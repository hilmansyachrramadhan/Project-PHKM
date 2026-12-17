from fastapi import Depends, FastAPI
from app.core.security import verify_service_token
from app.schemas.payloads import (
    AnomalyRequest,
    ForecastRequest,
    PredictionRequest,
    SegmentationRequest,
    TrainingJobRequest,
)
from app.services.analytics_engine import (
    MODEL_REGISTRY,
    detect_anomalies,
    forecast_payroll,
    forecast_workforce,
    predict_model,
    segment_workforce,
    trigger_training_job,
)

app = FastAPI(title="Workforce 360 Data Science Engine", version="1.0.0")


@app.get("/")
@app.get("/health")
def health():
    return {"status": "ok", "service": "workforce360-data-science-engine"}


@app.post("/v1/forecast/workforce", dependencies=[Depends(verify_service_token)])
def api_workforce_forecast(req: ForecastRequest):
    return forecast_workforce(req)


@app.post("/v1/forecast/payroll", dependencies=[Depends(verify_service_token)])
def api_payroll_forecast(req: ForecastRequest):
    return forecast_payroll(req)


@app.post("/v1/anomaly-detection", dependencies=[Depends(verify_service_token)])
def api_anomaly_detection(req: AnomalyRequest):
    return detect_anomalies(req)


@app.post("/v1/predictions/{model_key}", dependencies=[Depends(verify_service_token)])
def api_predict(model_key: str, req: PredictionRequest):
    return predict_model(model_key, req)


@app.post("/v1/segmentation", dependencies=[Depends(verify_service_token)])
def api_segmentation(req: SegmentationRequest):
    return segment_workforce(req)


@app.get("/v1/models", dependencies=[Depends(verify_service_token)])
def api_models():
    return {"models": MODEL_REGISTRY}


@app.post("/v1/training-jobs", dependencies=[Depends(verify_service_token)])
def api_training_job(req: TrainingJobRequest):
    return trigger_training_job(req)
