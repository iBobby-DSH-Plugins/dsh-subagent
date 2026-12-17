import assert from 'node:assert/strict'
import test from 'node:test'
import { reflow, promptDefines } from '../scripts/prompt-markdown.mjs'
import { generalPurpose } from '../lib/profile-store.js'

test('the built-in role uses compiled Markdown, not physical editing lines', () => {
  const expected = JSON.parse(promptDefines().__PROMPT_GENERAL_PURPOSE__)
  assert.equal(generalPurpose.developer_instruction, expected)
  assert.match(expected, /Complete the task fully—don't gold-plate/)
  assert.match(expected, /Your strengths:\n- Searching/)
})

test('reflow preserves structure and code while joining prose and list continuations', () => {
  const original = ['## Tools', 'Run `edit file` after reading the file.', '', '- First item with a continuation.', '- Second item.', '', '```ts', '  a()', '  b()', '```', ''].join('\n')
  const source = reflow(original, 18)
  assert.match(source, /Run `edit file`\n/)
  assert.equal(reflow(source, 18), source)
  assert.equal(reflow(source), original)
  assert.equal(reflow('First\\\nSecond'), 'First\nSecond')
})
