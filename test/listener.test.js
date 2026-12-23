const path = require('node:path');
const { FakeOrangebeard } = require('./support/fakeOrangebeard');

const root = path.resolve(__dirname, '..');
let server;

beforeEach(async () => {
  server = await new FakeOrangebeard().start();
});
afterEach(() => server.stop());

function runJest(...args) {
  const fixtures = path.join(__dirname, 'fixtures');
  const config = {
    rootDir: fixtures,
    testMatch: ['**/*.fixture.js'],
    reporters: ['default', path.join(root, 'dist', 'index.js')],
  };
  const jest = path.join(root, 'node_modules', 'jest', 'bin', 'jest.js');
  return server.run([jest, '--config', JSON.stringify(config), ...args], { cwd: fixtures, testset: 'jest tests' });
}

// jest runs test files in worker processes, but reports from its main process
describe.each([['one process', '--runInBand'], ['several workers', '--maxWorkers=2']])('with %s', (_name, option) => {
  it('reports all test files into one run, which is finished last', async () => {
    const { code, output } = await runJest(option);
    expect({ code, output }).toMatchObject({ code: 1 }); // one failing test

    const [start, ...otherStarts] = server.sent('/test-run/start');
    const [finish, ...otherFinishes] = server.sent('/test-run/finish/');
    expect([otherStarts, otherFinishes]).toEqual([[], []]);
    expect(start.body.testSetName).toBe('jest tests');
    expect(finish.path).toContain(start.response);
    expect(server.requests.at(-1)).toBe(finish);

    expect(server.statuses()).toEqual({
      passes: 'PASSED',
      fails: 'FAILED',
      'is skipped': 'SKIPPED',
      'has no describe block': 'PASSED',
    });
    expect(new Set(server.sent('/test/start').map((r) => r.body.testRunUUID))).toEqual(new Set([start.response]));
  });
});

it('reports describe blocks as suites and the failure as a log', async () => {
  await runJest('--runInBand');
  expect(server.sent('/suite/start').map((r) => r.body.suiteNames.join('/'))).toContain('first.fixture.js/outer/inner');
  const failed = server.sent('/test/start').find((r) => r.body.testName === 'fails');
  const [log] = server.sent('/log').flatMap((r) => r.body);
  expect(log).toMatchObject({ testUUID: failed.response, logLevel: 'ERROR' });
  expect(log.message).toContain('expected');
  expect(log.message).not.toContain('\u001b');
});
