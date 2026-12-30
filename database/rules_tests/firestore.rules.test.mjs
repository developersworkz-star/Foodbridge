// Run with the emulator (needs Java + firebase-tools):
//   cd database/rules_tests && npm install
//   cd ../.. && firebase emulators:exec --only firestore "npm --prefix database/rules_tests test"
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs, serverTimestamp, Timestamp } from 'firebase/firestore';

let env;
const inHours = (h) => Timestamp.fromMillis(Date.now() + h * 3600 * 1000);

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'foodbridge-rules-test',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(async () => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/donor1'), { role: 'donor', name: 'D', status: 'active', phone: '123' });
    await setDoc(doc(db, 'users/ngo1'), { role: 'ngo', name: 'N', status: 'active' });
    await setDoc(doc(db, 'businesses/donor1'), { name: 'Spice', type: 'restaurant', verification_status: 'approved' });
    await setDoc(doc(db, 'businesses/donor1/private/details'), { address: '12 MG Road', city: 'Vijayawada' });
    await setDoc(doc(db, 'ngos/ngo1'), { name: 'Hope', description: '', categories_accepted: [], verification_status: 'approved', requests_accepted: 0 });
    await setDoc(doc(db, 'volunteers/vol1'), { availability: [], service_area: '', vehicle: '' });
    await setDoc(doc(db, 'food_listings/live'), { donor_id: 'donor1', status: 'available', quantity_reserved: 0, expiry_time: inHours(5), name: 'Rice' });
    await setDoc(doc(db, 'food_listings/old'), { donor_id: 'donor1', status: 'available', quantity_reserved: 0, expiry_time: Timestamp.fromMillis(Date.now() - 3600 * 1000), name: 'Old' });
    await setDoc(doc(db, 'food_listings/removed'), { donor_id: 'donor1', status: 'removed', expiry_time: inHours(5), name: 'Bad' });
    await setDoc(doc(db, 'food_listings/live/private/pickup'), { address: '12 MG Road' });
    await setDoc(doc(db, 'food_listings/live/media/main'), { data: 'data:image/webp;base64,AAAA' });
    await setDoc(doc(db, 'food_requests/r1'), { requester_id: 'ngo1', donor_id: 'donor1', status: 'pending' });
    await setDoc(doc(db, 'pickup_assignments/open1'), { status: 'open', participants: ['donor1', 'ngo1'] });
    await setDoc(doc(db, 'pickup_assignments/taken1'), { status: 'assigned', participants: ['donor1', 'ngo1', 'vol1'] });
    await setDoc(doc(db, 'delivery_tracking/t1'), { participants: ['donor1', 'ngo1'], events: [] });
    await setDoc(doc(db, 'impact_records/i1'), { donor_id: 'donor1', ngo_id: 'ngo1', kg: 5 });
    await setDoc(doc(db, 'reports/rep1'), { reporter_id: 'c1', status: 'open', details: 'x' });
    await setDoc(doc(db, 'restaurant_history/h1'), { owner_id: 'donor1', meals_prepared: 100 });
    await setDoc(doc(db, 'admin_actions/a1'), { admin_id: 'admin1', action: 'x' });
    await setDoc(doc(db, 'model_training_metadata/m1'), { version: 1 });
    await setDoc(doc(db, 'notifications/n1'), { user_id: 'ngo1', read: false, title: 'Hi' });
  });
});

const ctx = (uid, role, verified = true) => env.authenticatedContext(uid, { role, verified }).firestore();
const donor = () => ctx('donor1', 'donor');
const donor2 = () => ctx('donor2', 'donor');
const ngo = () => ctx('ngo1', 'ngo');
const ngo2 = () => ctx('ngo2', 'ngo');
const consumer = () => ctx('c1', 'consumer');
const vol = () => ctx('vol1', 'volunteer');
const vol2 = () => ctx('vol2', 'volunteer');
const admin = () => ctx('admin1', 'admin');
const anon = () => env.unauthenticatedContext().firestore();

