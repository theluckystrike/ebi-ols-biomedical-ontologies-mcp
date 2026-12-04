// Pure domain logic for EBI Ontology Lookup Service (OLS4) API (https://www.ebi.ac.uk/ols4/api/).
import type { FetchText } from './types.js';

export const REPO = 'ebi-ols-biomedical-ontologies-mcp';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export const OLS4_API_BASE = 'https://www.ebi.ac.uk/ols4/api';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

function sanitizeTerm(raw: string): string {
  return raw.trim();
}

function validateOntologyId(raw: string): string {
  const id = raw.trim().toLowerCase();
  if (!/^[a-z0-9_\-]{2,32}$/.test(id)) {
    throw new InputError('ontology_id must contain 2 to 32 lowercase letters, digits, hyphens, or underscores (e.g. "efo", "mondo", "go", "hp").');
  }
  return id;
}

function normalizeShortForm(raw: string): string {
  const sf = raw.trim().replace(':', '_');
  if (!/^[A-Za-z0-9_\-]{2,64}$/.test(sf)) {
    throw new InputError('short_form must be a valid ontology term ID (e.g. "MONDO_0005015" or "GO:0008150").');
  }
  return sf;
}

function summarizeTerm(t: any) {
  return {
    iri: t.iri ?? null,
    short_form: t.short_form ?? null,
    obo_id: t.obo_id ?? null,
    label: t.label ?? null,
    ontology_name: t.ontology_name ?? null,
    ontology_prefix: t.ontology_prefix ?? null,
    description: Array.isArray(t.description) ? t.description.slice(0, 3) : t.description ? [t.description] : [],
    synonyms: Array.isArray(t.synonyms) ? t.synonyms.slice(0, 10) : Array.isArray(t.exact_synonyms) ? t.exact_synonyms.slice(0, 10) : [],
    is_obsolete: t.is_obsolete ?? false,
    has_children: t.has_children ?? null,
  };
}

export async function searchOntologyTerms(
  fetchText: FetchText,
  args: { query: string; ontology?: string; exact?: boolean; limit?: number }
) {
  const q = sanitizeTerm(args.query);
  if (q.length < 2) throw new InputError('query must be at least 2 characters.');
  const rows = Math.min(Math.max(args.limit ?? 10, 1), 25);
  const params = new URLSearchParams({ q, rows: String(rows), type: 'class' });
  if (args.ontology) {
    params.set('ontology', validateOntologyId(args.ontology));
  }
  if (args.exact) {
    params.set('exact', 'true');
  }

  const url = `${OLS4_API_BASE}/search?${params.toString()}`;
  const raw = await fetchText(url, { cacheTtl: 3600 });
  const parsed = JSON.parse(raw) as any;
  const total = parsed.response?.numFound ?? 0;
  const terms = (parsed.response?.docs ?? []).map(summarizeTerm);

  return {
    summary: `Found ${total} EBI OLS4 ontology term(s) matching "${q}"${args.ontology ? ` in ${args.ontology}` : ''} (returned ${terms.length}).`,
    query: q,
    ontology: args.ontology ?? null,
    total_matches: total,
    returned: terms.length,
    terms,
  };
}

export async function getOntologyTerm(
  fetchText: FetchText,
  args: { ontology_id: string; short_form: string }
) {
  const ont = validateOntologyId(args.ontology_id);
  const sf = normalizeShortForm(args.short_form);
  const url = `${OLS4_API_BASE}/ontologies/${encodeURIComponent(ont)}/terms?short_form=${encodeURIComponent(sf)}`;
  try {
    const raw = await fetchText(url, { cacheTtl: 3600 });
    const parsed = JSON.parse(raw) as any;
    const termRaw = parsed._embedded?.terms?.[0];
    if (!termRaw) {
      return {
        summary: `No term ${sf} found in EBI OLS4 ontology "${ont}".`,
        found: false,
        term: null,
      };
    }
    const term = {
      ...summarizeTerm(termRaw),
      obo_xref: (termRaw.obo_xref ?? []).slice(0, 10).map((x: any) => ({
        database: x.database ?? null,
        id: x.id ?? null,
        url: x.url ?? null,
      })),
    };
    return {
      summary: `Retrieved ${term.obo_id ?? term.short_form} (${term.label}) from EBI OLS4 ontology "${ont}".`,
      found: true,
      term,
    };
  } catch (e) {
    if (e instanceof Error && /HTTP 404/.test(e.message)) {
      return { summary: `No term ${sf} found in EBI OLS4 ontology "${ont}".`, found: false, term: null };
    }
    throw e;
  }
}

