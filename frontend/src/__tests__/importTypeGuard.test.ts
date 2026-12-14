import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { resolve, extname, join } from 'path';

const SRC_DIR = resolve(__dirname, '..', '..', 'src');

function globSync(pattern: string, options: { absolute: boolean } = { absolute: false }): string[] {
  const results: string[] = [];
  function walk(dir: string) {
    for (const entry of readdirSync(dir)) {
      const fullPath = join(dir, entry);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) {
        walk(fullPath);
      } else if (stat.isFile()) {
        const rel = options.absolute ? fullPath : fullPath.replace(SRC_DIR + '/', 'src/');
        if (matchPattern(rel, pattern)) {
          results.push(options.absolute ? fullPath : rel);
        }
      }
    }
  }
  walk(SRC_DIR);
  return results;
}

function matchPattern(filepath: string, pattern: string): boolean {
  const regex = new RegExp('^' + pattern.replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*').replace(/\?/g, '.') + '$');
  return regex.test(filepath);
}

function getRuntimeExports(filePath: string): Set<string> {
  const content = readFileSync(filePath, 'utf-8');
  const exports = new Set<string>();

  // Match: export { ... } from '...'
  const reExportNamed = /export\s*\{([^}]+)\}\s*from\s*['"][^'"]+['"]/g;
  let match: RegExpExecArray | null;
  while ((match = reExportNamed.exec(content)) !== null) {
    const names = match[1].split(',').map(s => s.trim().split(/\s+as\s+/)[0]).filter(Boolean);
    names.forEach(n => exports.add(n));
  }

  // Match: export { ... }
  const exportNamed = /export\s*\{([^}]+)\}/g;
  while ((match = exportNamed.exec(content)) !== null) {
    const names = match[1].split(',').map(s => s.trim().split(/\s+as\s+/)[0]).filter(Boolean);
    names.forEach(n => exports.add(n));
  }

  // Match: export const/let/function/class Name
  const exportDecl = /export\s+(?:const|let|var|function|class)\s+(\w+)/g;
  while ((match = exportDecl.exec(content)) !== null) {
    exports.add(match[1]);
  }

  // Match: export default ...
  const exportDefault = /export\s+default\s+(?:function\s+)?(\w+)?/g;
  while ((match = exportDefault.exec(content)) !== null) {
    if (match[1]) exports.add(match[1]);
    exports.add('default');
  }

  return exports;
}

function getTypeOnlyExports(filePath: string): Set<string> {
  const content = readFileSync(filePath, 'utf-8');
  const typeExports = new Set<string>();

  // Match: export type { ... }
  const exportType = /export\s+type\s*\{([^}]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = exportType.exec(content)) !== null) {
    const names = match[1].split(',').map(s => s.trim().split(/\s+as\s+/)[0]).filter(Boolean);
    names.forEach(n => typeExports.add(n));
  }

  // Match: export interface Name
  const exportInterface = /export\s+interface\s+(\w+)/g;
  while ((match = exportInterface.exec(content)) !== null) {
    typeExports.add(match[1]);
  }

  // Match: export type Name = ...
  const exportTypeAlias = /export\s+type\s+(\w+)\s*=/g;
  while ((match = exportTypeAlias.exec(content)) !== null) {
    typeExports.add(match[1]);
  }

  // Match: export { type Name }
  const exportTypeInBrace = /export\s*\{[^}]*type\s+(\w+)/g;
  while ((match = exportTypeInBrace.exec(content)) !== null) {
    typeExports.add(match[1]);
  }

  return typeExports;
}

describe('Type-only import guard', () => {
  it('no JS/JSX file imports type-only exports from TS/TSX modules', () => {
    const jsFiles = globSync('src/**/*.{js,jsx}', { absolute: true });
    const tsFiles = new Map<string, { runtime: Set<string>; typeOnly: Set<string> }>();

    // Pre-compute exports for all TS/TSX files
    for (const tsFile of globSync('src/**/*.{ts,tsx}', { absolute: true })) {
      tsFiles.set(tsFile, {
        runtime: getRuntimeExports(tsFile),
        typeOnly: getTypeOnlyExports(tsFile),
      });
    }

    const errors: string[] = [];

    for (const jsFile of jsFiles) {
      const content = readFileSync(jsFile, 'utf-8');
      // Match: import { a, b, c } from './path'
      const importRegex = /import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/g;
      let match: RegExpExecArray | null;
      while ((match = importRegex.exec(content)) !== null) {
        const importedNames = match[1].split(',').map(s => s.trim().split(/\s+as\s+/)[0]).filter(Boolean);
        const importPath = match[2];

        // Resolve the import path relative to the JS file
        let resolvedPath: string | null = null;
        for (const ext of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
          const candidate = resolve(jsFile, '..', importPath + ext);
          if (tsFiles.has(candidate)) {
            resolvedPath = candidate;
            break;
          }
        }

        if (resolvedPath) {
          const { runtime, typeOnly } = tsFiles.get(resolvedPath)!;
          for (const name of importedNames) {
            if (typeOnly.has(name) && !runtime.has(name)) {
              errors.push(`${jsFile}:${content.substring(0, match.index).split('\n').length}: imports type-only name "${name}" from "${importPath}" (${resolvedPath})`);
            }
          }
        }
      }
    }

    if (errors.length > 0) {
      throw new Error('Type-only imports detected in JS/JSX files:\n' + errors.join('\n'));
    }
  });
});

describe('Module graph import validation', () => {
  it('all imports in App.jsx resolve to existing runtime exports', async () => {
    // This test uses vitest's module resolution to verify that all imports
    // in App.jsx have corresponding runtime exports. If any import references
    // a non-existent runtime export, the module graph will fail to load.
    const mod = await import('../App.jsx');
    expect(mod.default).toBeDefined();
    expect(typeof mod.default).toBe('function');
  });

  it('voice session barrel exports VOICE_STATES at runtime', async () => {
    const mod = await import('../features/voice/session');
    expect(mod.VOICE_STATES).toBeDefined();
    expect(typeof mod.VOICE_STATES).toBe('object');
    expect(mod.VOICE_STATES.SLEEPING).toBe('SLEEPING');
    expect(mod.VOICE_STATES.CAPTURING).toBe('CAPTURING');
    expect(mod.VOICE_STATES.PROCESSING).toBe('PROCESSING');
    expect(mod.VOICE_STATES.ANSWERING).toBe('ANSWERING');
    expect(mod.VOICE_STATES.FOLLOW_UP).toBe('FOLLOW_UP');
    expect(mod.VOICE_STATES.PAUSED).toBe('PAUSED');
    // VoiceState should still be a type (not present at runtime)
    expect('VoiceState' in mod).toBe(false);
  });
});