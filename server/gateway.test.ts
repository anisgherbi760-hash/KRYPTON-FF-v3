import assert from 'node:assert/strict';
import test from 'node:test';
import {
  authenticateGatewayKey,
  createGatewayKey,
  getGatewayAnalytics,
  listGatewayKeys,
  recordGatewayRequest,
  resetGatewayStoreForTests,
  revokeGatewayKey,
  updateGatewayKey,
} from './gateway.ts';

test('API Gateway: creates hashed key, authenticates, enforces scopes & rate limits, and never stores plaintext key', () => {
  resetGatewayStoreForTests();

  const created = createGatewayKey({
    name: 'Test Bot',
    scopes: ['freefire:read', 'stats:read'],
    rateLimitPerMinute: 2,
    createdBy: 'admin@krypton.gg',
  });

  assert.ok(created.plaintextKey.startsWith('kff_live_'));
  assert.equal(listGatewayKeys().length, 1);
  assert.equal('keyHash' in listGatewayKeys()[0], false);
  assert.equal(JSON.stringify(listGatewayKeys()).includes(created.plaintextKey), false);

  // Missing & invalid keys rejected
  assert.equal(authenticateGatewayKey('', 'freefire:read').ok, false);
  assert.equal(authenticateGatewayKey('kff_live_wrong', 'freefire:read').ok, false);

  // Wrong scope rejected
  const scopeFail = authenticateGatewayKey(created.plaintextKey, 'pubg:read', 1000);
  assert.equal(scopeFail.ok, false);
  if (!scopeFail.ok) assert.equal(scopeFail.errorCode, 'INSUFFICIENT_SCOPE');

  // Valid calls within rate limit succeed
  const ok1 = authenticateGatewayKey(created.plaintextKey, 'freefire:read', 1000);
  assert.equal(ok1.ok, true);
  const ok2 = authenticateGatewayKey(created.plaintextKey, 'stats:read', 2000);
  assert.equal(ok2.ok, true);

  // 3rd call inside 60s window rejected with 429
  const limited = authenticateGatewayKey(created.plaintextKey, 'freefire:read', 3000);
  assert.equal(limited.ok, false);
  if (!limited.ok) {
    assert.equal(limited.status, 429);
    assert.equal(limited.errorCode, 'RATE_LIMIT_EXCEEDED');
  }

  // Record analytics and verify summary
  recordGatewayRequest({
    keyId: created.key.id,
    keyPrefix: created.key.keyPrefix,
    endpoint: '/api/v1/freefire/account',
    method: 'GET',
    status: 200,
    success: true,
    latencyMs: 120,
  });
  recordGatewayRequest({
    keyId: created.key.id,
    keyPrefix: created.key.keyPrefix,
    endpoint: '/api/v1/freefire/account',
    method: 'GET',
    status: 400,
    success: false,
    latencyMs: 20,
    errorCode: 'INVALID_UID',
  });
  const analytics = getGatewayAnalytics();
  assert.equal(analytics.summary.totalRequests, 2);
  assert.equal(analytics.summary.totalSuccess, 1);
  assert.equal(analytics.summary.totalFailures, 1);
  assert.equal(analytics.summary.avgLatencyMs, 70);

  // Disable key
  updateGatewayKey(created.key.id, { enabled: false });
  const disabledAuth = authenticateGatewayKey(created.plaintextKey, 'freefire:read', 90_000);
  assert.equal(disabledAuth.ok, false);
  if (!disabledAuth.ok) assert.equal(disabledAuth.errorCode, 'API_KEY_DISABLED');

  // Revoke key permanently
  revokeGatewayKey(created.key.id);
  const revokedAuth = authenticateGatewayKey(created.plaintextKey, 'freefire:read', 95_000);
  assert.equal(revokedAuth.ok, false);
  if (!revokedAuth.ok) assert.equal(revokedAuth.errorCode, 'API_KEY_REVOKED');
});
