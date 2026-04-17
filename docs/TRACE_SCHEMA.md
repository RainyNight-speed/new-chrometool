# Trace Schema v1

Updated: 2026-04-17

## Envelope

Each trace event line (JSONL) uses the schema:

- `schema`: `new-chrometool.trace`
- `traceVersion`: `1.0.0`
- `runId`: run-level identifier
- `stepId`: event identifier within the run
- `name`: step name
- `layer`: `locator | readiness | action | wait | recovery | unknown`
- `status`: `pending | success | failed`
- `startedAt` / `endedAt` / `durationMs`
- `sessionId`: session identifier (defaults to `runId`)
- `pageId`: page/target identifier (defaults to `page-unknown`)
- `actionId`: action correlation identifier

Optional fields:

- `target`
- `attempt` / `maxAttempts`
- `details`

Recorder-level report fields:

- `traceLevel`: `minimal | debug`

## Identity Strategy

- `sessionId`: default to `runId`, can be overridden by recorder options or step metadata.
- `pageId`: default to `page-unknown`, should be set from CDP `targetId` after page open.
- `actionId`: auto-generated if not provided; recovery path can pass explicit `actionId`.

## Backward Compatibility

`parseTraceStep` and `parseTraceJsonLines` support legacy traces missing:

- `traceVersion`
- `schema`
- `sessionId/pageId/actionId`

Legacy records are normalized to v1 shape with:

- `traceVersion = 0.9.0-legacy`
- `schema = new-chrometool.trace`
- identity fields filled by defaults.

## Trace Level

- `minimal` (default): keep compact details (`selector/layer/code/error summary`).
- `debug`: keep full step details payload.
