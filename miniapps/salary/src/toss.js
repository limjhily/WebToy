// 토스 앱 기능(공유, 배너 광고) 연결. 토스 앱 밖(일반 브라우저)에서는 조용히 대체 동작을 합니다.
import { Ads, Share } from '@apps-in-toss/web-framework';
import { APP_NAME, AD_BANNER_ID } from './config.js';

const inToss = typeof window !== 'undefined' && window.ReactNativeWebView != null;

// 결과 공유: 토스 공유 링크(intoss://) + 공유 시트. 실패하면 클립보드 복사.
export async function shareResult(text) {
  if (inToss) {
    try {
      const link = await Share.createLink({ path: `intoss://${APP_NAME}` });
      await Share.sendMessage({ message: `${text}\n${link}` });
      return 'shared';
    } catch (e) { /* 아래 대체 동작으로 */ }
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch (e) { return 'failed'; }
}

// 배너 광고: ID가 있고 토스 앱이 지원할 때만 붙입니다. 광고가 없거나 실패해도 화면은 그대로 동작합니다.
export function mountBanner(el) {
  if (!AD_BANNER_ID || !inToss) return;
  try {
    if (!Ads.attachBanner.isSupported()) return;
    const hide = () => { el.hidden = true; };
    Ads.initializeBanner({
      callbacks: {
        onInitialized: () => {
          el.hidden = false;
          Ads.attachBanner(AD_BANNER_ID, el, { theme: 'light', variant: 'card', callbacks: { onNoFill: hide, onAdFailedToRender: hide } });
        },
        onInitializationFailed: hide,
      },
    });
  } catch (e) { el.hidden = true; }
}
