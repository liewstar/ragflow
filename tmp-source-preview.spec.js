const { test, expect } = require('@playwright/test');

test('source preview renders pdf and streaming does not force scroll-to-bottom', async ({ page }) => {
  await page.goto('http://127.0.0.1:9223/login', { waitUntil: 'domcontentloaded' });

  const loginBtn = page.getByRole('button', { name: '登录' });
  if (await loginBtn.count()) {
    const email = page.locator('input[placeholder="you@example.com"]');
    if (await email.count()) {
      await email.fill('liewstar@126.com');
      await page.locator('input[placeholder="请输入密码"]').fill('liaoxin0328');
      await loginBtn.click();
    }
  }

  await page.waitForSelector('textarea', { timeout: 90000 });
  const input = page.locator('textarea').first();

  await input.fill('cgcore的api怎么用');
  await page.getByRole('button', { name: '发送' }).click();
  await page.waitForSelector('text=来源文档', { timeout: 180000 });

  const citation = page.locator('button').filter({ hasText: /^ID:\d+/ }).first();
  await citation.waitFor({ timeout: 120000 });
  await citation.click();

  await page.waitForSelector('[role="dialog"]', { timeout: 60000 });
  await page.waitForSelector('[data-role="pdf-canvas"]', { timeout: 60000 });

  await page.waitForFunction(() => {
    const c = document.querySelector('[data-role="pdf-canvas"]');
    return !!c && c.width > 400 && c.height > 400;
  }, { timeout: 90000 });

  const preview = await page.evaluate(() => {
    const c = document.querySelector('[data-role="pdf-canvas"]');
    return {
      w: c?.width || 0,
      h: c?.height || 0,
      highlightCount: document.querySelectorAll('[data-role="pdf-highlight-rect"]').length,
    };
  });

  expect(preview.w).toBeGreaterThan(400);
  expect(preview.h).toBeGreaterThan(400);

  await page.keyboard.press('Escape');

  await input.fill('请详细分点解释一下cgcore初始化和结束流程，并补充示例代码');
  await page.getByRole('button', { name: '发送' }).click();
  await page.waitForSelector('button:has-text("停止")', { timeout: 60000 });

  const scrollState = await page.evaluate(async () => {
    const containers = Array.from(document.querySelectorAll('section.overflow-auto'));
    const target = containers.find((el) => el.scrollHeight - el.clientHeight > 300 && el.querySelector('.markdown-body'));
    if (!target) return { found: false, before: -1, after: -1 };

    target.scrollTop = 0;
    const before = target.scrollTop;
    await new Promise((resolve) => setTimeout(resolve, 2200));
    const after = target.scrollTop;
    return { found: true, before, after };
  });

  expect(scrollState.found).toBeTruthy();
  expect(scrollState.after).toBeLessThan(80);

  const stopBtn = page.getByRole('button', { name: '停止' });
  if (await stopBtn.count()) {
    await stopBtn.first().click();
  }
});
