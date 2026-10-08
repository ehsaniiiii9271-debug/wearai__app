const assert = require('assert');

try {
  const { generateDownloadToken, buildSellerDownloadPage } = require('./lib/seller-download');
  assert.strictEqual(typeof generateDownloadToken, 'function');
  assert.strictEqual(typeof buildSellerDownloadPage, 'function');
  const token = generateDownloadToken('pk_live_test_123');
  assert.ok(token.length > 16);
  console.log('seller-download helper ok');
  process.exit(0);
} catch (error) {
  console.error('seller-download helper test failed:', error.message);
  process.exit(1);
}
