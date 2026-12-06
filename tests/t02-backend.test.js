const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

process.env.MAHSR_DB_PATH = path.join(os.tmpdir(), 'mahsr-test-t02-' + process.pid + '.sqlite');
['', '-wal', '-shm'].forEach((suffix) => {
  try { fs.unlinkSync(process.env.MAHSR_DB_PATH + suffix); } catch (_) {}
});

const { computeConvenienceScore, normalizeAccessibilityProfile } = require('../server/convenience');
const { ready } = require('../server.js');

function reqRaw(p, m, rawBody, headers = {}) {
  return new Promise((res, rej) => {
    const r = http.request(
      { host: '127.0.0.1', port: 3000, path: p, method: m, headers, agent: false },
      (s) => {
        let d = '';
        s.on('data', (c) => (d += c));
        s.on('end', () => res({ status: s.statusCode, body: d }));
      }
    );
    r.on('error', rej);
    if (rawBody !== undefined) r.write(rawBody);
    r.end();
  });
}

function req(p, m, b) {
  return reqRaw(
    p,
    m,
    b !== undefined ? JSON.stringify(b) : undefined,
    b !== undefined ? { 'Content-Type': 'application/json' } : {}
  );
}

let fails = 0;
function check(label, cond, extra) {
  console.log((cond ? 'PASS' : 'FAIL') + ' ' + label + (extra ? ' :: ' + extra : ''));
  if (!cond) fails++;
}

