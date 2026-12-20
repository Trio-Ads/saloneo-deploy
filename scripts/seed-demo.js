// Creates or refreshes the App Store / Google Play reviewer demo salon (owner login + sample data).
// Idempotent: re-running resets ONLY that account's salon data (services, team, clients, appointments,
// products, waitlist, leave, reviews, staff logins) and re-dates the appointments around today.
// Usage (backend deps installed): MONGODB_URI=mongodb://127.0.0.1:27017/saloneo DEMO_EMAIL=demo@saloneo.app \
//   DEMO_PASSWORD='…' node scripts/seed-demo.js [--force]
// --force: allow taking over an existing account whose salon name is not the demo one (normally refused).
const path = require('path');
const BACKEND = path.join(__dirname, '..', 'beauty-flow-backend');
// Real Mongoose models from src (password hashing, slug, validation), compiled on the fly
require(require.resolve('ts-node', { paths: [BACKEND] })).register({ transpileOnly: true, project: path.join(BACKEND, 'tsconfig.json') });
const mongoose = require(require.resolve('mongoose', { paths: [BACKEND] }));
const m = (f) => require(path.join(BACKEND, 'src/models', f));
const { User, UserRole, PlanType, SubscriptionDuration } = m('User');
const { Service } = m('Service');
const { TeamMember } = m('Team');
const { Client } = m('Client');
const { Appointment } = m('Appointment');
const { Product } = m('Product');
const { WaitlistEntry } = m('Waitlist');
const { LeaveRequest, LeaveAttachment } = m('LeaveRequest');
const { Review } = m('Review');

const { MONGODB_URI, DEMO_PASSWORD } = process.env;
const DEMO_EMAIL = (process.env.DEMO_EMAIL || 'demo@saloneo.app').toLowerCase();
const SALON = 'Studio Lumière (démo)';
if (!MONGODB_URI) { console.error('MONGODB_URI is required'); process.exit(1); }
if (!DEMO_PASSWORD || DEMO_PASSWORD.length < 8) { console.error('DEMO_PASSWORD (8+ chars) is required'); process.exit(1); }

// Deterministic pseudo-random (mulberry32): same data shape on every run
let seed = 42;
const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rand() * a.length)];

const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
const fmt = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const DAY_MS = 86_400_000;
const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Algiers' }); // YYYY-MM-DD, salon time
const dayKey = (offset) => new Date(Date.parse(`${today}T00:00:00Z`) + offset * DAY_MS).toISOString().slice(0, 10);
const weekday = (key) => new Date(`${key}T00:00:00Z`).getUTCDay(); // 5 = Friday (closed)

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const OPEN = '09:00', CLOSE = '19:00', BREAK = { start: '13:00', end: '14:00' };
const businessHours = Object.fromEntries(DAYS.map((d) => [d, { isOpen: d !== 'friday', start: OPEN, end: CLOSE, breaks: [BREAK] }]));
const staffHours = Object.fromEntries(DAYS.map((d) => [d, { isWorking: d !== 'friday', start: OPEN, end: CLOSE, breaks: [BREAK] }]));

