/**
 * @fileoverview Layout and legibility of the single screen: what is visible without
 * scrolling, reading order, touch targets, computed contrast of every severity level,
 * headings, the "Do this now" card and the last live reading. Every run also captures
 * screenshots of the main states; set SCREENSHOT_DIR to collect copies outside the
 * repository.
 */

import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

import { test, expect, errorReply, liveAqiFor, OBSERVED_AT } from './fixtures.js';
import { BREAKPOINTS } from '../../src/js/config.js';

const PHONE = Object.freeze({ width: 390, height: 844 });
const SMALL_PHONE = Object.freeze({ width: 320, height: 640 });
const DESKTOP = Object.freeze({ width: 1280, height: 900 });
const VIEWPORTS = Object.freeze([SMALL_PHONE, PHONE, DESKTOP]);
const PANELS = Object.freeze(['air', 'now', 'plan', 'impact', 'home', 'tools']);
const LEVEL_SAMPLES = Object.freeze(BREAKPOINTS.map(({ category, iHi }) => [category, iHi - 20]));
const NOT_LIVE = 'AQI: Not live · Live air quality is unreachable. The value on screen is not live.';

/**
 * Reads the position of an element relative to the top of an unscrolled page.
 *
 * @param {import('@playwright/test').Page} page - Page under test.
 * @param {string} selector - Element selector.
 * @returns {Promise<{top: number, bottom: number, left: number, right: number}>}
 */
function boxOf(page, selector) {
  return page.locator(selector).evaluate((element) => {
    const box = element.getBoundingClientRect();
    return {
      top: box.top + window.scrollY,
      bottom: box.bottom + window.scrollY,
      left: box.left,
      right: box.right
    };
  });
}

/**
 * Lists everything that sticks out of the viewport sideways, and the document itself when it
 * scrolls horizontally or the city heading is cut off.
 *
 * @param {import('@playwright/test').Page} page - Page under test.
 * @returns {Promise<string[]>} Problems found.
 */
function sidewaysProblems(page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const problems = [];
    if (document.documentElement.scrollWidth > width) {
      problems.push(`document scrolls to ${document.documentElement.scrollWidth}`);
    }
    for (const element of document.querySelectorAll('header *, main *')) {
      const box = element.getBoundingClientRect();
      if (!box.width || element.closest('.sr-only')) continue;
      if (box.left < -0.5 || box.right > width + 0.5) {
        problems.push(`${element.tagName}#${element.id}.${element.getAttribute('class')}`);
      }
    }
    const city = document.getElementById('hero-city');
    if (city.scrollWidth > city.clientWidth || city.scrollHeight > city.clientHeight) {
      problems.push('city heading is clipped');
    }
    return problems;
  });
}

/**
 * Computes the WCAG contrast of the rendered severity indicators and of every visible piece
 * of text, blending translucent backgrounds over their ancestors.
 *
 * @param {import('@playwright/test').Page} page - Page under test.
 * @returns {Promise<{pillText: number, indicators: Object<string, number>, weakText: string[]}>}
 */
