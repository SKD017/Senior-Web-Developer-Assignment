import fs from 'node:fs';
import path from 'node:path';
import * as esbuild from 'esbuild';

const isWatch = process.argv.includes('--watch');
const rootDir = process.cwd();
const outDir = path.resolve(rootDir, 'dist', 'client');
const assetsDir = path.join(outDir, 'assets');

fs.mkdirSync(assetsDir, { recursive: true });

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>School ERP — Attendance Correction Workflow</title>
    <link rel="stylesheet" href="/assets/main.css" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/assets/main.js"></script>
  </body>
</html>
`;

fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');

const buildOptions = {
  entryPoints: [path.resolve(rootDir, 'src', 'client', 'src', 'main.tsx')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  jsx: 'automatic',
  sourcemap: true,
  minify: !isWatch,
  outfile: path.join(assetsDir, 'main.js'),
  define: {
    'process.env.NODE_ENV': JSON.stringify(isWatch ? 'development' : 'production'),
  },
};

if (isWatch) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  console.log('Watching client bundle (dist/client)...');
} else {
  await esbuild.build(buildOptions);
  console.log('Client bundle built to dist/client');
}
