/**
 * utils/seeder.js
 * Database seeder — populates dev database with sample data
 *
 * Usage:
 *   node utils/seeder.js          — Import sample data
 *   node utils/seeder.js --delete — Delete all data
 */

require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Grant = require('../models/Grant');
const logger = require('./logger');

// ── Sample Data ───────────────────────────────────────────────────────────────

const sampleUsers = [
  {
    name: process.env.ADMIN_NAME || 'Admin',
    email: process.env.ADMIN_EMAIL || 'admin@fundthestory.com',
    password: process.env.ADMIN_PASSWORD || 'Admin@123456',
    role: 'admin',
  },
  {
    name: 'Jane Filmmaker',
    email: 'jane@example.com',
    password: 'User@123456',
    role: 'user',
  },
  {
    name: 'Raj Documentarian',
    email: 'raj@example.com',
    password: 'User@123456',
    role: 'user',
  },
];

const getSampleGrants = (adminId) => [
  {
    title: 'Sundance Institute Documentary Fund',
    organization: 'Sundance Institute',
    amount: 50000,
    deadline: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000), // 60 days
    category: 'documentary',
    link: 'https://www.sundance.org/grants',
    description:
      'The Sundance Institute Documentary Fund supports documentary films that explore compelling human stories and perspectives from around the world. Priority is given to first- and second-time filmmakers working on projects that tackle underrepresented subjects.',
    eligibility: 'Open to US and international filmmakers. Projects must be in development or post-production.',
    tags: ['documentary', 'independent', 'international'],
    isFeatured: true,
    createdBy: adminId,
    status: 'active',
  },
  {
    title: 'IDA Enterprise Documentary Fund',
    organization: 'International Documentary Association',
    amount: 35000,
    deadline: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000),
    category: 'documentary',
    link: 'https://www.documentary.org/enterprise',
    description:
      "IDA's Enterprise Documentary Fund offers finishing funds to feature-length documentaries in post-production that demonstrate editorial independence, artistic vision, and potential for public impact.",
    eligibility: 'Film must be in post-production. US filmmakers preferred.',
    tags: ['documentary', 'finishing-fund', 'post-production'],
    isFeatured: true,
    createdBy: adminId,
    status: 'active',
  },
  {
    title: 'Tribeca Film Institute Narrative Fund',
    organization: 'Tribeca Film Institute',
    amount: 75000,
    deadline: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    category: 'narrative',
    link: 'https://www.tribecafilminstitute.org',
    description:
      'Supports emerging narrative feature filmmakers with a bold artistic vision. The fund provides both financial support and mentorship, connecting grantees with industry professionals throughout production.',
    eligibility: 'Open to first or second feature narrative filmmakers globally.',
    tags: ['narrative', 'feature', 'emerging-filmmaker'],
    isFeatured: false,
    createdBy: adminId,
    status: 'active',
  },
  {
    title: 'Chicken & Egg Pictures Accelerator Lab',
    organization: 'Chicken & Egg Pictures',
    amount: 40000,
    deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    category: 'documentary',
    link: 'https://chickenegpictures.org',
    description:
      'A year-long accelerator program for women+ documentary filmmakers at the development or production phase. Includes funding, mentorship, peer cohort, and industry access.',
    eligibility: 'Women+ identifying documentary filmmakers. Projects in development or production.',
    tags: ['women', 'documentary', 'accelerator', 'development'],
    createdBy: adminId,
    status: 'active',
  },
  {
    title: 'SFFILM Rainin Grant',
    organization: 'SFFILM',
    amount: 25000,
    deadline: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
    category: 'narrative',
    link: 'https://www.sffilm.org/filmmaker-services/grants/rainin',
    description:
      'The SFFILM/Kenneth Rainin Foundation Grant supports script development and early development of feature-length narratives. Preference for films with a social justice perspective.',
    eligibility: 'Feature film projects in script development. Social justice theme preferred.',
    tags: ['narrative', 'script-development', 'social-justice'],
    isFeatured: true,
    createdBy: adminId,
    status: 'active',
  },
  {
    title: 'Catapult Film Fund',
    organization: 'Catapult Film Fund',
    amount: 20000,
    deadline: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
    category: 'documentary',
    link: 'https://catapultfilmfund.org',
    description:
      'Development funding for documentary features in early stages. Catapult uniquely funds the development phase, helping filmmakers test and refine their ideas before seeking production funding.',
    eligibility: 'Documentary features in development. US-based filmmakers.',
    tags: ['documentary', 'development', 'early-stage'],
    createdBy: adminId,
    status: 'active',
  },
  {
    title: 'Academy Gold Fellowship for Animation',
    organization: 'Academy of Motion Picture Arts and Sciences',
    amount: 30000,
    deadline: new Date(Date.now() + 75 * 24 * 60 * 60 * 1000),
    category: 'animation',
    link: 'https://www.oscars.org/academy-gold',
    description:
      'The Academy Gold Fellowship supports emerging animators from underrepresented backgrounds. Fellows receive funding, mentorship from Academy members, and access to industry screenings and events.',
    eligibility: 'Emerging animators from underrepresented communities. Must be 18+ and not currently enrolled.',
    tags: ['animation', 'fellowship', 'diversity', 'emerging'],
    createdBy: adminId,
    status: 'active',
  },
  {
    title: 'Cinereach Short Film Fund',
    organization: 'Cinereach',
    amount: 10000,
    deadline: new Date(Date.now() + 50 * 24 * 60 * 60 * 1000),
    category: 'short-film',
    link: 'https://cinereach.org',
    description:
      'Cinereach supports short films that push the boundaries of storytelling and form. The fund prioritizes distinctive voices and innovative approaches to the short-form medium.',
    eligibility: 'Short films (under 40 minutes) in any stage. Open globally.',
    tags: ['short-film', 'innovative', 'global'],
    createdBy: adminId,
    status: 'active',
  },
  {
    title: 'Ford Foundation JustFilms',
    organization: 'Ford Foundation',
    amount: 100000,
    deadline: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000), // Past deadline
    category: 'documentary',
    link: 'https://www.fordfoundation.org/just-films',
    description:
      'JustFilms supports documentary films and new media projects that advance social justice. Largest grants range from $100K to $500K for established filmmakers.',
    eligibility: 'Documentary and social justice media projects. By invitation only.',
    tags: ['documentary', 'social-justice', 'large-grant'],
    createdBy: adminId,
    status: 'expired',
  },
];

