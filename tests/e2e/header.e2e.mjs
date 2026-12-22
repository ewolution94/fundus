// The header across widths: on a narrow screen its controls sit at the gutter; wider, they end where
// the page's content does, while the bar and its rule run the screen's width (the user, 2026-11-04:
// "the header is too stretched out for ultra wide monitors"; 2026-12-22: in line with the page, not a
// wider 1920 px group). A tool page's column is 1280 - 2 × 32 px, the home's 1440 - 2 × 32, About's 1056.

const edges = (page) =>
  page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    return [box('header.top .brand').left, innerWidth - box('header.top .gear').right, box('header.top').width, document.documentElement.scrollWidth - innerWidth];
  });

export default {
  'on a tool page the header ends where the sheet does': async (t) => {
    const { page, assert } = t;
    for (const [width, side] of [[3440, 1112], [2560, 672], [1920, 352], [1280, 32], [390, 16]]) {
      await page.setViewportSize({ width, height: 1000 });
      await t.open('/count-words');
      const [left, right, bar, over] = await edges(page);
      assert.equal(Math.round(left), side, `at ${width} px the name starts ${side} px in`);
      assert.equal(Math.round(right), side, `at ${width} px Settings ends ${side} px in`);
      assert.equal(Math.round(bar), width, 'the bar runs the width');
      assert.equal(over, 0, 'no sideways scroll');
      if (width > 390) {
        const sheet = await page.evaluate(() => {
          const s = document.querySelector('main.sheet');
          return s.getBoundingClientRect().left + parseFloat(getComputedStyle(s).paddingLeft);
        });
        assert.equal(Math.round(sheet), side, `at ${width} px the sheet's content starts there too`);
      }
    }
    await page.screenshot({ path: 'test-results/header-1280.png', clip: { x: 0, y: 0, width: 1280, height: 120 } });
  },

  'the home and About too': async (t) => {
    const { page, assert } = t;
    await page.setViewportSize({ width: 3440, height: 1000 });
    for (const [path, side] of [['/', 1032], ['/about', 1192]]) {
      await t.open(path);
      const [left, right] = await edges(page);
      assert.equal(Math.round(left), side, `${path}: the name starts ${side} px in`);
      assert.equal(Math.round(right), side, `${path}: Settings ends ${side} px in`);
    }
  },
};
