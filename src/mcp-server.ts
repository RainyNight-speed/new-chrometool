#!/usr/bin/env node
import { spawn } from 'node:child_process';
import path from 'node:path';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type CallToolRequest,
  type TextContent,
  McpError,
  ErrorCode
} from '@modelcontextprotocol/sdk/types.js';

type JsonRecord = Record<string, unknown>;

interface ExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

interface RunCliArgs {
  request: JsonRecord;
  traceLevel?: 'minimal' | 'debug';
  failOnUnknownError?: boolean;
  pretty?: boolean;
}

interface RunSmokeArgs {
  concurrency?: number;
  siteIds?: string[];
  extraSites?: boolean;
}

interface RunSmokeGateArgs {
  degradeMode?: 'strict' | 'warn' | 'observe';
}

const distRoot = __dirname;
const projectRoot = path.resolve(distRoot, '..');
const cliEntry = path.join(distRoot, 'cli.js');
const smokeEntry = path.join(distRoot, 'demo', 'real-sites-cn.js');
const smokeGateEntry = path.join(distRoot, 'demo', 'smoke-gate.js');

const parseArgsObject = (input: unknown): JsonRecord => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {};
  }
  return input as JsonRecord;
};

const asTextContent = (value: unknown): TextContent => ({
  type: 'text',
  text: typeof value === 'string' ? value : JSON.stringify(value, null, 2)
});

const execNode = async (
  scriptPath: string,
  scriptArgs: string[] = [],
  stdinPayload?: string
): Promise<ExecResult> => {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptPath, ...scriptArgs], {
      cwd: projectRoot,
      env: process.env
    });

    let stdout = '';
    let stderr = '';

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');

    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('error', (error) => {
      reject(error);
    });
    child.on('close', (code) => {
      resolve({
        exitCode: code ?? 1,
        stdout,
        stderr
      });
    });

    if (stdinPayload !== undefined) {
      child.stdin.write(stdinPayload);
    }
    child.stdin.end();
  });
};

const tryParseJson = (value: string): unknown => {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
};

const requireObject = (value: unknown, label: string): JsonRecord => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new McpError(ErrorCode.InvalidParams, `${label} 必须是对象`);
  }
  return value as JsonRecord;
};

const handleRunCli = async (args: unknown) => {
  const parsed = requireObject(args, 'arguments');
  const request = requireObject(parsed.request, 'request');
  const cliArgs = parsed as unknown as RunCliArgs;
  const runtimeArgs: string[] = [];

  if (cliArgs.traceLevel) {
    runtimeArgs.push('--trace-level', cliArgs.traceLevel);
  }
  if (cliArgs.failOnUnknownError) {
    runtimeArgs.push('--fail-on-unknown-error');
  }
  if (cliArgs.pretty) {
    runtimeArgs.push('--pretty');
  }

  const result = await execNode(cliEntry, runtimeArgs, JSON.stringify(request));
  const parsedStdout = tryParseJson(result.stdout.trim());

  return {
    ok: result.exitCode === 0,
    exitCode: result.exitCode,
    stdout: parsedStdout ?? result.stdout,
    stderr: result.stderr
  };
};

const handleRunSmoke = async (args: unknown) => {
  const parsed = parseArgsObject(args) as RunSmokeArgs;
  const runtimeArgs: string[] = [];
  const concurrency = parsed.concurrency ?? 1;
  const normalized = Math.max(1, Math.min(2, Math.floor(concurrency)));
  runtimeArgs.push('--concurrency', String(normalized));

  if (Array.isArray(parsed.siteIds) && parsed.siteIds.length > 0) {
    runtimeArgs.push('--site-ids', parsed.siteIds.join(','));
  }
  if (parsed.extraSites) {
    runtimeArgs.push('--extra-sites');
  }

  const result = await execNode(smokeEntry, runtimeArgs);
  return {
    ok: result.exitCode === 0,
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr
  };
};

const handleRunSmokeGate = async (args: unknown) => {
  const parsed = parseArgsObject(args) as RunSmokeGateArgs;
  const runtimeArgs: string[] = [
    '--threshold-config',
    'smoke-gate.thresholds.json',
    '--threshold-profile',
    'ci'
  ];
  if (parsed.degradeMode) {
    runtimeArgs.push('--degrade-mode', parsed.degradeMode);
  }
  const result = await execNode(smokeGateEntry, runtimeArgs);
  return {
    ok: result.exitCode === 0,
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr
  };
};

const server = new Server(
  {
    name: 'new-chrometool-mcp',
    version: '0.1.0'
  },
  {
    capabilities: {
      tools: {}
    }
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'run_cli',
      description: '执行 new-chrometool CLI 请求（snapshot/action/flow）。',
      inputSchema: {
        type: 'object',
        properties: {
          request: {
            type: 'object',
            description: '与 new-chrometool CLI 相同的请求 JSON。'
          },
          traceLevel: {
            type: 'string',
            enum: ['minimal', 'debug'],
            description: '可选 trace 级别。'
          },
          failOnUnknownError: {
            type: 'boolean',
            description: '是否对 UnknownError 直接失败。'
          },
          pretty: {
            type: 'boolean',
            description: '是否输出格式化 JSON。'
          }
        },
        required: ['request'],
        additionalProperties: false
      }
    },
    {
      name: 'run_smoke_real_sites_cn',
      description: '运行真实站点 smoke（中国站点集合）。',
      inputSchema: {
        type: 'object',
        properties: {
          concurrency: {
            type: 'integer',
            minimum: 1,
            maximum: 2,
            description: '站点并发度，默认 1，最大 2。'
          },
          siteIds: {
            type: 'array',
            items: {
              type: 'string'
            },
            description: '可选，仅运行指定站点。'
          },
          extraSites: {
            type: 'boolean',
            description: '是否包含 extra 站点集。'
          }
        },
        additionalProperties: false
      }
    },
    {
      name: 'run_smoke_gate_ci',
      description: '执行 smoke gate（ci profile）。',
      inputSchema: {
        type: 'object',
        properties: {
          degradeMode: {
            type: 'string',
            enum: ['strict', 'warn', 'observe'],
            description: '可选降级模式。'
          }
        },
        additionalProperties: false
      }
    }
  ]
}));

server.setRequestHandler(CallToolRequestSchema, async (request: CallToolRequest) => {
  const toolName = request.params.name;
  const args = request.params.arguments;

  try {
    if (toolName === 'run_cli') {
      const payload = await handleRunCli(args);
      return { content: [asTextContent(payload)] };
    }
    if (toolName === 'run_smoke_real_sites_cn') {
      const payload = await handleRunSmoke(args);
      return { content: [asTextContent(payload)] };
    }
    if (toolName === 'run_smoke_gate_ci') {
      const payload = await handleRunSmokeGate(args);
      return { content: [asTextContent(payload)] };
    }
    throw new McpError(ErrorCode.MethodNotFound, `未知工具: ${toolName}`);
  } catch (error) {
    if (error instanceof McpError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [asTextContent({ ok: false, message })],
      isError: true
    };
  }
});

const main = async () => {
  const transport = new StdioServerTransport();
  await server.connect(transport);
};

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exit(1);
});
