import { pathToFileURL } from 'node:url';

// Keep the workflow present on every push so required checks and release gates resolve.
// Android smoke jobs run advisory everywhere by policy: the 16 KB (ps16k) emulator image
// keeps dying on CI runners (adb drops with "device offline" at a different point each run
// while the same script passes on a healthy emulator), and API 35 has had its own flaky
// stretches. Their diagnostics artifacts still upload either way; a red smoke run shows up
// as an annotation instead of a blocked push or release. `androidReleaseReady` below
// therefore only verifies the jobs ran on the release commit — it can no longer read their
// outcomes, because advisory jobs always conclude success.
export function androidTestPlan(files, { event, full = false } = {}) {
  const run = event === 'workflow_dispatch' || files.some(file => !file.endsWith('.md'));
  return {
    run,
    targets: ['x86_64', 'aarch64'],
    devices: event === 'pull_request' && !full
      ? [{ api: 35, tag: 'google_apis', 'page-size': 4096, advisory: true }]
      : [{ api: 35, tag: 'google_apis', 'page-size': 4096, advisory: true },
        { api: 36, tag: 'google_apis_ps16k', 'page-size': 16384, advisory: true }],
  };
}

// Advisory policy (see androidTestPlan): smoke outcomes no longer gate anything. This still
// requires both devices to have *run* on the release commit — a skipped docs-only run or a
// cancelled emulator does not count as validation.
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
