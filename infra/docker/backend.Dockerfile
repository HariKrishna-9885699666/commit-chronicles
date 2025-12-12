FROM python:3.11-slim

WORKDIR /app

COPY apps/backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY apps/backend /app/apps/backend
# COPY packages /app/packages # Uncomment if shared packages are used in backend

ENV PYTHONPATH=/app

CMD ["uvicorn", "apps.backend.api.main:app", "--host", "0.0.0.0", "--port", "8000"]