function measureContrast(page) {
  return page.evaluate(() => {
    const parse = (value) => {
      const [r, g, b, a = 1] = value.slice(value.indexOf('(') + 1, -1).split(',').map(Number);
      return { r, g, b, a };
    };
    const blend = (top, under) => ({
      r: top.r * top.a + under.r * (1 - top.a),
      g: top.g * top.a + under.g * (1 - top.a),
      b: top.b * top.a + under.b * (1 - top.a),
      a: 1
    });
    const backgroundOf = (element) => {
      const chain = [];
      for (let node = element; node; node = node.parentElement) chain.unshift(node);
      return chain.reduce(
        (under, node) => blend(parse(getComputedStyle(node).backgroundColor), under),
        { r: 255, g: 255, b: 255, a: 1 }
      );
    };
    const luminance = ({ r, g, b }) => {
      const [x, y, z] = [r, g, b].map((channel) => {
        const share = channel / 255;
        return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * x + 0.7152 * y + 0.0722 * z;
    };
    const ratio = (first, second) => {
      const [high, low] = [luminance(first), luminance(second)].sort((a, b) => b - a);
      return (high + 0.05) / (low + 0.05);
    };

    const pill = document.getElementById('hero-severity-badge');
    const panel = document.getElementById('panel-air');
    const panelBackground = backgroundOf(panel);
    const against = (colour) => ratio(parse(colour), panelBackground);
    const indicators = {
      pillBorder: against(getComputedStyle(pill).borderTopColor),
      panelEdge: against(getComputedStyle(panel).borderLeftColor),
      marker: against(getComputedStyle(document.getElementById('severity-marker')).backgroundColor)
    };
    for (const segment of document.querySelectorAll('.severity-segment')) {
      indicators[`segment ${segment.dataset.level}`] = against(getComputedStyle(segment).backgroundColor);
    }

    const weakText = [];
    for (const element of document.querySelectorAll('header *, main *')) {
      const hasText = [...element.childNodes]
        .some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
      if (!hasText || element.tagName === 'OPTION' || !element.getClientRects().length ||
        element.closest('.sr-only')) continue;
      const style = getComputedStyle(element);
      const size = parseFloat(style.fontSize);
      const isLarge = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const background = backgroundOf(element);
      const found = ratio(blend(parse(style.color), background), background);
      if (found < (isLarge ? 3 : 4.5)) {
        weakText.push(`${element.tagName}#${element.id}.${element.className} ${found.toFixed(2)}`);
      }
    }
    return { pillText: ratio(parse(getComputedStyle(pill).color), backgroundOf(pill)), indicators, weakText };
  });
}

/**
 * Captures the visible screen and the whole page, and copies both to SCREENSHOT_DIR when
 * that variable is set.
 *
 * @param {import('@playwright/test').Page} page - Page under test.
 * @param {import('@playwright/test').TestInfo} testInfo - Current test.
 * @param {string} name - File name stem.
 */
async function capture(page, testInfo, name) {
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
  for (const [suffix, fullPage] of [['viewport', false], ['full', true]]) {
    const file = testInfo.outputPath(`${name}-${suffix}.png`);
    await page.screenshot({ path: file, fullPage, animations: 'disabled' });
    if (process.env.SCREENSHOT_DIR) {
      await mkdir(process.env.SCREENSHOT_DIR, { recursive: true });
      await copyFile(file, path.join(process.env.SCREENSHOT_DIR, path.basename(file)));
    }
  }
}

test.describe('first screen', () => {
  test('a 390x844 phone starts the number, pill, toggle and "Do this now" without scrolling', async ({ app, page }) => {
    await page.setViewportSize(PHONE);
    await app.open();

    for (const selector of ['#hero-aqi-number', '#hero-severity-badge', '#aqi-mode-group', '#heading-now']) {
      const box = await boxOf(page, selector);
      expect(box.top, selector).toBeGreaterThanOrEqual(0);
      expect(box.bottom, selector).toBeLessThanOrEqual(PHONE.height);
    }
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('a 320x640 phone shows the number and pill without scrolling', async ({ app, page }) => {
    await page.setViewportSize(SMALL_PHONE);
    await app.open();

    for (const selector of ['#hero-city', '#hero-aqi-number', '#hero-severity-badge']) {
      expect((await boxOf(page, selector)).bottom, selector).toBeLessThanOrEqual(SMALL_PHONE.height);
    }
  });

  for (const viewport of VIEWPORTS) {
    test(`nothing scrolls sideways or is clipped at ${viewport.width}px`, async ({ app, page }) => {
      await page.setViewportSize(viewport);
      await app.open();
      expect(await sidewaysProblems(page)).toEqual([]);

      await app.citySelect.selectOption('Salt Lake City Basin');
      await expect(page.locator('#hero-city')).toHaveText('Salt Lake City Basin');
      await app.aqiBox.fill('999');
      await expect(app.heroAqi).toHaveText('999');
      expect(await sidewaysProblems(page)).toEqual([]);
    });
  }

  test('phone reading order follows the document order', async ({ app, page }) => {
    await page.setViewportSize(PHONE);
    await app.open();

    const documentOrder = await page.locator('main section').evaluateAll(
      (sections) => sections.map((section) => section.id)
    );
    expect(documentOrder).toEqual(PANELS.map((name) => `panel-${name}`));
    let previousBottom = 0;
    for (const id of documentOrder) {
      const box = await boxOf(page, `#${id}`);
      expect(box.top, id).toBeGreaterThanOrEqual(previousBottom);
      previousBottom = box.bottom;
    }
  });

  test('desktop places the air and action row above plan, home and full-width tools', async ({ app, page }) => {
    await page.setViewportSize(DESKTOP);
    await app.open();

    const [air, now, plan, impact, home, tools] = await Promise.all(
      PANELS.map((name) => boxOf(page, `#panel-${name}`))
    );
    expect(now.top).toBeCloseTo(air.top, 0);
    expect(now.left).toBeGreaterThan(air.right);
    expect(home.top).toBeCloseTo(plan.top, 0);
    expect(home.left).toBeGreaterThan(plan.right);
    expect(home.right - home.left).toBeCloseTo(380, 0);
    expect(impact.top).toBeGreaterThan(plan.bottom);
    expect(tools.top).toBeGreaterThan(Math.max(impact.bottom, home.bottom));
    expect(tools.left).toBeCloseTo(plan.left, 0);
    expect(tools.right).toBeCloseTo(home.right, 0);
  });
});

test.describe('access', () => {
  for (const viewport of [SMALL_PHONE, DESKTOP]) {
    test(`every button, list and field is at least 44px at ${viewport.width}px`, async ({ app, page }) => {
      await page.setViewportSize(viewport);
      await app.open();
      await page.locator('#select-cadr-device').selectOption('custom');
      await expect(page.locator('#input-cadr-custom')).toBeVisible();

      const targets = await page.locator(
        'main button, main select, main input:not([type="radio"]):not([type="checkbox"]), ' +
        '.radio-chip-label, .checkbox-label'
      ).evaluateAll((elements) => elements.map((element) => {
        const box = element.getBoundingClientRect();
        return { name: element.id || element.textContent.trim(), width: box.width, height: box.height };
      }));
      expect(targets.length).toBeGreaterThan(30);
      expect(targets.filter((target) => target.width < 44 || target.height < 44)).toEqual([]);
    });
  }

  test('all six levels keep text at 4.5:1 and indicators at 3:1', async ({ app, page }) => {
    await page.setViewportSize(PHONE);
    await app.open();
    expect(LEVEL_SAMPLES).toHaveLength(6);

    for (const [level, aqi] of LEVEL_SAMPLES) {
      await app.aqiBox.fill(String(aqi));
      const badge = page.locator('#hero-severity-badge');
      await expect(badge).toHaveText(level);
      await expect(badge).toHaveAttribute('data-level', level);
      await expect(page.locator('#panel-air')).toHaveAttribute('data-level', level);
      await page.waitForFunction(() => document.getAnimations().length === 0);

      const { pillText, indicators, weakText } = await measureContrast(page);
      expect(pillText, `${level} pill text`).toBeGreaterThanOrEqual(4.5);
      expect(Object.keys(indicators)).toHaveLength(9);
      for (const [name, found] of Object.entries(indicators)) {
        expect(found, `${level} ${name}`).toBeGreaterThanOrEqual(3);
      }
      expect(weakText, `${level} text`).toEqual([]);
    }
  });

  test('every room rating and cleaning badge stays readable', async ({ app, page }) => {
    await app.open();
    const ratings = new Set();
    for (const device of ['30', '120', '273', '450']) {
      await page.locator('#select-cadr-device').selectOption(device);
      await page.waitForFunction(() => document.getAnimations().length === 0);
      ratings.add(await page.locator('#badge-cadr-guideline').textContent());
      expect((await measureContrast(page)).weakText, `${device} CFM`).toEqual([]);
    }
    expect(ratings.size).toBeGreaterThan(1);

    await app.aqiBox.fill('30');
    await expect(page.locator('#badge-cleaning-status')).toHaveAttribute('data-state', 'standard');
    await page.waitForFunction(() => document.getAnimations().length === 0);
    expect((await measureContrast(page)).weakText).toEqual([]);
  });

  test('the severity marker follows the value along a strip built from the thresholds', async ({ app, page }) => {
    await app.open();
    const strip = page.locator('.severity-scale');
    await expect(strip).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('.severity-segment')).toHaveCount(BREAKPOINTS.length);

    for (const [value, share] of [['0', 0], ['250', 0.5], ['500', 1], ['999', 1]]) {
      await app.aqiBox.fill(value);
      await expect.poll(() => page.evaluate(() => {
        const track = document.getElementById('severity-segments').getBoundingClientRect();
        const marker = document.getElementById('severity-marker').getBoundingClientRect();
        return Number(((marker.left + marker.width / 2 - track.left) / track.width).toFixed(2));
      })).toBe(share);
    }
  });

  test('headings never skip a level and every label reference resolves', async ({ app, page }) => {
    await app.open();

    const levels = await page.locator('h1, h2, h3, h4, h5, h6').evaluateAll(
      (headings) => headings.map((heading) => Number(heading.tagName[1]))
    );
    expect(levels[0]).toBe(1);
    expect(levels.filter((level) => level === 1)).toHaveLength(1);
    levels.slice(1).forEach((level, index) => expect(level).toBeLessThanOrEqual(levels[index] + 1));

    const unresolved = await page.locator('[aria-labelledby], [aria-describedby]').evaluateAll(
      (elements) => elements.flatMap((element) => ['aria-labelledby', 'aria-describedby']
        .flatMap((name) => (element.getAttribute(name) ?? '').split(' ').filter(Boolean))
        .filter((id) => !document.getElementById(id)?.textContent.trim()))
    );
    expect(unresolved).toEqual([]);
    await expect(page.getByRole('region', { name: 'Today\'s plan' })).toBeVisible();
    await expect(page.locator('h2#heading-plan')).toHaveText('Today\'s plan');
  });

  test('reduced motion removes transitions and forced colours keep the pill outlined', async ({ app, page }) => {
    await app.open();
    const pill = page.locator('#hero-severity-badge');
    const longestTransition = () => pill.evaluate((element) => Math.max(
      ...getComputedStyle(element).transitionDuration.split(',').map(parseFloat)
    ));
    expect(await longestTransition()).toBe(0.15);

    await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active' });

    expect(await longestTransition()).toBe(0);
    await expect(pill).toHaveCSS('border-top-style', 'solid');
    await expect(pill).toHaveCSS('border-top-width', '2px');
  });
});

test.describe('"Do this now" and the last live reading', () => {
  test('the card follows the time of day and names a later or first slot', async ({ app, page }) => {
    await app.open();
    const card = page.locator('#now-card');
    const time = card.locator('.time-badge');
    const relation = card.locator('.now-relation');
    await expect(time).toHaveText('06:30 AM - 09:30 AM');
    await expect(relation).toHaveCount(0);

    await app.timeSlider.fill('10');
    await expect(time).toHaveText('12:30 PM - 01:30 PM');
    await expect(relation).toHaveText('Next');
    await expect(card.locator('.action-tag')).toHaveText('Airing window');

    await app.timeSlider.fill('23');
    await expect(time).toHaveText('06:30 AM - 09:30 AM');
    await expect(relation).toHaveText('First');
    await expect(app.cards).toHaveCount(4);
    await expect(app.schedule).not.toContainText(/safe ventilation/i);
  });

  test('model advice with unreadable times shows its first slot', async ({ app, page }) => {
    await app.open();
    await app.activate();

    const card = page.locator('#now-card');
    await expect(card.locator('.time-badge')).toHaveText('Morning window');
    await expect(card.locator('.now-relation')).toHaveText('First');
    await expect(card.locator('.now-activity')).toHaveText('Morning routine');
  });

  test('What-if shows the last live reading of the same city only', async ({ app, page, mocks }) => {
    await app.open();
    const lastLive = page.locator('#last-live-reading');
    await expect(lastLive).toBeHidden();

    await app.aqiBox.fill('222');

    await expect(lastLive).toHaveText(
      `Last live reading for Delhi NCR: ${liveAqiFor('Delhi NCR')} (${OBSERVED_AT.replace('T', ' ')})`
    );
    await expect(app.heroAqi).toHaveText('222');

    mocks.air.always(errorReply(503));
    await app.citySelect.selectOption('Lahore');
    await expect(app.sourceAqi).toHaveText(NOT_LIVE);
    await app.aqiBox.fill('223');
    await expect(lastLive).toBeHidden();
  });
});

test.describe('screenshots', () => {
  for (const viewport of VIEWPORTS) {
    test(`captures the main states at ${viewport.width}px`, async ({ app, page, mocks }, testInfo) => {
      await page.setViewportSize(viewport);
      await app.open();
      await expect(page.locator('#hero-aqi-number')).toHaveText(String(liveAqiFor('Delhi NCR')));
      await capture(page, testInfo, `live-${viewport.width}`);

      await app.aqiBox.fill('222');
      await expect(page.locator('#last-live-reading')).toBeVisible();
      await capture(page, testInfo, `what-if-${viewport.width}`);

      await app.aqiBox.fill('480');
      await expect(page.locator('#hero-severity-badge')).toHaveText('HAZARDOUS');
      await capture(page, testInfo, `hazardous-${viewport.width}`);

      mocks.air.always(errorReply(503));
      await app.citySelect.selectOption('Lahore');
      await expect(app.sourceAqi).toHaveText(NOT_LIVE);
      await expect(page.locator('#hero-city')).toHaveText('Lahore');
      await capture(page, testInfo, `unavailable-${viewport.width}`);
    });
  }

  test('captures the printed page', async ({ app, page }, testInfo) => {
    await page.setViewportSize(DESKTOP);
    await app.open();
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('#panel-home')).toBeHidden();
    await expect(page.locator('#advisory-preview')).toBeVisible();
    await capture(page, testInfo, 'print');
  });
});
