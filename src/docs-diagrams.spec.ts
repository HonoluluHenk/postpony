import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import mermaid from 'mermaid';
import { describe, expect, test } from 'vitest';

const DOCS = resolve(import.meta.dirname, '../docs');

const diagrams = readdirSync(DOCS, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.md'))
  .flatMap((file) => {
    const blocks = readFileSync(join(DOCS, file), 'utf8').matchAll(/^```mermaid\n(.*?)^```/gms);
    return [...blocks].map(([, source = ''], index) => ({ file, number: index + 1, source }));
  });

describe('Mermaid diagrams in docs/', () => {
  test('are found', () => {
    expect(diagrams).not.toHaveLength(0);
  });

  test.each(diagrams)('$file, diagram $number parses', async ({ source }) => {
    await expect(mermaid.parse(source)).resolves.toBeTruthy();
  });
});
