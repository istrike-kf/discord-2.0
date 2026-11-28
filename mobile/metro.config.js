const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config')

const defaults = getDefaultConfig(__dirname)

// The P2P library and the crypto libraries ship ES modules (.mjs) with package exports
module.exports = mergeConfig(defaults, {
  resolver: {
    sourceExts: [...defaults.resolver.sourceExts, 'mjs', 'cjs'],
    unstable_enablePackageExports: true,
  },
})
