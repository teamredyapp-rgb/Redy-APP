module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // react-native-reanimated/plugin must be listed last so it can compile
    // useAnimatedStyle / useAnimatedProps callbacks as worklets.
    plugins: ['react-native-reanimated/plugin'],
  };
};
