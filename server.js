// server.js - Complete with Authentication
const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Initialize Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in .env file');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

// ========== MIDDLEWARE - Authentication ==========

const requireAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ 
        success: false, 
        error: 'Missing or invalid authorization header' 
      });
    }
    
    const token = authHeader.split(' ')[1];
    
    // Verify the token with Supabase
    const { data: { user }, error } = await supabase.auth.getUser(token);
    
    if (error || !user) {
      return res.status(401).json({ 
        success: false, 
        error: 'Invalid or expired token' 
      });
    }
    
    // Get user's profile
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('auth_user_id', user.id)
      .single();
    
    // Attach user and profile to request
    req.user = user;
    req.profile = profile;
    
    // Create authenticated Supabase client for this request
    req.supabase = createClient(supabaseUrl, supabaseKey, {
      global: {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    });
    
    next();
  } catch (error) {
    return res.status(401).json({ 
      success: false, 
      error: 'Authentication failed' 
    });
  }
};

// ========== AUTHENTICATION ENDPOINTS ==========

// Signup
app.post('/auth/signup', async (req, res) => {
  try {
    const { email, password, name } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ 
        success: false, 
        error: 'Email and password are required' 
      });
    }
    
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name: name || email.split('@')[0]
        }
      }
    });
    
    if (error) throw error;
    
    res.status(201).json({ 
      success: true, 
      data: {
        user: data.user,
        session: data.session
      },
      message: 'Signup successful! Please check your email to verify your account.'
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Login
app.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ 
        success: false, 
        error: 'Email and password are required' 
      });
    }
    
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });
    
    if (error) throw error;
    
    // Get user profile
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('auth_user_id', data.user.id)
      .single();
    
    res.json({ 
      success: true, 
      data: {
        user: data.user,
        session: data.session,
        profile: profile
      }
    });
  } catch (error) {
    res.status(401).json({ success: false, error: error.message });
  }
});

