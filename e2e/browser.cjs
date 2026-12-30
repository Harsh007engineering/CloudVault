const { AxeBuilder } = require('@axe-core/playwright');
const { chromium } = require('@playwright/test');
const { MongoMemoryReplSet } = require('mongodb-memory-server-core');
const mongoose = require('mongoose');
const express = require('express');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { randomBytes } = require('node:crypto');
const assert = require('node:assert/strict');
async function run() {
  const db = await MongoMemoryReplSet.create({ binary: { version: '8.2.11' }, replSet: { count: 1 } });
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cv-test-'));
  let browser, server;
  try {
    const base = 'http://127.0.0.1:4178';
    Object.assign(process.env, {
      NODE_ENV: 'test',
      SESSION_SECRET: randomBytes(48).toString('hex'),
      MONGODB_URI: db.getUri('ui'),
      STORAGE_PROVIDER: 'local',
      LOCAL_STORAGE_PATH: dir,
      CLIENT_URL: base,
      TURNSTILE_SECRET_KEY: '',
      VITE_TURNSTILE_SITE_KEY: '',
    });
    await require('../server/src/config/db')();
    const app = require('../server/src/app');
    const root = path.resolve(__dirname, '../client/dist');
    app.use(express.static(root));
    app.get('/{*path}', (req, res) => res.sendFile(path.join(root, 'index.html')));
    server = app.listen(4178, '127.0.0.1');
    browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {});
    const errors = [];
    let checks = 0;
    for (const theme of process.env.CV_THEME ? [process.env.CV_THEME] : ['light', 'dark', 'xp']) {
      const context = await browser.newContext();
      const page = await context.newPage();
      page.setDefaultTimeout(6500);
      page.on('pageerror', (e) => {
        console.log('Script error', e.message.slice(0, 100));
        errors.push('script: ' + e.message.slice(0, 90));
      });
      await page.addInitScript((t) => localStorage.setItem('cloudvault-theme', t), theme);
      async function sizes(name) {
        await page.evaluate(() => document.fonts.ready);
        if (process.env.CV_AXE) {
          await page.evaluate(() =>
            Promise.allSettled(
              document
                .getAnimations()
                .filter((a) => a.effect?.getTiming().iterations !== Infinity)
                .map((a) => a.finished)
            )
          );
          const result = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze();
          const summary = result.violations.map(({ id, nodes }) => [
            id,
            nodes.length,
            nodes.slice(0, 5).map((n) => [n.target, n.any[0]?.data?.contrastRatio]),
          ]);
          if (summary.length) errors.push(theme + ' ' + name + ' ' + JSON.stringify(summary));
        }
        for (const width of [320, 375, 768, 1024, 1440]) {
          await page.setViewportSize({ width, height: width < 500 ? 690 : 900 });
          await page.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          );
          const overflow = await page.evaluate(() => {
            const diff = document.documentElement.scrollWidth - innerWidth;
            const dlg = document.querySelector('[role=dialog]');
            return [diff, dlg ? dlg.scrollWidth - dlg.clientWidth : 0];
          });
          if (
            ['home', '/shared', '/login', '/forgot-password', '/signup', '/dashboard'].includes(name)
          ) {
            const validBrand = await page.evaluate(async () => {
              const icon = document.querySelector('link[rel="icon"]');
              const mark = document.querySelector('img[src="/cloudvault.svg"]');
              if (!mark || icon?.href !== mark.src) return false;
              await mark.decode();
              const logo = (mark.closest('.cv-brand') || mark).getBoundingClientRect();
              const themes = document
                .querySelector('[aria-label="Theme switcher"]')
                .getBoundingClientRect();
              return (
                logo.width > 0 &&
                (logo.right <= themes.left ||
                  logo.left >= themes.right ||
                  logo.bottom <= themes.top ||
                  logo.top >= themes.bottom)
              );
            });
            if (!validBrand) errors.push([theme, name, width, 'missing or obscured logo'].join(' '));
          }
          checks++;
          if (overflow.some((n) => n > 1)) {
            const info = await page.evaluate(
              () =>
                [...document.querySelectorAll('body *')].find(
                  (e) => e.getBoundingClientRect().right > innerWidth + 2
                )?.className
            );
            errors.push([theme, name, width, overflow, String(info).slice(0, 48)].join(' '));
          }
          if (process.env.CV_SNAP && ['home', 'dashboard'].includes(name) && [320, 1440].includes(width))
            await page.screenshot({ path: '.local/' + name + theme + width + '.png' });
        }
      }
      for (const route of ['/', '/shared', '/login', '/forgot-password', '/signup']) {
        await page.goto(base + route);
        await page
          .locator(route === '/' ? '#demo' : 'form')
          .first()
          .waitFor();
        await sizes(route === '/' ? 'home' : route);
      }
      const username = 'lab_' + theme;
      const password = randomBytes(14).toString('hex');
      const inputs = page.locator('form input:not([type=checkbox])');
      await inputs.nth(0).fill(username);
      await inputs.nth(1).fill(password);
      await inputs.nth(2).fill(password);
      await page.locator('form button[type=submit]').first().click();
      const dialog = page.getByRole('dialog');
      await dialog.waitFor();
      await sizes('recovery');
      await dialog.locator('input[type=checkbox]').check();
      await dialog.locator('button').last().click();
      await page.waitForURL('**/dashboard');
      await require('../server/src/models/User').updateOne({ username }, { role: 'admin' });
      for (const route of ['/settings', '/security', '/admin', '/dashboard']) {
        await page.goto(base + route);
        await page
          .locator('input, .cv-panel, .xp-window,.xp-window-dialog,.xp-table')
          .first()
          .waitFor()
          .catch((e) => {
            console.log(route, errors);
            throw e;
          });
        await page.waitForTimeout(150);
        await sizes(route);
        if (route === '/security') {
          await page.getByRole('button', { name: 'Delete account', exact: true }).click();
          await sizes('account deletion');
          await page.keyboard.press('Escape');
        }
        if (route === '/admin') {
          await page
            .getByTitle(/Adjust.*Quota/)
            .first()
            .click();
          await sizes('admin quota');
          await page.keyboard.press('Escape');
        }
      }
      const button = (name) => page.getByRole('button', { name, exact: true }).last();
      const esc = async () => {
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'detached' });
      };
      await page
        .getByTitle(/Log Off CloudVault|Sign out securely/)
        .first()
        .click();
      await sizes('sign out');
      await esc();
      await button('New folder').click();
      await sizes('new folder');
      await page.getByLabel('Folder name').fill('Semester');
      await button('Create').click();
      await button('Semester').waitFor();
      await page.getByLabel('Manage Semester').click();
      await sizes('manage folder');
      await esc();
      await button('Upload').click();
      await page.locator('input[type=file]').setInputFiles({
        name: 'example.html',
        mimeType: 'text/html',
        buffer: Buffer.from('<strong>Sample text</strong>'),
      });
      await sizes('upload');
      await button('Upload files').click();
      await page.getByText(/Saved ·/).waitFor();
      await button('Close').click();
      await page.getByLabel('Actions for example.html').waitFor();
      await sizes('dashboard');
      await page.getByLabel('Actions for example.html').click();
      if (theme === 'xp') {
        await page.getByText('Move or share…').click();
        await button('Properties').click();
        await sizes('properties');
        await esc();
        await page.getByLabel('Actions for example.html').click();
        await page.getByText('Move or share…').click();
      }
      await sizes('actions');
      await button('Rename').click();
      await sizes('rename');
      await esc();
      await page.getByLabel('Select example.html').check();
      const downloaded = page.waitForEvent('download');
      await button('Download ZIP').click();
      const zip = await downloaded;
      assert.equal(zip.suggestedFilename(), 'CloudVault.zip');
      assert.equal(await zip.failure(), null);
      const archive = require('fflate').unzipSync(await fs.readFile(await zip.path()));
      assert.equal(Buffer.from(Object.values(archive)[0]).toString(), '<strong>Sample text</strong>');
      await zip.delete();
      await page.getByLabel('Actions for example.html').waitFor();

      await page.getByText('example.html', { exact: true }).first().click();
      await dialog.locator('pre').waitFor();
      assert.equal(await dialog.locator('pre').textContent(), '<strong>Sample text</strong>');
      await sizes('preview');
      await button('Share').click();
      await sizes('share');
      await button('Create link').click();
      await page.getByLabel('Share link', { exact: true }).waitFor();
      await esc();
      await page.keyboard.press('Control+k');
      await sizes('palette');
      await esc();
      await page.getByLabel('Select example.html').check();
      await page.keyboard.press('Delete');
      await dialog.waitFor();
      await sizes('delete');
      await button(theme === 'xp' ? 'Move to Recycle Bin' : 'Move to Trash').click();
      await button(theme === 'xp' ? 'Recycle Bin' : 'Trash').click();
      await page.getByText(/days left/).waitFor();
      await sizes('trash');
      await button(theme === 'xp' ? 'Empty Recycle Bin' : 'Empty Trash').click();
      await sizes('empty trash');
      await esc();
      await context.close();
      console.log(
        theme,
        checks,
        'checks',
        errors.filter((s) => s.startsWith(theme))
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server?.close();
    await require('../server/src/config/session').store?.close();
    await mongoose.disconnect();
    await db.stop();
    await fs.rm(dir, { recursive: true, force: true });
  }
}
run().catch((e) => {
  console.error(
    e.message.split('Call log:')[0].slice(0, 160),
    e.stack
      .split('\n')
      .filter((s) => s.includes('browser.cjs'))
      .slice(-2)
  );
  process.exitCode = 1;
});
