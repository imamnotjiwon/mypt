/**
 * app.json을 기반으로, GitHub Pages 웹 배포일 때만 /mypt baseUrl을 켭니다.
 * Expo Go(네이티브)와 Cursor 전시 배포(루트 호스팅)에서는 baseUrl을 끄세요.
 *
 * - GitHub Pages: EXPO_WEB_BASEURL=1 npm run predeploy
 * - 전시/번들 서버: npm run build (EXPO_WEB_BASEURL=0)
 */
module.exports = ({ config }) => {
  const usePagesBase =
    process.env.EXPO_WEB_BASEURL === '1' || process.env.EXPO_WEB_BASEURL === 'true';

  let apiUrl = config.expo?.extra?.apiUrl;
  try {
    // eslint-disable-next-line import/no-dynamic-require, global-require
    const published = require('./.api-publish/api-config.json');
    if (typeof published.apiUrl === 'string' && published.apiUrl) {
      apiUrl = published.apiUrl;
    }
  } catch {
    /* keep existing */
  }

  if (process.env.EXPO_PUBLIC_API_URL) {
    apiUrl = process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  }

  return {
    ...config,
    expo: {
      ...config.expo,
      scheme: 'mypt',
      extra: {
        ...config.expo?.extra,
        apiUrl,
      },
      ios: {
        ...config.expo?.ios,
        infoPlist: {
          ...config.expo?.ios?.infoPlist,
          NSMotionUsageDescription: '걸음 수 측정을 위해 동작 및 피트니스 데이터 접근이 필요합니다.',
        },
      },
      android: {
        ...config.expo?.android,
        package: config.expo?.android?.package || 'com.mypt.app',
      },
      experiments: usePagesBase ? { baseUrl: '/mypt' } : {},
    },
  };
};
