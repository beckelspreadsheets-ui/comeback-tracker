import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { lstatSync } from 'node:fs';

const usage = 'Usage: node scripts/inspect-source.mjs TEXT PATH... | --line N FILE';
const excluded = ['tmp', 'build', 'builds', 'dist', 'dist-*', 'node_modules', '.vite', '.next', 'coverage'];
const limit = 12;
const width = 180;

function snippet(text, needle) {
  const start = Math.max(0, text.indexOf(needle) - 50);
  const end = start + width;
  return (start ? '…' : '') + text.slice(start, end).trimEnd() + (end < text.length ? '…' : '');
}

// Git -z separates path and line number with NULs. Paths can contain newlines.
async function* records(stream) {
  const parts = [];
  let hasPath = false;
  for await (const chunk of stream.setEncoding('utf8')) {
    let start = 0;
    while (start < chunk.length) {
      const separator = hasPath ? start : chunk.indexOf('\0', start);
      hasPath = separator >= 0;
      const end = hasPath ? chunk.indexOf('\n', separator) : -1;
      if (end < 0) {
        parts.push(chunk.slice(start));
        break;
      }
      parts.push(chunk.slice(start, end));
      yield parts.join('').split('\0');
      parts.length = 0;
      hasPath = false;
      start = end + 1;
    }
  }
}

const clean = message => message.slice(0, 300).replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g, '?');

async function inspect(args) {
  if (args[0] === '--help') {
    console.log(usage);
    return 0;
  }
  const around = args[0] === '--line';
  if (around || args[0] === '--') args.shift();
  const query = args.shift();
  const line = around ? Number(query) : 0;
  if (!query || query.includes('\n') || !args.length || args.some(p => !p)) throw Error(usage);
  if (around && (!Number.isSafeInteger(line) || line < 1 || args.length !== 1 || !lstatSync(args[0]).isFile())) {
    throw Error(usage);
  }

  const needle = around ? '' : query;
  const git = spawn('git', [
    'grep', '--no-column', '--no-color', '--no-heading', '--no-break', '-H', '-n', '-z', '-I', '-F',
    '-e', needle, '--', ...args.map(p => ':(literal)' + p),
    ...excluded.map(dir => ':(exclude,glob)**/' + dir + '/**'),
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  let diagnostic = '';
  git.stderr.setEncoding('utf8').on('data', chunk => {
    diagnostic += chunk.slice(0, 300 - diagnostic.length);
  });
  const finished = once(git, 'close');
  let count = 0;
  let found = false;
  let stopped = false;
  for await (const [path, number, text] of records(git.stdout)) {
    if (around && Number(number) < line - 4) continue;
    if (around ? Number(number) > line + 4 : count === limit) {
      if (!around) console.log(`Truncated after ${limit} matches. Narrow PATH or use --line N FILE.`);
      stopped = true;
      git.kill();
      break;
    }
    count++;
    if (!around || Number(number) === line) found = true;
    const label = path.length > 240 ? '…' + path.slice(-239) : path;
    console.log(`${label}:${number}: ${snippet(text, needle)}`.replace(/[\x00-\x08\x0a-\x1f\x7f-\x9f]/g, '?'));
  }
  const [code] = await finished;
  if (diagnostic) console.error(clean(diagnostic.trimEnd()));
  if (!stopped && code !== 0 && code !== 1) return 2;
  if (!found) console.error(around ? 'Line unavailable.' : 'No matches in tracked text files.');
  return found ? 0 : 1;
}

try {
  process.exitCode = await inspect(process.argv.slice(2));
} catch (error) {
  console.error(clean(error.message));
  process.exitCode = 2;
}
