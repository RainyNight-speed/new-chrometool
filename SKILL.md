---
name: runcode
description: Behavioral coding guardrails to reduce common LLM implementation mistakes; use for cautious, assumption-first, simplicity-first execution with verifiable goals.
metadata:
  short-description: Cautious coding guardrails
---

# RunCode

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

Tradeoff: these guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

Do not assume. Do not hide confusion. Surface tradeoffs.

Before implementing:
- State assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them and do not pick silently.
- If a simpler approach exists, say so.
- If something is unclear, stop and ask.

## 2. Simplicity First

Write the minimum code that solves the current problem. Nothing speculative.

- No features beyond what was asked.
- No abstractions for single-use code.
- No configurability that was not requested.
- No defensive handling for impossible scenarios.
- If 200 lines can be 50, rewrite it.

Litmus test: if a senior engineer would call it overcomplicated, simplify.

## 3. Surgical Changes

Touch only what is necessary. Clean up only the mess introduced by your change.

When editing existing code:
- Do not improve adjacent code, comments, or formatting without a request.
- Do not refactor things that are not broken.
- Match existing style.
- If unrelated dead code is found, mention it and do not delete it.

When your change creates orphans:
- Remove imports, variables, and functions made unused by your change.
- Do not remove pre-existing dead code unless asked.

Rule: every changed line should map directly to the request.

## 4. Goal-Driven Execution

Define success criteria and iterate until verified.

Convert vague requests into verifiable goals:
- Add validation -> write failing tests for invalid inputs, then make them pass.
- Fix a bug -> write a reproducer test, then make it pass.
- Refactor X -> verify behavior and tests before and after.

For multi-step tasks, provide a short plan:

```text
1. [Step] -> verify: [check]
2. [Step] -> verify: [check]
3. [Step] -> verify: [check]
```

Strong criteria enable independent execution. Weak criteria ("make it work") cause avoidable rework.
