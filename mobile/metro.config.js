const { getDefaultConfig } = require('expo/metro-config');

require('./scripts/bundle-map.cjs');

module.exports = getDefaultConfig(__dirname);
