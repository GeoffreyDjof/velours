import { readFileSync, writeFileSync } from 'node:fs';

const read = (file) => readFileSync(file, 'utf8');
const embed = (file, type) => 'data:' + type + ';base64,' + readFileSync(file).toString('base64');
const art = {};
for (const name of ['salon', 'terrasse', 'salon-nuit', 'terrasse-nuit']) {
  art[name] = embed('art/' + name + '.webp', 'image/webp');
}

const css = read('src/style.css')
  .replaceAll('url(../art/salon.webp)', 'none')
  .replace(/url\(\.\.\/(fonts\/[^)]+)\)/g, (_, file) => 'url(' + embed(file, 'font/woff2') + ')');
const licenses = ['nunito', 'fraunces'].map((name) => read('fonts/OFL-' + name + '.txt')).join('\n');
const html = read('index.html')
  .replace(/ src="art\/[^"]+\.webp"/g, '')
  .replace(/<link rel="stylesheet" href="src\/style\.css"\s*\/?>/, () => '<style>' + css + '</style>')
  .replace(/<script src="([^"]+)"><\/script>/g, (_, file) => '<script>\n' + read(file) + '\n</script>')
  .replace('</head>', () => '<script>window.veloursArt=' + JSON.stringify(art) + '</script>\n</head>')
  .replace(
    '</body>',
    () => '<script type="text/plain" id="font-licenses">\n' + licenses + '</script>\n</body>'
  );

if (!html.includes('<style>') || /(?:href|src)="(src|art|fonts)\//.test(html)) {
  throw new Error('Une ressource externe subsiste dans le jeu autonome.');
}

writeFileSync(process.argv[2] || 'Velours.html', html);
