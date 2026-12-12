import assert from 'node:assert/strict';
import test from 'node:test';
import { recipesText, repairUser } from '../prompt.mjs';

test('repair fences close on their own line without adding blank lines', () => {
  for (const code of ['fn sample() {}', 'fn sample() {}\n', 'fn sample() {}\r\n']) {
    const boundary = code.endsWith('\n') ? code : code + '\n';
    assert.equal(repairUser('Request', code, 'Reason'),
      'Request\n\nThis attempt is wrong:\n```rust\n' + boundary + '```\nReason\n\nWrite the whole corrected file.');
  }
});

test('function and tile recipes preserve wording and close fences on their own line', () => {
  for (const kind of ['fn', 'tile']) for (const eol of ['', '\n', '\r\n']) {
    const recipe = { kind, concept: 'Concept', note: 'Note', ask: 'Example request', code: 'fn sample() {}' + eol, body: 'loop body\n' };
    const code = kind === 'tile' ? recipe.body + '}' + eol : recipe.code;
    const boundary = code.endsWith('\n') ? code : code + '\n';
    const lead = kind === 'tile' ? 'The body of the loop and the end of the file' : 'Answer';
    assert.equal(recipesText([recipe], '}' + eol),
      'Recipes that may help. Adapt the idea to the request; the examples draw other pictures.\n\n' +
      'Recipe: Concept. Note\nExample: Example request\n' + lead + ':\n```rust\n' + boundary + '```\n\nNow the real request. ');
  }
});
