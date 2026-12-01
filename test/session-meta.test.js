const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { readSessionMeta } = require('../bin/pisesh');

function writeSession(lines) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pisesh-meta-')), 's.jsonl');
  fs.writeFileSync(file, lines.map(l => JSON.stringify(l)).join('\n') + '\n');
  return file;
}
const session = { type: 'session', id: 'abc', timestamp: '2026-12-01T00:00:00Z', cwd: '/x' };
const msg = (role, content) => ({ type: 'message', id: role, parentId: null, timestamp: 't', message: { role, content } });

test('finds the first prompt behind a 300KB system message', () => {
  const file = writeSession([session, msg('system', 'x'.repeat(300 * 1024)), msg('user', [{ type: 'text', text: '안녕 첫 질문' }])]);
  assert.equal(readSessionMeta(file).firstPrompt, '안녕 첫 질문');
});

test('strips leading injected tag blocks and falls through to the next user message', () => {
  const file = writeSession([
    session,
    msg('user', '<system-reminder>ctx</system-reminder>\n<note>more</note> real question'),
    msg('user', [{ type: 'text', text: '<system-reminder>only</system-reminder>' }]),
    msg('user', 'second'),
  ]);
  assert.equal(readSessionMeta(file).firstPrompt, 'real question');
  const only = writeSession([session, msg('user', '<system-reminder>only</system-reminder>'), msg('user', 'second')]);
  assert.equal(readSessionMeta(only).firstPrompt, 'second');
});

test('session without user message keeps an empty prompt; missing session line returns null', () => {
  assert.equal(readSessionMeta(writeSession([session, msg('system', 'x')])).firstPrompt, '');
  assert.equal(readSessionMeta(writeSession([msg('user', 'hi')])), null);
  assert.equal(readSessionMeta('/nonexistent/file.jsonl'), null);
});
