// Regénère supabase/functions/submit-run/index.ts à partir de engine.js + handler.ts
// Usage (depuis la racine du site) : node supabase/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const engine = readFileSync(new URL('../engine.js', import.meta.url), 'utf8');
const handler = readFileSync(new URL('./handler.ts', import.meta.url), 'utf8');
const [imports, ...rest] = handler.split(/\n(?=const E = )/);
const out = `// @ts-nocheck
// ⚠️ FICHIER GÉNÉRÉ par supabase/build.mjs — ne pas modifier à la main.
${imports.trim()}

// ===== Moteur du jeu (copie exacte de engine.js) =====
${engine}
// ===== Fin du moteur =====

${rest.join('\n')}`;
writeFileSync(new URL('./functions/submit-run/index.ts', import.meta.url), out);
console.log('index.ts généré (' + out.length + ' caractères), moteur version', /VERSION = '([^']+)'/.exec(engine)[1]);
