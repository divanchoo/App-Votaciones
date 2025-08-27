import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://qqotdcbgrlcsmxbgezox.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFxb3RkY2Jncmxjc214Ymdlem94Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDc5NTg1NjUsImV4cCI6MjA2MzUzNDU2NX0.Guq80wcgcKtZv5U9Rw6UCz0qXe_zEXOF6m7tSpz-t14';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
