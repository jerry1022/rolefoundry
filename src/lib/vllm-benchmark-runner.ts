/** Downloads a repeatable workload for an already running local completion server. */
export const vllmBenchmarkRunner = String.raw`#!/usr/bin/env bash
set -eu

if [ "$#" -lt 3 ] || [ "$#" -gt 4 ]; then
  printf 'Usage: bash rolefoundry-vllm-benchmark.sh baseline|candidate PORT MODEL [TOKENIZER]\n' >&2
  exit 2
fi

run="$1"
port="$2"
model="$3"
case "$run" in
  baseline|candidate) ;;
  *) printf 'Choose baseline or candidate.\n' >&2; exit 2 ;;
esac
case "$port" in
  ''|*[!0-9]*|??????*) printf 'Enter a local port from 1 to 65535.\n' >&2; exit 2 ;;
esac
if [ "$port" -lt 1 ] || [ "$port" -gt 65535 ]; then
  printf 'Enter a local port from 1 to 65535.\n' >&2
  exit 2
fi
case "$model" in
  ''|-*) printf 'Enter the model name served by vLLM.\n' >&2; exit 2 ;;
esac
tokenizer="$model"
if [ "$#" -eq 4 ]; then
  tokenizer="$4"
fi
case "$tokenizer" in
  ''|-*) printf 'Enter a tokenizer ID or local directory.\n' >&2; exit 2 ;;
esac
if ! command -v vllm >/dev/null 2>&1; then
  printf 'Install vLLM with benchmark support in this environment.\n' >&2
  exit 2
fi

output_dir="$(mktemp -d "./rolefoundry-vllm-$run.XXXXXX")"
vllm bench serve \
  --backend openai \
  --host 127.0.0.1 \
  --port "$port" \
  --endpoint /v1/completions \
  --model "$model" \
  --tokenizer "$tokenizer" \
  --dataset-name random \
  --random-input-len 128 \
  --random-output-len 64 \
  --num-prompts 100 \
  --seed 23 \
  --request-rate 8 \
  --max-concurrency 16 \
  --percentile-metrics ttft \
  --metric-percentiles 95 \
  --save-result \
  --result-dir "$output_dir" \
  --result-filename "$run.json"

if [ ! -s "$output_dir/$run.json" ]; then
  printf 'vLLM did not save a benchmark summary.\n' >&2
  exit 1
fi

printf 'Open %s/%s.json in the worksheet.\n' "$output_dir" "$run"
`;
