import { readFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const paired = args[0] === '--paired';
const paths = paired ? args.slice(1) : args;
const regressionThreshold = 0.1;
const minimumRegressionMs = 0.006;

if (paths.length < 2 || (paired && paths.length % 2 !== 0)) {
  console.error(
    'Usage: node scripts/check-benchmark.mjs [--paired] <baseline> <current> [...results]',
  );
  process.exit(1);
}

const runs = await Promise.all(
  paths.map(async (path) => {
    const result = JSON.parse(await readFile(path, 'utf8'));
    const benchmarks =
      result.benchmarks ??
      result.files.flatMap((file) =>
        file.groups.flatMap((group) => group.benchmarks),
      );
    if (benchmarks.length === 0) throw new Error(`No benchmarks in ${path}`);
    return new Map(
      benchmarks.map((bench) => [bench.name, paired ? bench.median : bench.mean]),
    );
  }),
);
const baselineRuns = paired ? runs.filter((_, i) => i % 2 === 0) : [runs[0]];
const currentRuns = paired ? runs.filter((_, i) => i % 2 === 1) : runs.slice(1);

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
};

let hasRegression = false;

const benchmarks = new Set(baselineRuns.flatMap((run) => [...run.keys()]));
if (paired) console.log('Comparing median latencies from paired benchmark runs.');
for (const name of benchmarks) {
  const base = currentRuns.map((_, i) => baselineRuns[paired ? i : 0].get(name));
  const current = currentRuns.map((run) => run.get(name));

  if ([...base, ...current].some((mean) => !Number.isFinite(mean) || mean <= 0)) {
    console.error(`Missing or invalid benchmark: ${name}`);
    hasRegression = true;
    continue;
  }

  const changes = current.map((mean, i) => mean / base[i] - 1);
  const isRegression = changes.every(
    (change, i) =>
      change > regressionThreshold &&
      current[i] - base[i] > minimumRegressionMs,
  );

  console.log(
    `${isRegression ? 'FAIL' : 'PASS'} ${name}: ${median(base).toFixed(4)}ms -> ${median(current).toFixed(4)}ms (${(median(changes) * 100).toFixed(2)}%${paired ? ' paired' : ''})`,
  );

  hasRegression ||= isRegression;
}

if (hasRegression) {
  console.error(
    `Benchmark regression exceeds ${(regressionThreshold * 100).toFixed(0)}% and ${minimumRegressionMs}ms`,
  );
  process.exit(1);
}