(async () => {
  // 1. Unit tests for Convenience Score v1
  const baseDirect = computeConvenienceScore({
    changes: 0,
    walkingMinutes: 0,
    waitMinutes: 0,
    stairsCount: 0,
    wheelchairAccessible: true,
  });
  check('convenience direct bounds 0..100', baseDirect.score === 100 && baseDirect.status === 'complete', String(baseDirect.score));

  const oneChange = computeConvenienceScore({
    changes: 1,
    walkingMinutes: 6,
    waitMinutes: 20,
    stairsCount: 2,
    wheelchairAccessible: true,
  });
  check('convenience monotonic penalty', oneChange.score >= 0 && oneChange.score < baseDirect.score, `${oneChange.score} < ${baseDirect.score}`);

  const deterministicCopy = computeConvenienceScore({
    changes: 1,
    walkingMinutes: 6,
    waitMinutes: 20,
    stairsCount: 2,
    wheelchairAccessible: true,
  });
  check('convenience deterministic equal inputs', oneChange.score === deterministicCopy.score && JSON.stringify(oneChange.factors) === JSON.stringify(deterministicCopy.factors));

  const missingWait = computeConvenienceScore({
    changes: 1,
    walkingMinutes: 6,
    waitMinutes: null,
    stairsCount: 0,
    wheelchairAccessible: true,
  });
  check('missing factor not artificial 100 & partial status', missingWait.factors.waitScore === null && missingWait.status === 'partial' && missingWait.score !== null);

  const allMissing = computeConvenienceScore({});
  check('all missing -> unknown status & null score', allMissing.status === 'unknown' && allMissing.score === null);

  const liftClosedIneligible = computeConvenienceScore(
    { changes: 0, walkingMinutes: 4, waitMinutes: 0, stairsCount: 0, liftClosed: true },
    { stepFreeRequired: true }
  );
  check('hard constraint stepFree + liftClosed -> ineligible', liftClosedIneligible.status === 'ineligible' && liftClosedIneligible.score === null && liftClosedIneligible.unmetRequirements.includes('stepFreeRequired'));

  const extraBufIneligible = computeConvenienceScore(
    { changes: 1, walkingMinutes: 6, waitMinutes: 15, stairsCount: 0, minInterchangeMinutes: 12 },
    { extraTransferMinutes: 10 }
  );
  check('extraTransferMinutes unmet -> ineligible', extraBufIneligible.status === 'ineligible' && extraBufIneligible.unmetRequirements.includes('extraTransferMinutes'));

  const mobilityWeights = computeConvenienceScore(
    { changes: 0, walkingMinutes: 5, waitMinutes: 0, stairsCount: 0 },
    { limitedMobility: true }
  );
  const wSum = mobilityWeights.weights.change + mobilityWeights.weights.walk + mobilityWeights.weights.wait + mobilityWeights.weights.stairs;
  check('profile-aware weights normalize to 1', Math.abs(wSum - 1) < 0.002, String(wSum));
  check('mobility profile increases stairs weight', mobilityWeights.weights.stairs > baseDirect.weights.stairs);

  const normProfile = normalizeAccessibilityProfile({ extraTransferMinutes: 999, seatPreference: 'WINDOW' });
  check('profile bounds extraTransferMinutes <= 60', normProfile.extraTransferMinutes === 60 && normProfile.seatPreference === 'window');

  await ready;
  await new Promise((r) => setTimeout(r, 150));

  // 2. Calendar API
  const calRes = await req('/api/calendar', 'GET');
  check('calendar 200', calRes.status === 200);
  const cal = JSON.parse(calRes.body);
  check('calendar 61 days', cal.daysCount === 61 && Array.isArray(cal.dates) && cal.dates.length === 61, String(cal.daysCount));
  check('calendar start/end', cal.start === '2027-01-28' && cal.end === '2027-03-29' && cal.defaultDate === '2027-01-29');

  // 3. Search API: additive convenience + invalid input 400
  const searchRes = await req('/api/search?from=BSR&to=ADI&mode=both&party=1', 'GET');
  check('search 200', searchRes.status === 200);
  const searchJson = JSON.parse(searchRes.body);
  check(
    'search journeys include convenience & effortBreakdown',
    searchJson.journeys.length > 0 &&
      searchJson.journeys.every((j) => j.effortBreakdown && j.convenience && typeof j.convenience.score === 'number' && j.convenience.formulaVersion === 'v1')
  );

  const badParty = await req('/api/search?from=BSR&to=ADI&party=99', 'GET');
  check('invalid party returns 400', badParty.status === 400);
  const badJson = await reqRaw('/api/offers/validate', 'POST', '{bad-json', { 'Content-Type': 'application/json' });
  check('malformed JSON returns 400 not 500', badJson.status === 400 && !badJson.body.includes('SyntaxError'));

  // Create a real booking for trip-scoped tests
  const holdRes = await req('/api/holds', 'POST', {
    journeyId: 'H1',
    revision: 1,
    ownerSession: 't02_sess',
    date: '2027-01-29',
    seats: [
      { serviceId: 'H1', segmentIndex: 0, coach: 'C1', seat: '11A', classId: 'CC' },
      { serviceId: 'H1', segmentIndex: 1, coach: 'C1', seat: '11A', classId: 'CC' },
    ],
  });
  check('hold created', holdRes.status === 200);
  const hold = JSON.parse(holdRes.body);

  const bkRes = await req('/api/bookings', 'POST', {
    holdId: hold.holdId,
    ownerSession: 't02_sess',
    passengers: [{ name: 'T02 Tester' }],
    idempotencyKey: 't02-bk-1',
  });
  check('booking created', bkRes.status === 200);
  const tripId = JSON.parse(bkRes.body).bookingId;

  // 4. Alerts preferences + masking + simulated SMS + rate limit
  const badPhone = await req(`/api/trips/${tripId}/alerts/preferences`, 'POST', {
    consent: true,
    phone: '12345',
    eventTypes: ['platform_change'],
  });
  check('invalid phone returns 400', badPhone.status === 400);

  const noConsent = await req(`/api/trips/${tripId}/alerts/preferences`, 'POST', {
    consent: false,
    phone: '+919876543210',
  });
  check('phone without consent returns 400', noConsent.status === 400);

  const goodPrefs = await req(`/api/trips/${tripId}/alerts/preferences`, 'POST', {
    consent: true,
    phone: '9876543210',
    eventTypes: ['platform_change', 'delay_minutes'],
  });
  check('valid phone prefs saved 200', goodPrefs.status === 200);
  const prefsJson = JSON.parse(goodPrefs.body);
  check('phone masked & raw number not exposed', prefsJson.maskedPhone && prefsJson.maskedPhone.endsWith('3210') && !goodPrefs.body.includes('9876543210'));
  check('simulated SMS log recorded', Array.isArray(prefsJson.smsLog) && prefsJson.smsLog.length >= 1);

  const evRes = await req('/api/demo/events', 'POST', {
    tripId,
    type: 'platform_change',
    current: '2',
    previous: '1',
    eventId: 't02-ev-1',
  });
  check('demo event triggers 200', evRes.status === 200);
  const prefsAfterEv = JSON.parse((await req(`/api/trips/${tripId}/alerts/preferences`, 'GET')).body);
  check(
    'demo event appended simulated SMS',
    prefsAfterEv.smsLog.some(
      (s) => s.eventId === 't02-ev-1' && (s.status === 'simulated_sent' || s.status === 'whatsapp_dispatched')
    )
  );

  // 5. Family Share: create, read-only minimal itinerary, revoke
  const shareCreate = await req(`/api/trips/${tripId}/share`, 'POST', { ttlHours: 12 });
  check('share created 201', shareCreate.status === 201);
  const shareObj = JSON.parse(shareCreate.body);
  const sharedViewRes = await req(`/api/shared/${shareObj.token}`, 'GET');
  check('shared view 200', sharedViewRes.status === 200);
  const sharedView = JSON.parse(sharedViewRes.body);
  check(
    'shared view minimal without secrets/phone/PII',
    sharedView.readOnly === true &&
      sharedView.tripId === tripId &&
      !sharedView.hmacSignature &&
      !sharedView.qrData &&
      !sharedView.passengers &&
      !sharedView.maskedPhone
  );

  const shareRevoke = await req(`/api/trips/${tripId}/share?token=${shareObj.token}`, 'DELETE');
  check('share revoked 200', shareRevoke.status === 200 && JSON.parse(shareRevoke.body).revokedCount === 1);
  const sharedAfterRevoke = await req(`/api/shared/${shareObj.token}`, 'GET');
  check('shared view after revoke returns 410', sharedAfterRevoke.status === 410);

  // 6. Disruption alternatives
  const altRes = await req(`/api/trips/${tripId}/alternatives`, 'POST', { reason: 'delay', stepFreeRequired: true });
  check('alternatives 200', altRes.status === 200);
  const altJson = JSON.parse(altRes.body);
  check('alternatives planningOnly & non-empty', altJson.candidates.length > 0 && altJson.candidates.every((c) => c.planningOnly === true && c.autoRebooked === false && c.convenience));
  const badAlt = await req(`/api/trips/${tripId}/alternatives`, 'POST', { extraTransferMinutes: -5 });
  check('invalid alternatives input returns 400', badAlt.status === 400);

  // 7. Passenger services: catalog, meal, unavailable meal, insurance opt-in & remove, assistance, lost_found
  const svcCatalogRes = await req(`/api/trips/${tripId}/services`, 'GET');
  check('services catalog 200', svcCatalogRes.status === 200);
  const svcCatalog = JSON.parse(svcCatalogRes.body);
  check('services catalog has meals, insurance, luggage, localTransport', svcCatalog.catalog.meals.length >= 4 && svcCatalog.catalog.insurance.defaultChecked === false && svcCatalog.catalog.localTransport.outsideRailPayment === true);

  const badMeal = await req(`/api/trips/${tripId}/services`, 'POST', {
    serviceType: 'meal',
    items: [{ itemId: 'MEAL_EC_GOURMET', quantity: 1 }],
  });
  check('unavailable meal item returns 400', badMeal.status === 400);

  const mealOrderRes = await req(`/api/trips/${tripId}/services`, 'POST', {
    serviceType: 'meal',
    idempotencyKey: 't02-meal-1',
    items: [{ itemId: 'MEAL_VEG_THALI', quantity: 2 }],
  });
  check('meal order created 201 with server price', mealOrderRes.status === 201 && JSON.parse(mealOrderRes.body).totalInr === 440);

  const mealRetry = await req(`/api/trips/${tripId}/services`, 'POST', {
    serviceType: 'meal',
    idempotencyKey: 't02-meal-1',
    items: [{ itemId: 'MEAL_VEG_THALI', quantity: 2 }],
  });
  check('meal order idempotent retry', mealRetry.status === 200 && JSON.parse(mealRetry.body).retried === true);

  const insRes = await req(`/api/trips/${tripId}/services`, 'POST', { serviceType: 'insurance', optIn: true });
  check('insurance opt-in 201', insRes.status === 201);
  const insId = JSON.parse(insRes.body).id;
  const insRemove = await req(`/api/trips/${tripId}/services`, 'PATCH', { serviceId: insId, action: 'remove' });
  check('insurance removed via PATCH', insRemove.status === 200 && JSON.parse(insRemove.body).status === 'removed');

  const assistRes = await req(`/api/trips/${tripId}/services`, 'POST', { serviceType: 'assistance', assistanceType: 'boarding', notes: 'Need ramp' });
  check('assistance local demo 201', assistRes.status === 201 && JSON.parse(assistRes.body).payload.dispatchedToStation === false);

  const lfRes = await req(`/api/trips/${tripId}/services`, 'POST', { serviceType: 'lost_found', itemDescription: 'Blue umbrella', location: 'BSR concourse' });
  check('lost_found 201', lfRes.status === 201);

  // 8. Offers validation
  const offerOk = await req('/api/offers/validate', 'POST', { code: 'MAHSR10', bookingId: tripId, apply: true });
  const offerOkJson = JSON.parse(offerOk.body);
  check('MAHSR10 valid 10% off 1200 = 120', offerOk.status === 200 && offerOkJson.valid === true && offerOkJson.discountInr === 120 && offerOkJson.finalFareInr === 1080);

  const offerReuse = await req('/api/offers/validate', 'POST', { code: 'MAHSR10', bookingId: tripId });
  check('MAHSR10 one-use per booking enforced', offerReuse.status === 200 && JSON.parse(offerReuse.body).valid === false && JSON.parse(offerReuse.body).reason === 'already_used');

  const offerExpired = await req('/api/offers/validate', 'POST', { code: 'EXPIRED20', fareInr: 1000 });
  check('EXPIRED20 rejected', offerExpired.status === 200 && JSON.parse(offerExpired.body).valid === false && JSON.parse(offerExpired.body).reason === 'expired');

  // 9. Support cases
  const caseRes = await req('/api/support/cases', 'POST', { category: 'complaint', bookingId: tripId, stationCode: 'BSR', description: 'Signage unclear at gate' });
  check('support case created 201', caseRes.status === 201 && JSON.parse(caseRes.body).officialLinks.helpline === '139');
  const caseList = await req(`/api/support/cases?bookingId=${tripId}`, 'GET');
  check('support case listed for booking', caseList.status === 200 && JSON.parse(caseList.body).count === 1);
  const badCase = await req('/api/support/cases', 'POST', { category: 'invalid_cat', description: 'hi' });
  check('invalid support category returns 400', badCase.status === 400);

  // 10. WhatsApp Sandbox status, OTP send/verify & demo reset
  const waStatus = await req('/api/whatsapp/status', 'GET');
  check(
    'whatsapp status 200',
    waStatus.status === 200 && ['simulated', 'twilio-whatsapp'].includes(JSON.parse(waStatus.body).provider)
  );
  const otpBadPhone = await req('/api/auth/otp/send', 'POST', { phone: '123' });
  check('otp send invalid phone 400', otpBadPhone.status === 400);
  const otpSend = await req('/api/auth/otp/send', 'POST', { phone: '+919876543210' });
  const otpSendJson = JSON.parse(otpSend.body);
  check('otp send 200 with demoOtp', otpSend.status === 200 && otpSendJson.ok === true && /^\d{6}$/.test(otpSendJson.demoOtp || ''));
  const otpWrong = await req('/api/auth/otp/verify', 'POST', { phone: '+919876543210', code: '000000' });
  check('otp wrong code rejected 401', otpWrong.status === 401 || otpSendJson.demoOtp === '000000');
  const otpOk = await req('/api/auth/otp/verify', 'POST', { phone: '+919876543210', code: otpSendJson.demoOtp });
  check('otp verify 200', otpOk.status === 200 && JSON.parse(otpOk.body).verified === true);
  const resetRes = await req('/api/demo/reset', 'POST', {});
  check('demo reset 200', resetRes.status === 200 && JSON.parse(resetRes.body).ok === true);

  console.log(`\nT02 backend tests: ${fails === 0 ? 'ALL PASS' : fails + ' FAILED'}`);
  process.exit(fails === 0 ? 0 : 1);
})();
