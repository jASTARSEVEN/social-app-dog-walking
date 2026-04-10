import test from 'node:test';
import assert from 'node:assert/strict';
import { runShareWorkflow } from '../src/shareWorkflow.js';

test('shares content when native share succeeds', async () => {
  const calls = [];
  await runShareWorkflow(
    {
      title: 'My title',
      message: 'My message',
    },
    {
      share: async (payload) => {
        calls.push(['share', payload]);
      },
      copy: async () => {
        calls.push(['copy']);
      },
    },
  );

  assert.deepEqual(calls, [
    [
      'share',
      {
        title: 'My title',
        message: 'My message',
      },
    ],
  ]);
});

test('copies content when native share throws', async () => {
  const calls = [];
  await runShareWorkflow(
    {
      title: 'Profile',
      message: 'Check this out',
      fallbackTitle: 'Profile copied instead',
    },
    {
      share: async () => {
        throw new Error('share failed');
      },
      copy: async (text, label) => {
        calls.push(['copy', text, label]);
      },
    },
  );

  assert.deepEqual(calls, [['copy', 'Check this out', 'Profile copied instead']]);
});

test('uses default fallback label when one is not provided', async () => {
  const calls = [];
  await runShareWorkflow(
    {
      title: 'Walk recap',
      message: 'Distance 4.2 km',
    },
    {
      share: async () => {
        throw new Error('share unavailable');
      },
      copy: async (text, label) => {
        calls.push(['copy', text, label]);
      },
    },
  );

  assert.deepEqual(calls, [['copy', 'Distance 4.2 km', 'Walk recap copied instead']]);
});
