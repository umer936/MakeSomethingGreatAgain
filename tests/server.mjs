import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const prefix = '/MakeSomethingGreatAgain/';
const files = new Map([
  ['', ['index.html', 'text/html']],
  ['index.html', ['index.html', 'text/html']],
  ['makeamericagreatagain/', ['makeamericagreatagain/index.html', 'text/html']],
  ['makeamericagreatagain/index.html', ['makeamericagreatagain/index.html', 'text/html']],
  ['assets/styles.css', ['assets/styles.css', 'text/css']],
  ['assets/app.js', ['assets/app.js', 'text/javascript']],
  ['assets/message-frame.svg', ['assets/message-frame.svg', 'image/svg+xml']],
  ['assets/fonts/montserrat-regular.ttf', ['assets/fonts/montserrat-regular.ttf', 'font/ttf']],
  ['assets/fonts/old-standard-tt-regular.ttf', ['assets/fonts/old-standard-tt-regular.ttf', 'font/ttf']],
  ['assets/default-background.jpg', ['assets/default-background.jpg', 'image/jpeg']]
]);

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const entry = pathname.startsWith(prefix) && files.get(pathname.slice(prefix.length));
  if (!entry) {
    response.writeHead(404).end('Not found');
    return;
  }
  try {
    const body = await readFile(new URL(entry[0], root));
    response.writeHead(200, { 'Content-Type': entry[1], 'Cache-Control': 'no-store' }).end(body);
  } catch {
    response.writeHead(500).end('Could not read the file');
  }
}).listen(4173, '127.0.0.1', () => {
  console.log(`Preview: http://127.0.0.1:4173${prefix}`);
});

// A second origin is necessary: intercepted Playwright responses can bypass CORS.
createServer((request, response) => {
  if (!['/allowed.svg', '/blocked.svg'].includes(request.url)) {
    response.writeHead(404).end('Not found');
    return;
  }
  const headers = { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' };
  if (request.url === '/allowed.svg') headers['Access-Control-Allow-Origin'] = '*';
  response.writeHead(200, headers).end('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><path fill="red" d="M0 0h16v16H0z"/></svg>');
}).listen(4174, '127.0.0.1');
