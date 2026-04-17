import fs from 'node:fs/promises';
import path from 'node:path';
import { buildSmokeTemplateSuggestions } from '../smoke/template-suggestions';

interface CliArgs {
  latest: string;
  output: string;
}

const parseArgs = (argv: string[]): CliArgs => {
  const argsMap: Record<string, string | undefined> = {};
  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (!current || !current.startsWith('--')) {
      continue;
    }
    const next = argv[index + 1];
    if (!next || next.startsWith('--')) {
      argsMap[current] = 'true';
      continue;
    }
    argsMap[current] = next;
    index += 1;
  }

  const latest = argsMap['--latest']
    ?? path.resolve(process.cwd(), 'output', 'real-sites-cn', 'smoke-latest.json');
  const output = argsMap['--output']
    ?? path.resolve(process.cwd(), 'output', 'real-sites-cn', 'smoke-template-suggestions.json');
  return { latest, output };
};

const parseJson = (content: string, filePath: string): unknown => {
  const normalized = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;
  try {
    return JSON.parse(normalized) as unknown;
  } catch {
    throw new Error(`Failed to parse json: ${filePath}`);
  }
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const latestPath = path.resolve(process.cwd(), args.latest);
  const outputPath = path.resolve(process.cwd(), args.output);
  const latestRaw = await fs.readFile(latestPath, 'utf8');
  const latest = parseJson(latestRaw, latestPath);
  const suggestions = buildSmokeTemplateSuggestions(latest);

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(suggestions, null, 2), 'utf8');

  process.stdout.write(`Template suggestions generated: ${outputPath}\n`);
  process.stdout.write(
    `- sourceRunId=${suggestions.sourceRunId}, totalSites=${suggestions.totalSites}, suggestedSites=${suggestions.suggestedSites}\n`
  );
};

main().catch((error) => {
  process.stderr.write(String(error instanceof Error ? error.message : error) + '\n');
  process.exitCode = 1;
});
