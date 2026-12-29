// Client-side rule engine implementing the 26 patterns from SKILL.md.
// Pure ES module: works in browsers and Node.js without any build step.

export const SAMPLE_DRAFT = `Great question! Here's what you need to know.

## 🚀 Our Exciting Editor Launch Timeline

In today's fast-paced world, launching Undo Send is not just a faster feature — it is a pivotal moment — a game-changer — for email reliability.

Undo Send serves as a safety net and features built-in recovery. It is well-documented and boasts a seamless workflow that lets teams utilize and leverage quick retries to commence recovery. That's the real win.

We checked the logs. We checked the config. We checked the queue. It could potentially reduce mistakes, underscoring strong execution and reflecting growing demand.

As the saying goes, trust is the currency of communication. I'm not saying we should skip QA, but experts say the process offers clarity, speed, and peace of mind. He was previously quoted saying, "We must leverage synergy and utilize every pivotal moment."

The table below compares Q1 and Q2 metrics. Little is known about early beta users. As you know, the rollout starts Monday. I hope this helps! Let me know if you'd like me to dive deeper!`;

const CATEGORIES = {
  A: 'Staging instead of stating',
  B: 'Rhythm by rule',
  C: 'Inflation and borrowed authority',
  D: 'Formatting by rule',
  E: 'Leftovers from chat and draft',
  F: 'Writing for the wrong reader',
};

const MASK_PREFIX = '\uE000HZMASK';
const MASK_SUFFIX = '\uE001';

