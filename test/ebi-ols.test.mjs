import test from 'node:test';
import assert from 'node:assert/strict';
import {
  searchOntologyTerms,
  getOntologyTerm,
  getTermHierarchy,
  listOntologies,
  getOntologyInfo,
  InputError,
} from '../dist/core.js';
import { normalizeProtocolVersion } from '../dist/worker.js';

const mockSearch = async () =>
  JSON.stringify({
    response: {
      numFound: 1,
      docs: [
        {
          iri: 'http://purl.obolibrary.org/obo/MONDO_0005015',
          short_form: 'MONDO_0005015',
          obo_id: 'MONDO:0005015',
          label: 'diabetes mellitus',
          ontology_name: 'mondo',
          ontology_prefix: 'MONDO',
          description: ['A metabolic disorder characterized by hyperglycemia.'],
          exact_synonyms: ['diabetes'],
        },
      ],
    },
  });

const mockTerm = async () =>
  JSON.stringify({
    _embedded: {
      terms: [
        {
          iri: 'http://purl.obolibrary.org/obo/MONDO_0005015',
          short_form: 'MONDO_0005015',
          obo_id: 'MONDO:0005015',
          label: 'diabetes mellitus',
          ontology_name: 'mondo',
          ontology_prefix: 'MONDO',
          description: ['A metabolic disorder characterized by hyperglycemia.'],
          synonyms: ['diabetes'],
          is_obsolete: false,
          has_children: true,
          obo_xref: [{ database: 'SCTID', id: '73211009', url: null }],
        },
      ],
    },
  });

const mockHierarchy = async (url) => {
  if (url.includes('/parents')) {
    return JSON.stringify({
      _embedded: {
        terms: [
          {
            iri: 'http://purl.obolibrary.org/obo/MONDO_0005066',
            short_form: 'MONDO_0005066',
            obo_id: 'MONDO:0005066',
            label: 'metabolic disease',
            ontology_name: 'mondo',
          },
        ],
      },
    });
  }
  return mockTerm();
};

const mockOntologies = async () =>
  JSON.stringify({
    page: { totalElements: 260 },
    _embedded: {
      ontologies: [
        {
          ontologyId: 'efo',
          numberOfTerms: 54000,
          status: 'LOADED',
          config: { title: 'Experimental Factor Ontology', preferredPrefix: 'EFO', version: '3.70.0' },
        },
      ],
    },
  });

const mockOntInfo = async () =>
  JSON.stringify({
    ontologyId: 'mondo',
    numberOfTerms: 31000,
    numberOfProperties: 120,
    numberOfIndividuals: 0,
    status: 'LOADED',
    config: { title: 'Mondo Disease Ontology', preferredPrefix: 'MONDO', version: '2026-01' },
  });

test('searchOntologyTerms parses OLS4 search hits', async () => {
  const res = await searchOntologyTerms(mockSearch, { query: 'diabetes', ontology: 'mondo' });
  assert.equal(res.total_matches, 1);
  assert.equal(res.terms[0].obo_id, 'MONDO:0005015');
});

test('getOntologyTerm normalizes OBO colon syntax and validates inputs', async () => {
  const res = await getOntologyTerm(mockTerm, { ontology_id: 'mondo', short_form: 'MONDO:0005015' });
  assert.equal(res.found, true);
  assert.equal(res.term?.obo_xref[0].database, 'SCTID');
  await assert.rejects(() => getOntologyTerm(mockTerm, { ontology_id: 'BAD!ONT', short_form: 'MONDO_0005015' }), InputError);
});

test('getTermHierarchy resolves IRI and fetches parent terms', async () => {
  const res = await getTermHierarchy(mockHierarchy, { ontology_id: 'mondo', short_form: 'MONDO_0005015', relation: 'parents' });
  assert.equal(res.found, true);
  assert.equal(res.related_terms[0].label, 'metabolic disease');
});

test('listOntologies parses OLS4 catalog page', async () => {
  const res = await listOntologies(mockOntologies, { page: 0, limit: 5 });
  assert.equal(res.total_ontologies, 260);
  assert.equal(res.ontologies[0].ontology_id, 'efo');
});

test('getOntologyInfo retrieves ontology counts and handles 404', async () => {
  const res = await getOntologyInfo(mockOntInfo, { ontology_id: 'mondo' });
  assert.equal(res.found, true);
  assert.equal(res.ontology?.number_of_terms, 31000);
  const notFound = async () => {
    throw new Error('HTTP 404');
  };
  const miss = await getOntologyInfo(notFound, { ontology_id: 'nope' });
  assert.equal(miss.found, false);
});

test('normalizeProtocolVersion clamps future protocol dates', () => {
  const req = new Request('https://example.com/mcp', {
    method: 'POST',
    headers: { 'mcp-protocol-version': '2026-07-28' },
  });
  const norm = normalizeProtocolVersion(req);
  assert.notEqual(norm.headers.get('mcp-protocol-version'), '2026-07-28');
});
