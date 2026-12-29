import test from 'node:test';
import assert from 'node:assert/strict';
import {
  humanizeText,
  countWords,
  computeWordDiff,
  buildAiPrompt,
  SAMPLE_DRAFT,
} from '../docs/humanizer-engine.js';

test('returns empty result for empty or whitespace input', () => {
  const result = humanizeText('   \n\t  ');
  assert.equal(result.text, '');
  assert.deepEqual(result.findings, []);
  assert.deepEqual(result.stats, {
    originalWords: 0,
    finalWords: 0,
    fixedCount: 0,
    reviewCount: 0,
  });
});

test('protects fenced code blocks, inline code, URLs, emails, and direct quotes verbatim', () => {
  const input = [
    'We should leverage this tool.',
    'He said "We must leverage synergy and utilize the pivotal tapestry."',
    'She replied “utilize the seamless game-changer.”',
    'Run `delve --seamless "keep me"` at https://example.com/delve-into or email test@example.com.',
    '```js',
    'const msg = "Great question! Let us delve into synergy — forever.";',
    '```',
  ].join('\n');

  const result = humanizeText(input);
  assert.match(result.text, /We should use this tool\./);
  assert.match(result.text, /"We must leverage synergy and utilize the pivotal tapestry\."/);
  assert.match(result.text, /“utilize the seamless game-changer\.”/);
  assert.match(result.text, /`delve --seamless "keep me"`/);
  assert.match(result.text, /https:\/\/example\.com\/delve-into/);
  assert.match(result.text, /test@example\.com/);
  assert.match(result.text, /const msg = "Great question! Let us delve into synergy — forever\.";/);
});

