# PubMed and Europe PMC

Use Pi's `fetch_content` with `mode: "raw"` for these public APIs. URL-encode the search expression. In `codemode`, filter the JSON before returning it.

## Find papers

- [PubMed](https://www.ncbi.nlm.nih.gov/books/NBK25501/). Search with `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=20&term=QUERY`. Combine synonyms with `OR` and separate concepts with `AND`. Read `esearchresult.idlist`.
- [Europe PMC](https://europepmc.org/RestfulWebService). Use `https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&resultType=core&pageSize=20&query=QUERY`. Read `resultList.result`. Look for `Retracted Publication` in `pubTypeList.pubType`. Read `commentCorrectionList` for corrections, retractions, and expressions of concern. Count a preprint and its published version as one study.

## Check the claim

1. Batch PMIDs in `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=PMID1,PMID2`. The [keyless NCBI limit](https://ncbiinsights.ncbi.nlm.nih.gov/2018/08/14/release-plan-for-e-utility-api-keys/) is three requests per second across the IP.
2. Match records in Europe PMC with a query like `SRC:MED AND (EXT_ID:37914977 OR EXT_ID:23679146)`. Check title, authors, year, and DOI. Count the same paper once across indexes.
3. For open full text, substitute the complete PMCID, including `PMC`, in `https://www.ebi.ac.uk/europepmc/webservices/rest/PMCID/fullTextXML`. Verify that the XML contains the article body and the expected identifier. If retrieval fails, try the publisher's DOI link.
4. Check the population, comparator, outcome, and time point against the methods and tables. If only the abstract is accessible, mark any detail it does not report as unverified.

## Index a topic

For repeated searches, save one record per paper from Europe PMC's `resultList.result`. Keep identifiers, date, and publication types searchable and use a stable article URL. Use a separate URL for full text so an abstract cannot replace it.

```js
const {
  urls: [page],
} = await tools.fetch_content({ url: searchUrl, mode: "raw" });
if (page.error || page.status !== 200) return { status: page.status, error: page.error };
const sources = JSON.parse(page.content).resultList.result.flatMap(
  ({ source, id, pmid, pmcid, doi, title, abstractText, firstPublicationDate, pubTypeList }) => {
    if (!title || !abstractText) return [];
    const facts = [pmid, pmcid, doi, firstPublicationDate, ...(pubTypeList?.pubType ?? [])];
    const content = `${facts.filter(Boolean).join(" ")}\n${abstractText}`;
    return [{ url: `https://europepmc.org/article/${source}/${id}`, title, content }];
  },
);
return sources.length ? await tools.research__save({ sources }) : 0;
```
