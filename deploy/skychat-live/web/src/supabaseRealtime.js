import { decodeJwt, getRequestClient } from './supabase.js';
import {
  fetchMessageById,
  fetchReactions,
  fetchStoryById,
  markConversationRead,
} from './supabaseBackend.js';

function topicFor(conversationId) {
  return `skychat:${conversationId}`;
}

export function connectRealtime({ token = '', user = null } = {}) {
  const handlers = new Map();
  const channels = new Map();
  const channelReady = new Map();
  let client = null;
  let dbChannel = null;
  let me = user?.id || decodeJwt(token)?.sub || '';
  let closed = false;
  let ready = null;
  const pending = [];

  const emit = (event, payload) => {
    const list = handlers.get(event);
    if (!list) return;
    for (const handler of list) {
      try {
        handler(payload);
      } catch (error) {
        console.error(`SkyChat realtime handler failed: ${event}`, error);
      }
    }
  };

  const on = (event, handler) => {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event).add(handler);
  };

  const subscribeTopic = (conversationId) => {
    if (!client || !conversationId || closed) return Promise.resolve(null);
    if (channels.has(conversationId)) return channelReady.get(conversationId) || Promise.resolve(channels.get(conversationId));
    const channel = client.channel(topicFor(conversationId), {
      config: { private: true, broadcast: { self: false } },
    });
    for (const event of ['typing', 'message:deleted', 'call:offer', 'call:answer', 'call:ice', 'call:end', 'call:joined', 'call:backup']) {
      channel.on('broadcast', { event }, ({ payload }) => emit(event, payload));
    }
    const readyPromise = new Promise((resolve) => {
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok ? channel : null);
      };
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') finish(true);
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') finish(false);
      });
      window.setTimeout(() => finish(false), 6000);
    });
    channels.set(conversationId, channel);
    channelReady.set(conversationId, readyPromise);
    void readyPromise.then((ok) => {
      if (ok || closed || channels.get(conversationId) !== channel) return;
      channels.delete(conversationId);
      channelReady.delete(conversationId);
      try { client.removeChannel(channel); } catch { /* already gone */ }
    });
    return readyPromise;
  };

  const sendBroadcast = async (conversationId, event, payload) => {
    if (!conversationId || closed) return;
    try {
      await ready;
      const channel = await subscribeTopic(conversationId);
      if (!channel) return;
      const body = { type: 'broadcast', event, payload: { ...payload, from: user, user } };
      const result = await channel.send(body);
      if (result !== 'ok') {
        await new Promise((resolve) => window.setTimeout(resolve, 350));
        await channel.send(body);
      }
    } catch {
      // Messages still persist through the database; signaling is best-effort.
    }
  };

  const emitLater = (fn) => {
    Promise.resolve()
      .then(fn)
      .catch(() => {});
  };

  const init = async () => {
    client = await getRequestClient();
    if (!client || closed) return;
    const claims = decodeJwt(token);
    const fresh = !claims?.exp || Number(claims.exp) * 1000 > Date.now() + 30_000;
    if (token && fresh) {
      try {
        client.realtime.setAuth(token);
      } catch {
        // A REST-only token still works for Postgres Changes.
      }
    }
    const { data: memberships } = await client
      .from('conversation_members')
      .select('conversation_id')
      .eq('user_id', me);
    for (const row of memberships || []) subscribeTopic(row.conversation_id);

    dbChannel = client
      .channel('skychat-db')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        emitLater(async () => {
          const message = await fetchMessageById(payload.new.id);
          if (message) emit('message:new', message);
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (payload) => {
        const changed = ['body', 'edited_at', 'kind', 'deleted_at', 'file_id', 'meta']
          .some((key) => payload.new[key] !== payload.old[key]);
        if (changed) {
          emitLater(async () => {
            const message = await fetchMessageById(payload.new.id);
            if (message) emit('message:updated', message);
          });
        }
        emit('message:status', {
          conversationId: payload.new.conversation_id,
          deliveredAt: payload.new.delivered_at || null,
          readAt: payload.new.read_at || null,
        });
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, (payload) => {
        emit('message:deleted', {
          conversationId: payload.old.conversation_id,
          messageId: payload.old.id,
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, (payload) => {
        const messageId = payload.new?.message_id || payload.old?.message_id;
        if (!messageId) return;
        emitLater(async () => {
          const reactions = await fetchReactions(messageId);
          const message = await fetchMessageById(messageId);
          emit('message:reaction', {
            conversationId: message?.conversationId,
            messageId,
            reactions,
          });
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversations' }, (payload) => {
        if (JSON.stringify(payload.new.theme || null) !== JSON.stringify(payload.old.theme || null)) {
          emit('conversation:theme', {
            conversationId: payload.new.id,
            theme: payload.new.theme || null,
          });
        }
        emit('conversation:changed');
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'conversations' }, (payload) => {
        emit('conversation:deleted', { conversationId: payload.old.id });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (payload) => {
        emit('user:updated', { userId: payload.new.id, profile: { name: payload.new.name || '' } });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversation_members' }, (payload) => {
        if (payload.new?.user_id === me && payload.new?.conversation_id) {
          subscribeTopic(payload.new.conversation_id);
        }
        if (payload.new && payload.old && payload.new.typing_at !== payload.old.typing_at) {
          emit('typing', {
            conversationId: payload.new.conversation_id,
            userId: payload.new.user_id,
            typing: Boolean(payload.new.typing_at),
          });
        }
        const membershipChanged = payload.eventType === 'DELETE' || !payload.old || Object.keys(payload.new || {})
          .some((key) => key !== 'typing_at' && payload.new[key] !== payload.old[key]);
        if (membershipChanged) emit('conversation:changed');
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'stories' }, (payload) => {
        emitLater(async () => {
          const story = await fetchStoryById(payload.new.id);
          if (story) emit('story:new', { story });
        });
      })
      .subscribe();
  };

  ready = init();
  ready.then(() => {
    while (pending.length) {
      const item = pending.shift();
      void sendBroadcast(item.conversationId, item.event, item.payload);
    }
  }).catch(() => {});

  const socket = {
    on,
    emit(event, payload = {}) {
      if (closed) return;
      if (event === 'conversation:join') {
        subscribeTopic(payload.conversationId);
        return;
      }
      if (event === 'conversation:read') {
        emitLater(() => markConversationRead(payload.conversationId));
        return;
      }
      if (event === 'typing' || event === 'message:deleted' || event.startsWith('call:')) {
        if (!ready) {
          pending.push({ event, conversationId: payload.conversationId, payload });
          return;
        }
        void sendBroadcast(payload.conversationId, event, payload);
      }
    },
    disconnect() {
      closed = true;
      for (const channel of channels.values()) {
        try {
          client?.removeChannel(channel);
        } catch {
          // The socket may already be gone.
        }
      }
      channels.clear();
      if (dbChannel) {
        try {
          client?.removeChannel(dbChannel);
        } catch {
          // The socket may already be gone.
        }
        dbChannel = null;
      }
    },
  };
  return socket;
}
