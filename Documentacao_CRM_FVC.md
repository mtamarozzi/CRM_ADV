# 📚 Documentação Oficial: CRM FVC (Versão 1.0)
*Atualizado em: 18 de Março de 2026*

Este documento consolida todo o desenvolvimento, arquitetura e inteligência artificial implementados no CRM FVC, desde sua concepção inicial até a versão atual de alta performance B2C.

---

## 1. Arquitetura do Sistema
O CRM FVC é uma aplicação Web (Frontend) construída para gerenciar Leads, Conversões e Tarefas, conectando-se diretamente a uma infraestrutura de banco de dados robusta e a um poderoso orquestrador de automações.

- **Frontend:** Vanilla JavaScript, HTML5 e CSS nativo. Arquitetura SPA (Single Page Application) com roteamento via JavaScript sem recarregamento de página. Design totalmente responsivo (Mobile-First) com suporte nativo a **Dark Mode**.
- **Backend / Banco de Dados:** Supabase (PostgreSQL), utilizando autenticação anônima controlada e integração via API REST/WebSocket (Realtime).
- **Orquestração & Inteligência:** n8n v2.12.2 com Integração nativa OpenAI e Langchain para sumarização de texto avançada e recuperação de Leads.
- **Ecossistema:** Chatwoot (Atendimento Omnichannel), Mariana (Assistente Virtual de Triagem), Asaas (Gateway de Pagamentos), Autentique (Gestão de Contratos).

---

## 2. Estrutura do Banco de Dados (Supabase)
O coração do CRM opera em cima de tabelas relacionais primárias:

- **`mflow` / `n8n_chat_histories`:** Armazena centralizadamente o histórico de todas as mensagens trocadas entre a robô (Mariana) e os Leads no WhatsApp.
- **`cobranca`:** Tabela destinada ao rastreio de finalização do funil. Registra o lead quando ele recebe o link de pagamento do Asaas e monitora seu status booleano `Pago`.
- **`tarefas`:** Gerenciador interno de pendências do escritório, com prazos, responsáveis e status (pendente vs concluído).

---

## 3. Funcionalidades do Frontend (O CRM)

### A. Painel de Controle (Dashboard)
- Indicadores cruciais para a operação em tempo real: **Contatos Únicos**, **Mensagens Hoje**, **Mensagens no Mês** e **Total de Mensagens** do banco de dados.

### B. Gestão de Leads e Conversas (Tempo Real)
- **Canais Realtime:** Ao contrário de CRMs engessados, a integração Supabase WebSocket (Canais) faz com que novas mensagens recebidas no WhatsApp atualizem instantaneamente o painel do advogado sem a necessidade de cliques no botão "Refresh".
- **Tracking de Autoria (IA vs Humano):** A interface desenha a lista de mensagens categorizando visualmente:
  - 🤖 **IA Assistente:** Mensagens disparadas pelo n8n ou bot de triagem.
  - 👤 **WhatsApp:** Respostas do Lead.
- **Exportação Otimizada:** Exporta os Leads ativos em arquivo `.csv` no exato momento da requisição (cache-busting de navegador solucionado com nomes de arquivo datados por segundo), permitindo disparo limpo de campanhas no Facebook Ads, separando Leads em "Negociação" de leads crus.

### C. Kanban de Conversões
Para o time comercial / follow-up, a aba "Conversão" monitora clientes que já superaram o atendimento da Mariana e estão na fase de pagamento (tabela `cobranca`).
- Separação em colunas de pipeline: **Aguardando Pagamento** e **Pago**.
- Responsivo: Transforma as colunas lado-a-lado em formato "stack" de lista num celular.
- **Integração de Inteligência (IA Perfil):** No Kanban, exibe o cartão mágico da OpenAI (Resumo da IA) destacando a dor do cliente, eliminando a necessidade de leitura de scripts extensos pelo operador humano.

### D. Gestão de Tarefas (To-Do)
- Um gerenciador clássico interno. Advogados recebem tarefas automatizadas criadas pela Inteligência Artificial ou inserem tarefas manuais. Suporta formatação, responsáveis e checkbox de finalização que ataca o Supabase.

---

## 4. O Cérebro: Workflows do n8n & Inteligência Artificial

Para garantir um funil auto-gerenciável, dois imensos fluxos inteligentes foram calibrados no n8n.

### A. O Fluxo de Vendas e Resumo (`Pagamento_Asaas_v2`)
Conforme a Mariana aprova os leads e o link de pagamento Asaas é gerado, este fluxo processa simultaneamente duas vertentes vitais:
1. **O Comercial (WhatsApp + Contrato):** Envia ativamente o link Oficial do Pix pelo WhatsApp usando API, escuta o Webhook de "pagamento efetuado" do Asaas e repassa os dados para disparo jurídico via Autentique.
2. **A Criação do Resumo com IA Neural:** Em paralelo à criação da cobrança, usamos a estrutura *Langchain* para puxar as centenas de linhas do bate-papo no Supabase. O ChatGPT-4o-Mini (**Estritamente parametrizado a responder em Terceira Pessoa como Analista de Vendas com temperatura 0.1 e 150 tokens max**) analisa o choro, a dor e o plano engatilhado com o lead. Ele resume a informação em apenas 30 palavras e injeta na coluna `resumo_ia` da tabela `cobranca`, o que infla brilhantemente os pop-ups do Kanban do seu CRM frontend no mesmo segundo.

### B. A Malha "Anti-Fuga" (`CRM_Supervisao_IA_AntiFuga`)
Um caçador de grana na mesa!
1. Acorda rotineiramente (dias úteis às 9h) e varre a tabela de conversas.
2. Procura ativamente leads quentes que se envolveram com a IA nas últimas 24~72 horas, mas que SUMIRAM do mapa e não caíram no Asaas.
3. Submete cada histórico gordo do evasor a um filtro ultra fino da OpenAI. A IA extrai "cirurgicamente" porquê ele fugiu (Ex: *"Achou caro R$ 299"* ou *"Foi perguntar pra esposa"*).
4. O n8n então insere um cartão de tarefa automático dentro do CRM FVC na tabela `tarefas`: `[Recuperação Lead +551199999999 | IA: Achou Caro e fugiu]`, colocando o prospect na mão do consultor para recuperar o dinheiro morto que ficou pra trás!

---

## Conclusão da Entrega
Até o dia de hoje, este ecossistema se provou um organismo vivo. Seu CRM saiu de uma interface de listagem básica para um **Super App B2C**, orquestrando o trabalho da IA de falar com o cliente, cruzar pagamentos Asaas e gerir filas de follow-up, deixando seus vendedores e advogados apenas com o fechamento humano de alta conversão! 🚀