// Logout
app.post('/auth/logout', requireAuth, async (req, res) => {
  try {
    const { error } = await req.supabase.auth.signOut();
    
    if (error) throw error;
    
    res.json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get current user
app.get('/auth/me', requireAuth, async (req, res) => {
  try {
    res.json({ 
      success: true, 
      data: {
        user: req.user,
        profile: req.profile
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Refresh token
app.post('/auth/refresh', async (req, res) => {
  try {
    const { refresh_token } = req.body;
    
    if (!refresh_token) {
      return res.status(400).json({ 
        success: false, 
        error: 'Refresh token is required' 
      });
    }
    
    const { data, error } = await supabase.auth.refreshSession({
      refresh_token
    });
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(401).json({ success: false, error: error.message });
  }
});

// ========== PROFILES ENDPOINTS ==========

// Get all profiles (authenticated)
app.get('/profiles', requireAuth, async (req, res) => {
  try {
    const { data, error } = await req.supabase
      .from('profiles')
      .select('id, name, email, avatar_url, bio, created_at')
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get current user's profile
app.get('/profiles/me', requireAuth, async (req, res) => {
  try {
    res.json({ success: true, data: req.profile });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update current user's profile
app.patch('/profiles/me', requireAuth, async (req, res) => {
  try {
    const { name, avatar_url, bio } = req.body;
    
    const updates = {};
    if (name) updates.name = name;
    if (avatar_url) updates.avatar_url = avatar_url;
    if (bio !== undefined) updates.bio = bio;
    
    const { data, error } = await req.supabase
      .from('profiles')
      .update(updates)
      .eq('id', req.profile.id)
      .select()
      .single();
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get a specific profile
app.get('/profiles/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    
    const { data, error } = await req.supabase
      .from('profiles')
      .select('id, name, email, avatar_url, bio, created_at')
      .eq('id', id)
      .single();
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ========== CONVERSATIONS ENDPOINTS ==========

// Create a conversation
app.post('/conversations', requireAuth, async (req, res) => {
  try {
    const { title, participant_ids, is_group } = req.body;
    
    // Create the conversation
    const { data: conversation, error: convError } = await req.supabase
      .from('conversations')
      .insert([{ 
        title, 
        created_by: req.profile.id, 
        is_group: is_group || false 
      }])
      .select()
      .single();
    
    if (convError) throw convError;
    
    // Add creator as participant and admin
    const participants = [
      {
        conversation_id: conversation.id,
        user_id: req.profile.id,
        is_admin: true
      }
    ];
    
    // Add other participants if provided
    if (participant_ids && participant_ids.length > 0) {
      participant_ids.forEach(user_id => {
        if (user_id !== req.profile.id) {
          participants.push({
            conversation_id: conversation.id,
            user_id: user_id,
            is_admin: false
          });
        }
      });
    }
    
    const { error: partError } = await req.supabase
      .from('conversation_participants')
      .insert(participants);
    
    if (partError) throw partError;
    
    res.status(201).json({ success: true, data: conversation });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get current user's conversations
app.get('/conversations', requireAuth, async (req, res) => {
  try {
    const { data, error } = await req.supabase
      .from('conversation_participants')
      .select(`
        conversation_id,
        conversations (
          id,
          title,
          is_group,
          created_at,
          updated_at,
          last_message_at
        )
      `)
      .eq('user_id', req.profile.id);
    
    if (error) throw error;
    
    const conversations = data.map(item => item.conversations);
    res.json({ success: true, data: conversations });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get conversation with participants
app.get('/conversations/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    
    // Get conversation details
    const { data: conversation, error: convError } = await req.supabase
      .from('conversations')
      .select('*')
      .eq('id', id)
      .single();
    
    if (convError) throw convError;
    
    // Get participants
    const { data: participants, error: partError } = await req.supabase
      .from('conversation_participants')
      .select(`
        user_id,
        joined_at,
        is_admin,
        profiles (id, name, email, avatar_url)
      `)
      .eq('conversation_id', id);
    
    if (partError) throw partError;
    
    res.json({ 
      success: true, 
      data: {
        ...conversation,
        participants
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ========== MESSAGES ENDPOINTS ==========

// Send a message
app.post('/messages', requireAuth, async (req, res) => {
  try {
    const { conversation_id, content, message_type, attachment_url, reply_to } = req.body;
    
    if (!conversation_id || !content) {
      return res.status(400).json({ 
        success: false, 
        error: 'conversation_id and content are required' 
      });
    }
    
    const { data, error } = await req.supabase
      .from('messages')
      .insert([{ 
        conversation_id, 
        sender_id: req.profile.id,
        content,
        message_type: message_type || 'text',
        attachment_url,
        reply_to
      }])
      .select(`
        *,
        profiles:sender_id (id, name, email, avatar_url)
      `)
      .single();
    
    if (error) throw error;
    
    res.status(201).json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get messages for a conversation
app.get('/messages/:conversation_id', requireAuth, async (req, res) => {
  try {
    const { conversation_id } = req.params;
    const { limit = 50, offset = 0 } = req.query;
    
    const { data, error } = await req.supabase
      .from('messages')
      .select(`
        *,
        profiles:sender_id (id, name, email, avatar_url),
        reply_to_message:reply_to (id, content, sender_id)
      `)
      .eq('conversation_id', conversation_id)
      .eq('is_deleted', false)
      .order('created_at', { ascending: true })
      .range(parseInt(offset), parseInt(offset) + parseInt(limit) - 1);
    
    if (error) throw error;
    
    res.json({ success: true, data, count: data.length });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Edit a message
app.patch('/messages/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;
    
    if (!content) {
      return res.status(400).json({ 
        success: false, 
        error: 'content is required' 
      });
    }
    
    const { data, error } = await req.supabase
      .from('messages')
      .update({ content, is_edited: true })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Delete a message
app.delete('/messages/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    
    const { error } = await req.supabase
      .from('messages')
      .update({ is_deleted: true, content: 'Message deleted' })
      .eq('id', id);
    
    if (error) throw error;
    
    res.json({ success: true, message: 'Message deleted' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ========== MESSAGE REACTIONS ENDPOINTS ==========

// Add a reaction
app.post('/reactions', requireAuth, async (req, res) => {
  try {
    const { message_id, emoji } = req.body;
    
    if (!message_id || !emoji) {
      return res.status(400).json({ 
        success: false, 
        error: 'message_id and emoji are required' 
      });
    }
    
    const { data, error } = await req.supabase
      .from('message_reactions')
      .insert([{ 
        message_id, 
        user_id: req.profile.id, 
        emoji 
      }])
      .select()
      .single();
    
    if (error) throw error;
    
    res.status(201).json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get reactions for a message
app.get('/reactions/:message_id', requireAuth, async (req, res) => {
  try {
    const { message_id } = req.params;
    
    const { data, error } = await req.supabase
      .from('message_reactions')
      .select(`
        *,
        profiles:user_id (id, name, avatar_url)
      `)
      .eq('message_id', message_id);
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Remove a reaction
app.delete('/reactions/:id', requireAuth, async (req, res) => {
  try {
    const { id } = req.params;
    
    const { error } = await req.supabase
      .from('message_reactions')
      .delete()
      .eq('id', id);
    
    if (error) throw error;
    
    res.json({ success: true, message: 'Reaction removed' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`Authentication enabled`);
});