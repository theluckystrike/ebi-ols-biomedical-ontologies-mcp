// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getOntologyInfo,
  getOntologyTerm,
  getTermHierarchy,
  InputError,
  listOntologies,
  REPO,
  searchOntologyTerms,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.1';

export const META = {
  alias: 'ebi-ols-biomedical-ontologies',
  metaDescription:
    'Live EBI Ontology Lookup Service (OLS4) biomedical ontology search for EFO, MONDO, GO, HPO, SNOMED, and CHEBI terms over MCP.',
  intro:
    'Live EBI Ontology Lookup Service (OLS4) biomedical terminology lookup for clinical NLP, knowledge graphs, and biomedical harmonization teams.',
};

export const TOOL_INFO = [
  {
    name: 'search_ontology_terms',
    blurb: 'Search biomedical ontology terms across EBI OLS4 (EFO, MONDO, GO, HPO, SNOMED, CHEBI) by keyword.',
  },
  {
    name: 'get_ontology_term',
    blurb: 'Fetch full metadata, IRI, definition, synonyms, and cross-references for a term by ontology ID and short form.',
  },
  {
    name: 'get_term_hierarchy',
    blurb: 'Retrieve parent, child, ancestor, or descendant terms for a biomedical ontology term in EBI OLS4.',
  },
  {
    name: 'list_ontologies',
    blurb: 'List biomedical ontologies hosted in EBI OLS4 with term counts, prefixes, and descriptions.',
  },
  {
    name: 'get_ontology_info',
    blurb: 'Retrieve version, term counts, homepage, and status metadata for a specific EBI OLS4 ontology.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream EBI OLS4 API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'search_ontology_terms',
    {
      title: 'Search EBI OLS4 biomedical ontology terms',
      description:
        'Search biomedical ontology classes across EBI OLS4 (EFO, MONDO, GO, HPO, SNOMED, CHEBI, etc.) by keyword and optional ontology filter.',
      inputSchema: {
        query: z.string().min(2).describe('Biomedical concept or keyword (e.g. "diabetes mellitus", "apoptosis", "hypertension").'),
        ontology: z.string().optional().describe('Optional ontology ID filter (e.g. "efo", "mondo", "go", "hp", "chebi").'),
        exact: z.boolean().optional().describe('Set true for exact label match only (default false).'),
        limit: z.number().int().min(1).max(25).optional().describe('Max terms to return (default 10).'),
      },
      annotations: { title: 'Search EBI OLS4 biomedical ontology terms', ...RO },
    },
    wrap((a: any) => searchOntologyTerms(fetchText, a))
  );

  server.registerTool(
    'get_ontology_term',
    {
      title: 'Get EBI OLS4 ontology term details',
      description:
        'Fetch full definition, IRI, synonyms, obsolescence status, and OBO cross-references for a term by ontology_id and short_form.',
      inputSchema: {
        ontology_id: z.string().min(2).describe('Ontology ID (e.g. "mondo", "efo", "go", "hp").'),
        short_form: z.string().min(2).describe('Term short form or OBO ID (e.g. "MONDO_0005015" or "GO:0008150").'),
      },
      annotations: { title: 'Get EBI OLS4 ontology term details', ...RO },
    },
    wrap((a: any) => getOntologyTerm(fetchText, a))
  );

  server.registerTool(
    'get_term_hierarchy',
    {
      title: 'Get EBI OLS4 term hierarchy',
      description:
        'Retrieve parents, children, ancestors, or descendants for an ontology term in EBI OLS4.',
      inputSchema: {
        ontology_id: z.string().min(2).describe('Ontology ID (e.g. "mondo", "go", "hp").'),
        short_form: z.string().min(2).describe('Term short form or OBO ID (e.g. "MONDO_0005015", "GO_0008150").'),
        relation: z
          .enum(['parents', 'children', 'ancestors', 'descendants'])
          .optional()
          .describe('Hierarchy relation to traverse (default "parents").'),
        limit: z.number().int().min(1).max(25).optional().describe('Max related terms to return (default 10).'),
      },
      annotations: { title: 'Get EBI OLS4 term hierarchy', ...RO },
    },
    wrap((a: any) => getTermHierarchy(fetchText, a))
  );

  server.registerTool(
    'list_ontologies',
    {
      title: 'List EBI OLS4 biomedical ontologies',
      description:
        'List biomedical ontologies hosted in EBI OLS4 with term counts, preferred prefixes, versions, and descriptions.',
      inputSchema: {
        page: z.number().int().min(0).optional().describe('Zero-based page index (default 0).'),
        limit: z.number().int().min(1).max(25).optional().describe('Max ontologies to return (default 10).'),
      },
      annotations: { title: 'List EBI OLS4 biomedical ontologies', ...RO },
    },
    wrap((a: any) => listOntologies(fetchText, a))
  );

  server.registerTool(
    'get_ontology_info',
    {
      title: 'Get EBI OLS4 ontology metadata',
      description:
        'Retrieve full metadata, version, term count, property count, and status for a specific EBI OLS4 ontology.',
      inputSchema: {
        ontology_id: z.string().min(2).describe('Ontology ID (e.g. "efo", "mondo", "go", "hp", "chebi").'),
      },
      annotations: { title: 'Get EBI OLS4 ontology metadata', ...RO },
    },
    wrap((a: any) => getOntologyInfo(fetchText, a))
  );

  return server;
}
