import { readFile } from 'node:fs/promises';

const paired = process.argv[2] === '--paired';
const paths = process.argv.slice(paired ? 3 : 2);
const metric = paired ? 'median' : 'mean';
const regressionThreshold = 0.1;
const minimumRegressionMs = 0.006;

if (paths.length < 2 || (paired && paths.length % 2 !== 0)) {
  console.error(`Usage: node scripts/check-benchmark.mjs <baseline> <current> [<current2> ...]
       node scripts/check-benchmark.mjs --paired <base1> <current1> [<base2> <current2> ...]`);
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
    return new Map(benchmarks.map((bench) => [bench.name, bench[metric]]));
  }),
);
const pairs = [];
for (let i = 1; i < runs.length; i += paired ? 2 : 1) {
  pairs.push([runs[paired ? i - 1 : 0], runs[i]]);
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
};

let hasRegression = false;

const benchmarks = new Set(pairs.flatMap(([base]) => [...base.keys()]));
if (paired) console.log('Comparing median latencies from paired benchmark runs.');
for (const name of benchmarks) {
  const timings = pairs.map(([base, current]) => [base.get(name), current.get(name)]);
  if (timings.flat().some((time) => !Number.isFinite(time) || time <= 0)) {
    console.error(`Missing or invalid benchmark: ${name}`);
    hasRegression = true;
    continue;
  }

  const changes = timings.map(([base, current]) => current / base - 1);
  const isRegression = timings.every(
    ([base, current], i) =>
      changes[i] > regressionThreshold && current - base > minimumRegressionMs,
  );
  const before = median(timings.map(([base]) => base)).toFixed(4);
  const after = median(timings.map(([, current]) => current)).toFixed(4);

  console.log(
    `${isRegression ? 'FAIL' : 'PASS'} ${name}: ${before}ms -> ${after}ms (${(median(changes) * 100).toFixed(2)}%${paired ? ' paired' : ''})`,
  );

  hasRegression ||= isRegression;
}

if (hasRegression) {
  console.error(
    `Benchmark regression exceeds ${(regressionThreshold * 100).toFixed(0)}% and ${minimumRegressionMs}ms`,
  );
  process.exit(1);
}
