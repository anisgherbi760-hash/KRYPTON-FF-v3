import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BIO_LIBRARY_ITEMS,
  checkUnicodeCompatibility,
  COLOR_BIO_TEMPLATES,
  containsArabicScript,
  generateDecoratedNames,
  NAME_FRAMES,
  parseFreeFireColorBio,
  VERIFIED_BIO_HEX_COLORS,
} from '../src/lib/kryptonStudioData.ts';

test('Name Generator produces unique, non-empty English results across every category', () => {
  const categories = ['all', 'luxury', 'horror', 'legendary', 'pro', 'clan', 'esports'] as const;
  for (const cat of categories) {
    const results = generateDecoratedNames({
      rawName: 'KRYPTON',
      clanTag: 'KFF',
      category: cat,
      scriptMode: 'en',
      includeFrames: true,
      seed: 42,
      limit: 20,
    });
    assert.ok(results.length >= 6, `Expected >= 6 results for category ${cat}, got ${results.length}`);
    const uniqueValues = new Set(results.map((r) => r.value));
    assert.equal(uniqueValues.size, results.length, `Duplicate names found in category ${cat}`);
    for (const r of results) {
      assert.ok(r.value.trim().length > 0);
      assert.equal(r.isArabic, false);
    }
  }
});

test('Name Generator preserves Arabic script integrity without Latin surrogate breakage', () => {
  assert.equal(containsArabicScript('الزعيم'), true);
  assert.equal(containsArabicScript('SHADOW'), false);

  const results = generateDecoratedNames({
    rawName: 'الزعيم',
    category: 'all',
    scriptMode: 'auto',
    includeFrames: true,
    seed: 7,
    limit: 20,
  });

  assert.ok(results.length >= 10);
  const uniqueValues = new Set(results.map((r) => r.value));
  assert.equal(uniqueValues.size, results.length);

  for (const r of results) {
    assert.equal(r.isArabic, true);
    // Must still contain Arabic letters (never stripped or replaced with unrelated scripts)
    assert.equal(containsArabicScript(r.value), true);
    // Never insert Mathematical Alphanumeric Symbols onto Arabic base letters
    assert.equal(r.compatibility.hasMathematicalAlpha, false);
  }
});

test('Name Generator regeneration seed produces varied ordering/combinations', () => {
  const batchA = generateDecoratedNames({ rawName: 'VIPER', seed: 1, limit: 16 });
  const batchB = generateDecoratedNames({ rawName: 'VIPER', seed: 18, limit: 16 });
  assert.notDeepEqual(
    batchA.map((x) => x.value),
    batchB.map((x) => x.value)
  );
});

test('Name Generator safeOnly filter excludes low-compatibility results', () => {
  const safeResults = generateDecoratedNames({
    rawName: 'TITAN',
    safeOnly: true,
    includeFrames: true,
    limit: 20,
  });
  assert.ok(safeResults.length > 0);
  for (const r of safeResults) {
    assert.notEqual(r.compatibility.level, 'low');
  }
});

test('Unicode compatibility detector classifies standard, math, and rare glyphs accurately', () => {
  assert.equal(checkUnicodeCompatibility('KRYPTON PRO').level, 'high');
  assert.equal(checkUnicodeCompatibility('𝐊𝐑𝐘𝐏𝐓𝐎𝐍').level, 'medium');
  assert.equal(checkUnicodeCompatibility('༺ 🄺🅁🅈🄿 ༻').level, 'low');
});

test('All NAME_FRAMES have unique IDs and non-empty prefix or suffix', () => {
  const ids = new Set<string>();
  for (const frame of NAME_FRAMES) {
    assert.equal(ids.has(frame.id), false, `Duplicate frame id: ${frame.id}`);
    ids.add(frame.id);
    assert.ok(frame.prefix.length > 0 || frame.suffix.length > 0);
  }
});

test('Free Fire Color Bio parser validates all templates & swatches cleanly with zero errors', () => {
  assert.ok(VERIFIED_BIO_HEX_COLORS.length >= 10);
  for (const swatch of VERIFIED_BIO_HEX_COLORS) {
    assert.match(swatch.hex, /^[0-9A-F]{6}$/);
  }

  for (const tpl of COLOR_BIO_TEMPLATES) {
    const parsed = parseFreeFireColorBio(tpl.code);
    assert.equal(parsed.isValidSyntax, true, `Template ${tpl.id} failed validation`);
    assert.equal(parsed.issues.filter((i) => i.severity === 'error').length, 0);
    assert.ok(parsed.plainText.trim().length > 0);
    assert.ok(parsed.colorCodesUsed.length > 0);
  }
});

test('Free Fire Color Bio parser flags HTML, #HEX, 3/8-digit hex, and unclosed brackets honestly', () => {
  const htmlBio = parseFreeFireColorBio('<font color="red">Hello</font>');
  assert.equal(htmlBio.isValidSyntax, false);
  assert.ok(htmlBio.issues.some((i) => i.severity === 'error'));

  const hashBio = parseFreeFireColorBio('#00E5FF Hello');
  assert.ok(hashBio.issues.some((i) => i.token === '#00E5FF'));

  const shortHex = parseFreeFireColorBio('[FFF]Short');
  assert.equal(shortHex.isValidSyntax, false);

  const eightHex = parseFreeFireColorBio('[00E5FFFF]Alpha');
  assert.equal(eightHex.isValidSyntax, false);

  const unclosed = parseFreeFireColorBio('[00E5FF Broken');
  assert.equal(unclosed.isValidSyntax, false);

  const validReset = parseFreeFireColorBio('[b][00E5FF]WIN [c]CLEAN');
  assert.equal(validReset.isValidSyntax, true);
  assert.equal(validReset.plainText, 'WIN CLEAN');
  assert.equal(validReset.segments[0].color, '#00E5FF');
  assert.equal(validReset.segments[0].bold, true);
  assert.equal(validReset.segments[1].color, null);
  assert.equal(validReset.segments[1].bold, false);
});

test('Professional Bio Library contains unique AR & EN entries across all required categories', () => {
  const ids = new Set<string>();
  const texts = new Set<string>();
  const requiredCategories = new Set(['pro', 'clan', 'luxury', 'short', 'esports']);
  const seenCategories = new Set<string>();
  const seenLangs = new Set<string>();

  for (const item of BIO_LIBRARY_ITEMS) {
    assert.equal(ids.has(item.id), false, `Duplicate bio id: ${item.id}`);
    assert.equal(texts.has(item.text), false, `Duplicate bio text: ${item.text}`);
    ids.add(item.id);
    texts.add(item.text);
    seenCategories.add(item.category);
    seenLangs.add(item.lang);
    if (item.colorCode) {
      const parsed = parseFreeFireColorBio(item.colorCode);
      assert.equal(parsed.isValidSyntax, true, `Bio ${item.id} colorCode invalid`);
    }
  }

  for (const cat of requiredCategories) {
    assert.equal(seenCategories.has(cat), true, `Missing category: ${cat}`);
  }
  assert.equal(seenLangs.has('ar'), true);
  assert.equal(seenLangs.has('en'), true);
});
