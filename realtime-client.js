// realtime-client.js
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

// Initialize Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_ANON_KEY in .env file');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

console.log('Starting Realtime listener...\n');

// Subscribe to messages table changes
const channel = supabase
  .channel('messages-channel')
  .on(
    'postgres_changes',
    {
      event: '*', // Listen to all events (INSERT, UPDATE, DELETE)
      schema: 'public',
      table: 'messages'
    },
    (payload) => {
      console.log('Realtime Event Received:');
      console.log('Event Type:', payload.eventType);
      console.log('Timestamp:', new Date().toISOString());
      console.log('Data:', JSON.stringify(payload.new, null, 2));
      console.log('-----------------------------------\n');
    }
  )
  .subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      console.log('Successfully subscribed to realtime updates!');
      console.log('Listening for new messages...\n');
    } else if (status === 'CHANNEL_ERROR') {
      console.error('Error subscribing to channel');
    } else if (status === 'TIMED_OUT') {
      console.error('Subscription timed out');
    }
  });

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n\n🛑 Shutting down...');
  await supabase.removeChannel(channel);
  process.exit(0);
});

console.log('Press Ctrl+C to stop listening\n');