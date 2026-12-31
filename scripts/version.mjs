// Sella app.js y rally.js con el hash de su contenido en las paginas que los cargan,
// para que el navegador nunca combine un HTML nuevo con un script viejo en cache.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

for (const [html, js] of [['Scene/index.html', 'app.js'], ['Scene/rally.html', 'rally.js']]) {
  const v = createHash('md5').update(readFileSync(`Scene/${js}`)).digest('hex').slice(0, 10);
  const antes = readFileSync(html, 'utf8');
  const despues = antes.replace(new RegExp(`\\./${js.replace('.', '\\.')}(\\?v=\\w+)?`, 'g'), `./${js}?v=${v}`);
  if (antes !== despues) writeFileSync(html, despues);
  console.log(html, '->', `${js}?v=${v}`);
}
