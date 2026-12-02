module.exports = function (api) {
  // 운영 빌드에서는 console.log 를 번들에서 뺀다 (전화번호, 세션 같은 값이 기기 로그에 남지 않게).
  // 오류 추적용 error, warn 은 남긴다.
  const isProd = api.env("production");
  api.cache.using(() => isProd);
  return {
    presets: ["babel-preset-expo"],
    plugins: [
      [
        "transform-inline-environment-variables",
        {
          include: ["TAMAGUI_TARGET", "EXPO_ROUTER_APP_ROOT"],
        },
      ],
      [
        "@tamagui/babel-plugin",
        {
          components: ["tamagui"],
          config: "./tamagui.config.ts",
          logTimings: true,
        },
      ],
      ...(isProd ? [["transform-remove-console", { exclude: ["error", "warn"] }]] : []),
      "react-native-reanimated/plugin",
    ],
  };
};
