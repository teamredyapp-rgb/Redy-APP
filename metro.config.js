const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The 3D body model (assets/models/body.glb) ships as an asset
config.resolver.assetExts.push('glb');

// Always load three's ES build. Its CommonJS build, which @react-three/fiber asks for,
// calls process.emitWarning on load and that does not exist on a phone.
const three = path.join(__dirname, 'node_modules/three/build/three.module.js');
config.resolver.resolveRequest = (context, moduleName, platform) =>
  moduleName === 'three'
    ? { type: 'sourceFile', filePath: three }
    : context.resolveRequest(context, moduleName, platform);

module.exports = config;
