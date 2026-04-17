import fs from 'node:fs/promises';
import path from 'node:path';
import { validateSearchProfileInput } from '../flows/search-profile-validator';

interface CliArgs {
  profile: string | undefined;
  sitesFile: string | undefined;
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
    profile: argsMap['--profile'],
    sitesFile: argsMap['--sites-file'],
    schema: argsMap['--schema'] ?? 'search-profile.schema.json'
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
  if (!schema.$defs || typeof schema.$defs !== 'object' || Array.isArray(schema.$defs)) {
    errors.push('schema.$defs should be an object');
  } else {
    const defs = schema.$defs as Record<string, unknown>;
    if (!defs.searchProfile || typeof defs.searchProfile !== 'object' || Array.isArray(defs.searchProfile)) {
      errors.push('schema.$defs.searchProfile should be an object');
    }
    if (!defs.targetDescriptor || typeof defs.targetDescriptor !== 'object' || Array.isArray(defs.targetDescriptor)) {
      errors.push('schema.$defs.targetDescriptor should be an object');
    }
  }
  return errors;
};

const toIssueLine = (field: string, message: string): string => `${field}: ${message}`;

const validateProfilePayload = (value: unknown, label: string): string[] => {
  const issues = validateSearchProfileInput(value);
  return issues.map((issue) => `${label} -> ${toIssueLine(issue.field, issue.message)}`);
};

const validateSitesFile = (value: unknown, label: string): string[] => {
  const issues: string[] = [];
  if (!Array.isArray(value)) {
    return [`${label} should be an array`];
  }
  value.forEach((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      issues.push(`${label}[${index}] should be an object`);
      return;
    }
    const record = item as Record<string, unknown>;
    const siteId = typeof record.id === 'string' && record.id.length > 0 ? record.id : `index-${index}`;
    if (!('profile' in record)) {
      issues.push(`${label}[${index}] (${siteId}) missing profile`);
      return;
    }
    const profileIssues = validateProfilePayload(record.profile, `${label}[${index}] (${siteId}).profile`);
    issues.push(...profileIssues);
  });
  return issues;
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

  const targetProfile = args.profile;
  const targetSitesFile = args.sitesFile ?? (!targetProfile ? 'smoke-sites-cn.extra.json' : undefined);
  const errors: string[] = [];

  if (targetProfile) {
    const profilePayload = await readJson(targetProfile);
    errors.push(...validateProfilePayload(profilePayload, targetProfile));
  }

  if (targetSitesFile) {
    const sitesPayload = await readJson(targetSitesFile);
    errors.push(...validateSitesFile(sitesPayload, targetSitesFile));
  }

  if (errors.length > 0) {
    process.stderr.write('Invalid SearchProfile configuration:\n');
    for (const issue of errors) {
      process.stderr.write(`- ${issue}\n`);
    }
    process.exitCode = 1;
    return;
  }

  if (targetProfile) {
    process.stdout.write(`Search profile is valid: ${targetProfile}\n`);
  }
  if (targetSitesFile) {
    process.stdout.write(`Site profiles are valid: ${targetSitesFile}\n`);
  }
};

main().catch((error) => {
  process.stderr.write(String(error instanceof Error ? error.message : error) + '\n');
  process.exitCode = 1;
});
