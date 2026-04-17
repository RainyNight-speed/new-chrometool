import fs from 'node:fs/promises';
import path from 'node:path';

export interface CleanupStaleReportFilesOptions {
  cwd?: string;
}

export interface CleanupStaleReportFilesResult {
  requestedCount: number;
  removedPaths: string[];
  missingPaths: string[];
  failed: Array<{ path: string; error: string }>;
}

const resolvePath = (inputPath: string, cwd: string): string => {
  if (path.isAbsolute(inputPath)) {
    return inputPath;
  }
  return path.resolve(cwd, inputPath);
};

export const cleanupStaleReportFiles = async (
  stalePaths: string[],
  options: CleanupStaleReportFilesOptions = {}
): Promise<CleanupStaleReportFilesResult> => {
  const cwd = options.cwd ?? process.cwd();
  const removedPaths: string[] = [];
  const missingPaths: string[] = [];
  const failed: Array<{ path: string; error: string }> = [];
  for (const stalePath of stalePaths) {
    const targetPath = resolvePath(stalePath, cwd);
    try {
      await fs.unlink(targetPath);
      removedPaths.push(targetPath);
    } catch (error) {
      if (error instanceof Error && 'code' in error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
        missingPaths.push(targetPath);
        continue;
      }
      const message = error instanceof Error ? error.message : String(error);
      failed.push({ path: targetPath, error: message });
    }
  }
  return {
    requestedCount: stalePaths.length,
    removedPaths,
    missingPaths,
    failed
  };
};
