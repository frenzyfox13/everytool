/**
 * ============================================================================
 * FMHY TOOL IMPORTER SCRIPT (COMPLETE WIKI & TOOLS HIERARCHY)
 * ============================================================================
 * What this script does:
 * Fetches the latest curated links from FMHY's official GitHub markdown
 * files (both Wiki and Tools sections), cleans up titles and descriptions,
 * and saves them into:
 *   - src/data/tools.json (the full tool directory)
 *   - src/data/meta.json  (the automatic "Last updated" date & total count)
 *
 * How to run anytime:
 *   npm run sync
 *
 * Where you can customize:
 * - Change `DEFAULT_CATEGORY_LIMIT` below to pull more or fewer tools per category
 *   (use `Infinity` if you ever want every single entry with no cap).
 * - Add or rename categories inside `wikiFiles` or `toolsFiles` below.
 * ============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Maximum number of tools saved per category (keeps the page fast and smooth)
const DEFAULT_CATEGORY_LIMIT = 100;

// 1. WIKI CATEGORIES
const wikiFiles = [
  { file: 'privacy.md', category: 'Adblocking / Privacy', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'ai.md', category: 'Artificial Intelligence', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'video.md', category: 'Movies / TV / Anime', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'audio.md', category: 'Music / Podcasts / Radio', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'gaming.md', category: 'Gaming / Emulation', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'reading.md', category: 'Books / Comics / Manga', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'downloading.md', category: 'Downloading', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'torrenting.md', category: 'Torrenting', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'educational.md', category: 'Educational', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'mobile.md', category: 'Android / iOS', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'linux-macos.md', category: 'Linux / macOS', limit: DEFAULT_CATEGORY_LIMIT }
];

// 2. TOOLS CATEGORIES
const toolsFiles = [
  { file: 'system-tools.md', category: 'System Tools', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'file-tools.md', category: 'File Tools', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'internet-tools.md', category: 'Internet Tools', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'social-media-tools.md', category: 'Social Media Tools', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'text-tools.md', category: 'Text Tools', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'gaming-tools.md', category: 'Gaming Tools', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'image-tools.md', category: 'Image Tools', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'video-tools.md', category: 'Video Tools', limit: DEFAULT_CATEGORY_LIMIT },
  { file: 'developer-tools.md', category: 'Developer Tools', limit: DEFAULT_CATEGORY_LIMIT }
];

const OPEN_SOURCE_HOSTS = ['github.com', 'gitlab.com', 'codeberg.org', 'sr.ht', 'git.'];
const SKIP_COMPANION_LABELS = new Set([
  '2', '3', '4', 'GitHub', 'Discord', 'Reddit', 'Subreddit', 'Instances',
  'Web Version', 'Add Features', 'Limits', 'Resources', 'Learning',
  'Usage Tracker', 'X', 'Telegram', 'Mirror', 'Status'
]);

function detectPricingLabel(url, isStarred) {
  if (isStarred) return '⭐ Top Pick';
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (OPEN_SOURCE_HOSTS.some((oss) => host.includes(oss))) {
      return 'Free / Open Source';
    }
  } catch {}
  return 'Free';
}

async function fetchCategoryList(list, sectionName) {
  const result = [];
  const seenUrls = new Set();

  for (const item of list) {
    const rawUrl = `https://raw.githubusercontent.com/fmhy/edit/main/docs/${item.file}`;
    try {
      const response = await fetch(rawUrl);
      if (!response.ok) {
        console.warn(`! Skipped ${item.category} (${response.status})`);
        continue;
      }

      const text = await response.text();
      const lines = text.split('\n');
      let count = 0;

      for (const rawLine of lines) {
        // Support both top-level bullets and indented sub-bullets
        const trimmedLine = rawLine.trim();
        if (!trimmedLine.startsWith('* ') && !trimmedLine.startsWith('- ')) continue;

        const isStarred = trimmedLine.includes('⭐');
        const dashIndex = trimmedLine.indexOf(' - ');
        const beforeDash = dashIndex !== -1 ? trimmedLine.slice(0, dashIndex) : trimmedLine;
        let desc = dashIndex !== -1 ? trimmedLine.slice(dashIndex + 3).trim() : '';

        // Extract markdown links before the description dash
        const linkMatches = [...beforeDash.matchAll(/\[([^[\]]+)\]\((https?:\/\/[^)\s]+)\)/g)];
        if (linkMatches.length === 0) continue;

        const primaryName = linkMatches[0][1].replace(/[*_`]/g, '').trim();
        const primaryUrl = linkMatches[0][2].trim();

        if (
          !primaryName ||
          primaryUrl.includes('reddit.com/r/FREEMEDIAHECKYEAH') ||
          primaryUrl.includes('fmhy.net') ||
          primaryUrl.includes('fmhy.pages.dev')
        ) {
          continue;
        }
        if (seenUrls.has(primaryUrl)) continue;
        seenUrls.add(primaryUrl);

        let cleanName = primaryName;
        const companions = linkMatches
          .slice(1)
          .map((m) => m[1].replace(/[*_`]/g, '').trim())
          .filter((n) => n && !SKIP_COMPANION_LABELS.has(n));

        if (companions.length > 0) {
          cleanName += ' / ' + companions.slice(0, 3).join(' / ');
        }

        desc = desc
          .replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1')
          .replace(/<[^>]+>/g, '')
          .replace(/[*_~`]/g, '')
          .replace(/\s*\/\s*$/, '')
          .trim();

        if (desc.length > 200) desc = desc.slice(0, 197) + '...';

        result.push({
          name: cleanName,
          url: primaryUrl,
          category: item.category,
          section: sectionName,
          pricing: detectPricingLabel(primaryUrl, isStarred),
          description: desc || 'Curated community resource and utility.'
        });

        count++;
        if (count >= item.limit) break;
      }
      console.log(`✓ [${sectionName}] Loaded ${count} tools from ${item.category}`);
    } catch (err) {
      console.error(`Error fetching ${item.category}:`, err.message);
    }
  }
  return result;
}

async function runImporter() {
  console.log(`Fetching FMHY directory (up to ${DEFAULT_CATEGORY_LIMIT} tools per category)...`);
  const wikiTools = await fetchCategoryList(wikiFiles, 'Wiki');
  const utilityTools = await fetchCategoryList(toolsFiles, 'Tools');

  const allTools = [...wikiTools, ...utilityTools];
  if (allTools.length === 0) {
    console.error('\n⚠️ No tools could be fetched (are you offline?). Keeping your existing tools.json untouched.');
    process.exit(1);
  }

  const outputPath = path.resolve(__dirname, '../src/data/tools.json');
  const metaPath = path.resolve(__dirname, '../src/data/meta.json');

  const formattedDate = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  });

  fs.writeFileSync(outputPath, JSON.stringify(allTools, null, 2), 'utf8');
  fs.writeFileSync(
    metaPath,
    JSON.stringify(
      {
        lastUpdated: formattedDate,
        totalTools: allTools.length,
        wikiCount: wikiTools.length,
        toolsCount: utilityTools.length
      },
      null,
      2
    ),
    'utf8'
  );

  console.log(`\n🎉 Success! Wrote ${allTools.length} total tools (${wikiTools.length} Wiki, ${utilityTools.length} Tools) to: ${outputPath}`);
  console.log(`📅 Updated meta.json date to: ${formattedDate}`);
}

runImporter();