// ------------------------------------------------------------------ users
test('users: cannot escalate own role, status or verification', async () => {
  for (const patch of [{ role: 'admin' }, { status: 'suspended' }, { verified: true }, { verification_status: 'approved' }])
    await assertFails(updateDoc(doc(donor(), 'users/donor1'), patch));
  await assertSucceeds(updateDoc(doc(donor(), 'users/donor1'), { name: 'New name' }));
});
test('users: field limits are enforced', async () => {
  await assertFails(updateDoc(doc(donor(), 'users/donor1'), { fcm_tokens: Array(11).fill('t') }));
  await assertSucceeds(updateDoc(doc(donor(), 'users/donor1'), { fcm_tokens: ['t1', 't2'] }));
  await assertFails(updateDoc(doc(donor(), 'users/donor1'), { phone: '1'.repeat(21) }));
  await assertFails(updateDoc(doc(donor(), 'users/donor1'), { name: '' }));
});
test('users: nobody reads or creates other profiles', async () => {
  await assertFails(getDoc(doc(ngo(), 'users/donor1')));
  await assertSucceeds(getDoc(doc(admin(), 'users/donor1')));
  await assertFails(setDoc(doc(consumer(), 'users/c1'), { role: 'admin', name: 'x' }));
  await assertFails(deleteDoc(doc(donor(), 'users/donor1')));
});

// ------------------------------------------------------------------ listings: the backend is the only writer
test('listings: unauthenticated users cannot read', async () => {
  await assertFails(getDoc(doc(anon(), 'food_listings/live')));
});
test('listings: signed-in users see live listings, not expired or removed ones', async () => {
  await assertSucceeds(getDoc(doc(ngo(), 'food_listings/live')));
  await assertFails(getDoc(doc(ngo(), 'food_listings/old')));
  await assertFails(getDoc(doc(ngo(), 'food_listings/removed')));
  await assertSucceeds(getDoc(doc(donor(), 'food_listings/removed')));   // the owner can still see why
  await assertSucceeds(getDoc(doc(admin(), 'food_listings/removed')));
});
test('listings: NO client can create, update or delete (even a verified donor with a valid payload)', async () => {
  const valid = { donor_id: 'donor1', name: 'Veg biryani', status: 'available', quantity_reserved: 0, quantity_kg: 10, servings: 30, expiry_time: inHours(6), created_at: serverTimestamp() };
  await assertFails(setDoc(doc(donor(), 'food_listings/n1'), valid));
  await assertFails(updateDoc(doc(donor(), 'food_listings/live'), { status: 'cancelled', updated_at: serverTimestamp() }));
  await assertFails(updateDoc(doc(donor(), 'food_listings/live'), { quantity_reserved: 99 }));
  await assertFails(updateDoc(doc(admin(), 'food_listings/live'), { status: 'removed' }));
  await assertFails(deleteDoc(doc(donor(), 'food_listings/live')));
});
test('listings: private pickup details are readable only by the donor and admins; media is read-only', async () => {
  await assertSucceeds(getDoc(doc(donor(), 'food_listings/live/private/pickup')));
  await assertSucceeds(getDoc(doc(admin(), 'food_listings/live/private/pickup')));
  await assertFails(getDoc(doc(ngo(), 'food_listings/live/private/pickup')));
  await assertFails(getDoc(doc(donor2(), 'food_listings/live/private/pickup')));
  await assertFails(setDoc(doc(donor(), 'food_listings/live/private/pickup'), { address: 'elsewhere' }));
  await assertSucceeds(getDoc(doc(ngo(), 'food_listings/live/media/main')));
  await assertFails(setDoc(doc(donor(), 'food_listings/live/media/main'), { data: 'x' }));
});

