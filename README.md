# ebi-ols-biomedical-ontologies-mcp

Live EBI Ontology Lookup Service (OLS4) biomedical ontology lookup over Model Context Protocol (MCP). Clinical NLP engineers, biomedical knowledge graph builders, bioinformatics analysts, and healthcare AI agents can search EFO, MONDO, GO, HPO, SNOMED, and CHEBI terms, inspect definitions and cross-references, and traverse ontology hierarchies with zero API keys and zero sign-up. It connects right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://ebi-ols-biomedical-ontologies-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `search_ontology_terms` | Search biomedical ontology terms across EBI OLS4 by keyword and optional ontology filter |
| `get_ontology_term` | Fetch full metadata, IRI, definition, synonyms, and OBO cross-references for a term |
| `get_term_hierarchy` | Retrieve parent, child, ancestor, or descendant terms for a biomedical ontology term |
| `list_ontologies` | List biomedical ontologies hosted in EBI OLS4 with term counts, prefixes, and descriptions |
| `get_ontology_info` | Retrieve version, term counts, homepage, and status metadata for a specific ontology |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "ebi-ols-biomedical-ontologies": {
      "url": "https://ebi-ols-biomedical-ontologies-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `www.ebi.ac.uk/ols4/api` with a polite `User-Agent` header (`mcpstamp-ebi-ols-ontologies/1.0.1 (hello@mcpstamp.com)`) and automatic retry on transient network or 5xx errors. Cloudflare edge caching applies only to HTTP 2xx responses, so upstream faults don't linger in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates future protocol versions down to the SDK version cleanly.

## More MCP servers and readiness check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.ebi-ols-biomedical-ontologies-mcp) with hosted commercial servers and priority endpoints.
