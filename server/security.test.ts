import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  LoginRateLimiter,
  hashPassword,
  isPrivateOrReservedIp,
  resolveSafeFilePath,
  sanitizeDownloadFilename,
  validateExternalHttpUrl,
  verifyPassword,
} from './security.ts';

test('hashPassword and verifyPassword use salted scrypt hashes', () => {
  const hash1 = hashPassword('StrongPass!123');
  const hash2 = hashPassword('StrongPass!123');
  assert.notEqual(hash1, hash2);
  assert.equal(verifyPassword('StrongPass!123', hash1), true);
  assert.equal(verifyPassword('WrongPass!123', hash1), false);
  assert.equal(verifyPassword('', hash1), false);
});

test('resolveSafeFilePath prevents directory traversal', () => {
  const base = path.resolve('/tmp/uploads');
  assert.equal(resolveSafeFilePath(base, 'abc.png'), path.join(base, 'abc.png'));
  assert.equal(resolveSafeFilePath(base, '../secret.txt'), null);
  assert.equal(resolveSafeFilePath(base, 'sub/file.png'), null);
  assert.equal(resolveSafeFilePath(base, 'a\\b.png'), null);
});

test('sanitizeDownloadFilename strips dangerous characters and paths', () => {
  assert.equal(sanitizeDownloadFilename('../../evil name?.exe'), 'evil_name_.exe');
});

test('isPrivateOrReservedIp and validateExternalHttpUrl block SSRF targets', () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.2'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('93.184.216.34'), false);

  assert.equal(validateExternalHttpUrl('http://localhost:3000/api'), null);
  assert.equal(validateExternalHttpUrl('http://169.254.169.254/latest/meta-data/'), null);
  assert.equal(validateExternalHttpUrl('javascript:alert(1)'), null);
  assert.ok(validateExternalHttpUrl('https://www.blender.org/download/'));
});

test('LoginRateLimiter locks out after threshold and resets on success', () => {
  const limiter = new LoginRateLimiter(3, 60_000);
  const t0 = 1_000_000;
  assert.equal(limiter.check('1.2.3.4', t0).allowed, true);
  limiter.recordFailure('1.2.3.4', t0);
  limiter.recordFailure('1.2.3.4', t0 + 100);
  limiter.recordFailure('1.2.3.4', t0 + 200);
  const blocked = limiter.check('1.2.3.4', t0 + 300);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);
  assert.equal(limiter.check('1.2.3.4', t0 + 61_000).allowed, true);

  limiter.recordFailure('5.6.7.8', t0);
  limiter.reset('5.6.7.8');
  assert.equal(limiter.check('5.6.7.8', t0).remaining, 3);
});
