import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDirectory = path.join(root, 'data');
const allowedLevels = new Set(['B2', 'C1', 'C2']);
const minimumCounts = {
  vocab: 60,
  idioms: 30,
  transformations: 300,
  'word-order': 24,
  cloze: 120,
  'multiple-choice-cloze': 120,
  'word-formation': 120,
  'writing-prompts': 120,
  'grammar-lessons': 100,
  'listening-texts': 100,
  dictations: 100
};
const sentenceFields = new Set(['text', 'sentence', 's', 'prompt', 'example', 'es']);
const failures = [];
const counts = [];
let roadmapLevels = new Map();

function fail(file, message) {
  failures.push(`${file}: ${message}`);
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function checkNonEmpty(value, file, location) {
  if (typeof value === 'string') {
    if (!value.trim()) fail(file, `${location} is empty`);
  } else if (Array.isArray(value)) {
    if (value.length === 0) fail(file, `${location} is an empty array`);
    value.forEach((entry, index) => checkNonEmpty(entry, file, `${location}[${index}]`));
  } else if (isObject(value)) {
    for (const [key, entry] of Object.entries(value)) {
      checkNonEmpty(entry, file, `${location}.${key}`);
    }
  } else if (typeof value === 'number' && !Number.isFinite(value)) {
    fail(file, `${location} is not a finite number`);
  } else if (value === null || value === undefined) {
    fail(file, `${location} is null or missing`);
  }
}

function validateType(value, descriptor, file, location) {
  if (isObject(descriptor)) {
    if (!isObject(value)) {
      fail(file, `${location} must be an object`);
      return;
    }
    const expected = Object.keys(descriptor).sort();
    const actual = Object.keys(value).sort();
    if (expected.join('|') !== actual.join('|')) {
      fail(file, `${location} fields do not match the declared schema`);
    }
    for (const [key, type] of Object.entries(descriptor)) {
      if (!(key in value)) fail(file, `${location} is missing ${key}`);
      else validateType(value[key], type, file, `${location}.${key}`);
    }
  } else if (descriptor.includes('|')) {
    const options = descriptor.split('|').map(option => option.trim());
    if (typeof value !== 'string' || !options.includes(value)) {
      fail(file, `${location} must be one of: ${options.join(', ')}`);
    }
  } else if (descriptor.endsWith('[]')) {
    if (!Array.isArray(value) || value.length === 0) {
      fail(file, `${location} must be a non-empty array`);
    } else {
      const elementType = descriptor.slice(0, -2);
      value.forEach((entry, index) => validateType(entry, elementType, file, `${location}[${index}]`));
    }
  } else if (descriptor === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) fail(file, `${location} must be a number`);
  } else if (descriptor === 'boolean') {
    if (typeof value !== 'boolean') fail(file, `${location} must be a boolean`);
  } else if (descriptor === 'object') {
    if (!isObject(value)) fail(file, `${location} must be an object`);
  } else if (descriptor === 'string') {
    if (typeof value !== 'string' || !value.trim()) fail(file, `${location} must be a non-empty string`);
  } else {
    fail(file, `${location} has unsupported schema type "${descriptor}"`);
  }
}

