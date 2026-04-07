-- ============================================================
-- CRM FVC — Webhook Trigger para Chat Widget → n8n
-- Execute no Supabase SQL Editor APÓS o schema_livechat.sql
-- ============================================================

-- 1. Habilitar extensão pg_net (necessária para HTTP calls)
-- (já vem habilitada no Supabase por padrão)
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 2. Função que dispara o webhook do n8n quando visitante envia msg
CREATE OR REPLACE FUNCTION notify_n8n_chat_message()
RETURNS TRIGGER AS $$
DECLARE
  webhook_url TEXT := 'https://webhook.hubautomacao.pro/webhook/chat-widget-message';
  payload JSONB;
BEGIN
  -- Só dispara para mensagens de visitantes
  IF NEW.sender_type = 'visitor' THEN
    payload := jsonb_build_object(
      'record', jsonb_build_object(
        'id', NEW.id,
        'conversation_id', NEW.conversation_id,
        'sender_type', NEW.sender_type,
        'sender_name', NEW.sender_name,
        'content', NEW.content,
        'created_at', NEW.created_at
      )
    );

    -- Envia POST assíncrono para o n8n (não bloqueia o INSERT)
    PERFORM net.http_post(
      url := webhook_url,
      body := payload::TEXT,
      headers := jsonb_build_object(
        'Content-Type', 'application/json'
      )
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Criar trigger
DROP TRIGGER IF EXISTS trg_notify_n8n_new_message ON chat_messages;
CREATE TRIGGER trg_notify_n8n_new_message
    AFTER INSERT ON chat_messages
    FOR EACH ROW
    EXECUTE FUNCTION notify_n8n_chat_message();

-- ============================================================
-- IMPORTANTE: Ajuste a variável webhook_url acima com a URL
-- real do seu webhook n8n.
-- 
-- A URL será algo como:
-- https://webhook.hubautomacao.pro/webhook/chat-widget-message
--
-- Para descobrir a URL exata:
-- 1. Importe o workflow Chat_Widget_AI_v1.json no n8n
-- 2. Clique no nó "Webhook — Nova Msg Widget"
-- 3. Copie a "Production URL"
-- 4. Substitua no webhook_url acima
-- ============================================================

-- TESTE: Para verificar se está funcionando, insira uma msg de teste:
-- INSERT INTO chat_messages (conversation_id, sender_type, sender_name, content)
-- VALUES ('SEU_CONVERSATION_ID', 'visitor', 'Teste', 'Olá, teste do webhook');