export async function getTermHierarchy(
  fetchText: FetchText,
  args: { ontology_id: string; short_form: string; relation?: 'parents' | 'children' | 'ancestors' | 'descendants'; limit?: number }
) {
  const ont = validateOntologyId(args.ontology_id);
  const sf = normalizeShortForm(args.short_form);
  const relation = args.relation ?? 'parents';
  const size = Math.min(Math.max(args.limit ?? 10, 1), 25);

  const lookupUrl = `${OLS4_API_BASE}/ontologies/${encodeURIComponent(ont)}/terms?short_form=${encodeURIComponent(sf)}`;
  const lookupRaw = await fetchText(lookupUrl, { cacheTtl: 3600 });
  const lookupParsed = JSON.parse(lookupRaw) as any;
  const termRaw = lookupParsed._embedded?.terms?.[0];
  if (!termRaw?.iri) {
    return {
      summary: `Term ${sf} not found in ontology "${ont}".`,
      found: false,
      relation,
      related_terms: [],
    };
  }

  const doubleEncodedIri = encodeURIComponent(encodeURIComponent(termRaw.iri));
  const relUrl = `${OLS4_API_BASE}/ontologies/${encodeURIComponent(ont)}/terms/${doubleEncodedIri}/${relation}?size=${size}`;
  let related: ReturnType<typeof summarizeTerm>[] = [];
  try {
    const relRaw = await fetchText(relUrl, { cacheTtl: 3600 });
    const relParsed = JSON.parse(relRaw) as any;
    related = (relParsed._embedded?.terms ?? []).map(summarizeTerm);
  } catch (e) {
    if (!(e instanceof Error && /HTTP 404/.test(e.message))) throw e;
  }

  return {
    summary: `Retrieved ${related.length} ${relation} term(s) for ${termRaw.label ?? sf} (${sf}) in "${ont}".`,
    found: true,
    ontology_id: ont,
    short_form: sf,
    iri: termRaw.iri,
    relation,
    returned: related.length,
    related_terms: related,
  };
}

export async function listOntologies(
  fetchText: FetchText,
  args: { page?: number; limit?: number }
) {
  const page = Math.max(args.page ?? 0, 0);
  const size = Math.min(Math.max(args.limit ?? 10, 1), 25);
  const url = `${OLS4_API_BASE}/ontologies?page=${page}&size=${size}`;
  const raw = await fetchText(url, { cacheTtl: 3600 });
  const parsed = JSON.parse(raw) as any;
  const total = parsed.page?.totalElements ?? 0;
  const ontologies = (parsed._embedded?.ontologies ?? []).map((o: any) => ({
    ontology_id: o.ontologyId ?? null,
    title: o.config?.title ?? null,
    preferred_prefix: o.config?.preferredPrefix ?? null,
    description: o.config?.description ?? null,
    number_of_terms: o.numberOfTerms ?? 0,
    version: o.config?.version ?? o.version ?? null,
    status: o.status ?? null,
  }));

  return {
    summary: `Listed ${ontologies.length} biomedical ontology/ontologies out of ${total} hosted in EBI OLS4 (page ${page}).`,
    page,
    total_ontologies: total,
    returned: ontologies.length,
    ontologies,
  };
}

export async function getOntologyInfo(
  fetchText: FetchText,
  args: { ontology_id: string }
) {
  const ont = validateOntologyId(args.ontology_id);
  const url = `${OLS4_API_BASE}/ontologies/${encodeURIComponent(ont)}`;
  try {
    const raw = await fetchText(url, { cacheTtl: 3600 });
    const o = JSON.parse(raw) as any;
    const ontology = {
      ontology_id: o.ontologyId ?? ont,
      title: o.config?.title ?? null,
      preferred_prefix: o.config?.preferredPrefix ?? null,
      description: o.config?.description ?? null,
      homepage: o.config?.homepage ?? null,
      version: o.config?.version ?? o.version ?? null,
      updated: o.updated ?? null,
      status: o.status ?? null,
      number_of_terms: o.numberOfTerms ?? 0,
      number_of_properties: o.numberOfProperties ?? 0,
      number_of_individuals: o.numberOfIndividuals ?? 0,
    };
    return {
      summary: `Retrieved EBI OLS4 metadata for ontology "${ontology.ontology_id}" (${ontology.number_of_terms} terms).`,
      found: true,
      ontology,
    };
  } catch (e) {
    if (e instanceof Error && /HTTP 404/.test(e.message)) {
      return { summary: `Ontology "${ont}" not found in EBI OLS4.`, found: false, ontology: null };
    }
    throw e;
  }
}