const SERVICES = [
  { name: 'Coupe & brushing', category: 'Coiffure', duration: 60, price: 2500, description: 'Shampooing, coupe sur mesure et brushing.' },
  { name: 'Brushing', category: 'Coiffure', duration: 45, price: 1500, description: 'Brushing lisse ou wavy.' },
  { name: 'Coloration complète', category: 'Couleur', duration: 120, price: 6000, description: 'Coloration racines et longueurs, soin inclus.' },
  { name: 'Balayage', category: 'Couleur', duration: 180, price: 9000, description: 'Éclaircissement naturel à main levée.' },
  { name: 'Lissage kératine', category: 'Soins', duration: 150, price: 12000, description: 'Lissage et nutrition longue durée.' },
  { name: 'Manucure semi-permanent', category: 'Ongles', duration: 60, price: 2500, description: 'Préparation des ongles et pose couleur.' },
  { name: 'Soin du visage hydratant', category: 'Esthétique', duration: 60, price: 4000, description: 'Nettoyage, gommage, masque et massage.' },
  { name: 'Sourcils au fil', category: 'Esthétique', duration: 15, price: 500, description: 'Restructuration des sourcils.' },
];
// Team member → indexes into SERVICES
const TEAM = [
  { firstName: 'Lina', lastName: 'Benali', role: 'Coloriste', specialties: ['Couleur', 'Balayage'], color: '#B45309', services: [0, 1, 2, 3, 4] },
  { firstName: 'Sara', lastName: 'Hamdi', role: 'Coiffeuse', specialties: ['Coupe', 'Brushing', 'Kératine'], color: '#2563EB', services: [0, 1, 4] },
  { firstName: 'Nour', lastName: 'Kaci', role: 'Esthéticienne', specialties: ['Ongles', 'Soins visage'], color: '#DB2777', services: [5, 6, 7] },
];
const CLIENTS = [
  ['Amina', 'Bouzid', 'female'], ['Karima', 'Messaoudi', 'female'], ['Yasmine', 'Cherif', 'female'], ['Nadia', 'Belkacem', 'female'],
  ['Imane', 'Saidi', 'female'], ['Lydia', 'Ait Ahmed', 'female'], ['Meriem', 'Ziani', 'female'], ['Sonia', 'Rahmani', 'female'],
  ['Kenza', 'Hadj', 'female'], ['Rym', 'Bensalem', 'female'], ['Samia', 'Ouali', 'female'], ['Feriel', 'Larbi', 'female'],
  ['Hind', 'Toumi', 'female'], ['Walid', 'Mansouri', 'male'], ['Yacine', 'Brahimi', 'male'],
];

