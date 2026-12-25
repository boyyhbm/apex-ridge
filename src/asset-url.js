export const assetURL = (file) =>
  window.apexAssets?.[file] ||
  'assets/' + file + (window.apexDigests?.[file] ? '?v=' + window.apexDigests[file] : '')
