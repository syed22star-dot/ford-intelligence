FROM python:3.13-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY ford ./ford
COPY data/processed ./data/processed
COPY artifacts ./artifacts
RUN useradd -m appuser
USER appuser
EXPOSE 8000
CMD ["sh", "-c", "uvicorn ford.api:app --host 0.0.0.0 --port ${PORT:-8000}"]
