// Copie l'interface de l'app dans le site (docs/app) et la branche sur l'API de démo.
//   node site/build.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), src = path.join(root, 'src', 'renderer'), out = path.join(root, 'docs', 'app');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true, filter: (p) => !/quick\.(html|js)$|[\/]box\.js$/.test(p) });
fs.copyFileSync(path.join(__dirname, 'demo-api.js'), path.join(out, 'js', 'demo-api.js'));
fs.copyFileSync(path.join(__dirname, 'demo-embed.js'), path.join(out, 'js', 'demo-embed.js'));
const f = path.join(out, 'index.html');
let html = fs.readFileSync(f, 'utf8');
html = html.replace('<script src="js/core.js"></script>', '<script src="js/demo-api.js"></script>\n  <script src="js/core.js"></script>')
           .replace('<script src="js/app.js"></script>', '<script src="js/demo-embed.js"></script>\n  <script src="js/app.js"></script>')
           .replace(/<title>[^<]*<\/title>/, '<title>Ludyssey · démo</title>')
           .replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <meta name="robots" content="noindex">');
fs.writeFileSync(f, html);
console.log('docs/app prêt');
