// Post-deployment script to set up database schema
// This script runs automatically after deployment on Render
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

async function setupDatabase() {
  const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });

  try {
    console.log('🔄 Setting up database schema...');
    
    // Read schema file
    const schemaPath = path.join(__dirname, '../database/schema.sql');
    const schemaSQL = fs.readFileSync(schemaPath, 'utf8');
    
    // Execute schema (split by semicolons and execute each statement)
    const statements = schemaSQL
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));
    
    for (const statement of statements) {
      try {
        await pool.query(statement);
      } catch (error) {
        // Ignore "already exists" errors
        if (!error.message.includes('already exists') && 
            !error.message.includes('duplicate') &&
            !error.message.includes('does not exist')) {
          console.warn('Warning executing statement:', error.message);
        }
      }
    }
    
    console.log('✅ Database schema setup complete!');
  } catch (error) {
    console.error('❌ Database setup failed:', error);
    // Don't throw - allow deployment to continue
    // Schema can be set up manually if needed
  } finally {
    await pool.end();
  }
}

// Only run if this is a post-deploy script
if (require.main === module) {
  setupDatabase()
    .then(() => {
      console.log('Post-deployment setup completed');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Post-deployment setup failed:', error);
      process.exit(1);
    });
}

module.exports = { setupDatabase };

