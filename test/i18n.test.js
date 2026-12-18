'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { runInNewContext } = require('node:vm');
const { parse } = require('acorn');

function load(language, saved, search = '') {
  const warnings = [];
  const localStorage = {
    getItem: (key) => key === 'velours-lang' ? saved : null,
    setItem(key, value) {
      assert.equal(key, 'velours-lang');
      saved = value;
    },
  };
  const source = readFileSync('src/i18n.js', 'utf8');
  const api = runInNewContext(source + '\n({ strings, t, tHtml, setLanguage })', {
    navigator: { language }, localStorage, location: { search }, URLSearchParams,
    console: { warn: (message) => warnings.push(message) },
  });
  return { ...api, warnings, saved: () => saved };
}

test('les deux langues couvrent les mêmes clés sans texte vide et avec les mêmes variables', () => {
  const { fr, en } = load('fr').strings;
  assert.ok(Object.keys(fr).length);
  assert.deepEqual(Object.keys(fr).sort(), Object.keys(en).sort());
  const vars = (text) => (text.match(/\{[^{}]+\}/g) ?? []).sort();
  for (const key of Object.keys(fr)) {
    assert.ok(fr[key].trim() && en[key].trim(), key);
    assert.deepEqual(vars(fr[key]), vars(en[key]), key);
  }
});