function normalizeSentence(value) {
  return value.toLocaleLowerCase('en').replace(/[’‘]/g, "'").replace(/[^a-z0-9']+/g, ' ').trim();
}

function collectSentences(value, key, output) {
  if (typeof value === 'string' && sentenceFields.has(key)) {
    const normalized = normalizeSentence(value);
    if (normalized.split(/\s+/).length >= 5) output.push(normalized);
  } else if (Array.isArray(value)) {
    value.forEach(entry => collectSentences(entry, key, output));
  } else if (isObject(value)) {
    for (const [childKey, entry] of Object.entries(value)) {
      collectSentences(entry, childKey, output);
    }
  }
}

function validateAnswers(name, item, file) {
  if (name === 'grammar-lessons') {
    if (!Number.isInteger(item.month) || item.month < 1 || item.month > 36) {
      fail(file, `${item.id} month must be an integer from 1 to 36`);
    } else if (roadmapLevels.has(item.month) && roadmapLevels.get(item.month) !== item.level) {
      fail(file, `${item.id} level does not match curriculum month ${item.month}`);
    }
    if (typeof item.explanation !== 'string' || !item.explanation.trim()) fail(file, `${item.id} has no explanation`);
    if (typeof item.commonError !== 'string' || !item.commonError.trim()) fail(file, `${item.id} has no Spanish-speaker error note`);
    if (!Array.isArray(item.examples) || item.examples.length < 2) fail(file, `${item.id} needs at least two examples`);
    if (!Array.isArray(item.exercises) || item.exercises.length < 2 ||
        item.exercises.some(exercise => !isObject(exercise) ||
          Object.keys(exercise).sort().join('|') !== 'answer|prompt' ||
          typeof exercise.prompt !== 'string' || !exercise.prompt.trim() ||
          typeof exercise.answer !== 'string' || !exercise.answer.trim())) {
      fail(file, `${item.id} needs at least two exercises with answers`);
    }
  }
  if (name === 'transformations' && (!Array.isArray(item.m) || !item.m.some(value => typeof value === 'string' && value.trim()))) {
    fail(file, `${item.id} has no model answer`);
  }
  if (name === 'transformations') {
    if (typeof item.keyword !== 'string' || !/^[A-Z]+$/.test(item.keyword)) {
      fail(file, `${item.id} keyword must be one uppercase word`);
    }
    if (typeof item.i !== 'string' || !/_{3,}/.test(item.i)) {
      fail(file, `${item.id} must provide a second-sentence stem with a blank`);
    }
    for (const answer of item.m || []) {
      const words = answer.trim().split(/\s+/);
      if (words.length < 3 || words.length > 6) {
        fail(file, `${item.id} model answer must contain 3-6 words`);
      }
      if (typeof item.keyword === 'string' && !normalizeSentence(answer).split(/\s+/).includes(item.keyword.toLowerCase())) {
        fail(file, `${item.id} model answer must use its keyword unchanged`);
      }
    }
  }
  if ((name === 'cloze' || name === 'multiple-choice-cloze') &&
      (!isObject(item.gap) || typeof item.gap.answer !== 'string' || !item.gap.answer.trim())) {
    fail(file, `${item.id} has no gap answer`);
  }
  if (name === 'multiple-choice-cloze' && isObject(item.gap) &&
      (!Array.isArray(item.gap.choices) || !item.gap.choices.includes(item.gap.answer))) {
    fail(file, `${item.id} answer is missing from its choices`);
  }
  if (name === 'word-formation' && (typeof item.answer !== 'string' || !item.answer.trim())) fail(file, `${item.id} has no answer`);
  if (name === 'word-order' && (!Array.isArray(item.a) || !item.a.some(value => typeof value === 'string' && value.trim()))) {
    fail(file, `${item.id} has no accepted answer`);
  }
  if (name === 'listening-texts') {
    if (typeof item.text !== 'string') {
      fail(file, `${item.id} has no listening text`);
      return;
    }
    const words = item.text.trim().split(/\s+/).length;
    if (words < 100 || words > 200) fail(file, `${item.id} has ${words} words; expected 100-200`);
    if (!Array.isArray(item.questions) || item.questions.length < 3 || item.questions.length > 5) {
      fail(file, `${item.id} must have 3-5 comprehension questions`);
      return;
    }
    const questionIds = new Set();
    for (const question of item.questions) {
      if (!isObject(question)) {
        fail(file, `${item.id} contains a malformed comprehension question`);
        continue;
      }
      if (!question.id || questionIds.has(question.id)) fail(file, `${item.id} has a missing or duplicate question id`);
      questionIds.add(question.id);
      const questionFields = ['answer', 'choices', 'explanation', 'id', 'question'].sort();
      if (Object.keys(question).sort().join('|') !== questionFields.join('|') ||
          typeof question.id !== 'string' || typeof question.question !== 'string' ||
          typeof question.answer !== 'string' || typeof question.explanation !== 'string' ||
          !Array.isArray(question.choices) || question.choices.length < 3 ||
          question.choices.some(choice => typeof choice !== 'string' || !choice.trim()) ||
          new Set(question.choices).size !== question.choices.length ||
          !question.choices.includes(question.answer) || !question.explanation.trim()) {
        fail(file, `${question.id} needs choices, an included answer, and an explanation`);
      }
    }
  }
  if (name === 'dictations') {
    if (typeof item.text !== 'string') {
      fail(file, `${item.id} has no dictation text`);
      return;
    }
    const sentences = item.text.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.filter(sentence => sentence.trim()) || [];
    if (sentences.length !== 2) fail(file, `${item.id} must contain exactly two sentences`);
    if (typeof item.focus !== 'string' || !item.focus.trim()) fail(file, `${item.id} has no language focus`);
  }
}

const files = fs.readdirSync(dataDirectory).filter(file => file.endsWith('.json')).sort();
for (const file of files) {
  const fullPath = path.join(dataDirectory, file);
  let bank;
  try {
    bank = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch (error) {
    fail(file, `invalid JSON (${error.message})`);
    continue;
  }
  if (file === 'support.json') {
    checkNonEmpty(bank, file, 'support');
    counts.push(`${file}: support configuration`);
    continue;
  }
  if (!isObject(bank.schema) || !Array.isArray(bank.items)) {
    fail(file, 'expected a schema object and items array');
    continue;
  }
  checkNonEmpty(bank, file, 'bank');
  const name = path.basename(file, '.json');
  if (name === 'curriculum') {
    roadmapLevels = new Map(bank.items.map(item => [item.month, item.level]));
    for (let month = 1; month <= 36; month++) {
      if (!roadmapLevels.has(month)) fail(file, `missing roadmap month ${month}`);
    }
  }
  const declaredFields = Object.keys(bank.schema).sort();
  if (!declaredFields.includes('id') || !declaredFields.includes('level')) {
    fail(file, 'schema must declare id and level');
  }
  const seenIds = new Set();
  const seenSentences = new Map();
  const transformationOpenings = new Map();
  const transformationTails = new Map();
  for (const [index, item] of bank.items.entries()) {
    if (!isObject(item)) {
      fail(file, `items[${index}] must be an object`);
      continue;
    }
    const location = item.id || `items[${index}]`;
    const fields = Object.keys(item).sort();
    if (fields.join('|') !== declaredFields.join('|')) {
      fail(file, `${location} fields do not match the declared schema`);
    }
    for (const field of declaredFields) {
      if (!(field in item)) fail(file, `${location} is missing ${field}`);
      else validateType(item[field], bank.schema[field], file, `${location}.${field}`);
    }
    checkNonEmpty(item, file, location);
    if (typeof item.id !== 'string' || !item.id.trim() || seenIds.has(item.id)) {
      fail(file, `${location} has a missing or duplicate id`);
    }
    seenIds.add(item.id);
    if (!allowedLevels.has(item.level)) fail(file, `${location} level must be B2, C1, or C2`);
    const sentences = [];
    collectSentences(item, '', sentences);
    for (const sentence of sentences) {
      if (seenSentences.has(sentence) && seenSentences.get(sentence) !== item.id) {
        fail(file, `duplicate sentence in ${seenSentences.get(sentence)} and ${item.id}`);
      } else {
        seenSentences.set(sentence, item.id);
      }
      if (name === 'transformations' && typeof item.s === 'string' && Array.isArray(item.m) && item.m.length) {
        const sourceWords = normalizeSentence(item.s).split(/\s+/).filter(Boolean);
        const answerWords = normalizeSentence(item.m[0]).split(/\s+/).filter(Boolean);
        const opening = sourceWords.slice(0, 4).join(' ');
        const tail = answerWords.slice(-3).join(' ');
        if (sourceWords.length >= 4) {
          if (transformationOpenings.has(opening)) {
            fail(file, `duplicate opening "${opening}" in ${transformationOpenings.get(opening)} and ${item.id}`);
          } else {
            transformationOpenings.set(opening, item.id);
          }
        }
        if (answerWords.length >= 3) {
          if (transformationTails.has(tail)) {
            fail(file, `repeated model-answer tail "${tail}" in ${transformationTails.get(tail)} and ${item.id}`);
          } else {
            transformationTails.set(tail, item.id);
          }
        }
      }
    }
    validateAnswers(name, item, file);
  }
  if (bank.items.length < (minimumCounts[name] || 20)) {
    fail(file, `contains ${bank.items.length} items; minimum is ${minimumCounts[name] || 20}`);
  }
  counts.push(`${file}: ${bank.items.length} items`);
}

for (const line of counts) console.log(line);
if (failures.length) {
  console.error(`\n${failures.length} content validation error(s):`);
  for (const message of failures) console.error(`- ${message}`);
  process.exitCode = 1;
} else {
  console.log('\nAll content banks passed validation.');
}
