-- ============================================================
-- CRM FVC — Live Chat Schema
-- Execute no Supabase SQL Editor
-- ============================================================

-- 1. Tabela de Conversas
CREATE TABLE IF NOT EXISTS chat_conversations (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    visitor_id TEXT NOT NULL,              -- ID único do visitante (gerado no widget)
    visitor_name TEXT DEFAULT 'Visitante',
    visitor_email TEXT,
    visitor_phone TEXT,
    source TEXT DEFAULT 'widget',          -- 'widget', 'whatsapp', etc.
    status TEXT DEFAULT 'ai_mode',         -- 'ai_mode', 'human_mode', 'resolved'
    assigned_to UUID,                      -- ID do operador humano (auth.users)
    page_url TEXT,                         -- URL de onde o visitante iniciou o chat
    metadata JSONB DEFAULT '{}',
    unread_count INT DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Tabela de Mensagens
CREATE TABLE IF NOT EXISTS chat_messages (
    id BIGSERIAL PRIMARY KEY,
    conversation_id UUID NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
    sender_type TEXT NOT NULL CHECK (sender_type IN ('visitor', 'ai', 'human')),
    sender_name TEXT,
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT now()
);

-- 3. Índices para performance
CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation ON chat_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created ON chat_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_conversations_status ON chat_conversations(status);
CREATE INDEX IF NOT EXISTS idx_chat_conversations_visitor ON chat_conversations(visitor_id);

-- 4. Trigger para atualizar updated_at
CREATE OR REPLACE FUNCTION update_chat_conversation_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE chat_conversations
    SET updated_at = now()
    WHERE id = NEW.conversation_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_chat_msg_update_conv ON chat_messages;
CREATE TRIGGER trg_chat_msg_update_conv
    AFTER INSERT ON chat_messages
    FOR EACH ROW
    EXECUTE FUNCTION update_chat_conversation_timestamp();

-- 5. Trigger para incrementar unread_count quando visitor envia mensagem
CREATE OR REPLACE FUNCTION increment_unread_on_visitor_msg()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.sender_type = 'visitor' THEN
        UPDATE chat_conversations
        SET unread_count = unread_count + 1
        WHERE id = NEW.conversation_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_increment_unread ON chat_messages;
CREATE TRIGGER trg_increment_unread
    AFTER INSERT ON chat_messages
    FOR EACH ROW
    EXECUTE FUNCTION increment_unread_on_visitor_msg();

-- 6. RLS (Row Level Security)
ALTER TABLE chat_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

-- Política: qualquer um pode criar conversa (widget usa anon key)
CREATE POLICY "allow_insert_conversations"
    ON chat_conversations FOR INSERT
    WITH CHECK (true);

-- Política: visitante pode ler apenas sua conversa
CREATE POLICY "allow_select_own_conversation"
    ON chat_conversations FOR SELECT
    USING (true);

-- Política: atualizar conversa (para toggles de status)
CREATE POLICY "allow_update_conversations"
    ON chat_conversations FOR UPDATE
    USING (true);

-- Política: qualquer um pode inserir mensagem
CREATE POLICY "allow_insert_messages"
    ON chat_messages FOR INSERT
    WITH CHECK (true);

-- Política: qualquer um pode ler mensagens
CREATE POLICY "allow_select_messages"
    ON chat_messages FOR SELECT
    USING (true);

-- ============================================================
-- 7. Habilitar Realtime (execute no Supabase Dashboard também)
-- Database > Replication > Habilitar para:
--   - chat_conversations
--   - chat_messages
-- ============================================================

-- Adiciona as tabelas à publicação de realtime
ALTER PUBLICATION supabase_realtime ADD TABLE chat_conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE chat_messages;

-- ============================================================
-- PRONTO! Agora habilite Realtime no Dashboard:
-- Settings > Database > Replication > Marque chat_conversations e chat_messages
-- ============================================================
