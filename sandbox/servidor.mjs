// Sandbox · servidor local sem dependências. Uso: node servidor.mjs [porta]   (padrão 8090)
// Serve esta pasta na rede local (o celular acessa pelo IP do computador), sem cache, e recarrega a página sozinha quando você salva qualquer arquivo (SSE em /__reload).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { watch } from 'node:fs';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';

const raiz = dirname(fileURLToPath(import.meta.url));
const porta = +process.argv[2] || 8090;
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' };
const clientes = new Set();
const RELOAD = `<script>new EventSource('/__reload').onmessage=function(){location.reload()}</script>`;

let timer = null;
try {
  watch(raiz, { recursive: true }, (_ev, nome) => {
    if (!nome || /servidor\.mjs$/.test(nome)) { return; }
    clearTimeout(timer);
    timer = setTimeout(() => { for (const r of clientes) { r.write('data: x\n\n'); } console.log('  alterado:', nome, '→ recarregando'); }, 120);
  });
} catch { console.log('(recarga automática indisponível neste sistema; use F5)'); }

createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/__reload') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 500\n\n'); clientes.add(res); req.on('close', () => clientes.delete(res)); return;
  }
  let arq = normalize(join(raiz, url === '/' ? 'index.html' : url));
  if (!arq.startsWith(raiz)) { res.writeHead(403).end('proibido'); return; }
  try {
    if ((await stat(arq)).isDirectory()) { arq = join(arq, 'index.html'); }
    let corpo = await readFile(arq);
    const t = tipos[extname(arq)] || 'application/octet-stream';
    if (extname(arq) === '.html') { corpo = corpo.toString('utf8').replace('</body>', RELOAD + '</body>'); }
    res.writeHead(200, { 'Content-Type': t, 'Cache-Control': 'no-store' }).end(corpo);
  } catch { res.writeHead(404).end('não achei ' + url); }
}).listen(porta, '0.0.0.0', () => {
  console.log(`Sandbox no ar (Ctrl+C para parar)\n  neste computador: http://localhost:${porta}/`);
  const ips = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  for (const ip of ips) { console.log(`  no celular (mesmo Wi-Fi): http://${ip}:${porta}/`); }
  if (!ips.length) { console.log('  (nenhuma rede encontrada: conecte o computador ao Wi-Fi para testar no celular)'); }
});
