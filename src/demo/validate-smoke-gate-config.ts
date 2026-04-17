import fs from 'node:fs/promises';
import path from 'node:path';
import { validateSmokeGateThresholdConfig } from '../smoke/smoke-gate-config';

interface CliArgs {
  config: string;
  schema: string;
}

const parseArgs = (argv: string[]): CliArgs => {
  const argsMap: Record<string, string | undefined> = {};

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (!current || current === '--') {
      continue;
    }
    if (!current.startsWith('--')) {
      continue;
    }
    const next = argv[index + 1];
    if (!next || next.startsWith('--')) {
      continue;
    }
    argsMap[current] = next;
    index += 1;
  }

  return {
    config: argsMap['--config'] ?? 'smoke-gate.thresholds.json',
    schema: argsMap['--schema'] ?? 'smoke-gate.thresholds.schema.json'
  };
};

const parseJsonContent = (content: string, filePath: string): unknown => {
  const normalized = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  try {
    return JSON.parse(normalized) as unknown;
  } catch {
    throw new Error(`json parse failed: ${filePath}`);
  }
};

const readJson = async (filePath: string): Promise<unknown> => {
  const resolved = path.resolve(process.cwd(), filePath);
  try {
    const content = await fs.readFile(resolved, 'utf8');
    return parseJsonContent(content, filePath);
  } catch (error) {
    if (error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`file not found: ${filePath}`);
    }
    throw error;
  }
};

const validateSchemaEnvelope = (schemaValue: unknown): string[] => {
  const errors: string[] = [];
  if (!schemaValue || typeof schemaValue !== 'object' || Array.isArray(schemaValue)) {
    return ['schema root should be an object'];
  }
  const schema = schemaValue as Record<string, unknown>;
  if (typeof schema.$schema !== 'string' || schema.$schema.length === 0) {
    errors.push('schema.$schema should be a non-empty string');
  }
  if (!schema.properties || typeof schema.properties !== 'object' || Array.isArray(schema.properties)) {
    errors.push('schema.properties should be an object');
  }
  if (!schema.$defs || typeof schema.$defs !== 'object' || Array.isArray(schema.$defs)) {
    errors.push('schema.$defs should be an object');
  }
  return errors;
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));

  const schema = await readJson(args.schema);
  const schemaErrors = validateSchemaEnvelope(schema);
  if (schemaErrors.length > 0) {
    for (const error of schemaErrors) {
      process.stderr.write(`SchemaError: ${error}\n`);
    }
    process.exitCode = 1;
    return;
  }

  const config = await readJson(args.config);
  const configErrors = validateSmokeGateThresholdConfig(config);
  if (configErrors.length > 0) {
    process.stderr.write(`Invalid threshold config: ${args.config}\n`);
    for (const error of configErrors) {
      process.stderr.write(`- ${error}\n`);
    }
    process.exitCode = 1;
    return;
  }

  process.stdout.write(`Threshold config is valid: ${args.config}\n`);
};

main().catch((error) => {
  process.stderr.write(String(error instanceof Error ? error.message : error) + '\n');
  process.exitCode = 1;
});
