#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { connectBrowser, type ConnectBrowserOptions } from './cdp/browser-connector';
import type { NetworkObserver } from './cdp/network-observer';
import type { ConsoleObserver } from './cdp/console-observer';
import { capturePageSnapshot } from './snapshot/capture-page-snapshot';
import { safeClick } from './action/safe-click';
import { safeFill } from './action/safe-fill';
import { safeSelect } from './action/safe-select';
import { safeUpload } from './action/safe-upload';
import { safePress } from './action/safe-press';
import { safeScrollIntoView } from './action/safe-scroll-into-view';
import type { TargetDescriptor } from './locator/types';
import type { StateCondition } from './state/types';
import type { ReadinessOptions } from './readiness/types';
import type { RecoveryOptions } from './recovery/types';
import { runLoginFlow } from './flows/login-flow';
import { runSearchFlow } from './flows/search-flow';
import { runFormSubmission } from './flows/form-submission-flow';
import type { LoginFlowInput, SearchFlowInput, FormSubmissionInput } from './flows/types';
import { TraceRecorder } from './trace/trace-recorder';
import type { TraceOptions } from './trace/types';
import { isAutomationError, type AutomationError } from './shared/errors';
import { getFailureLayer } from './shared/error-layer';
import {
  assertUnknownErrorGate,
  mergeTraceOptionsWithCliArgs,
  parseCliRuntimeArgs,
  type CliRuntimeArgs
} from './cli/runtime-controls';

type CliCommand = 'snapshot' | 'action' | 'flow';
type CliAction = 'safeClick' | 'safeFill' | 'safeSelect' | 'safeUpload' | 'safePress' | 'safeScrollIntoView';
type CliFlow = 'login' | 'search' | 'formSubmission';

interface CliBaseRequest {
  command: CliCommand;
  browser?: ConnectBrowserOptions;
  page?: { url: string };
  trace?: TraceOptions;
  networkObserver?: boolean;
  consoleObserver?: boolean;
}

interface CliSnapshotRequest extends CliBaseRequest {
  command: 'snapshot';
  page: { url: string };
}

interface CliActionRequest extends CliBaseRequest {
  command: 'action';
  action: CliAction;
  target?: TargetDescriptor;
  value?: string;
  files?: string[];
  key?: string;
  waitFor?: StateCondition;
  readiness?: ReadinessOptions;
  recovery?: RecoveryOptions;
  page: { url: string };
}

interface CliLoginFlowRequest extends CliBaseRequest {
  command: 'flow';
  flow: 'login';
  input: LoginFlowInput;
  page: { url: string };
}

interface CliSearchFlowRequest extends CliBaseRequest {
  command: 'flow';
  flow: 'search';
  input: SearchFlowInput;
  page: { url: string };
}

interface CliFormSubmissionFlowRequest extends CliBaseRequest {
  command: 'flow';
  flow: 'formSubmission';
  input: FormSubmissionInput;
  page: { url: string };
}

type CliFlowRequest = CliLoginFlowRequest | CliSearchFlowRequest | CliFormSubmissionFlowRequest;

type CliRequest = CliSnapshotRequest | CliActionRequest | CliFlowRequest;

const usage = `Usage:
  new-chrometool --input <path>
  cat request.json | new-chrometool

Flags:
  --trace-level minimal|debug
  --fail-on-unknown-error

Input JSON structure:
  { "command": "snapshot" | "action" | "flow", ... }
`;

const readStdin = async (): Promise<string> => {
  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', reject);
  });
};

const readInput = async (inputPath?: string): Promise<string> => {
  if (inputPath) {
    const resolved = path.resolve(process.cwd(), inputPath);
    return fs.readFile(resolved, 'utf8');
  }
  if (process.stdin.isTTY) {
    throw new Error('No input provided. Use --input or pipe JSON to stdin.');
  }
  return readStdin();
};

const writeJson = (payload: unknown, pretty: boolean, stream: NodeJS.WriteStream) => {
  const content = JSON.stringify(payload, null, pretty ? 2 : 0);
  stream.write(content + '\n');
};

const requireString = (value: unknown, label: string): string => {
  if (typeof value !== 'string' || !value) {
    throw new Error(`${label} is required`);
  }
  return value;
};

const parseRequest = (payload: unknown): CliRequest => {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Input JSON must be an object');
  }
  const command = (payload as { command?: string }).command as CliCommand | undefined;
  if (!command) {
    throw new Error('command is required');
  }
  return payload as CliRequest;
};

const serializeError = (error: unknown) => {
  if (isAutomationError(error)) {
    const automationError = error as AutomationError;
    return {
      name: automationError.name,
      message: automationError.message,
      code: automationError.code,
      layer: getFailureLayer(automationError),
      details: automationError.details,
      cause: (automationError as { cause?: unknown }).cause
    };
  }
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message
    };
  }
  return { name: 'UnknownError', message: String(error) };
};

