export type LinguaChallengeKind = 'match_pairs' | 'sentence_builder' | 'quick_pick';

export interface MatchPairItem {
  id: string;
  left: string;
  right: string;
}

export interface MatchPairsChallenge {
  id: string;
  kind: 'match_pairs';
  unitId: 'unit-7' | 'unit-8' | 'unit-9';
  unitLabel: string;
  prompt: string;
  pairs: [MatchPairItem, MatchPairItem, MatchPairItem, MatchPairItem];
  explanation: string;
}

export interface SentenceBuilderChallenge {
  id: string;
  kind: 'sentence_builder';
  unitId: 'unit-7' | 'unit-8' | 'unit-9';
  unitLabel: string;
  prompt: string;
  answerWords: string[];
  distractorWords: string[];
  explanation: string;
}

export interface QuickPickChallenge {
  id: string;
  kind: 'quick_pick';
  unitId: 'unit-7' | 'unit-8' | 'unit-9';
  unitLabel: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export type LinguaChallenge =
  | MatchPairsChallenge
  | SentenceBuilderChallenge
  | QuickPickChallenge;

export const MATCH_PAIRS_DECK: readonly MatchPairsChallenge[] = [
  {
    id: 'ls-mp-u7-1',
    kind: 'match_pairs',
    unitId: 'unit-7',
    unitLabel: 'Unit 7 · Tall Stories',
    prompt: 'Match each clue to the Unit 7 vocabulary word',
    pairs: [
      { id: 'p1', left: 'Deliberate trick on the public', right: 'hoax' },
      { id: 'p2', left: 'Proof of being elsewhere', right: 'alibi' },
      { id: 'p3', left: 'Invent a false story', right: 'fabricate' },
      { id: 'p4', left: 'Hard to believe', right: 'implausible' },
    ],
    explanation: 'Unit 7 explores truth, deception, and how stories are reported.',
  },
  {
    id: 'ls-mp-u7-2',
    kind: 'match_pairs',
    unitId: 'unit-7',
    unitLabel: 'Unit 7 · Reporting Verbs',
    prompt: 'Match each reporting verb to its preposition or pattern',
    pairs: [
      { id: 'p1', left: 'accuse someone ___', right: 'of (+ -ing)' },
      { id: 'p2', left: 'insist ___', right: 'on (+ -ing)' },
      { id: 'p3', left: 'apologise ___', right: 'for (+ -ing)' },
      { id: 'p4', left: 'deny ___', right: 'having (+ p.p.)' },
    ],
    explanation: 'Reporting verbs require fixed prepositions or -ing / infinitive patterns.',
  },
  {
    id: 'ls-mp-u8-1',
    kind: 'match_pairs',
    unitId: 'unit-8',
    unitLabel: 'Unit 8 · Change the World',
    prompt: 'Match each civic action term to its meaning',
    pairs: [
      { id: 'p1', left: 'Refuse to buy in protest', right: 'boycott' },
      { id: 'p2', left: 'Signed request for reform', right: 'petition' },
      { id: 'p3', left: 'Reduce severity of harm', right: 'mitigate' },
      { id: 'p4', left: 'Public promise for change', right: 'pledge' },
    ],
    explanation: 'Core activism & global-issues vocabulary from Unit 8.',
  },
  {
    id: 'ls-mp-u8-2',
    kind: 'match_pairs',
    unitId: 'unit-8',
    unitLabel: 'Unit 8 · Conditionals',
    prompt: 'Match each conditional linker to its meaning',
    pairs: [
      { id: 'p1', left: 'unless', right: 'if not' },
      { id: 'p2', left: 'provided that', right: 'on condition that' },
      { id: 'p3', left: 'suppose', right: 'imagine if' },
      { id: 'p4', left: 'if only', right: 'strong wish / regret' },
    ],
    explanation: 'Alternatives to "if" express strict conditions, hypotheses, and regrets.',
  },
  {
    id: 'ls-mp-u9-1',
    kind: 'match_pairs',
    unitId: 'unit-9',
    unitLabel: 'Unit 9 · Consumerism',
    prompt: 'Match each consumer word to its definition',
    pairs: [
      { id: 'p1', left: 'Negotiate over price', right: 'haggle' },
      { id: 'p2', left: 'Careful with money', right: 'thrifty' },
      { id: 'p3', left: 'Spend carelessly on luxury', right: 'splurge' },
      { id: 'p4', left: 'Written repair guarantee', right: 'warranty' },
    ],
    explanation: 'Essential shopping, spending habits, and consumer-rights terms.',
  },
  {
    id: 'ls-mp-u9-2',
    kind: 'match_pairs',
    unitId: 'unit-9',
    unitLabel: 'Unit 9 · Advertising',
    prompt: 'Match each marketing word to its role',
    pairs: [
      { id: 'p1', left: 'Publicly back a brand', right: 'endorse' },
      { id: 'p2', left: 'Catchy ad phrase', right: 'slogan' },
      { id: 'p3', left: 'Flashy attention trick', right: 'gimmick' },
      { id: 'p4', left: 'Money returned on fault', right: 'refund' },
    ],
    explanation: 'Unit 9 highlights how advertisers persuade buyers.',
  },
] as const;

export const SENTENCE_BUILDER_DECK: readonly SentenceBuilderChallenge[] = [
  {
    id: 'ls-sb-u7-1',
    kind: 'sentence_builder',
    unitId: 'unit-7',
    unitLabel: 'Unit 7 · Reporting Verbs',
    prompt: 'Build the reported sentence: "I did not leak the photo," Leo said.',
    answerWords: ['Leo', 'denied', 'having', 'leaked', 'the', 'photo.'],
    distractorWords: ['to', 'for'],
    explanation: '"Deny" takes a gerund (-ing) or "having + past participle", never an infinitive.',
  },
  {
    id: 'ls-sb-u7-2',
    kind: 'sentence_builder',
    unitId: 'unit-7',
    unitLabel: 'Unit 7 · Past Modal Speculation',
    prompt: 'Express near certainty: It is impossible that Mia forgot the code.',
    answerWords: ['Mia', "can't", 'have', 'forgotten', 'the', 'code.'],
    distractorWords: ["mustn't", 'forgot'],
    explanation: 'Use "can\'t have + past participle" for logical impossibility in the past (not mustn\'t).',
  },
  {
    id: 'ls-sb-u7-3',
    kind: 'sentence_builder',
    unitId: 'unit-7',
    unitLabel: 'Unit 7 · Reported Questions',
    prompt: 'Report: "Did anyone film the comet?" she asked.',
    answerWords: ['She', 'asked', 'whether', 'anyone', 'had', 'filmed', 'the', 'comet.'],
    distractorWords: ['did', 'filming'],
    explanation: 'Reported yes/no questions use "if" or "whether" with statement word order (no "did").',
  },
  {
    id: 'ls-sb-u8-1',
    kind: 'sentence_builder',
    unitId: 'unit-8',
    unitLabel: 'Unit 8 · Third Conditional',
    prompt: 'Build a past unreal conditional about saving the coral reef.',
    answerWords: ['If', 'we', 'had', 'acted', 'sooner,', 'the', 'reef', 'would', 'have', 'survived.'],
    distractorWords: ['have', 'will'],
    explanation: 'Third conditional: If + Past Perfect (had acted), ... would have + past participle.',
  },
  {
    id: 'ls-sb-u8-2',
    kind: 'sentence_builder',
    unitId: 'unit-8',
    unitLabel: 'Unit 8 · Wish / Regret',
    prompt: 'Express a strong past regret about the debate.',
    answerWords: ['If', 'only', 'I', 'had', 'spoken', 'up', 'earlier!'],
    distractorWords: ['speak', 'would'],
    explanation: '"If only + Past Perfect" expresses a regret about an action in the past.',
  },
  {
    id: 'ls-sb-u8-3',
    kind: 'sentence_builder',
    unitId: 'unit-8',
    unitLabel: 'Unit 8 · Unless Clause',
    prompt: 'Build the warning: The marsh recovers only if dumping stops.',
    answerWords: ['The', 'marsh', "won't", 'recover', 'unless', 'dumping', 'stops.'],
    distractorWords: ["doesn't", 'despite'],
    explanation: '"Unless" means "if not", so the verb after "unless" stays affirmative.',
  },
  {
    id: 'ls-sb-u9-1',
    kind: 'sentence_builder',
    unitId: 'unit-9',
    unitLabel: 'Unit 9 · What-Cleft',
    prompt: 'Emphasize hidden fees using a What-cleft sentence.',
    answerWords: ['What', 'annoys', 'shoppers', 'most', 'is', 'hidden', 'fees.'],
    distractorWords: ['Which', 'that'],
    explanation: '"What + clause + is + focus" spotlights the key idea in a What-cleft sentence.',
  },
  {
    id: 'ls-sb-u9-2',
    kind: 'sentence_builder',
    unitId: 'unit-9',
    unitLabel: 'Unit 9 · Causative Passive',
    prompt: 'Say you arranged for a technician to fix your fridge yesterday.',
    answerWords: ['We', 'had', 'our', 'fridge', 'repaired', 'yesterday.'],
    distractorWords: ['repairing', 'repair'],
    explanation: 'Causative form: have + object + past participle ("had our fridge repaired").',
  },
  {
    id: 'ls-sb-u9-3',
    kind: 'sentence_builder',
    unitId: 'unit-9',
    unitLabel: 'Unit 9 · Participle Clause',
    prompt: 'Start with a passive participle clause meaning "Because it is made of bamboo..."',
    answerWords: ['Made', 'of', 'bamboo,', 'this', 'cup', 'lasts', 'for', 'years.'],
    distractorWords: ['Making', 'Has'],
    explanation: 'Past participle clauses ("Made of...") express passive meaning concisely.',
  },
] as const;

export const QUICK_PICK_DECK: readonly QuickPickChallenge[] = [
  {
    id: 'ls-qp-u7-1',
    kind: 'quick_pick',
    unitId: 'unit-7',
    unitLabel: 'Unit 7 · Reporting Verbs',
    prompt: 'The journalist congratulated Sam ___ winning the photography prize.',
    options: ['on', 'for', 'at', 'with'],
    correctIndex: 0,
    explanation: '"Congratulate someone on (doing) something" takes the preposition "on".',
  },
  {
    id: 'ls-qp-u7-2',
    kind: 'quick_pick',
    unitId: 'unit-7',
    unitLabel: 'Unit 7 · Backshift',
    prompt: '"I will call tomorrow," Amy said -> Amy promised she ___ call the next day.',
    options: ['would', 'will', 'had', 'can'],
    correctIndex: 0,
    explanation: 'In reported speech after a past reporting verb, "will" backshifts to "would".',
  },
  {
    id: 'ls-qp-u7-3',
    kind: 'quick_pick',
    unitId: 'unit-7',
    unitLabel: 'Unit 7 · Deduction',
    prompt: 'Her umbrella is soaking wet; it ___ have been pouring outside.',
    options: ['must', 'should', "can't", 'needs'],
    correctIndex: 0,
    explanation: '"Must have + past participle" shows strong logical certainty about the past.',
  },
  {
    id: 'ls-qp-u8-1',
    kind: 'quick_pick',
    unitId: 'unit-8',
    unitLabel: 'Unit 8 · Mixed Conditional',
    prompt: 'If I had taken that coding course, I ___ earn twice as much now.',
    options: ['would', 'will', 'had', 'did'],
    correctIndex: 0,
    explanation: 'Mixed conditional links a past unreal condition (had taken) with a present result (would + verb).',
  },
  {
    id: 'ls-qp-u8-2',
    kind: 'quick_pick',
    unitId: 'unit-8',
    unitLabel: 'Unit 8 · Wish + Would',
    prompt: 'I wish neighbours ___ stop leaving plastic bags beside the bin.',
    options: ['would', 'will', 'had', 'can'],
    correctIndex: 0,
    explanation: '"Wish + someone + would" expresses annoyance or a desire for someone else to change behaviour.',
  },
  {
    id: 'ls-qp-u8-3',
    kind: 'quick_pick',
    unitId: 'unit-8',
    unitLabel: 'Unit 8 · Conditionals',
    prompt: '___ that everyone arrives by nine, we can plant the whole park.',
    options: ['Provided', 'Unless', 'Despite', 'In case'],
    correctIndex: 0,
    explanation: '"Provided (that)" means "only if / on condition that".',
  },
  {
    id: 'ls-qp-u9-1',
    kind: 'quick_pick',
    unitId: 'unit-9',
    unitLabel: 'Unit 9 · Concession',
    prompt: '___ the steep price tag, shoppers queued outside from 5 a.m.',
    options: ['Despite', 'Although', 'Whereas', 'Even though'],
    correctIndex: 0,
    explanation: '"Despite" is followed by a noun phrase ("the steep price tag"), whereas "Although" takes a clause.',
  },
  {
    id: 'ls-qp-u9-2',
    kind: 'quick_pick',
    unitId: 'unit-9',
    unitLabel: 'Unit 9 · Emphatic Do',
    prompt: 'The coat looked thin, yet it ___ keep us surprisingly warm.',
    options: ['did', 'was', 'has', 'had'],
    correctIndex: 0,
    explanation: 'Stressed "did + base verb" adds strong contrast/emphasis in past statements.',
  },
  {
    id: 'ls-qp-u9-3',
    kind: 'quick_pick',
    unitId: 'unit-9',
    unitLabel: 'Unit 9 · It-Cleft',
    prompt: 'It was a five-second viral clip ___ sparked the entire trend.',
    options: ['that', 'what', 'whose', 'whom'],
    correctIndex: 0,
    explanation: 'It-clefts follow the pattern: It + be + focused noun + that/who + clause.',
  },
] as const;
