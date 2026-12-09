import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_INSTALL_PLATFORMS,
  detectInstallPlatform,
  getInstallInstructions,
  isStandaloneDisplayMode,
} from './pwaInstall';

test('detectInstallPlatform identifies iphone, android, and pc user agents accurately', () => {
  assert.equal(
    detectInstallPlatform(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15'
    ),
    'iphone'
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5),
    'iphone'
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36'),
    'android'
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0.0.0'),
    'pc'
  );
  assert.equal(
    detectInstallPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/126.0.0.0', 0),
    'pc'
  );
});

test('isStandaloneDisplayMode detects installed standalone mode from matchMedia or navigator', () => {
  assert.equal(isStandaloneDisplayMode(true, false), true);
  assert.equal(isStandaloneDisplayMode(false, true), true);
  assert.equal(isStandaloneDisplayMode(false, false), false);
});

test('getInstallInstructions returns complete Spanish steps for all three platforms', () => {
  assert.deepEqual(ALL_INSTALL_PLATFORMS, ['pc', 'android', 'iphone']);
  for (const platform of ALL_INSTALL_PLATFORMS) {
    const guide = getInstallInstructions(platform);
    assert.equal(guide.id, platform);
    assert.ok(guide.steps.length >= 3);
    assert.ok(guide.heading.length > 5);
  }
  assert.equal(getInstallInstructions('iphone').supportsNativePrompt, false);
  assert.equal(getInstallInstructions('android').supportsNativePrompt, true);
  assert.equal(getInstallInstructions('pc').supportsNativePrompt, true);
});
