// node gerar.mjs <pasta com node_modules> <etapa: tex|vista|amb>  →  tex/*.webp, amb.bin   (página de geração em http://127.0.0.1:8753/_g.html)
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const W = process.argv[2], et = process.argv[3]; const p = (await import(pathToFileURL(createRequire(path.resolve(W) + '/').resolve('puppeteer-core')).href)).default;
const b = await p.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', protocolTimeout: 80000, args: ['--force_high_performance_gpu'], defaultViewport: { width: 640, height: 360 } }), pg = await b.newPage(); pg.on('pageerror', e => console.log('ERR', e.message.slice(0, 400))); pg.on('console', m => { if (/error|warn/.test(m.type())) console.log(m.text().slice(0, 300)); });
await pg.goto('http://127.0.0.1:8753/_g.html'); await pg.waitForFunction('window.casa?.pronto', { timeout: 75000 }); console.log('pronto');
await pg.evaluate(() => { window.webp = async (c, q) => { const bl = await new Promise(r => c.toBlob(r, 'image/webp', q)); const u = new Uint8Array(await bl.arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 8192) t += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(t); }; });
const sal = (n, s) => { fs.writeFileSync('tex/' + n + '.webp', Buffer.from(s, 'base64')); console.log(n, Math.round(s.length * .75 / 1024) + ' KB'); };
if (et === 'tex') { await pg.evaluate("casa.sky('dia')"); for (const n of await pg.evaluate('Object.keys(casa.telas)')) sal(n === 'ceu_dia' ? 'ceu' : n, await pg.evaluate((n, q) => webp(casa.telas[n], q), n, .9)); }
if (et === 'vista') for (const h of ['dia', 'tarde', 'noite']) sal('vista_' + h, await pg.evaluate(async h => webp(await casa.fotografar(h), .86), h));
if (et === 'amb') { const o = []; for (const h of ['dia', 'tarde', 'noite']) o.push(Buffer.from(await pg.evaluate(h => casa.ambiente(h), h), 'base64')); fs.writeFileSync('amb.bin', Buffer.concat(o)); console.log('amb', Buffer.concat(o).length); }
const fs2 = fs.readdirSync('tex').filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5)); fs.writeFileSync('tex/index.js', fs2.map(n => `import ${n} from './${n}.webp';`).join('\n') + `\nexport default { ${fs2.join(', ')} };\n`);
await b.close(); process.exit(0);
