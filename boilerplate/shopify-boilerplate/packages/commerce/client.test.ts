import {expect, test} from 'bun:test';
import {storefrontClient} from './src/index';

test('rejects an arbitrary endpoint before sending the storefront token', () => {
  expect(() =>
    storefrontClient({
      domain: 'attacker.example',
      publicToken: 'test',
      apiVersion: '2026-10',
    }),
  ).toThrow();
});

test('rejects invalid API version paths', () => {
  expect(() =>
    storefrontClient({
      domain: 'example.myshopify.com',
      publicToken: 'test',
      apiVersion: '../admin',
    }),
  ).toThrow();
});
