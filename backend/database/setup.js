// Database setup script - Creates tables and seeds initial data
const fs = require('fs');
const path = require('path');
const { query, pool } = require('../config/database');

async function setupDatabase() {
  try {
    console.log('🔄 Setting up database...');
    
    // Read schema file
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schemaSQL = fs.readFileSync(schemaPath, 'utf8');
    
    // Execute schema (split by semicolons and execute each statement)
    const statements = schemaSQL
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));
    
    for (const statement of statements) {
      try {
        await query(statement);
      } catch (error) {
        // Ignore "already exists" errors
        if (!error.message.includes('already exists') && !error.message.includes('duplicate')) {
          console.warn('Warning executing statement:', error.message);
        }
      }
    }
    
    console.log('✅ Database schema created successfully');
    
    // Optionally seed data (commented out - uncomment if needed)
    // const seedPath = path.join(__dirname, 'seed.sql');
    // const seedSQL = fs.readFileSync(seedPath, 'utf8');
    // await query(seedSQL);
    // console.log('✅ Seed data inserted');
    
    console.log('✅ Database setup complete!');
  } catch (error) {
    console.error('❌ Database setup failed:', error);
    throw error;
  } finally {
    await pool.end();
  }
}

// Run setup if called directly
if (require.main === module) {
  setupDatabase()
    .then(() => {
      console.log('Setup completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Setup failed:', error);
      process.exit(1);
    });
}

module.exports = { setupDatabase };

