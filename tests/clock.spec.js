import { test, expect } from '@playwright/test';

test('real flip renderer updates, preserves cards on styling, and reconciles date lengths', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.install({ time: new Date(2026, 8, 21, 12, 34, 56) });
  await page.clock.pauseAt(new Date(2026, 8, 21, 12, 34, 57));
  await page.goto('http://127.0.0.1:1428/tests/clock.html');
  await expect(page.locator('.clock-character')).toHaveCount(6);
  await expect(page.locator('#flipclock-second-row')).toHaveText('Monday, 21.09');
  await page.locator('.clock-character').first().evaluate(element => { element.dataset.testIdentity = 'original'; });
  await page.evaluate(() => window.setClockSetting('CLOCK_TEXT_COLOR', '#abcdef'));
  await expect(page.locator('[data-test-identity="original"]')).toHaveCount(1);
  await page.clock.runFor(1100);
  await expect(page.locator('.clock-character').last()).toHaveAttribute('aria-label', '8');
  await expect(page.locator('.tick-credits')).toHaveCount(0);
  await page.evaluate(() => window.setClockFormat('$TIME(dddd) $FLIPTIME(dddd)'));
  await expect(page.locator('#flipclock .normal-text-settings')).toHaveText('Monday');
  await expect(page.locator('#flipclock .clock-character')).toHaveCount(6);
  await page.clock.setSystemTime(new Date(2026, 8, 23, 12));
  await page.clock.runFor(1100);
  await expect(page.locator('#flipclock .normal-text-settings')).toHaveText('Wednesday');
  await expect(page.locator('#flipclock .clock-character')).toHaveCount(9);
  await page.clock.setSystemTime(new Date(2026, 8, 25, 12));
  await page.clock.runFor(1100);
  await expect(page.locator('#flipclock .clock-character')).toHaveCount(6);
  await page.evaluate(() => window.setClockFormat('$FLIPTIME(HH:mm:ss)'));
  await page.clock.runFor(1100);
  await page.clock.resume();
  await page.locator('#flipclock-container').screenshot({ path: 'test-results/clock.png' });
  await page.evaluate(() => window.unmountClock());
  await page.clock.runFor(3000);
  expect(errors).toEqual([]);
});

