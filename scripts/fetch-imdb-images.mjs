import fs from 'node:fs';
import path from 'node:path';

const MOVIES_CSV = path.resolve('public/assets/aistudio/imdb_top250_movies_ed94f90b.csv');
const TV_CSV = path.resolve('public/assets/aistudio/imdb_top250_tv_7d304381.csv');
const OUTPUT_CSV = path.resolve('public/images.csv');
const OUTPUT_TS = path.resolve('src/data/imageUrls.ts');

const IMDB_GRAPHQL_URL = 'https://api.graphql.imdb.com/';
const BATCH_SIZE = 25;

const QUERY = `
  query FetchTitleImages($ids: [ID!]!) {
    titles(ids: $ids) {
      id
      primaryImage {
        url
        width
        height
      }
      stillFrames: images(first: 20, filter: { types: ["still_frame"] }) {
        edges {
          node {
            url
            width
            height
          }
        }
      }
      otherImages: images(first: 12, filter: { types: ["publicity", "production_art", "behind_the_scenes"] }) {
        edges {
          node {
            url
            width
            height
          }
        }
      }
      primaryVideos(first: 2) {
        edges {
          node {
            thumbnail {
              url
              width
              height
            }
          }
        }
      }
    }
  }
`;

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      // ignore
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }
  const headers = rows[0].map((h, idx) => (idx === 0 ? h.replace(/^\uFEFF/, '') : h));
  return rows.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = r[idx] ?? '';
    });
    return obj;
  });
}

function scoreBackdropCandidate(img) {
  if (!img?.url) return -1;
  const w = Number(img.width) || 0;
  const h = Number(img.height) || 0;
  if (w <= 0 || h <= 0) return 10;
  const ratio = w / h;
  // Strongly prefer landscape stills around 16:9 (1.78) or 3:2 (1.5)
  if (ratio < 1.2) return 0;
  const ratioCloseness = Math.max(0, 1 - Math.abs(ratio - 1.78) / 1.0);
  const resScore = Math.min(w, 2000) / 2000;
  return 100 + ratioCloseness * 50 + resScore * 40;
}

function pickBestBackdrop(titleNode) {
  const stillNodes = (titleNode?.stillFrames?.edges ?? []).map((e) => e?.node).filter(Boolean);
  const otherNodes = (titleNode?.otherImages?.edges ?? []).map((e) => e?.node).filter(Boolean);
  const videoThumbs = (titleNode?.primaryVideos?.edges ?? [])
    .map((e) => e?.node?.thumbnail)
    .filter(Boolean);

  // Prefer high-res landscape still frames first
  const pickFrom = (list) => {
    let best = null;
    let bestScore = -1;
    for (const img of list) {
      const score = scoreBackdropCandidate(img);
      if (score > bestScore) {
        bestScore = score;
        best = img;
      }
    }
    return bestScore >= 100 ? best.url : null;
  };

  return (
    pickFrom(stillNodes) ||
    pickFrom(videoThumbs) ||
    pickFrom(otherNodes) ||
    stillNodes[0]?.url ||
    videoThumbs[0]?.url ||
    otherNodes[0]?.url ||
    titleNode?.primaryImage?.url ||
    ''
  );
}

async function fetchBatch(ids, attempt = 1) {
  const res = await fetch(IMDB_GRAPHQL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-imdb-client-name': 'imdb-web-next',
      'x-imdb-user-language': 'en-US',
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    },
    body: JSON.stringify({
      query: QUERY,
      variables: { ids },
    }),
  });

  if (!res.ok) {
    if (attempt < 4 && (res.status === 429 || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, 1000 * attempt));
      return fetchBatch(ids, attempt + 1);
    }
    throw new Error(`IMDb GraphQL HTTP ${res.status} for batch starting ${ids[0]}`);
  }

  const json = await res.json();
  if (json.errors?.length && !json.data?.titles) {
    throw new Error(`IMDb GraphQL error: ${JSON.stringify(json.errors).slice(0, 300)}`);
  }
  return json.data?.titles ?? [];
}

function csvEscape(val) {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function main() {
  const movieRows = parseCSV(fs.readFileSync(MOVIES_CSV, 'utf8'));
  const tvRows = parseCSV(fs.readFileSync(TV_CSV, 'utf8'));

  const orderedIds = [];
  const seen = new Set();
  for (const row of [...movieRows, ...tvRows]) {
    if (row.imdb_id && !seen.has(row.imdb_id)) {
      seen.add(row.imdb_id);
      orderedIds.push(row.imdb_id);
    }
  }

  console.log(`Querying IMDb GraphQL for ${orderedIds.length} unique imdb_ids in batches of ${BATCH_SIZE}...`);
  const resultsById = new Map();

  for (let i = 0; i < orderedIds.length; i += BATCH_SIZE) {
    const batch = orderedIds.slice(i, i + BATCH_SIZE);
    const titles = await fetchBatch(batch);
    for (const t of titles) {
      if (!t?.id) continue;
      const posterUrl = t.primaryImage?.url ?? '';
      const backdropUrl = pickBestBackdrop(t);
      resultsById.set(t.id, { posterUrl, backdropUrl });
    }
    const done = Math.min(i + BATCH_SIZE, orderedIds.length);
    process.stdout.write(`  Fetched ${done}/${orderedIds.length}\n`);
    if (done < orderedIds.length) {
      await new Promise((r) => setTimeout(r, 120));
    }
  }

  let posterCount = 0;
  let backdropCount = 0;
  let distinctBackdropCount = 0;
  const missingPoster = [];
  const missingBackdrop = [];

  const csvLines = ['imdb_id,poster_url,backdrop_url'];
  const tableObj = {};

  for (const id of orderedIds) {
    const rec = resultsById.get(id) ?? { posterUrl: '', backdropUrl: '' };
    if (rec.posterUrl) posterCount += 1;
    else missingPoster.push(id);

    if (rec.backdropUrl) backdropCount += 1;
    else missingBackdrop.push(id);

    if (rec.backdropUrl && rec.backdropUrl !== rec.posterUrl) {
      distinctBackdropCount += 1;
    }

    csvLines.push(
      `${csvEscape(id)},${csvEscape(rec.posterUrl)},${csvEscape(rec.backdropUrl)}`,
    );
    tableObj[id] = {
      posterUrl: rec.posterUrl,
      backdropUrl: rec.backdropUrl,
    };
  }

  fs.writeFileSync(OUTPUT_CSV, `${csvLines.join('\n')}\n`, 'utf8');

  const tsContent = `// Cached URL lookup table generated directly from public/images.csv (queried via IMDb GraphQL by imdb_id).\nexport interface MediaImageUrls {\n  posterUrl: string;\n  backdropUrl: string;\n}\n\nexport const IMAGE_URL_TABLE: Record<string, MediaImageUrls> = ${JSON.stringify(tableObj, null, 2)};\n`;
  fs.writeFileSync(OUTPUT_TS, tsContent, 'utf8');

  console.log(`\nSaved ${OUTPUT_CSV} (${orderedIds.length} rows)`);
  console.log(`Saved ${OUTPUT_TS}`);
  console.log(`Posters: ${posterCount}/${orderedIds.length}`);
  console.log(`Backdrops: ${backdropCount}/${orderedIds.length} (${distinctBackdropCount} distinct widescreen stills)`);
  if (missingPoster.length) console.log('Missing poster:', missingPoster);
  if (missingBackdrop.length) console.log('Missing backdrop:', missingBackdrop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
