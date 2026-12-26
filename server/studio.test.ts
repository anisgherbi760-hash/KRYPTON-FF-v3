import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as studioData from '../src/lib/kryptonStudioData.ts';
import {
  clearExternalBiosCache,
  EXTERNAL_BIO_SOURCES,
  fetchExternalBios,
  parseFreeFireStyleCodeBios,
  parseGitHubCommunityBios,
  parsePalStuBios,
} from './studioBios.ts';

const {
  checkUnicodeCompatibility,
  containsArabicScript,
  generateDecoratedNames,
  NAME_FRAMES,
  parseFreeFireColorBio,
  VERIFIED_BIO_HEX_COLORS,
} = studioData;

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
    assert.equal(containsArabicScript(r.value), true);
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

test('Local hardcoded bio arrays are completely removed from kryptonStudioData', () => {
  assert.equal('COLOR_BIO_TEMPLATES' in studioData, false);
  assert.equal('BIO_LIBRARY_ITEMS' in studioData, false);
  assert.ok(VERIFIED_BIO_HEX_COLORS.length >= 10);
  for (const swatch of VERIFIED_BIO_HEX_COLORS) {
    assert.match(swatch.hex, /^[0-9A-F]{6}$/);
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

test('parsePalStuBios extracts unique Arabic colored bios and filters swatches/invalid entries', () => {
  const source = EXTERNAL_BIO_SOURCES.find((s) => s.id === 'pal-stu')!;
  const html = `
    <button data-code="[FF0000]">Copy</button>
    <button data-code="[D4A017]ملك الساحة [FF0000]♛">Copy</button>
    <button data-code="[D4A017]ملك الساحة [FF0000]♛">Copy Dup</button>
    <button data-code="[00FFFF]هدوئي [FFFFFF]لا يعني [FF0000]ضعفي">Copy</button>
    <button data-code="[FF0000]Only English Here">Skip Non-AR</button>
    <button data-code="[FF0000]كار باركينج">Skip Other Game</button>
  `;
  const items = parsePalStuBios(html, source);
  assert.equal(items.length, 2);
  assert.equal(items[0].lang, 'ar');
  assert.equal(items[0].sourceId, 'pal-stu');
  assert.equal(items[0].isColorBio, true);
  assert.ok(items[0].colorCode?.includes('[D4A017]'));
  assert.equal(items[0].category, 'luxury');
});

test('parseFreeFireStyleCodeBios parses JS arrays safely without eval and filters spam URLs', () => {
  const source = EXTERNAL_BIO_SOURCES.find((s) => s.id === 'freefirestylecode')!;
  const script = `
    const boyBioData = [
      "[00E5FF]ESPORTS [FFD700]SCRIM READY",
      "[00E5FF]ESPORTS [FFD700]SCRIM READY",
      "[FF0000]Visit https://spam.example.com now",
    ];
    const girlBioData = [
      "[FF69B4]STAR QUEEN [FFFFFF]RANK UP",
    ];
  `;
  const items = parseFreeFireStyleCodeBios(script, source);
  assert.equal(items.length, 2);
  assert.equal(items[0].category, 'esports');
  assert.equal(items[0].lang, 'en');
  assert.equal(items[1].category, 'luxury');
});

test('parseGitHubCommunityBios extracts community bios and rejects HTML/links', () => {
  const source = EXTERNAL_BIO_SOURCES.find((s) => s.id === 'github-ffbio')!;
  const html = `
    <script>
      const bios = [
        \`[B][C][00FF00]CLAN SQUAD READY\`,
        \`[B][C][00FF00]CLAN SQUAD READY\`,
        \`[FF0000]<script>alert(1)</script>\`,
        \`[FF0000]https://evil.example\`
      ]
      function loadBio(list){}
    </script>
  `;
  const items = parseGitHubCommunityBios(html, source);
  assert.equal(items.length, 1);
  assert.equal(items[0].sourceId, 'github-ffbio');
  assert.equal(items[0].category, 'clan');
});

test('fetchExternalBios handles partial outages, total outages, and honest caching', async () => {
  clearExternalBiosCache();

  // Partial failure: 1 succeeds, 2 fail
  const partialRes = await fetchExternalBios({
    bypassCache: false,
    nowMs: 1_000_000,
    fetcher: async (url) => {
      if (url.includes('pal-stu.com')) {
        return new Response('<button data-code="[FFD700]أسطورة الساحة [FFFFFF]★"></button>', {
          status: 200,
        });
      }
      return new Response('Upstream error', { status: 503 });
    },
  });
  assert.equal(partialRes.items.length, 1);
  assert.equal(partialRes.cached, false);
  assert.equal(partialRes.stale, false);
  assert.equal(partialRes.sources.find((s) => s.id === 'pal-stu')?.ok, true);
  assert.equal(partialRes.sources.find((s) => s.id === 'freefirestylecode')?.ok, false);

  // Cache hit within TTL
  const cachedRes = await fetchExternalBios({
    nowMs: 1_000_000 + 5_000,
    fetcher: async () => {
      throw new Error('Should not be called while cache is warm');
    },
  });
  assert.equal(cachedRes.cached, true);
  assert.equal(cachedRes.stale, false);
  assert.equal(cachedRes.items.length, 1);

  // Total outage after TTL returns stale snapshot honestly (never mocks new bios)
  const staleRes = await fetchExternalBios({
    nowMs: 1_000_000 + 20 * 60 * 1000,
    fetcher: async () => new Response('Down', { status: 503 }),
  });
  assert.equal(staleRes.stale, true);
  assert.equal(staleRes.items.length, 1);
  assert.ok(staleRes.sources.every((s) => !s.ok));

  // Total outage with empty cache returns zero items (never fabricates bios)
  clearExternalBiosCache();
  const emptyRes = await fetchExternalBios({
    nowMs: 2_000_000,
    fetcher: async () => new Response('Down', { status: 503 }),
  });
  assert.equal(emptyRes.items.length, 0);
  assert.equal(emptyRes.stale, false);
  assert.ok(emptyRes.sources.every((s) => !s.ok));
});

test('Manual Decorations library provides diverse symbols, editable templates, and Unicode-safe composition', async () => {
  const {
    BRACKET_PAIRS,
    composeManualDecoration,
    EDITABLE_TEMPLATES,
    NORMALIZED_SYMBOL_GROUPS,
  } = await import('../src/lib/manualDecorationsData.ts');

  const allSymbols = new Set(NORMALIZED_SYMBOL_GROUPS.flatMap((g) => g.symbols));
  assert.ok(allSymbols.size >= 80, `Expected rich symbol library, got ${allSymbols.size}`);
  for (const required of ['★', '☆', '✦', '✧', '✨', '♛', '♕', '♔', '♚', '么', '彡', '乂', 'ツ', '『', '』', '【', '】', '〘', '〙', '♡', '♥', '❖', '◆', '◇', '࿐', '࿔', '꧁', '꧂']) {
    assert.ok(allSymbols.has(required), `Missing required symbol: ${required}`);
  }
  assert.ok(BRACKET_PAIRS.length >= 8);
  assert.ok(EDITABLE_TEMPLATES.length >= 6);

  // Arabic single word preserves joined ligatures (never splits Arabic letters with middle symbol)
  const arSingle = composeManualDecoration({
    prefix: '꧁♛ ',
    text: 'الزعيم',
    middle: ' ✦ ',
    suffix: ' ♛꧂',
  });
  assert.equal(arSingle, '꧁♛ الزعيم ♛꧂');

  // Arabic multi-word inserts middle symbol cleanly between words
  const arMulti = composeManualDecoration({
    prefix: '『 ',
    text: 'شبح الليل',
    middle: ' 彡 ',
    suffix: ' 』',
  });
  assert.equal(arMulti, '『 شبح 彡 الليل 』');

  // English single word inserts middle symbol at visual center
  const enSingle = composeManualDecoration({
    prefix: '【',
    text: 'KING',
    middle: '✦',
    suffix: '】',
  });
  assert.equal(enSingle, '【KI✦NG】');
});
