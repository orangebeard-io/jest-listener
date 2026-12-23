const { createServer } = require('node:http');
const { randomUUID } = require('node:crypto');
const { spawn } = require('node:child_process');

/** A fake Orangebeard: remembers what is sent to it, in the order it arrives. */
class FakeOrangebeard {
  async start() {
    this.requests = [];
    this.server = createServer((req, res) => {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        const text = Buffer.concat(chunks).toString();
        const body = text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : text;
        const response = req.url.endsWith('/suite/start')
          ? body.suiteNames.map((name) => ({ suiteUUID: randomUUID(), localSuiteName: name, fullSuitePath: [name] }))
          : randomUUID();
        this.requests.push({ method: req.method, path: req.url, body, response });
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(response));
      });
    });
    await new Promise((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    this.url = `http://127.0.0.1:${this.server.address().port}`;
    return this;
  }

  stop() {
    this.server.closeAllConnections();
    return new Promise((resolve) => this.server.close(resolve));
  }

  sent(part) {
    return this.requests.filter((request) => request.path.includes(part));
  }

  /** Test name -> the status it was finished with. */
  statuses() {
    const names = new Map(this.sent('/test/start').map((r) => [r.response, r.body.testName]));
    return Object.fromEntries(
      this.sent('/test/finish/').map((r) => [names.get(r.path.split('/').pop()), r.body.status]),
    );
  }

  /** The environment for a process that reports to this server, without the Orangebeard settings of this process. */
  environment(testset) {
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !/^(ORANGEBEARD|JEST)_/i.test(name) && name !== 'NODE_OPTIONS'),
    );
    return {
      ...env,
      ORANGEBEARD_ENDPOINT: this.url,
      ORANGEBEARD_TOKEN: 'obp_test',
      ORANGEBEARD_PROJECT: 'demo',
      ORANGEBEARD_TESTSET: testset,
    };
  }

  /** Runs a node script that reports to this server. */
  run(args, { cwd, testset }) {
    return new Promise((resolve, reject) => {
      const child = spawn(process.execPath, args, { cwd, env: this.environment(testset) });
      let output = '';
      child.stdout.on('data', (data) => (output += data));
      child.stderr.on('data', (data) => (output += data));
      child.on('error', reject);
      child.on('close', (code) => resolve({ code, output }));
    });
  }
}

module.exports = { FakeOrangebeard };
