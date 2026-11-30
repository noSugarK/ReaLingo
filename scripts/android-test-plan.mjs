import { pathToFileURL } from 'node:url';

// Keep the workflow present on every push so required checks and release gates resolve.
// Android smoke runs are advisory on routine pushes: the 16 KB (ps16k) emulator image keeps
// dying on CI runners (adb drops with "device offline" at a different point each run while
// the same script passes on a healthy emulator), and API 35 has had its own flaky stretches.
// Their diagnostics artifacts still upload, but neither blocks main. Deliberate full
// validation runs drop the flag, so releases still gate on real Android failures.
export function androidTestPlan(files, { event, full = false } = {}) {
  const run = event === 'workflow_dispatch' || files.some(file => !file.endsWith('.md'));
  const advisory = !full;
  return {
    run,
    targets: ['x86_64', 'aarch64'],
    devices: event === 'pull_request' && !full
      ? [{ api: 35, tag: 'google_apis', 'page-size': 4096, advisory }]
      : [{ api: 35, tag: 'google_apis', 'page-size': 4096, advisory },
        { api: 36, tag: 'google_apis_ps16k', 'page-size': 16384, advisory }],
  };
}

export function androidReleaseReady(jobs) {
  return ['launch (35, google_apis, 4096)', 'launch (36, google_apis_ps16k, 16384)']
    .every(name => jobs.some(job => job.name === name && job.conclusion === 'success'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  if (process.argv.includes('--release-ready')) {
    process.exitCode = androidReleaseReady(JSON.parse(input).jobs) ? 0 : 1;
  } else {
    const plan = androidTestPlan(input.split('\0').filter(Boolean), {
      event: process.env.GITHUB_EVENT_NAME,
      full: process.env.ANDROID_TEST_FULL === 'true',
    });
    console.log(`run=${plan.run}`);
    console.log(`targets=${JSON.stringify(plan.targets)}`);
    console.log(`devices=${JSON.stringify({ include: plan.devices })}`);
  }
}