test('ponctuation et apostrophes dans les deux langues', () => {
  const { fr, en } = load('fr').strings;
  for (const key of Object.keys(fr)) {
    assert.doesNotMatch(fr[key], /'|[^\u00a0][;!?]|(?<!\u00a0):(?!\{minute\})/u, key);
    assert.doesNotMatch(fr[key], /«(?![\u00a0\u202f])|(?<![\u00a0\u202f])»/u, key);
    assert.doesNotMatch(en[key], /'|\s[;:!?]/u, key);
  }
});

test('en anglais la chasse distingue les deux messages et l’aide reprend les heures du jeu', () => {
  const { t } = load('en');
  assert.equal(t('action.mouse'), 'Got it!');
  assert.equal(t('hunt.hit'), 'Gotcha!');
  for (const key of ['help.sleep', 'help.sleepTouch']) assert.match(t(key), /From 20:30 .* at 07:00\./);
});

test('le choix mémorisé prime sur le navigateur et les variables suivent la langue', () => {
  for (const locale of ['fr', 'fr-CA', 'fr-FR']) {
    assert.equal(load(locale, 'xx').t('new'), 'Nouvelle partie');
  }
  for (const locale of ['en-US', 'de-DE', 'ja']) assert.equal(load(locale).t('new'), 'New game');
  const { t, setLanguage, saved } = load('fr', 'en');
  assert.equal(t('invite.rest', { name: 'Plume' }), 'Rest near Plume');
  setLanguage('fr');
  assert.equal(saved(), 'fr');
  assert.equal(t('invite.play', { name: 'Miso' }), 'Jouer avec Miso');
});

test('tHtml protège chaque variable sans toucher au gras du dictionnaire ni au texte brut', () => {
  const { tHtml, t } = load('fr');
  const name = `<&>"'`;
  const escaped = '&lt;&amp;&gt;&quot;&#39;';
  assert.equal(tHtml('notice.swap', { name }), 'Dans les pattes de <b>' + escaped + '</b>');
  assert.equal(tHtml('week', { week: name, day: name }), 'Semaine ' + escaped + ' · Jour ' + escaped);
  assert.equal(t('profile.swap', { name }), 'Incarner ' + name);
});

test('une clé inconnue reste du texte même dans une fiche HTML', () => {
  for (const lang of ['fr', 'en']) {
    const { t, tHtml } = load(lang);
    assert.equal(t('door.<img>'), 'door.&lt;img&gt;');
    assert.equal(tHtml('profile.<img>'), 'profile.&lt;img&gt;');
  }
});

test('une traduction absente utilise le français et ne signale la clé qu’en mode dev', () => {
  for (const search of ['', '?dev']) {
    const { strings, warnings, t } = load('en', null, search);
    delete strings.en['invite.play'];
    assert.equal(t('invite.play', { name: 'Miso' }), 'Jouer avec Miso');
    assert.equal(warnings.length, search ? 1 : 0);
    if (search) assert.match(warnings[0], /invite\.play/);
  }
});

function gameData() {
  const source = ['i18n', 'world', 'week', 'neighbour'].map((name) => readFileSync('src/' + name + '.js', 'utf8'));
  return runInNewContext(source.join('\n') +
    '\n({ strings, needs, scenes, actions, wishes, tracks, memories, rendezvous, cats: newLife().cats })');
}

function checkKeys(strings, keys) {
  for (const key of keys) {
    for (const lang of ['fr', 'en']) assert.ok(Object.hasOwn(strings[lang], key), lang + ' · ' + key);
  }
}

function collectMarkup(html, keys, commands) {
  const attributes = /\bdata-(i18n|label|command)\s*=\s*(?:"([^"]*)"|'([^']*)'|([\w.-]+))/g;
  for (const [, attr, double, single, bare] of html.matchAll(attributes)) {
    (attr === 'command' ? commands : keys).add(double ?? single ?? bare);
  }
}

function collectArgument(arg, keys, prefixes) {
  if (arg.type === 'Literal') keys.add(arg.value);
  if (arg.type === 'TemplateLiteral' && !arg.expressions.length) keys.add(arg.quasis[0].value.cooked);
  if (arg.type === 'ConditionalExpression') {
    collectArgument(arg.consequent, keys, prefixes);
    collectArgument(arg.alternate, keys, prefixes);
  }
  if (arg.type === 'BinaryExpression' && arg.operator === '+') prefixes.add(arg.left.value);
}

function visit(node, inspect) {
  if (!node || typeof node !== 'object') return;
  if (node.type) inspect(node);
  for (const child of Object.values(node)) visit(child, inspect);
}

function collectSources(keys, commands, prefixes) {
  for (const file of readdirSync('src').filter((file) => file.endsWith('.js'))) {
    const tree = parse(readFileSync('src/' + file, 'utf8'), { ecmaVersion: 'latest' });
    visit(tree, (node) => {
      if (node.type === 'CallExpression') {
        if (['t', 'tHtml', 'toast'].includes(node.callee.name) || node.callee.property?.name === 'decline')
          collectArgument(node.arguments[0], keys, prefixes);
        if (node.callee.property?.name === 'emit' && node.arguments[0]?.value === 'notice')
          collectArgument(node.arguments[1], keys, prefixes);
      }
      // buildHud attribue data-label depuis chaque triplet [vitesse, icône, clé].
      if (file === 'game.js' && node.type === 'ArrayExpression' && node.elements.length === 3) {
        const [speed, icon, label] = node.elements;
        if (typeof speed?.value === 'number' && typeof icon?.value === 'string') keys.add(label.value);
      }
      const text = node.type === 'TemplateElement' ? node.value.cooked : node.value;
      if (typeof text !== 'string') return;
      collectMarkup(text, keys, commands);
      // Ces clés transitent par un événement, un tableau ou une variable avant t().
      if (file !== 'i18n.js' && /^(?:bubble|care|place|visit|welcome)\.[\w-]+$/.test(text)) keys.add(text);
    });
  }
}

test('chaque clé appelée par le jeu ou ses gabarits existe dans les deux langues', () => {
  const { strings, needs, scenes, cats } = gameData();
  const keys = new Set();
  const commands = new Set();
  const prefixes = new Set();
  collectMarkup(readFileSync('index.html', 'utf8'), keys, commands);
  collectSources(keys, commands, prefixes);
  const rooms = Object.keys(scenes);
  const skins = cats.map((cat) => cat.skin);
  const families = {
    'door.': rooms, 'room.': rooms, 'hint.': commands,
    'cat.': skins, 'profile.': skins, 'notice.': skins,
    'thought.': Object.keys(needs), 'mood.': Object.keys(needs),
  };
  for (const prefix of prefixes) {
    assert.ok(Object.hasOwn(families, prefix), 'Famille à vérifier · ' + prefix);
    for (const id of families[prefix]) keys.add(prefix + id);
  }
  checkKeys(strings, keys);
});

test('les lieux, actions, envies, pistes, souvenirs et rendez-vous désignent des textes du dictionnaire', () => {
  const { strings, needs, scenes, actions, wishes, tracks, memories, rendezvous, cats } = gameData();
  const keys = [
    ...Object.values(needs).map(([key]) => key),
    ...Object.values(scenes).flatMap((room) => Object.values(room).map((spot) => spot.label)),
    ...Object.values(actions).map((action) => action[4]),
    ...Object.values(wishes),
    ...Object.values(tracks).flat().map((track) => track[2]),
    ...Object.values(memories).flatMap((page) => page.slice(1)),
  ];
  for (const { titre, story, caption } of rendezvous) {
    keys.push(titre);
    if (caption) keys.push(caption);
    if (typeof story === 'function') keys.push(...cats.map((cat) => story(cat)));
    else keys.push(story);
  }
  checkKeys(strings, keys);
  assert.deepEqual(Array.from(rendezvous, (entry) => strings.en[entry.titre]),
    ['Stakeout', 'Trail', 'Kept Dry', 'Courage', 'Signature', 'Lookout', 'Headcount']);
});

test('sans stockage local, on peut toujours changer de langue', () => {
  const { t, setLanguage } = runInNewContext(readFileSync('src/i18n.js', 'utf8') + '\n({ t, setLanguage })', {
    navigator: { language: 'fr-FR' },
  });
  assert.equal(t('more'), 'Plus');
  setLanguage('en');
  assert.equal(t('more'), 'More');
});
