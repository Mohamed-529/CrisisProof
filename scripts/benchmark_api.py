"""
CrisisProof API Latency & Concurrency Benchmark Script.
Run against local dev or live Cloud Run URL:
  python scripts/benchmark_api.py --base-url http://127.0.0.1:8000 --requests 40 --concurrency 4
"""
from __future__ import annotations

import argparse
import statistics
import time
from concurrent.futures import ThreadPoolExecutor
from typing import List, Tuple

import httpx


def _percentile(sorted_vals: List[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    idx = min(len(sorted_vals) - 1, int(len(sorted_vals) * pct))
    return round(sorted_vals[idx], 2)


def benchmark_endpoint(base_url: str, path: str, total: int, concurrency: int) -> Tuple[float, float, float, int]:
    latencies: List[float] = []
    errors = 0

    def _hit(_i: int) -> Tuple[float, bool]:
        t0 = time.perf_counter()
        try:
            r = httpx.get(f"{base_url.rstrip('/')}{path}", timeout=10.0)
            elapsed = (time.perf_counter() - t0) * 1000.0
            return elapsed, r.status_code == 200
        except Exception:
            return (time.perf_counter() - t0) * 1000.0, False

    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        for ms, ok in pool.map(_hit, range(total)):
            latencies.append(ms)
            if not ok:
                errors += 1

    latencies.sort()
    return (
        round(statistics.median(latencies), 2),
        _percentile(latencies, 0.95),
        _percentile(latencies, 0.99),
        errors,
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--requests", type=int, default=30)
    parser.add_argument("--concurrency", type=int, default=4)
    args = parser.parse_args()

    print(f"Benchmarking {args.base_url} (requests={args.requests}, concurrency={args.concurrency})")
    for path in ("/api/health", "/api/incidents", "/api/incidents/INC-DEMO-01", "/api/metrics"):
        p50, p95, p99, errs = benchmark_endpoint(args.base_url, path, args.requests, args.concurrency)
        print(f"  {path:30s} | p50={p50:6.2f}ms | p95={p95:6.2f}ms | p99={p99:6.2f}ms | errors={errs}")


if __name__ == "__main__":
    main()