function maskSegments(text) {
  const saved = [];
  const protect = (match) => {
    const token = `${MASK_PREFIX}${saved.length}${MASK_SUFFIX}`;
    saved.push(match);
    return token;
  };

  // Order matters: fenced code first, then inline code, URLs, emails, and direct quotes.
  let out = text
    .replace(/```[\s\S]*?```/g, protect)
    .replace(/`[^`\n]+`/g, protect)
    .replace(/https?:\/\/[^\s<>()]+/g, protect)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, protect)
    .replace(/\u201C[^\u201D\n]{2,}\u201D/g, protect)
    .replace(/"[^"\n]{2,}"/g, protect);

  return { masked: out, saved };
}

function unmaskSegments(text, saved) {
  return text.replace(/\uE000HZMASK(\d+)\uE001/g, (_, idx) => saved[Number(idx)] ?? '');
}

function matchCase(source, target) {
  if (!target) return target;
  if (source === source.toUpperCase() && source !== source.toLowerCase()) {
    return target.toUpperCase();
  }
  if (source[0] && source[0] === source[0].toUpperCase()) {
    return target[0].toUpperCase() + target.slice(1);
  }
  return target;
}

function capitalizeSentenceStart(text) {
  return text.replace(/(^|\n\s*|\.\s+|\!\s+|\?\s+)([a-z])/g, (m, prefix, ch) => {
    return `${prefix}${ch.toUpperCase()}`;
  });
}

function cleanupWhitespace(text) {
  return text
    .replace(/\b(use|start|help|show|improve|build|has|is)\s+and\s+\1\b/gi, '$1')
    .replace(/\bhelp(s?)\s+with\s+to\s+/gi, 'help$1 ')
    .replace(/\bhelp(s?)\s+with\s+order\s+to\s+/gi, 'help$1 ')
    .replace(/\b(a)\s+(important|easy|effective|entire|essential)\b/gi, (_, a, word) => `${a === 'A' ? 'An' : 'an'} ${word}`)
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[ \t]+(?=\S)/gm, (ws, offset, str) => {
      // Preserve intentional indentation inside lists if preceded by bullet/number
      const lineStart = str.lastIndexOf('\n', offset - 1) + 1;
      const before = str.slice(lineStart, offset);
      return before.length === 0 ? '' : ws;
    })
    .replace(/[ \t]+([,.;:!?])/g, '$1')
    .replace(/([.!?]\s*)([,;:]+)/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const AUTO_FIX_RULES = [
  // §22 Chatbot residue & hype announcements (lossless for conversational wrapper)
  {
    patternNumber: 22,
    category: CATEGORIES.E,
    label: 'Chatbot residue',
    lossless: true,
    regex: /\b(?:Great question|Certainly|Absolutely|Sure thing|Of course|I['\u2019]d be happy to help|Happy to help|Happy to clarify|Does that make sense|I hope this helps|Hope this helps|Let me know if you['\u2019]d like me to dive deeper|Let me know if you need anything else|Feel free to reach out if you have any questions|Please don['\u2019]t hesitate to reach out|Thank you for your inquiry)[!.? ]*/gi,
    replace: '',
    suggestion: 'Remove chatbot wrapper',
    reason: 'Leaves out assistant greetings and closing filler.',
  },
  {
    patternNumber: 22,
    category: CATEGORIES.E,
    label: 'Hype announcement opener',
    lossless: false,
    regex: /\b(?:We['\u2019]re|We are|I['\u2019]m|I am)\s+(?:thrilled|excited|pleased|delighted|proud)\s+to\s+(?:announce|share|introduce|unveil)\s+/gi,
    replace: (m) => {
      const subject = /^we/i.test(m) ? 'We are sharing ' : 'I am sharing ';
      return subject;
    },
    suggestion: 'State the news directly',
    reason: 'Replaces press-release excitement with plain wording.',
  },
  // §20 Decorative heading emojis (lossless)
  {
    patternNumber: 20,
    category: CATEGORIES.D,
    label: 'Decorative headings',
    lossless: true,
    regex: /^(#{1,6}\s+)[\p{Extended_Pictographic}\uFE0F\u200D]+\s*/gmu,
    replace: '$1',
    suggestion: 'Remove decorative emoji from heading',
    reason: 'Keeps Markdown headings plain and scannable.',
  },
  // §21 Curly apostrophes and stray curly quotes outside protected direct quotes (lossless)
  {
    patternNumber: 21,
    category: CATEGORIES.D,
    label: 'Curly quotation marks',
    lossless: true,
    regex: /[\u2018\u2019]/g,
    replace: "'",
    suggestion: "Use straight apostrophe '",
    reason: 'Normalizes curly apostrophes outside direct quotations.',
  },
  {
    patternNumber: 21,
    category: CATEGORIES.D,
    label: 'Curly quotation marks',
    lossless: true,
    regex: /[\u201C\u201D]/g,
    replace: '"',
    suggestion: 'Use straight quote "',
    reason: 'Normalizes stray curly quotes outside direct quotations.',
  },
  // §10 Common unnecessary hyphenated predicates (lossless)
  {
    patternNumber: 10,
    category: CATEGORIES.B,
    label: 'Hyphenated pairs everywhere',
    lossless: true,
    regex: /\b(is|are|was|were|be|been|remains?|feels?|looks?|seems?)\s+(well|widely|heavily|closely|clearly|fully|easily|commonly|highly|poorly|deeply|tightly|broadly|largely)-([a-z]+ed|[a-z]+n)\b/gi,
    replace: '$1 $2 $3',
    suggestion: 'Drop hyphen after linking verb',
    reason: 'Adverb + participle pairs after a verb do not need a hyphen.',
  },
  // §2 One-line closers
  {
    patternNumber: 2,
    category: CATEGORIES.A,
    label: 'One-line closers and dramatic fragments',
    lossless: false,
    regex: /\s*\b(?:That['\u2019]?s the real win\.?|That is the real win\.?|Let that sink in\.?|That['\u2019]?s the real game[- ]changer\.?)/gi,
    replace: '',
    suggestion: 'Cut the dramatic closer',
    reason: 'Short punchline verdicts often repeat what the paragraph already showed.',
  },
  // §3 Sayings that sound deep
  {
    patternNumber: 3,
    category: CATEGORIES.A,
    label: 'Sayings that sound deep',
    lossless: false,
    regex: /(?:^|(?<=[.!?\n]\s*))(?:At its core,|At the end of the day,|When all is said and done,)\s*/gi,
    replace: '',
    suggestion: 'Replace with a concrete claim',
    reason: 'Sounds weighty without adding specific meaning.',
  },
  // §4 Staged run-up before the point
  {
    patternNumber: 4,
    category: CATEGORIES.A,
    label: 'Staged run-up before the point',
    lossless: false,
    regex: /(?:^|(?<=[.!?\n]\s*))(?:Here['\u2019]s what you need to know[.:!]?|Here is what you need to know[.:!]?|Let['\u2019]s dive in[.:!]?|Let['\u2019]s break it down[.:!]?|In today['\u2019]s fast-paced world,|In today['\u2019]s ever-evolving world,|When it comes to [a-z0-9 ]+,\s*|Needless to say,|Simply put,|To put it simply,|That being said,|With that being said,)\s*/gi,
    replace: '',
    suggestion: 'Start with the point directly',
    reason: 'Cuts staged throat-clearing before the actual statement.',
  },
  {
    patternNumber: 4,
    category: CATEGORIES.A,
    label: 'Staged run-up before the point',
    lossless: false,
    regex: /\b(?:It is|It['\u2019]s)\s+(?:important|worth|essential|crucial)\s+to\s+note\s+that\s+/gi,
    replace: '',
    suggestion: 'State the point directly',
    reason: 'Drops filler announcing that the next clause matters.',
  },
  // §23 Knowledge-limit disclaimers
  {
    patternNumber: 23,
    category: CATEGORIES.E,
    label: 'Knowledge-limit disclaimers and guesses',
    lossless: false,
    regex: /\b(?:As an AI(?: language model)?,?\s*)/gi,
    replace: '',
    suggestion: 'Remove AI self-reference',
    reason: 'Drops leftover assistant disclaimer.',
  },
  // §25 Meta-document lead-ins
  {
    patternNumber: 25,
    category: CATEGORIES.E,
    label: 'Writing about the document instead of its subject',
    lossless: false,
    regex: /(?:^|(?<=[.!?\n]\s*))(?:The table below compares[^.\n]*\.|In this (?:article|guide|post|document),?\s+we will[^.\n]*\.)\s*/gi,
    replace: '',
    suggestion: 'Cut document meta-commentary',
    reason: 'States the subject directly instead of describing the page.',
  },
  // §26 Re-explaining what the reader knows
  {
    patternNumber: 26,
    category: CATEGORIES.F,
    label: 'Re-explaining what the reader knows',
    lossless: false,
    regex: /(?:^|(?<=[.!?\n]\s*))(?:As you know,|As mentioned earlier,|As we all know,)\s*/gi,
    replace: '',
    suggestion: 'Lead with the new information',
    reason: 'Respects the reader by skipping reminders they already know.',
  },
  // §1 Not only X, but also Y
  {
    patternNumber: 1,
    category: CATEGORIES.A,
    label: 'Not X but Y',
    lossless: false,
    regex: /\bnot only\s+([^,.;\n]{1,60}),?\s+but\s+also\s+/gi,
    replace: '$1 and ',
    suggestion: 'State both halves directly',
    reason: 'Replaces "not only X, but also Y" with plain "X and Y".',
  },
  // §9 Stacked qualifiers
  {
    patternNumber: 9,
    category: CATEGORIES.B,
    label: 'Stacked qualifiers',
    lossless: false,
    regex: /\b(could|might|may)\s+(?:potentially|possibly)\b/gi,
    replace: '$1',
    suggestion: 'Keep just one hedge',
    reason: 'Removes doubled hedging.',
  },
  {
    patternNumber: 9,
    category: CATEGORIES.B,
    label: 'Stacked qualifiers',
    lossless: false,
    regex: /\bpossibly\s+might\b/gi,
    replace: 'might',
    suggestion: 'Keep just one hedge',
    reason: 'Removes doubled hedging.',
  },
  // §18 Avoiding is, are, and has
  {
    patternNumber: 18,
    category: CATEGORIES.C,
    label: 'Avoiding is, are, and has',
    lossless: false,
    regex: /\b(?:serves|acts)\s+as\b/gi,
    replace: (m) => matchCase(m, 'is'),
    suggestion: 'Use "is"',
    reason: 'Plain "is" reads cleaner than "serves as".',
  },
  {
    // Only replace "features" when used as a verb after a subject/conjunction (never "smooth features").
    patternNumber: 18,
    category: CATEGORIES.C,
    label: 'Avoiding is, are, and has',
    lossless: false,
    regex: /\b(it|this|that|which|and|also|now|app|tool|platform|cli|system|product|hotel|site|page|device|service)\s+features\b/gi,
    replace: '$1 has',
    suggestion: 'Use "has"',
    reason: 'Plain "has" reads cleaner than verb "features".',
  },
  {
    patternNumber: 18,
    category: CATEGORIES.C,
    label: 'Avoiding is, are, and has',
    lossless: false,
    regex: /\b(?:boasts|possesses)\b/gi,
    replace: (m) => matchCase(m, 'has'),
    suggestion: 'Use "has"',
    reason: 'Replaces promotional verbs with plain "has".',
  },
  // §13 Inflated significance
  {
    patternNumber: 13,
    category: CATEGORIES.C,
    label: 'Inflated significance',
    lossless: false,
    regex: /\bis a testament to\b/gi,
    replace: (m) => matchCase(m, 'shows'),
    suggestion: 'Use "shows"',
    reason: 'Replaces inflated praise with a direct verb.',
  },
  {
    patternNumber: 13,
    category: CATEGORIES.C,
    label: 'Inflated significance',
    lossless: false,
    regex: /\bmarks a pivotal moment\b/gi,
    replace: (m) => matchCase(m, 'is an important step'),
    suggestion: 'State why it matters plainly',
    reason: 'Softens inflated significance clichés.',
  },
  {
    patternNumber: 13,
    category: CATEGORIES.C,
    label: 'Inflated significance',
    lossless: false,
    regex: /\bplays? a (?:crucial|vital|pivotal|key) role in\b/gi,
    replace: (m) => matchCase(m, /^plays/i.test(m) ? 'helps with' : 'help with'),
    suggestion: 'Use a direct verb',
    reason: 'Cuts inflated "plays a crucial role in" filler.',
  },
  // §16 Sales language
  {
    patternNumber: 16,
    category: CATEGORIES.C,
    label: 'Sales language',
    lossless: false,
    regex: /\bnestled in the heart of\b/gi,
    replace: (m) => matchCase(m, 'in'),
    suggestion: 'Use "in"',
    reason: 'Replaces brochure phrasing with plain location.',
  },
  {
    patternNumber: 16,
    category: CATEGORIES.C,
    label: 'Sales language',
    lossless: false,
    regex: /\b(?:breathtaking|unmatched|world-class|revolutionary)\b/gi,
    replace: (m) => {
      const lower = m.toLowerCase();
      if (lower === 'breathtaking') return matchCase(m, 'striking');
      if (lower === 'unmatched') return matchCase(m, 'strong');
      if (lower === 'world-class') return matchCase(m, 'top');
      return matchCase(m, 'new');
    },
    suggestion: 'Replace hype with observable facts',
    reason: 'Reads like brochure copy instead of neutral prose.',
  },
  // §12 Bloated transitions & filler phrases
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\b(?:Furthermore|Moreover|Additionally),/gi,
    replace: (m) => matchCase(m, 'Also,'),
    suggestion: 'Use "Also,"',
    reason: 'Replaces stiff formal transitions with plain phrasing.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\b(?:Nevertheless|Nonetheless),/gi,
    replace: (m) => matchCase(m, 'Still,'),
    suggestion: 'Use "Still,"',
    reason: 'Shorter, more natural contrast word.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\b(?:Consequently),/gi,
    replace: (m) => matchCase(m, 'So,'),
    suggestion: 'Use "So,"',
    reason: 'Plainer transition.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\bin order to\b/gi,
    replace: (m) => matchCase(m, 'to'),
    suggestion: 'Use "to"',
    reason: 'Removes wordy filler.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\bdue to the fact that\b/gi,
    replace: (m) => matchCase(m, 'because'),
    suggestion: 'Use "because"',
    reason: 'Shorter, clearer phrasing.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\b(?:a wide range of|a plethora of|a myriad of)\b/gi,
    replace: (m) => matchCase(m, 'many'),
    suggestion: 'Use "many" or give a count',
    reason: 'Replaces vague quantifier filler.',
  },
  // §12 Overused AI stock words
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\bdelve into\b/gi,
    replace: (m) => matchCase(m, 'look into'),
    suggestion: 'Use "look into" or state the point',
    reason: '"delve into" is a frequent AI stock phrase.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\bdelve\b/gi,
    replace: (m) => matchCase(m, 'dig'),
    suggestion: 'Use "dig" or "look"',
    reason: '"delve" is a frequent AI stock word.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\b(?:utilize|leverage|harness)(s|d|ing)?\b/gi,
    replace: (m, suf = '') => {
      const map = { '': 'use', s: 'uses', d: 'used', ing: 'using' };
      return matchCase(m, map[suf.toLowerCase()] || 'use');
    },
    suggestion: 'Use "use"',
    reason: 'Plain English verb instead of corporate stock word.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\bcommence(s|d|ing)?\b/gi,
    replace: (m, suf = '') => {
      const map = { '': 'start', s: 'starts', d: 'started', ing: 'starting' };
      return matchCase(m, map[suf.toLowerCase()] || 'start');
    },
    suggestion: 'Use "start"',
    reason: 'Everyday verb instead of formal filler.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\b(?:facilitate|empower)(s|d|ing)?\b/gi,
    replace: (m, suf = '') => {
      const map = { '': 'help', s: 'helps', d: 'helped', ing: 'helping' };
      return matchCase(m, map[suf.toLowerCase()] || 'help');
    },
    suggestion: 'Use "help"',
    reason: 'Shorter, clearer verb.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\b(?:enhance|optimize)(s|d|ing)?\b/gi,
    replace: (m, suf = '') => {
      const map = { '': 'improve', s: 'improves', d: 'improved', ing: 'improving' };
      return matchCase(m, map[suf.toLowerCase()] || 'improve');
    },
    suggestion: 'Use "improve"',
    reason: 'Clearer everyday verb.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\bstreamline(s|d|ing)?\b/gi,
    replace: (m, suf = '') => {
      const map = { '': 'simplify', s: 'simplifies', d: 'simplified', ing: 'simplifying' };
      return matchCase(m, map[suf.toLowerCase()] || 'simplify');
    },
    suggestion: 'Use "simplify"',
    reason: 'Clearer everyday verb.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\bfoster(s|ed|ing)?\b/gi,
    replace: (m, suf = '') => {
      const map = { '': 'build', s: 'builds', ed: 'built', ing: 'building' };
      return matchCase(m, map[suf.toLowerCase()] || 'build');
    },
    suggestion: 'Use "build"',
    reason: 'Plain English replacement for "foster".',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\belevate(s|d|ing)?\b/gi,
    replace: (m, suf = '') => {
      const map = { '': 'raise', s: 'raises', d: 'raised', ing: 'raising' };
      return matchCase(m, map[suf.toLowerCase()] || 'raise');
    },
    suggestion: 'Use "raise" or "improve"',
    reason: 'Avoids hype buzzword.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\bseamless(ly)?\b/gi,
    replace: (m, ly = '') => matchCase(m, ly ? 'smoothly' : 'smooth'),
    suggestion: 'Use "smooth" / "smoothly"',
    reason: '"seamless" is an overused stock adjective.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\beffortless(ly)?\b/gi,
    replace: (m, ly = '') => matchCase(m, ly ? 'easily' : 'easy'),
    suggestion: 'Use "easy" / "easily"',
    reason: 'More grounded wording.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\b(?:comprehensive|holistic)\b/gi,
    replace: (m) => matchCase(m, 'full'),
    suggestion: 'Use "full" or "complete"',
    reason: 'Simpler, direct adjective.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\b(?:robust)\b/gi,
    replace: (m) => matchCase(m, 'strong'),
    suggestion: 'Use "strong" or describe reliability',
    reason: 'Plain English replacement for "robust".',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\b(?:pivotal|crucial|vital)\b/gi,
    replace: (m) => matchCase(m, 'important'),
    suggestion: 'Use "important" or explain why',
    reason: 'Overused AI emphasis word.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\b(?:innovative|groundbreaking|cutting-edge|state-of-the-art)\b/gi,
    replace: (m) => matchCase(m, 'new'),
    suggestion: 'Describe what is new instead',
    reason: 'Replaces generic hype adjectives.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\b(?:intricate|multifaceted)\b/gi,
    replace: (m) => matchCase(m, 'complex'),
    suggestion: 'Use "complex"',
    reason: 'Clearer everyday word.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\bmeticulously\b/gi,
    replace: (m) => matchCase(m, 'carefully'),
    suggestion: 'Use "carefully"',
    reason: 'Plain adverb.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\btruly\s+/gi,
    replace: '',
    suggestion: 'Cut empty intensifier',
    reason: '"truly" rarely adds meaning.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\bgame[- ]changer\b/gi,
    replace: (m) => matchCase(m, 'big improvement'),
    suggestion: 'State the actual benefit',
    reason: 'Replaces hype cliché with plain language.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\bever-evolving\b/gi,
    replace: (m) => matchCase(m, 'changing'),
    suggestion: 'Use "changing"',
    reason: 'Simpler wording.',
  },
  {
    patternNumber: 12,
    category: CATEGORIES.C,
    label: 'Overused AI words',
    lossless: false,
    regex: /\bfast-paced\b/gi,
    replace: (m) => matchCase(m, 'busy'),
    suggestion: 'Use "busy" or be specific',
    reason: 'Avoids stock cliché.',
  },
];

const REVIEW_RULES = [
  {
    patternNumber: 1,
    category: CATEGORIES.A,
    label: 'Not X but Y',
    regex: /\bnot (?:just|only|merely)\b[^.!?\n]{1,90}\b(?:but|rather|instead)\b/gi,
    suggestion: 'State the real point directly',
    reason: 'Negative-then-positive framing often invents a strawman.',
  },
  {
    patternNumber: 2,
    category: CATEGORIES.A,
    label: 'One-line closers and dramatic fragments',
    regex: /\b(?:That['\u2019]?s the real win\.?|Let that sink in\.?|This matters because\b[^.\n]*\.?)/gi,
    suggestion: 'Cut or merge the dramatic closer',
    reason: 'Short punchline verdicts often repeat what the paragraph already showed.',
  },
  {
    patternNumber: 3,
    category: CATEGORIES.A,
    label: 'Sayings that sound deep',
    regex: /\b(?:At its core,|is the currency of\b|At the end of the day,)/gi,
    suggestion: 'Replace with a concrete claim',
    reason: 'Sounds weighty without adding specific meaning.',
  },
  {
    patternNumber: 5,
    category: CATEGORIES.A,
    label: 'Arguing with no one',
    regex: /\bI['\u2019]m not saying (?:we|you|they) should\b[^.!?\n]*\bbut\b/gi,
    suggestion: 'Drop the defensive opener',
    reason: 'Answers an objection nobody raised.',
  },
  {
    patternNumber: 6,
    category: CATEGORIES.B,
    label: 'Forced triads',
    regex: /\b[A-Za-z]+,\s+[A-Za-z]+,\s+and\s+[A-Za-z]+(?:\s+[A-Za-z]+)?\b/g,
    suggestion: 'Check whether all three items earn their place',
    reason: 'Three-part parallel lists are a common AI rhythm habit.',
  },
  {
    patternNumber: 9,
    category: CATEGORIES.B,
    label: 'Stacked qualifiers',
    regex: /\b(?:could potentially|might possibly|may potentially|possibly might|seems to potentially)\b/gi,
    suggestion: 'Keep just one hedge',
    reason: 'Stacked qualifiers weaken the sentence unnecessarily.',
  },
  {
    patternNumber: 11,
    category: CATEGORIES.B,
    label: 'Passive voice and missing subjects',
    regex: /\b(?:was|were|is|are|been)\s+(?:[a-z]+ed|written|built|made|sent|done|given|taken|seen|found|known|shown|chosen|broken|driven|kept|held|left|paid|read|run|set|sold|told|won)\s+by\b/gi,
    suggestion: 'Consider active voice with the actor first',
    reason: 'Active sentences are usually shorter and clearer.',
  },
  {
    patternNumber: 14,
    category: CATEGORIES.C,
    label: 'Vague connection or association',
    regex: /\b(?:was|is|were|are)\s+(?:closely\s+)?associated with\b/gi,
    suggestion: 'Name the actual relationship',
    reason: 'Says two things are linked without saying how.',
  },
  {
    patternNumber: 15,
    category: CATEGORIES.C,
    label: 'Shallow -ing phrases',
    regex: /,\s*(?:underscoring|highlighting|reflecting|showcasing|demonstrating|fostering|emphasizing)\b[^.!?\n]*/gi,
    suggestion: 'Cut or turn into a concrete fact',
    reason: 'Trailing -ing commentary often adds vague importance.',
  },
  {
    patternNumber: 16,
    category: CATEGORIES.C,
    label: 'Sales language',
    regex: /\b(?:nestled in the heart of|breathtaking|unmatched|world-class|cutting-edge|revolutionary)\b/gi,
    suggestion: 'Replace hype with observable facts',
    reason: 'Reads like brochure copy instead of neutral prose.',
  },
  {
    patternNumber: 17,
    category: CATEGORIES.C,
    label: 'Borrowed authority',
    regex: /\b(?:experts say|industry experts|studies show|research suggests|many believe)\b/gi,
    suggestion: 'Cite a real source or use your own data',
    reason: 'Unsourced authority weakens credibility.',
  },
  {
    patternNumber: 19,
    category: CATEGORIES.D,
    label: 'Bold as decoration',
    regex: /(?:\*\*[^*\n]{2,40}\*\*[^.\n]{0,40}){3,}/g,
    suggestion: 'Use bold sparingly for key labels',
    reason: 'Frequent inline bold distracts from the sentence.',
  },
  {
    patternNumber: 23,
    category: CATEGORIES.E,
    label: 'Knowledge-limit disclaimers and guesses',
    regex: /\b(?:Little is known about|as an AI(?: language model)?|based on available information)\b/gi,
    suggestion: 'State what the sources cover plainly',
    reason: 'Avoids chatbot disclaimers or guesswork.',
  },
  {
    patternNumber: 26,
    category: CATEGORIES.F,
    label: 'Re-explaining what the reader knows',
    regex: /\b(?:As you know,|As mentioned earlier,|As we all know,)/gi,
    suggestion: 'Lead with the new information',
    reason: 'Respects the reader by skipping reminders they already know.',
  },
];

function reduceExcessiveEmDashes(text, findings, applyFix) {
  // §8: When a single line/sentence contains 2+ em-dashes, convert the pair cleanly to commas.
  return text.replace(/[^\n.!?]+(?:—[^\n.!?]+){2,}/g, (segment) => {
    const dashes = segment.match(/—/g) || [];
    if (dashes.length < 2) return segment;

    findings.push({
      patternNumber: 8,
      category: CATEGORIES.B,
      label: 'Dashes as the universal connector',
      severity: applyFix ? 'fixed' : 'review',
      match: segment.trim(),
      suggestion: 'Replace repeated em-dashes with commas or separate sentences',
      reason: 'Using multiple em-dashes in one sentence disrupts pacing.',
    });

    if (!applyFix) return segment;

    let count = 0;
    return segment.replace(/\s*—\s*/g, (m) => {
      count += 1;
      if (count <= 2) return ', ';
      return ' ';
    }).replace(/,\s*,/g, ',');
  });
}

function detectRepeatedOpenings(text, findings) {
  // §7: 3+ consecutive sentences starting with the same word.
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  let streak = [];
  let prevFirst = '';

  const flush = () => {
    if (streak.length >= 3) {
      findings.push({
        patternNumber: 7,
        category: CATEGORIES.B,
        label: 'Repeated sentence openings',
        severity: 'review',
        match: streak.slice(0, 3).join(' '),
        suggestion: 'Vary sentence openings or combine related sentences',
        reason: `Three or more sentences in a row start with "${prevFirst}".`,
      });
    }
  };

  for (const s of sentences) {
    const wordMatch = s.match(/^[A-Za-z][A-Za-z'-]*/);
    const first = wordMatch ? wordMatch[0].toLowerCase() : '';
    if (first && first === prevFirst) {
      streak.push(s);
    } else {
      flush();
      prevFirst = first;
      streak = first ? [s] : [];
    }
  }
  flush();
}

function detectRepeatedHeadings(text, findings) {
  // §24: Heading word(s) repeated immediately in the next sentence.
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const headingMatch = lines[i].match(/^#{1,6}\s+(.+)$/);
    if (!headingMatch) continue;
    const heading = headingMatch[1].trim();
    const firstWord = heading.split(/\s+/)[0]?.replace(/[^A-Za-z0-9]/g, '').toLowerCase();
    if (!firstWord || firstWord.length < 3) continue;

    let nextIdx = i + 1;
    while (nextIdx < lines.length && !lines[nextIdx].trim()) nextIdx += 1;
    const nextLine = lines[nextIdx]?.trim() || '';
    const nextFirst = nextLine.split(/\s+/)[0]?.replace(/[^A-Za-z0-9]/g, '').toLowerCase();

    if (nextFirst === firstWord) {
      findings.push({
        patternNumber: 24,
        category: CATEGORIES.E,
        label: 'A heading repeated in the first sentence',
        severity: 'review',
        match: `${lines[i]} → ${nextLine.slice(0, 60)}`,
        suggestion: 'Start the paragraph with new information instead of repeating the heading',
        reason: 'The first sentence echoes the heading word directly above it.',
      });
    }
  }
}

export function countWords(text) {
  if (!text || !text.trim()) return 0;
  return text.trim().split(/\s+/).length;
}

export function computeWordDiff(original, rewritten) {
  const a = (original || '').split(/(\s+)/).filter((t) => t.length > 0);
  const b = (rewritten || '').split(/(\s+)/).filter((t) => t.length > 0);

  // Safeguard against O(n*m) memory blowup on very large documents.
  if (a.length * b.length > 2_000_000) {
    const result = [];
    if (original) result.push({ type: 'removed', value: original });
    if (rewritten) result.push({ type: 'added', value: rewritten });
    return result;
  }

  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));

  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const diff = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      diff.push({ type: 'same', value: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      diff.push({ type: 'removed', value: a[i] });
      i += 1;
    } else {
      diff.push({ type: 'added', value: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    diff.push({ type: 'removed', value: a[i] });
    i += 1;
  }
  while (j < n) {
    diff.push({ type: 'added', value: b[j] });
    j += 1;
  }
  return diff;
}

export function humanizeText(input, options = {}) {
  const mode = options.mode === 'review' ? 'review' : 'auto';
  const strictCopyedit = Boolean(options.strictCopyedit);

  if (!input || !input.trim()) {
    return {
      text: '',
      findings: [],
      stats: { originalWords: 0, finalWords: 0, fixedCount: 0, reviewCount: 0 },
    };
  }

  const { masked, saved } = maskSegments(input);
  let working = masked;
  const findings = [];

  for (const rule of AUTO_FIX_RULES) {
    const canFix = mode === 'auto' && (!strictCopyedit || rule.lossless);
    const regex = new RegExp(rule.regex.source, rule.regex.flags);

    if (canFix) {
      working = working.replace(regex, (...args) => {
        const match = args[0];
        const replaced =
          typeof rule.replace === 'function' ? rule.replace(...args) : match.replace(new RegExp(rule.regex.source, rule.regex.flags.replace('g', '')), rule.replace);
        if (replaced !== match) {
          findings.push({
            patternNumber: rule.patternNumber,
            category: rule.category,
            label: rule.label,
            severity: 'fixed',
            match: match.trim(),
            suggestion: rule.suggestion,
            reason: rule.reason,
          });
        }
        return replaced;
      });
    } else {
      const matches = working.match(regex) || [];
      for (const match of matches) {
        findings.push({
          patternNumber: rule.patternNumber,
          category: rule.category,
          label: rule.label,
          severity: 'review',
          match: match.trim(),
          suggestion: rule.suggestion,
          reason: rule.reason,
        });
      }
    }
  }

  // §8 Em-dash reduction
  working = reduceExcessiveEmDashes(working, findings, mode === 'auto' && !strictCopyedit);

  if (mode === 'auto') {
    working = cleanupWhitespace(capitalizeSentenceStart(working));
  }

  // Review-only checks run on the current text (excluding masked placeholders)
  for (const rule of REVIEW_RULES) {
    const regex = new RegExp(rule.regex.source, rule.regex.flags);
    const matches = working.match(regex) || [];
    for (const match of matches) {
      findings.push({
        patternNumber: rule.patternNumber,
        category: rule.category,
        label: rule.label,
        severity: 'review',
        match: match.trim(),
        suggestion: rule.suggestion,
        reason: rule.reason,
      });
    }
  }

  detectRepeatedOpenings(working, findings);
  detectRepeatedHeadings(working, findings);

  // Restore protected segments verbatim
  const restored = mode === 'auto' ? unmaskSegments(working, saved) : input;
  const finalText = restored;

  const fixedCount = findings.filter((f) => f.severity === 'fixed').length;
  const reviewCount = findings.filter((f) => f.severity === 'review').length;

  findings.sort((a, b) => a.patternNumber - b.patternNumber);

  return {
    text: finalText,
    findings,
    stats: {
      originalWords: countWords(input),
      finalWords: countWords(finalText),
      fixedCount,
      reviewCount,
    },
  };
}

export function buildAiPrompt(skillMarkdown, draft, options = {}) {
  const instructions = (skillMarkdown || '').trim();
  const cleanDraft = (draft || '').trim();
  const sample = (options.writingSample || '').trim();
  const strictNote = options.strictCopyedit
    ? '\nStrict copyedit: use only the facts supplied in the draft. Do not add new facts.'
    : '';

  const parts = [
    `Follow the Humanizer instructions below to rewrite the draft so it reads naturally and sounds like the writer, without changing what it says. Preserve all direct quotations, citations, numbers, and conclusions. Return only the finished rewrite.${strictNote}`,
  ];

  if (instructions) {
    parts.push(`<humanizer_instructions>\n${instructions}\n</humanizer_instructions>`);
  }

  if (sample) {
    parts.push(`Match the style and voice of this writing sample (use it for style only, not facts):\n<writing_sample>\n${sample}\n</writing_sample>`);
  }

  parts.push(`<draft>\n${cleanDraft}\n</draft>`);
  return parts.join('\n\n');
}
