import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://bxjtkblndqjbhjtjmnar.supabase.co';
const supabaseKey = 'sb_publishable_QxDZusGOCqT95g2q2trwgw_8gCYt-mY';

export const supabase = createClient(supabaseUrl, supabaseKey);
