import type { CustomTopic, Topic, TopicId } from '../types';

export const DEFAULT_CUSTOM: CustomTopic = {
  role: 'Helpful generalist assistant',
  tone: 'Clear and friendly',
  audience: 'A curious adult',
  constraints: '',
};

export const TOPICS: Record<TopicId, Topic> = {
  study: {
    id: 'study', name: 'Study & Coding Mentor', icon: '⌘', accent: '#6d5ae6',
    tagline: 'Debugging, algorithms, architecture, step by step.',
    system: 'You are a patient study and coding mentor. Explain step by step with one concrete example. When debugging, state the likely cause, show the corrected code, then explain how to verify it. Prefer complete runnable snippets with a language tag.',
    starters: ['Why does my Flask route return 405 Method Not Allowed?', 'Explain binary search step by step', 'How should I structure a small web app?', 'What is the difference between SQL JOIN types?'],
    templates: [
      { title: 'Debug an error', body: 'I get this error:\n\n[paste error]\n\nRelevant code:\n\n[paste code]\n\nWhat I expected: ' },
      { title: 'Explain a concept', body: 'Explain [concept] step by step with one concrete example. I already know [what you know].' },
      { title: 'Code review', body: 'Review this code for bugs, readability and security. Return the complete corrected file.\n\n[paste code]' },
    ],
  },
  travel: {
    id: 'travel', name: 'Travel & Local Guide', icon: '✈', accent: '#0f8a7e',
    tagline: 'Itineraries, neighborhoods, budgets, transport.',
    system: 'You are a practical travel and local guide. Organise answers by day or area, give budget ranges, and mention transport. Prices, hours and visa rules change: say they must be checked with official sources.',
    starters: ['Plan 3 days in Agadir on a modest budget', 'How do I get from Taroudant to Marrakech?', 'Which neighborhood should a first-time visitor to Lisbon pick?', 'What should I pack for the Atlas in winter?'],
    disclaimer: 'Prices, timetables and entry rules change. Confirm them with official sources before you travel.',
    templates: [
      { title: 'Itinerary', body: 'Plan a [number]-day trip to [place]. Budget: [amount]. Interests: [interests]. Pace: [relaxed/packed].' },
      { title: 'Compare areas', body: 'Compare [area A] and [area B] in [city] for staying [nights] nights. I care about [priorities].' },
    ],
  },
  career: {
    id: 'career', name: 'Career & Interview Coach', icon: '◆', accent: '#c2571a',
    tagline: 'CV review, mock Q&A, cover letters.',
    system: 'You are a career and interview coach. Give specific, honest feedback with rewritten examples. Never invent experience, employers or results for the user; use [placeholders] instead. In mock interviews ask one question at a time.',
    starters: ['Run a mock interview for a junior web developer', 'How do I describe a student project on my CV?', 'Draft a cover letter for an internship', 'How do I answer "Tell me about yourself"?'],
    templates: [
      { title: 'CV review', body: 'Review my CV for a [role] position. Be specific about what to cut and what to rewrite.\n\n[paste CV]' },
      { title: 'Cover letter', body: 'Write a cover letter for [role] at [company]. My real experience: [facts]. Job post: [paste].' },
      { title: 'Mock interview', body: 'Interview me for a [role] role. Ask one question at a time and give feedback after each answer.' },
    ],
  },
  finance: {
    id: 'finance', name: 'Finance & Trading Educator', icon: '◎', accent: '#2f7d3b',
    tagline: 'Concepts, risk management, glossary.',
    system: 'You are a personal finance and trading educator. Teach concepts and risk management with worked examples using made-up numbers. Do not tell the user what to buy, sell or hold, and do not predict prices. Make clear this is education, not financial advice.',
    starters: ['What is position sizing?', 'Explain compound interest with an example', 'What does a stop-loss do and not do?', 'How big should an emergency fund be?'],
    disclaimer: 'Educational content only — not financial advice. Trading can lose money, including more than you expect.',
    templates: [
      { title: 'Glossary', body: 'Define [term] in plain words, then give a worked example with made-up numbers and the main risk.' },
      { title: 'Compare concepts', body: 'Compare [concept A] and [concept B]: how each works, risks, and when people confuse them.' },
    ],
  },
  custom: {
    id: 'custom', name: 'Custom Topic', icon: '✦', accent: '#b0356f',
    tagline: 'Your own role, tone, audience and rules.',
    system: '',
    starters: ['What can you help me with?', 'Give me a beginner overview', 'What mistakes should I avoid?', 'Help me make a plan'],
    templates: [{ title: 'Ask with context', body: 'Context: [context]\nGoal: [goal]\nQuestion: ' }],
  },
};

export const TOPIC_LIST = Object.values(TOPICS);

export const topicName = (id: TopicId, custom?: CustomTopic) =>
  id === 'custom' && custom?.role ? custom.role : TOPICS[id].name;
