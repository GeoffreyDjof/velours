'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readdirSync, readFileSync } = require('node:fs');
const { tokenizer } = require('acorn');

// Littéraux techniques uniquement. Les textes des gabarits sont contrôlés après retrait des balises.
const allowed = [
  /^use strict$/,                                      // Directive JavaScript
  /^#[\w-]+(?:,? [.#]?[\w-]+| \[data-lang=")$/,        // Sélecteurs du jeu
  /^(?:px Nunito|\(prefers-reduced-motion: reduce\))$/, // CSS
  /^M[-\d][MmLlHhVvCcQqSsTtAaZz\d., -]+$/,             // Tracés SVG du canevas
  /^[\w-]+(?:\.[\w-]+)+$/,                             // Clés de traduction
  /^Missing translation: $/,                           // Avertissement de console en ?dev
  /^ class="line" data-act="$/,                        // Balise dont le nom est calculé
];

function scan(file, source) {
  const found = [];
  function check(text, line) {
    if (/\p{L}.*\s.*\p{L}/su.test(text)) found.push(file + ':' + line + ' ' + text.trim());
  }
  function markup(html, firstLine) {
    // Les attributs lisibles comptent aussi, même sur une balise sans contenu.
    for (const match of html.matchAll(/<!--[\s\S]*?-->|<[^>]*(?:>|$)|[^<]+/g)) {
      const [part] = match;
      if (part.startsWith('<!--') || !part.trim()) continue;
      const line = firstLine + html.slice(0, match.index).split('\n').length - 1;
      if (part.startsWith('<')) {
        const attrs = /\b(?:aria-label|alt|title|placeholder)\s*=\s*(["'])(.*?)\1/gs;
        for (const [, , text] of part.matchAll(attrs)) check(text, line);
      } else check(part, line);
    }
  }
  if (file.endsWith('.html')) {
    // Seuls les deux messages du dictionnaire sont autorisés en dur dans noscript.
    const html = source.replace(/<noscript>[\s\S]*?<\/noscript>/g, (block) => block
      .replace('<p lang="fr">Active JavaScript pour jouer à Velours.</p>', '')
      .replace('<p lang="en">Enable JavaScript to play Velours.</p>', ''));
    markup(html, 1);
  } else {
    // Acorn décode les échappements et ignore les commentaires.
    for (const token of tokenizer(source, { ecmaVersion: 'latest', locations: true })) {
      if (!['string', 'template'].includes(token.type.label)) continue;
      const text = token.value;
      if (allowed.some((rule) => rule.test(text))) continue;
      // Diagnostic de compilation, absent du fichier livré.
      if (file === 'assemble.mjs' && text === 'Une ressource externe subsiste dans le jeu autonome.') continue;
      markup(text, token.loc.start.line);
    }
  }
  return found;
}

test('le contrôle distingue les textes de deux mots du code et des commentaires', () => {
  assert.deepEqual(scan('x.js', '// Nouvelle partie\n/* Play again */ $("#hunt span"); t("hunt.hit");'), []);
  assert.deepEqual(scan('x.html', '<!-- Deux mots --><b class="paper row">Été</b>'), []);
  assert.equal(scan('x.js', '"Nouvelle partie"; `<b>Encore un matin</b>`;').length, 2);
  assert.equal(scan('x.html', '<b aria-label="Carnet de souvenirs">New game</b>').length, 2);
  assert.equal(scan('assemble.mjs', '"<div title=\'Play again\'>Bonjour\\u00a0Miso</div>"').length, 2);
});

test('les textes de deux mots ou plus restent dans src/i18n.js', () => {
  const files = readdirSync('src').filter((file) => file.endsWith('.js') && file !== 'i18n.js');
  const found = ['index.html', 'assemble.mjs', ...files.map((file) => 'src/' + file)]
    .flatMap((file) => scan(file, readFileSync(file, 'utf8')));
  assert.equal(found.length, 0, found.join('\n'));
});