test('auto-fixes safe patterns across sections A, B, C, D, and E', () => {
  const input = [
    'Great question! Here\'s what you need to know.',
    '## 🚀 Our Exciting Launch',
    'In today\'s fast-paced world, the CLI serves as the main interface and features built-in retries.',
    'The process is well-documented and boasts quick setup.',
    'Let\'s delve into how teams utilize and leverage this tool to commence and facilitate work.',
    'This is a testament to good engineering.',
    'The rollout — delayed twice already — starts Monday — if QA signs off.',
    'The table below compares Q1 and Q2.',
    'I hope this helps! Let me know if you\'d like me to dive deeper!',
  ].join('\n\n');

  const result = humanizeText(input);
  assert.doesNotMatch(result.text, /Great question!/i);
  assert.doesNotMatch(result.text, /Here's what you need to know\./i);
  assert.match(result.text, /^## Our Exciting Launch$/m);
  assert.doesNotMatch(result.text, /In today's fast-paced world,/i);
  assert.match(result.text, /is the main interface/);
  assert.match(result.text, /has built-in retries/);
  assert.match(result.text, /well documented/);
  assert.match(result.text, /has quick setup/);
  assert.match(result.text, /look into/);
  assert.match(result.text, /use and use|use/);
  assert.match(result.text, /start and help/);
  assert.match(result.text, /shows good engineering/);
  assert.doesNotMatch(result.text, /The table below compares/i);
  assert.doesNotMatch(result.text, /I hope this helps!/i);
  assert.doesNotMatch(result.text, /dive deeper/i);
  const dashCountInRollout = (result.text.match(/The rollout[^.\n]+/)[0].match(/—/g) || []).length;
  assert.ok(dashCountInRollout < 2, `expected fewer em-dashes, got ${dashCountInRollout}`);
  assert.ok(result.stats.fixedCount > 0);
});

test('flags review-only patterns without modifying text', () => {
  const input = [
    '## Uptime',
    'Uptime matters. It is not just a metric, but a promise.',
    'At its core, trust is the currency of work.',
    'That\'s the real win.',
    'I\'m not saying we should skip QA, but we must ship.',
    'The tool offers connection, collaboration, and growth.',
    'We checked the logs. We checked the config. We checked the cache.',
    'It could potentially fail.',
    'The report was written by the team.',
    'He was associated with Acme Corp.',
    'Revenue grew 18%, underscoring strong execution.',
    'Nestled in the heart of downtown, it offers breathtaking views.',
    'Experts say this works well.',
    'Little is known about the early version.',
    'As you know, launch is Friday.',
  ].join('\n\n');

  const result = humanizeText(input, { mode: 'review' });
  assert.equal(result.text, input);
  assert.equal(result.stats.fixedCount, 0);

  const flaggedNumbers = new Set(result.findings.map((f) => f.patternNumber));
  for (const num of [1, 2, 3, 5, 6, 7, 9, 11, 14, 15, 16, 17, 23, 24, 26]) {
    assert.ok(flaggedNumbers.has(num), `expected pattern §${num} to be flagged`);
  }
});

test('auto-fixes common real-world AI prose in auto mode', () => {
  const input = [
    'We are thrilled to announce our comprehensive platform.',
    'Furthermore, it is important to note that this tool could potentially play a crucial role in order to streamline your workflow.',
    'It not only saves time, but also helps teams foster innovation, elevate quality, and harness robust analytics.',
    'Moreover, due to the fact that it offers a plethora of seamless features, teams can effortlessly optimize output.',
    'At its core, this is truly groundbreaking. That\'s the real win.',
    'Nevertheless, you can commence today. As you know, setup takes minutes.',
  ].join(' ');

  const result = humanizeText(input, { mode: 'auto' });
  assert.notEqual(result.text, input);
  assert.doesNotMatch(result.text, /thrilled to announce/i);
  assert.doesNotMatch(result.text, /comprehensive/i);
  assert.doesNotMatch(result.text, /Furthermore/i);
  assert.doesNotMatch(result.text, /it is important to note that/i);
  assert.doesNotMatch(result.text, /could potentially/i);
  assert.doesNotMatch(result.text, /in order to/i);
  assert.doesNotMatch(result.text, /due to the fact that/i);
  assert.doesNotMatch(result.text, /plethora of/i);
  assert.doesNotMatch(result.text, /effortlessly/i);
  assert.doesNotMatch(result.text, /At its core,/i);
  assert.doesNotMatch(result.text, /That's the real win\./i);
  assert.doesNotMatch(result.text, /As you know,/i);
  assert.doesNotMatch(result.text, /\buse and use\b/i);
  assert.ok(result.stats.fixedCount >= 10, `expected >=10 auto-fixes, got ${result.stats.fixedCount}`);

  // Idempotent on second pass
  const second = humanizeText(result.text, { mode: 'auto' });
  assert.equal(second.text, result.text);
  assert.equal(second.stats.fixedCount, 0);
});

test('strictCopyedit limits auto-fixes to lossless cleanups only', () => {
  const input = 'Great question! The CLI serves as the main tool and is well-documented. Let us delve into it.';
  const result = humanizeText(input, { mode: 'auto', strictCopyedit: true });

  assert.doesNotMatch(result.text, /Great question!/);
  assert.match(result.text, /well documented/);
  assert.match(result.text, /serves as/);
  assert.match(result.text, /delve into/);
});

test('humanizeText is idempotent in auto mode', () => {
  const first = humanizeText(SAMPLE_DRAFT, { mode: 'auto' });
  const second = humanizeText(first.text, { mode: 'auto' });

  assert.equal(second.text, first.text);
  assert.equal(second.stats.fixedCount, 0);
  assert.doesNotMatch(first.text, /\buse and use\b/i);
});

test('normalizes unmatched curly quotes outside direct quotes', () => {
  const input = 'Here\u2019s the \u201cplan\u201d — wait, it\u2019s ready.';
  const result = humanizeText(input);
  assert.match(result.text, /Here's/);
  assert.match(result.text, /it's/);
});

test('countWords and computeWordDiff behave accurately', () => {
  assert.equal(countWords('one two  three\nfour'), 4);
  assert.equal(countWords('   '), 0);

  const diff = computeWordDiff('hello world', 'hello friend');
  assert.ok(diff.some((d) => d.type === 'same' && d.value === 'hello'));
  assert.ok(diff.some((d) => d.type === 'removed' && d.value === 'world'));
  assert.ok(diff.some((d) => d.type === 'added' && d.value === 'friend'));
});

test('buildAiPrompt combines SKILL.md instructions, draft, and optional writing sample', () => {
  const prompt = buildAiPrompt('# Humanizer\nRules here.', 'My AI essay.', {
    strictCopyedit: true,
    writingSample: 'I write short, plain sentences.',
  });

  assert.match(prompt, /# Humanizer\nRules here\./);
  assert.match(prompt, /<draft>\nMy AI essay\.\n<\/draft>/);
  assert.match(prompt, /<writing_sample>\nI write short, plain sentences\.\n<\/writing_sample>/);
  assert.match(prompt, /only the facts supplied/i);

  const simple = buildAiPrompt('# Rules', 'Draft text.');
  assert.doesNotMatch(simple, /<writing_sample>/);
  assert.match(simple, /<draft>\nDraft text\.\n<\/draft>/);
});
