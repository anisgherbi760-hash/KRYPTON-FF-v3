import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getVisitorAnalyticsReport,
  hashVisitorIp,
  recordVisitorHit,
  resetVisitorAnalyticsForTests,
} from './visitorAnalytics.ts';

test('Visitor Analytics: hashes IPs safely, deduplicates within 30 days, and tracks returning visitors', () => {
  resetVisitorAnalyticsForTests();

  const ip1 = '203.0.113.10';
  const ip2 = '203.0.113.25';
  const day1 = Date.parse('2026-11-01T12:00:00.000Z');
  const day1Refresh = day1 + 5 * 60 * 1000;
  const day2 = day1 + 24 * 60 * 60 * 1000;
  const day32 = day1 + 32 * 24 * 60 * 60 * 1000;

  const h1 = hashVisitorIp(ip1, 'test-visitor-salt-0123456789abcdef');
  assert.notEqual(h1, ip1);
  assert.equal(h1.length, 64);

  // First visit by IP1
  const r1 = recordVisitorHit(ip1, day1);
  assert.equal(r1.countedAsUnique, true);
  assert.equal(r1.isNewVisitor, true);

  // Refresh by IP1 does NOT count as unique again
  const r2 = recordVisitorHit(ip1, day1Refresh);
  assert.equal(r2.countedAsUnique, false);
  assert.equal(r2.isNewVisitor, false);

  // Visit by IP2
  const r3 = recordVisitorHit(ip2, day1Refresh);
  assert.equal(r3.countedAsUnique, true);
  assert.equal(r3.isNewVisitor, true);

  // IP1 returns next day (still inside 30d window -> NOT new unique, IS returning)
  const r4 = recordVisitorHit(ip1, day2);
  assert.equal(r4.countedAsUnique, false);

  const reportDay2 = getVisitorAnalyticsReport(day2);
  assert.equal(reportDay2.summary.uniqueVisitors30d, 2);
  assert.equal(reportDay2.summary.totalPageViews, 4);
  assert.equal(reportDay2.summary.dailyVisitors, 1);
  assert.equal(reportDay2.summary.returningVisitors30d, 1);
  assert.equal(reportDay2.summary.newVisitors30d, 1);
  assert.equal(JSON.stringify(reportDay2).includes(ip1), false);
  assert.equal(JSON.stringify(reportDay2).includes(ip2), false);

  // IP1 returns after 32 days -> counted as unique again, NOT new visitor
  const r5 = recordVisitorHit(ip1, day32);
  assert.equal(r5.countedAsUnique, true);
  assert.equal(r5.isNewVisitor, false);
});
