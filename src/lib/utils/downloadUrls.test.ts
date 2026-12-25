import { describe, expect, it } from 'vitest';
import {
  getOfflineAndroidDownloadUrl,
  getOfflineIosDownloadUrl,
} from './downloadUrls';

describe('upstream download links for fork versions', () => {
  it('resolves Android and iOS assets with the upstream baseline version', () => {
    expect(getOfflineAndroidDownloadUrl('1.7.6-fabianfork.1')).toBe(
      'https://gh-proxy.org/https://github.com/chuthree/brew-guide/releases/download/v1.7.6/BrewGuide_1.7.6_android.apk'
    );
    expect(getOfflineIosDownloadUrl('1.7.6-fabianfork.1')).toBe(
      'https://gh-proxy.org/https://github.com/chuthree/brew-guide/releases/download/v1.7.6/BrewGuide_1.7.6_ios.ipa'
    );
  });
});
