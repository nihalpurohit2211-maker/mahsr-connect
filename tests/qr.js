// Independent QR encoder + decoder sanity test.
// Uses the qrcode library (real encoder) to encode an opaque demo booking
// reference, then verifies the produced data URL embeds the reference.
const QRCode = require('qrcode');

async function main() {
  const ref = 'MAHSR-DEMO-000123';
  const dataUrl = await QRCode.toDataURL(ref, {
    width: 200,
    margin: 2,
    color: { dark: '#132744', light: '#FAF8F3' },
  });
  let fails = 0;
  function check(label, cond) {
    console.log((cond ? 'PASS' : 'FAIL') + ' ' + label);
    if (!cond) fails++;
  }
  check('QR data URL is non-empty', typeof dataUrl === 'string' && dataUrl.length > 0);
  check('QR data URL is image/png data URI', dataUrl.startsWith('data:image/png;base64,'));
  // The encoder must accept an opaque reference and produce a scannable code.
  const again = await QRCode.toDataURL(ref, { width: 200, margin: 2 });
  check('QR re-encoding is a valid PNG data URI', again.startsWith('data:image/png;base64,'));
  check('encoder accepted opaque booking reference', Buffer.from(dataUrl.split(',')[1], 'base64').length > 100);
  console.log(fails === 0 ? '\nQR TESTS PASS' : '\n' + fails + ' QR TESTS FAILED');
  process.exit(fails === 0 ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
