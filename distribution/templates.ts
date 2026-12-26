import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { walk } from './catalog.ts';
import { packSnapshot } from './snapshot-archive.ts';

export const TEMPLATE_CATALOG_FORMAT = 'tendriller-template-catalog/v1';
export const DEFAULT_TEMPLATE_CATALOG_URL = 'https://cookbooks.tendriller.dev/templates/index.json';
const NAME = /^[a-z][a-z0-9-]{0,47}$/u;
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u;
const PARAM_TYPES = new Set(['string', 'number', 'boolean', 'list']);

export interface TemplateParamSpec {
  type: string;
  default?: unknown;
}

export interface TemplateManifest {
  format: 'tendriller-template/v1';
  name: string;
  version: string;
  title: string;
  description: string;
  icon?: string;
  tags?: string[];
  choose?: string[];
  page?: unknown;
  groups?: unknown;
  params?: Record<string, TemplateParamSpec>;
}

export interface TemplateEntry {
  name: string;
  directory: string;
  manifest: TemplateManifest;
  files: Record<string, string>;
  archiveFile: string;
  archiveBytes: Buffer;
  sha256: string;
  size: number;
  digest: string;
}

export interface TemplateCatalogOptions {
  catalogUrl?: string;
  sourceBase?: string;
  includeArchiveHashes?: boolean;
}

const sha256 = (bytes: string | Buffer): string => createHash('sha256').update(bytes).digest('hex');

export function validateTemplateManifest(value: unknown, name: string): TemplateManifest {
  const where = `templates/${name}/template.json`;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw Error(`${where} must be a JSON object`);
  }
  const manifest = value as Record<string, unknown>;
  if (manifest.format !== 'tendriller-template/v1') {
    throw Error(`${where} needs "format": "tendriller-template/v1"`);
  }
  if (manifest.name !== name || !NAME.test(name)) {
    throw Error(`${where} name "${String(manifest.name)}" must match folder "${name}"`);
  }
  if (typeof manifest.version !== 'string' || !VERSION.test(manifest.version)) {
    throw Error(`${where} needs a semantic version`);
  }
  for (const key of ['title', 'description']) {
    const text = manifest[key];
    if (typeof text !== 'string' || !text.trim() || text.length > 400) {
      throw Error(`${where} needs a short "${key}"`);
    }
  }
  if (manifest.tags !== undefined && (!Array.isArray(manifest.tags) || manifest.tags.some(t => typeof t !== 'string' || !t.trim() || t.length > 40))) {
    throw Error(`${where} "tags" must be an array of short strings`);
  }
  if (manifest.choose !== undefined && (!Array.isArray(manifest.choose) || manifest.choose.some(c => typeof c !== 'string' || c.length > 200))) {
    throw Error(`${where} "choose" must be an array of short strings`);
  }
  const params = manifest.params ?? {};
  if (typeof params !== 'object' || Array.isArray(params)) {
    throw Error(`${where} "params" must be an object`);
  }
  for (const [key, spec] of Object.entries(params as Record<string, unknown>)) {
    if (!/^[a-z][A-Za-z0-9_]{0,47}$/u.test(key) || !spec || typeof spec !== 'object' || !PARAM_TYPES.has((spec as TemplateParamSpec).type)) {
      throw Error(`${where} param "${key}" has invalid spec`);
    }
  }
  return {
    format: 'tendriller-template/v1',
    name,
    version: manifest.version,
    title: manifest.title as string,
    description: manifest.description as string,
    ...(typeof manifest.icon === 'string' ? { icon: manifest.icon } : {}),
    ...(manifest.tags !== undefined ? { tags: manifest.tags as string[] } : {}),
    ...(manifest.choose !== undefined ? { choose: manifest.choose as string[] } : {}),
    ...(manifest.page !== undefined ? { page: manifest.page } : {}),
    ...(manifest.groups !== undefined ? { groups: manifest.groups } : {}),
    ...(manifest.params !== undefined ? { params: manifest.params as Record<string, TemplateParamSpec> } : {}),
  };
}

/**
 * Scan `templates/<name>/`, validate each template manifest & entrypoints, and pack a
 * deterministic `.tgz` archive with exact SHA-256 and per-file digests.
 */
export function readTemplates(root: string): TemplateEntry[] {
  const base = resolve(root, 'templates');
  if (!existsSync(base)) return [];
  const dirs = readdirSync(base, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const out: TemplateEntry[] = [];
  for (const name of dirs) {
    const dir = join(base, name);
    const manifestPath = join(dir, 'template.json');
    if (!existsSync(manifestPath)) continue;
    const manifest = validateTemplateManifest(JSON.parse(readFileSync(manifestPath, 'utf8')), name);
    const declarative = existsSync(join(dir, 'tendril.json')) && existsSync(join(dir, 'domain.ts'));
    const scripted = existsSync(join(dir, 'agent.ts')) && existsSync(join(dir, 'build.ts')) && (existsSync(join(dir, 'setup.ts')) || existsSync(join(dir, 'domain.ts')));
    if (!declarative && !scripted) {
      throw Error(`templates/${name} needs tendril.json + domain.ts (or agent.ts + build.ts + setup.ts/domain.ts)`);
    }
    const filePaths = walk(dir)
      .map(abs => ({ abs, rel: relative(dir, abs).replaceAll('\\', '/') }))
      .sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
    const files: Record<string, string> = {};
    for (const { abs, rel } of filePaths) {
      if (!lstatSync(abs).isFile()) throw Error(`templates/${name}/${rel} must be a regular file`);
      files[rel] = sha256(readFileSync(abs));
    }
    const archiveBytes = packSnapshot(dir);
    out.push({
      name,
      directory: dir,
      manifest,
      files,
      archiveFile: `${name}.tgz`,
      archiveBytes,
      sha256: sha256(archiveBytes),
      size: archiveBytes.byteLength,
      digest: sha256(JSON.stringify(files)),
    });
  }
  return out;
}

export function templateCatalog(
  entries: TemplateEntry[],
  { catalogUrl = DEFAULT_TEMPLATE_CATALOG_URL, sourceBase, includeArchiveHashes = true }: TemplateCatalogOptions = {},
) {
  return {
    format: TEMPLATE_CATALOG_FORMAT,
    catalogUrl,
    templates: entries.map(entry => ({
      name: entry.name,
      version: entry.manifest.version,
      title: entry.manifest.title,
      description: entry.manifest.description,
      ...(entry.manifest.icon ? { icon: entry.manifest.icon } : {}),
      ...(entry.manifest.tags?.length ? { tags: entry.manifest.tags } : {}),
      ...(entry.manifest.choose?.length ? { choose: entry.manifest.choose } : {}),
      ...(entry.manifest.page ? { page: entry.manifest.page } : {}),
      ...(entry.manifest.params ? { params: entry.manifest.params } : {}),
      archive: entry.archiveFile,
      ...(includeArchiveHashes ? { sha256: entry.sha256, size: entry.size } : {}),
      digest: entry.digest,
      files: entry.files,
      ...(sourceBase ? { sourceUrl: `${sourceBase}/templates/${entry.name}` } : {}),
    })),
  };
}