// ------------------------------------------------------------------ requests, pickups, tracking, impact
test('requests: only the two parties and admins can read; nobody writes', async () => {
  await assertSucceeds(getDoc(doc(ngo(), 'food_requests/r1')));
  await assertSucceeds(getDoc(doc(donor(), 'food_requests/r1')));
  await assertSucceeds(getDoc(doc(admin(), 'food_requests/r1')));
  await assertFails(getDoc(doc(ngo2(), 'food_requests/r1')));
  await assertFails(updateDoc(doc(ngo(), 'food_requests/r1'), { status: 'accepted' }));
  await assertFails(updateDoc(doc(donor(), 'food_requests/r1'), { status: 'accepted' }));
  await assertFails(setDoc(doc(ngo(), 'food_requests/r9'), { requester_id: 'ngo1', donor_id: 'donor1' }));
});
test('pickups: volunteers see OPEN ones only; assigned ones are private to participants', async () => {
  await assertSucceeds(getDoc(doc(vol(), 'pickup_assignments/open1')));
  await assertSucceeds(getDoc(doc(vol2(), 'pickup_assignments/open1')));
  await assertFails(getDoc(doc(vol2(), 'pickup_assignments/taken1')));
  await assertSucceeds(getDoc(doc(vol(), 'pickup_assignments/taken1')));     // the volunteer who accepted
  await assertSucceeds(getDoc(doc(ngo(), 'pickup_assignments/taken1')));
  await assertFails(getDoc(doc(consumer(), 'pickup_assignments/open1')));
  await assertFails(updateDoc(doc(vol(), 'pickup_assignments/open1'), { status: 'assigned' }));   // accepting goes through the API
});
test('pickups: listing open pickups as a volunteer is allowed, listing everyone else\'s is not', async () => {
  await assertSucceeds(getDocs(query(collection(vol(), 'pickup_assignments'), where('status', '==', 'open'))));
  await assertFails(getDocs(collection(vol(), 'pickup_assignments')));
});
test('tracking and impact are participant-only, backend-written', async () => {
  await assertSucceeds(getDoc(doc(donor(), 'delivery_tracking/t1')));
  await assertFails(getDoc(doc(vol2(), 'delivery_tracking/t1')));
  await assertFails(updateDoc(doc(donor(), 'delivery_tracking/t1'), { events: [] }));
  await assertSucceeds(getDoc(doc(donor(), 'impact_records/i1')));
  await assertSucceeds(getDoc(doc(ngo(), 'impact_records/i1')));
  await assertFails(getDoc(doc(consumer(), 'impact_records/i1')));
  await assertFails(setDoc(doc(donor(), 'impact_records/i2'), { donor_id: 'donor1', kg: 1000 }));
});

// ------------------------------------------------------------------ profiles people may edit (typed, because matching reads them)
test('ngo profile: valid edits pass; wrong types, oversized lists and protected fields fail', async () => {
  const ok = { description: 'We feed 200 people', categories_accepted: ['bakery'], daily_requirement_kg: 50, storage_capacity_kg: null, people_supported: 200, pickup_windows: [{ start: '09:00', end: '18:00' }], updated_at: serverTimestamp() };
  await assertSucceeds(updateDoc(doc(ngo(), 'ngos/ngo1'), ok));
  await assertFails(updateDoc(doc(ngo(), 'ngos/ngo1'), { storage_capacity_kg: 'lots' }));
  await assertFails(updateDoc(doc(ngo(), 'ngos/ngo1'), { storage_capacity_kg: -5 }));
  await assertFails(updateDoc(doc(ngo(), 'ngos/ngo1'), { categories_accepted: Array(11).fill('x') }));
  await assertFails(updateDoc(doc(ngo(), 'ngos/ngo1'), { categories_accepted: 'bakery' }));
  await assertFails(updateDoc(doc(ngo(), 'ngos/ngo1'), { description: 'x'.repeat(501) }));
  await assertFails(updateDoc(doc(ngo(), 'ngos/ngo1'), { verification_status: 'pending' }));      // (a value that differs from the stored 'approved')
  await assertFails(updateDoc(doc(ngo(), 'ngos/ngo1'), { requests_accepted: 999 }));
  await assertFails(updateDoc(doc(ngo2(), 'ngos/ngo1'), { description: 'hijack' }));
});
test('business and volunteer profiles: limits and ownership', async () => {
  await assertSucceeds(updateDoc(doc(donor(), 'businesses/donor1'), { description: 'Family run', updated_at: serverTimestamp() }));
  await assertFails(updateDoc(doc(donor(), 'businesses/donor1'), { verification_status: 'pending' }));
  await assertFails(updateDoc(doc(donor(), 'businesses/donor1'), { description: 'x'.repeat(501) }));
  await assertSucceeds(updateDoc(doc(vol(), 'volunteers/vol1'), { availability: ['mon', 'tue'], service_area: 'Benz Circle', vehicle: 'bicycle' }));
  await assertFails(updateDoc(doc(vol(), 'volunteers/vol1'), { availability: Array(8).fill('mon') }));
  await assertFails(updateDoc(doc(vol(), 'volunteers/vol1'), { geo_public: { lat: 1, lng: 1 } }));
  await assertFails(getDoc(doc(ngo(), 'volunteers/vol1')));            // volunteers are private
  await assertSucceeds(getDoc(doc(ngo(), 'businesses/donor1')));       // public organisation profile
  await assertFails(getDoc(doc(ngo(), 'businesses/donor1/private/details')));
  await assertSucceeds(getDoc(doc(donor(), 'businesses/donor1/private/details')));
});

