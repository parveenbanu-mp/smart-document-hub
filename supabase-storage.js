require('dotenv').config();
console.log(
  'Supabase configuration:',
  'URL configured:', Boolean(process.env.SUPABASE_URL),
  'Secret key configured:', Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
  'Secret key type:',
  process.env.SUPABASE_SERVICE_ROLE_KEY?.startsWith('sb_secret_')
    ? 'New Secret key'
    : 'Other or missing'
);

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

module.exports = supabase;