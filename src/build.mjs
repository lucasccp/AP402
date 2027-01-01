// node build.mjs <pasta com node_modules>  →  ../public/index.html
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const nm = path.resolve(process.argv[2] || '.', 'node_modules'); const { build } = createRequire(nm + '/')('esbuild');
const GERAR = process.argv[3] === 'gerar'; // versão de geração: calcula texturas, vistas e luz
const r = await build({ define: { GERAR: String(GERAR) }, entryPoints: ['main.js'], bundle: true, minify: true, format: 'esm', write: false, target: 'esnext', nodePaths: [nm], loader: { '.bin': 'binary', '.jpg': 'dataurl', '.webp': 'dataurl', '.tza': 'binary' }, logLevel: 'warning',
  plugins: [{ name: 'um-three', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(nm, 'three/build/three.webgpu.js') })); } }] });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script'); const html = fs.readFileSync('index.html', 'utf8').replace('/*JS*/', () => js); fs.writeFileSync(GERAR ? process.argv[4] : '../public/index.html', html); console.log((html.length / 1e6).toFixed(1) + ' MB');
