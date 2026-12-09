#!/usr/bin/env bash
# CrisisProof — Google Cloud Shell Production Deployment & Live Verification Script
# Usage:
#   export PROJECT_ID="your-gcp-project-id"
#   export GEMINI_API_KEY="your-gemini-api-key"
#   bash scripts/deploy_cloud_run.sh

set -euo pipefail

PROJECT_ID="${PROJECT_ID:?Set PROJECT_ID first (gcloud config get-value project)}"
REGION="${REGION:-asia-south1}"
SERVICE_NAME="${SERVICE_NAME:-crisisproof}"
GCS_BUCKET="${GCS_BUCKET:-${PROJECT_ID}-crisisproof-evidence}"

echo "==> 1. Configuring GCP project ($PROJECT_ID) and enabling required APIs..."
gcloud config set project "$PROJECT_ID"
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  secretmanager.googleapis.com \
  storage.googleapis.com \
  logging.googleapis.com

echo "==> 2. Creating GCS evidence bucket (gs://$GCS_BUCKET) if absent..."
gcloud storage buckets describe "gs://${GCS_BUCKET}" >/dev/null 2>&1 || \
  gcloud storage buckets create "gs://${GCS_BUCKET}" --location="$REGION" --uniform-bucket-level-access

echo "==> 3. Creating/updating Secret Manager secrets..."
create_or_update_secret() {
  local name="$1"
  local value="$2"
  if gcloud secrets describe "$name" >/dev/null 2>&1; then
    printf "%s" "$value" | gcloud secrets versions add "$name" --data-file=- >/dev/null
  else
    printf "%s" "$value" | gcloud secrets create "$name" --replication-policy="automatic" --data-file=- >/dev/null
  fi
}

create_or_update_secret "crisisproof-gemini-api-key" "${GEMINI_API_KEY:?Set GEMINI_API_KEY}"
create_or_update_secret "crisisproof-jwt-secret" "$(openssl rand -hex 32)"
create_or_update_secret "crisisproof-audit-hmac-secret" "$(openssl rand -hex 32)"

echo "==> 4. Running Cloud Build (pytest + Docker build + Cloud Run deploy)..."
gcloud builds submit --config cloudbuild.yaml .

echo "==> 5. Resolving live Cloud Run service URL..."
SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" --region="$REGION" --format='value(status.url)')
echo "Live Service URL: $SERVICE_URL"

echo "==> 6. Verifying /api/health..."
curl -fsS "${SERVICE_URL}/api/health"
echo ""

echo "==> 7. Logging in as Operator & verifying /api/metrics..."
TOKEN=$(curl -fsS -X POST "${SERVICE_URL}/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"CloudRunVerifier","access_code":"EOC-2026","role":"operator"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

curl -fsS "${SERVICE_URL}/api/metrics"
echo ""

echo "==> 8. Verifying cryptographic audit chain..."
curl -fsS "${SERVICE_URL}/api/incidents/INC-DEMO-01/audit/verify" \
  -H "Authorization: Bearer ${TOKEN}"
echo ""

echo "==> 9. Tail recent Cloud Logging structured JSON entries..."
gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=${SERVICE_NAME}" \
  --limit=5 --format="table(timestamp,severity,jsonPayload.message,jsonPayload.request_id,jsonPayload.latency_ms)"

echo "==> Deployment & live verification complete!"
