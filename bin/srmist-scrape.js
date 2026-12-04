#!/usr/bin/env node
require('../src/cli/main').main(process.argv.slice(2)).then(
  (code) => { process.exitCode = code; },
  () => {
    process.stderr.write('srmist-scrape: an unexpected error occurred.\n');
    process.exitCode = 1;
  },
);
