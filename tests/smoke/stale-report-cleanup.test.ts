import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cleanupStaleReportFiles } from '../../src/smoke/stale-report-cleanup';

describe('cleanupStaleReportFiles', () => {
  it('removes existing files and reports missing files', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nct-cleanup-'));
    const fileA = path.join(tempDir, 'a.report.json');
    const fileB = path.join(tempDir, 'b.report.json');
    const fileMissing = path.join(tempDir, 'missing.report.json');
    await fs.writeFile(fileA, '{}', 'utf8');
    await fs.writeFile(fileB, '{}', 'utf8');

    const result = await cleanupStaleReportFiles([fileA, fileMissing, fileB]);
    expect(result.requestedCount).toBe(3);
    expect(result.removedPaths).toEqual([fileA, fileB]);
    expect(result.missingPaths).toEqual([fileMissing]);
    expect(result.failed).toEqual([]);

    await expect(fs.access(fileA)).rejects.toBeDefined();
    await expect(fs.access(fileB)).rejects.toBeDefined();
  });

  it('supports relative stale paths with cwd option', async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nct-cleanup-cwd-'));
    const relativePath = 'c.report.json';
    await fs.writeFile(path.join(tempDir, relativePath), '{}', 'utf8');

    const result = await cleanupStaleReportFiles([relativePath], { cwd: tempDir });
    expect(result.removedPaths).toEqual([path.join(tempDir, relativePath)]);
    expect(result.missingPaths).toEqual([]);
    expect(result.failed).toEqual([]);
  });
});
