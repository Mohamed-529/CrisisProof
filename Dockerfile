# Multi-stage Dockerfile for Google Cloud Run (Non-Root Runtime + Healthcheck)

# Stage 1: Build React + Vite + Tailwind Frontend
FROM node:22-slim AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Hardened Python FastAPI Runtime serving API + Built Frontend
FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080 \
    CRISISPROOF_DATA_DIR=/app/backend/data

WORKDIR /app

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/ ./backend/
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

# Run as dedicated non-root user for container security
RUN groupadd --system crisisproof \
    && useradd --system --gid crisisproof --home /app crisisproof \
    && mkdir -p /app/backend/data/uploads \
    && chown -R crisisproof:crisisproof /app

USER crisisproof

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.getenv(\"PORT\", \"8080\")}/api/health', timeout=3)" || exit 1

CMD ["sh", "-c", "uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT:-8080}"]
