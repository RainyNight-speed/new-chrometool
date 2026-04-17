# 错误模型（草案）

## 核心错误码

- `ELEMENT_NOT_FOUND`
- `ELEMENT_NOT_INTERACTABLE`
- `ELEMENT_OBSCURED`
- `NAVIGATION_NOT_OBSERVED`
- `REQUEST_FAILED`
- `UI_NOT_UPDATED`
- `TIMEOUT`
- `UNSUPPORTED_OPERATION`

## 错误分层（Failure Layer）

- `locator`：目标定位失败（如 `ELEMENT_NOT_FOUND`）
- `readiness`：元素可交互状态不满足（如 `ELEMENT_NOT_INTERACTABLE` / `ELEMENT_OBSCURED`）
- `action`：动作执行链路失败（如 `REQUEST_FAILED` / `UNSUPPORTED_OPERATION`）
- `wait`：后置状态等待失败（如 `TIMEOUT` / `UI_NOT_UPDATED` / `NAVIGATION_NOT_OBSERVED`）
- `recovery`：恢复链路失败（恢复动作执行异常）
- `unknown`：非 `AutomationError` 或未识别错误

## 当前默认恢复策略

### `ELEMENT_NOT_FOUND`

- 重新采集快照
- 重新评分候选元素
- 达到重试上限后失败

### `ELEMENT_NOT_INTERACTABLE`

- 等待页面短暂稳定
- 再次采集快照并重试

### `ELEMENT_OBSCURED`

- 当前版本会短暂等待后重试

### `TIMEOUT`

- 输出等待条件、超时参数、最后一次观测结果

### `UI_NOT_UPDATED`

- 等待短暂网络空闲窗口后重试

### `REQUEST_FAILED`

- 退避重试（最多 2 次）

## 可插拔恢复策略（按错误码/层级）

恢复策略支持两种注入方式：

- 全局注册：`registerRecoveryStrategy(...)`
- 单次调用注入：`recovery.strategies`

匹配维度：

- `match.codes`（错误码）
- `match.layers`（失败层级）
- `match.actions`（动作名）

常用字段：

- `maxRetries`：覆盖默认重试上限
- `baseDelayMs/backoffFactor/jitterMs/extraDelayMs`：控制退避
- `run(context)`：自定义恢复动作（可调用 `context.wait(ms)`）
- 恢复成功后会在 `ActionResult.recovery` 输出摘要；若最终失败，会写入 `error.details.recovery`
- `runSearchFlow` 失败时会附加 `error.details.flowDiagnostics`（环境复杂度 + 反爬信号 + 恢复摘要）

## 错误结构

```ts
interface AutomationErrorShape {
  code: string;
  message: string;
  details?: unknown;
  cause?: unknown;
}
```

## 动作错误 details 结构

```ts
interface ActionErrorDetails {
  action: string;
  target?: TargetDescriptor;
  selector?: string;
  readiness?: ReadyState;
  waitFor?: StateCondition;
  lastObservation?: unknown;
  candidates?: LocatorMatch[];
  details?: Record<string, unknown>;
}
```

## 设计原则

- 错误码优先于笼统 message
- 错误 details 必须带上下文
- 动作失败和断言失败分开建模
- 恢复策略集中在 `src/recovery/with-recovery.ts`