// ── Seed function ─────────────────────────────────────────────────────────────
const importData = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    logger.info('🔗 Connected to MongoDB for seeding...');

    // Clear existing data
    await Promise.all([User.deleteMany(), Grant.deleteMany()]);
    logger.info('🧹 Existing data cleared.');

    // Create users
    const createdUsers = await User.create(sampleUsers);
    const admin = createdUsers.find((u) => u.role === 'admin');
    logger.info(`✅ ${createdUsers.length} users created.`);
    logger.info(`   Admin: ${admin.email} / password: ${process.env.ADMIN_PASSWORD || 'Admin@123456'}`);

    // Create grants with admin as creator
    const grants = await Grant.create(getSampleGrants(admin._id));
    logger.info(`✅ ${grants.length} grants created.`);

    logger.info('\n🎬 Database seeded successfully!\n');
    process.exit(0);

  } catch (error) {
    logger.error(`❌ Seeder error: ${error.message}`);
    process.exit(1);
  }
};

const deleteData = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    await Promise.all([User.deleteMany(), Grant.deleteMany()]);
    logger.info('🗑️  All data deleted successfully.');
    process.exit(0);
  } catch (error) {
    logger.error(`❌ Delete error: ${error.message}`);
    process.exit(1);
  }
};

// ── Run based on CLI flag ─────────────────────────────────────────────────────
if (process.argv[2] === '--delete') {
  deleteData();
} else {
  importData();
}