// ------------------------------------------------------------------ reports, notifications, history, admin data
test('reports: only the backend creates them; reporters and admins read', async () => {
  await assertFails(setDoc(doc(consumer(), 'reports/new'), { reporter_id: 'c1', target_type: 'listing', target_id: 'live', category: 'other', details: 'long enough details', status: 'open', created_at: serverTimestamp() }));
  await assertSucceeds(getDoc(doc(consumer(), 'reports/rep1')));
  await assertFails(getDoc(doc(ngo(), 'reports/rep1')));
  await assertSucceeds(getDoc(doc(admin(), 'reports/rep1')));
  await assertFails(updateDoc(doc(admin(), 'reports/rep1'), { status: 'resolved' }));    // admins use the API (which writes an audit entry)
});
test('notifications: owner may only mark read', async () => {
  await assertSucceeds(updateDoc(doc(ngo(), 'notifications/n1'), { read: true }));
  await assertFails(updateDoc(doc(ngo(), 'notifications/n1'), { title: 'edited' }));
  await assertFails(getDoc(doc(consumer(), 'notifications/n1')));
  await assertFails(setDoc(doc(ngo(), 'notifications/n2'), { user_id: 'ngo1', read: false }));
});
test('recorded history is private to its owner and admins, and never client-writable', async () => {
  await assertSucceeds(getDoc(doc(donor(), 'restaurant_history/h1')));
  await assertFails(getDoc(doc(donor2(), 'restaurant_history/h1')));
  await assertSucceeds(getDoc(doc(admin(), 'restaurant_history/h1')));
  await assertFails(setDoc(doc(donor(), 'restaurant_history/h2'), { owner_id: 'donor1', meals_prepared: 1 }));
  await assertFails(updateDoc(doc(donor(), 'restaurant_history/h1'), { meals_prepared: 1 }));
});
test('admin-only data stays closed to everyone on the client, admins included', async () => {
  await assertFails(getDoc(doc(admin(), 'admin_actions/a1')));          // read through GET /api/admin/audit
  await assertFails(setDoc(doc(admin(), 'admin_actions/a2'), { x: 1 }));
  await assertFails(getDoc(doc(donor(), 'model_training_metadata/m1')));
  await assertSucceeds(getDoc(doc(admin(), 'model_training_metadata/m1')));
  await assertFails(setDoc(doc(admin(), 'model_training_metadata/m2'), { version: 2 }));
});
test('unknown collections are denied', async () => {
  await assertFails(getDoc(doc(admin(), 'secret_stuff/x')));
  await assertFails(setDoc(doc(admin(), 'secret_stuff/x'), { a: 1 }));
});
