import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_DIR = path.join(__dirname, 'data');
const OUT_PATH = path.join(DATA_DIR, 'github.json');

const GRAPHQL_QUERY = `
query($login: String!) {
  user(login: $login) {
    login
    name
    followers {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: { field: UPDATED_AT, direction: DESC }) {
      totalCount
      nodes {
        name
        stargazerCount
        isPrivate
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
  }
}
`;

function computeStreaks(days) {
  let longest = { length: 0, start: null, end: null };
  let runLen = 0;
  let runStart = null;

  for (const day of days) {
    if (day.contributionCount > 0) {
      if (runLen === 0) runStart = day.date;
      runLen += 1;
      if (runLen >= longest.length) {
        longest = { length: runLen, start: runStart, end: day.date };
      }
    } else {
      runLen = 0;
      runStart = null;
    }
  }

  let current = { length: 0, start: null, end: null };
  if (days.length > 0) {
    // Allow today to be 0 if yesterday had contributions (standard GitHub streak behavior)
    let idx = days.length - 1;
    if (days[idx].contributionCount === 0 && idx > 0 && days[idx - 1].contributionCount > 0) {
      idx -= 1;
    }
    if (days[idx]?.contributionCount > 0) {
      const end = days[idx].date;
      let start = end;
      let len = 0;
      while (idx >= 0 && days[idx].contributionCount > 0) {
        start = days[idx].date;
        len += 1;
        idx -= 1;
      }
      current = { length: len, start, end };
    }
  }

  return { current, longest };
}

function mapLevel(levelStr) {
  switch (levelStr) {
    case 'FIRST_QUARTILE': return 1;
    case 'SECOND_QUARTILE': return 2;
    case 'THIRD_QUARTILE': return 3;
    case 'FOURTH_QUARTILE': return 4;
    default: return 0;
  }
}

async function main() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.log('No GITHUB_TOKEN provided. Skipping live fetch; renderer will use sample data.');
    process.exit(0);
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const username = config.username;

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${username}-profile-cards`,
    },
    body: JSON.stringify({
      query: GRAPHQL_QUERY,
      variables: { login: username },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL error ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GraphQL returned errors: ${JSON.stringify(json.errors)}`);
  }

  const user = json.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${username}" not found.`);
  }

  const cc = user.contributionsCollection;
  const weeks = cc.contributionCalendar.weeks.map((w) =>
    w.contributionDays.map((d) => ({
      date: d.date,
      contributionCount: d.contributionCount,
      level: mapLevel(d.contributionLevel),
    }))
  );
  const allDays = weeks.flat();
  const streaks = computeStreaks(allDays);

  let totalStars = 0;
  const langTotals = new Map();
  for (const repo of user.repositories.nodes) {
    totalStars += repo.stargazerCount || 0;
    for (const edge of repo.languages?.edges || []) {
      const name = edge.node.name;
      const prev = langTotals.get(name) || { name, color: edge.node.color || '#E1141A', size: 0 };
      prev.size += edge.size;
      langTotals.set(name, prev);
    }
  }

  const totalBytes = [...langTotals.values()].reduce((acc, l) => acc + l.size, 0);
  const languages = [...langTotals.values()]
    .sort((a, b) => b.size - a.size)
    .map((l) => ({
      name: l.name,
      color: l.color,
      size: l.size,
      percent: totalBytes > 0 ? (l.size / totalBytes) * 100 : 0,
    }));

  const payload = {
    fetchedAt: new Date().toISOString(),
    isSample: false,
    username: user.login,
    followers: user.followers.totalCount,
    stats: {
      commits: cc.totalCommitContributions + (cc.restrictedContributionsCount || 0),
      prs: cc.totalPullRequestContributions,
      issues: cc.totalIssueContributions,
      stars: totalStars,
      repos: user.repositories.totalCount,
    },
    calendar: {
      totalContributions: cc.contributionCalendar.totalContributions,
      weeks,
      streaks,
    },
    languages,
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUT_PATH, JSON.stringify(payload, null, 2));
  console.log(`Saved GitHub data for ${username} to ${path.relative(ROOT, OUT_PATH)}`);
}

main().catch((err) => {
  console.error('Failed to fetch GitHub data:', err.message);
  process.exit(1);
});