(async () => {
  await mongoose.connect(MONGODB_URI);

  let owner = await User.findOne({ email: DEMO_EMAIL });
  if (owner && (owner.role !== UserRole.OWNER || owner.isAdmin)) throw new Error(`${DEMO_EMAIL} is not a plain salon owner account: refusing`);
  if (owner && owner.establishmentName !== SALON && !process.argv.includes('--force')) {
    throw new Error(`${DEMO_EMAIL} belongs to "${owner.establishmentName}", not the demo salon: refusing (use --force to take it over)`);
  }
  if (!owner) owner = new User({ email: DEMO_EMAIL });
  owner.set({
    password: DEMO_PASSWORD,
    firstName: 'Yasmine', lastName: 'Haddad', establishmentName: SALON,
    phone: '0550 00 00 00', publicPhone: '0550 00 00 00', address: '12 rue Didouche Mourad, Alger Centre',
    presentation: 'Salon de coiffure et d\'esthétique au cœur d\'Alger. Coupe, couleur, soins et ongles, sur rendez-vous.',
    role: UserRole.OWNER, isActive: true, deletionRequestedAt: undefined, isEmailVerified: true,
    // Unlimited plan: no limit banners or emails during review (nothing is bought in the app)
    subscription: { plan: PlanType.ENTERPRISE, duration: SubscriptionDuration.YEARLY, startDate: new Date(), expiresAt: new Date(Date.now() + 365 * DAY_MS), isActive: true },
    settings: { language: 'fr', currency: 'DZD', timezone: 'Africa/Algiers' },
    businessHours, closures: [],
    directory: { listed: false, city: 'Alger', wilaya: 'Alger' }, // keep the demo out of the public directory
    showTeamOnPublicPage: true, showAsTeamMember: false,
  });
  await owner.save();
  const userId = owner._id;

  // Wipe this account's salon data only
  const own = { userId };
  await Promise.all([Service, TeamMember, Client, Appointment, Product, WaitlistEntry, LeaveRequest, LeaveAttachment, Review].map((M) => M.deleteMany(own)));
  await User.deleteMany({ role: UserRole.STAFF, salonId: userId });

  const services = await Service.create(SERVICES.map((s, i) => ({ ...s, userId, displayOrder: i })));
  const team = await TeamMember.create(TEAM.map((t, i) => ({
    ...t, userId, email: `${t.firstName.toLowerCase()}.demo@example.com`, phone: `0550 00 00 1${i}`,
    services: t.services.map((k) => services[k]._id), workingHours: staffHours, hr: { startDate: dayKey(-400 + i * 90), contractType: 'cdi' },
  })));
  const clients = await Client.create(CLIENTS.map(([firstName, lastName, gender], i) => ({
    userId, firstName, lastName, gender, phone: `0550 00 01 ${String(i + 10)}`,
    ...(i % 3 === 0 ? { email: `${firstName.toLowerCase()}.${i}@example.com` } : {}),
    ...(i === 0 ? { notes: 'Préfère les rendez-vous le matin. Allergie au PPD : test cutané avant coloration.' } : {}),
    tags: i < 3 ? ['VIP'] : [],
  })));

  // Appointments: from 14 days ago to 14 days ahead, Fridays closed, no overlap per team member
  const appts = [];
  for (let d = -14; d <= 14; d++) {
    const date = dayKey(d);
    if (weekday(date) === 5) continue;
    for (const [ti, member] of team.entries()) {
      let cursor = toMin(OPEN) + 15 * Math.floor(rand() * 4);
      for (let n = 1 + Math.floor(rand() * 3); n > 0; n--) {
        const svc = services[pick(TEAM[ti].services)];
        if (cursor < toMin(BREAK.end) && cursor + svc.duration > toMin(BREAK.start)) cursor = toMin(BREAK.end);
        if (cursor + svc.duration > toMin(CLOSE)) break;
        const client = pick(clients);
        const r = rand();
        const status = d < 0 ? (r < 0.08 ? 'cancelled' : r < 0.15 ? 'no_show' : 'completed')
          : (r < 0.06 ? 'cancelled' : r < 0.6 ? 'confirmed' : 'scheduled');
        appts.push({
          userId, clientId: client._id, serviceId: String(svc._id), stylistId: String(member._id),
          date: new Date(`${date}T00:00:00.000Z`), startTime: fmt(cursor), endTime: fmt(cursor + svc.duration),
          duration: svc.duration, price: svc.price, status, source: rand() < 0.4 ? 'online' : pick(['phone', 'walk-in', 'admin']),
          clientInfo: { firstName: client.firstName, lastName: client.lastName, phone: client.phone, email: client.email },
          ...(status === 'cancelled' ? { cancellation: { cancelledBy: 'client', cancelledAt: new Date(), reason: 'Empêchement' } } : {}),
        });
        cursor += svc.duration + 15 * Math.floor(rand() * 5);
      }
    }
  }
  await Appointment.create(appts);

  // Visit history and loyalty from the completed appointments
  for (const c of clients) {
    const done = appts.filter((a) => a.status === 'completed' && String(a.clientId) === String(c._id));
    if (!done.length) continue;
    const spent = done.reduce((s, a) => s + a.price, 0);
    c.history = { lastVisit: done[done.length - 1].date, totalVisits: done.length, totalSpent: spent, averageSpent: Math.round(spent / done.length) };
    c.loyaltyPoints = done.length * 10;
    await c.save();
  }

  // Self-check: everything reloads through the models and the login works
  const check = await User.findById(userId).select('+password');
  if (!(await check.comparePassword(DEMO_PASSWORD))) throw new Error('password check failed');
  const counts = {
    services: await Service.countDocuments(own), team: await TeamMember.countDocuments(own),
    clients: await Client.countDocuments(own), appointments: await Appointment.countDocuments(own),
    upcoming: await Appointment.countDocuments({ ...own, date: { $gte: new Date(`${today}T00:00:00.000Z`) } }),
  };
  if (!(counts.services === 8 && counts.team === 3 && counts.clients === 15 && counts.upcoming > 0)) throw new Error(`unexpected counts ${JSON.stringify(counts)}`);
  console.log(`Demo salon ready: ${DEMO_EMAIL} (slug ${check.slug}, plan ${check.subscription.plan})`, counts);
  await mongoose.disconnect();
})().catch(async (e) => { console.error(e.message || e); await mongoose.disconnect(); process.exit(1); });
