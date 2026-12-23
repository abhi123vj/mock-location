// Serves the verification page on this computer only: npm run verify
import http from 'node:http';
import { readFileSync } from 'node:fs';

const port = Number(process.env.PORT) || 8377;
const page = new URL('index.html', import.meta.url);
http.createServer((req, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(readFileSync(page));
}).listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port} in the browser that has the extension.`));
