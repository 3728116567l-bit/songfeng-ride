import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const gamePath = resolve('dist/松风骑行.html');
export async function bundle(options = {}) {
  const source = (filename) => readFile(filename, 'utf8');
  const fontFolder = 'node_modules/@fontsource/barlow-semi-condensed/';
  const font = async (name) => {
    const bytes = await readFile(fontFolder + 'files/barlow-semi-condensed-latin-' + name + '.woff2');
    return 'data:font/woff2;base64,' + bytes.toString('base64');
  };
  const scripts = JSON.parse(await source('src/prompts.json'));
  const clips = Object.fromEntries(await Promise.all(Object.keys(scripts).map(async (id) => {
    const bytes = await readFile('assets/voice/' + id + '.wav');
    if (bytes.length < 1000 || bytes.toString('ascii', 0, 4) !== 'RIFF') throw new Error('Invalid voice: ' + id);
    return [id, bytes.toString('base64')];
  })));
  const [file, styles, normal, bold, italic, threeLic, fontLic, out] = await Promise.all([
    source('src/index.html'),
    Promise.all(['game.css', 'responsive.css', 'panels.css','ride-ui.css'].map((name) => source('src/' + name))),
    font('600-normal'),
    font('700-normal'),
    font('800-italic'),
    source('node_modules/three/LICENSE'),
    source(fontFolder + 'LICENSE'),
    build({
      entryPoints: ['src/main.js'],
      target: ['chrome100', 'safari16', 'firefox110'],
      bundle: true,
      define: { __VOICE_ASSETS__: JSON.stringify(clips) },
      minify: true,
      legalComments: 'inline',
      write: false,
      loader: { '.webp': 'dataurl' },
      ...options,
    }),
  ]);
  const style = styles
    .join('\n')
    .replace('{{normal}}', normal)
    .replace('{{bold}}', bold)
    .replace('{{italic}}', italic);
  const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const licenses = '<!--\nThree.js\n' + threeLic + '\nBarlow Semi Condensed\n' + fontLic + '\n-->';
  const html = file
    .replace('/*STYLE*/', () => style)
    .replace('/*APP*/', () => js)
    .replace('</head>', () => licenses + '\n</head>');
  return html;
}
if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await mkdir('dist', { recursive: true });
  const html = await bundle();
  await writeFile(gamePath, html);
  console.log('已打包', gamePath, (Buffer.byteLength(html) / 1024 / 1024).toFixed(2) + ' MB');
}