const run = async (args: CliRuntimeArgs) => {
  if (args.help) {
    process.stdout.write(usage + '\n');
    return;
  }

  const input = await readInput(args.inputPath);
  const raw = input.trim();
  if (!raw) {
    throw new Error('Empty input');
  }
  const request = parseRequest(JSON.parse(raw));
  const pageUrl = requireString(request.page?.url, 'page.url');

  const trace = new TraceRecorder(mergeTraceOptionsWithCliArgs(request.trace, args));
  const browser = await connectBrowser({ launch: true, headless: true, ...(request.browser ?? {}) });
  let networkObserver: NetworkObserver | undefined;
  let consoleObserver: ConsoleObserver | undefined;

  try {
    const page = await browser.openPage(pageUrl);
    trace.setPageId(page.targetId);

    if (request.networkObserver) {
      networkObserver = page.createNetworkObserver();
      await networkObserver.start();
    }

    if (request.consoleObserver) {
      consoleObserver = page.createConsoleObserver();
      await consoleObserver.start();
    }

    await page.navigate(pageUrl);

    if (request.command === 'snapshot') {
      const snapshot = await capturePageSnapshot(page);
      await page.close();
      await trace.flush();
      assertUnknownErrorGate(trace.getSteps(), args.failOnUnknownError);
      writeJson(
        {
          ok: true,
          command: request.command,
          result: snapshot,
          trace: { runId: trace.getRunId(), outputDir: trace.getOutputDir() },
          network: networkObserver ? networkObserver.getSummary() : undefined,
          console: consoleObserver ? consoleObserver.getEntries() : undefined
        },
        args.pretty,
        process.stdout
      );
      return;
    }

    if (request.command === 'action') {
      const action = request.action;
      let result: unknown;
      if (action === 'safeClick') {
        result = await safeClick(page, request.target as TargetDescriptor, {
          trace,
          waitFor: request.waitFor,
          readiness: request.readiness,
          recovery: request.recovery,
          networkObserver
        });
      } else if (action === 'safeFill') {
        result = await safeFill(page, request.target as TargetDescriptor, requireString(request.value, 'value'), {
          trace,
          waitFor: request.waitFor,
          readiness: request.readiness,
          recovery: request.recovery,
          networkObserver
        });
      } else if (action === 'safeSelect') {
        result = await safeSelect(page, request.target as TargetDescriptor, requireString(request.value, 'value'), {
          trace,
          waitFor: request.waitFor,
          readiness: request.readiness,
          recovery: request.recovery,
          networkObserver
        });
      } else if (action === 'safeUpload') {
        const files = request.files ?? [];
        if (!files.length) {
          throw new Error('files is required');
        }
        result = await safeUpload(page, request.target as TargetDescriptor, files, {
          trace,
          waitFor: request.waitFor,
          readiness: request.readiness,
          recovery: request.recovery,
          networkObserver
        });
      } else if (action === 'safePress') {
        result = await safePress(page, requireString(request.key, 'key'), {
          trace,
          waitFor: request.waitFor,
          recovery: request.recovery,
          networkObserver
        });
      } else if (action === 'safeScrollIntoView') {
        result = await safeScrollIntoView(page, request.target as TargetDescriptor, {
          trace,
          readiness: request.readiness,
          recovery: request.recovery,
          networkObserver
        });
      } else {
        throw new Error(`Unsupported action: ${action}`);
      }

      await page.close();
      await trace.flush();
      assertUnknownErrorGate(trace.getSteps(), args.failOnUnknownError);
      writeJson(
        {
          ok: true,
          command: request.command,
          action,
          result,
          trace: { runId: trace.getRunId(), outputDir: trace.getOutputDir() },
          network: networkObserver ? networkObserver.getSummary() : undefined,
          console: consoleObserver ? consoleObserver.getEntries() : undefined
        },
        args.pretty,
        process.stdout
      );
      return;
    }

    if (request.command === 'flow') {
      const flow = request.flow;
      let result: unknown = {};

      if (flow === 'login') {
        await runLoginFlow(page, { ...request.input, trace, networkObserver });
      } else if (flow === 'search') {
        result = await runSearchFlow(page, { ...request.input, trace, networkObserver });
      } else if (flow === 'formSubmission') {
        await runFormSubmission(page, { ...request.input, trace, networkObserver });
      } else {
        throw new Error('Unsupported flow');
      }

      await page.close();
      await trace.flush();
      assertUnknownErrorGate(trace.getSteps(), args.failOnUnknownError);
      writeJson(
        {
          ok: true,
          command: request.command,
          flow,
          result,
          trace: { runId: trace.getRunId(), outputDir: trace.getOutputDir() },
          network: networkObserver ? networkObserver.getSummary() : undefined,
          console: consoleObserver ? consoleObserver.getEntries() : undefined
        },
        args.pretty,
        process.stdout
      );
      return;
    }

    throw new Error('Unsupported command');
  } finally {
    await browser.close();
  }
};

let cliArgs: CliRuntimeArgs;
try {
  cliArgs = parseCliRuntimeArgs(process.argv.slice(2));
} catch (error) {
  writeJson({ ok: false, error: serializeError(error) }, false, process.stderr);
  process.exit(1);
}

run(cliArgs).catch((error) => {
  writeJson({ ok: false, error: serializeError(error) }, cliArgs.pretty, process.stderr);
  process.exit(1);
});
