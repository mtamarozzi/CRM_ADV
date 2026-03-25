# ⏳ Linha do Tempo: Evolução do CRM FVC
*Um registro cronológico de todas as implementações e sprints de desenvolvimento do nosso ecossistema até a estabilidade atual.*

---

### 🟢 Dia 1: O Alicerce (Fundação e Integração)
**Objetivo:** Tirar a operação do escuro e conectar os dados brutos a uma interface visual controlável.
- **Criação do Sistema Base:** Estruturação do `index.html` e `main.js` com roteamento nativo sem recarregar a página.
- **Conexão com Banco de Dados:** Conexão pesada do frontend com o **Supabase** via API pública e anônima para escalar sessões seguras.
- **Painel de Leads e Dashboard:** Leitura direta da tabela `mflow` filtrando todos os números únicos impactados pelo n8n, exibindo o histórico bruto capturado.
- **Integração Chatwoot:** Ajustes iniciais nos Webhooks do ambiente n8n para injetar mensagens trocadas diretamente na base de dados, espelhando no CRM como um "visualizador de WhatsApp".

### 🟡 Dia 2: Otimização Mobile e Gestão do Funil Asaas
**Objetivo:** Fazer o sistema rodar na palma da mão e iniciar o controle financeiro dos fechamentos B2C.
- **Responsividade 100%:** Rewrites massivos no CSS (Grid e Flexbox) e correção do Menu Hambúrguer. O CRM passou a funcionar perfeitamente em telas de celular ocultando a barra lateral.
- **Painel de Conversão / Kanban:** Nasceu a segunda tela com Integração à tabela `cobranca`. Criou-se o visual "Cartões de Kanban" divididos entre `Aguardando Pagamento` e `Pagamento Confirmado (Pago)`, mapeados pelo webhook de Billing do Asaas.
- **Contadores do Dashboard:** Correção da lógica de Matemática de Datas. Implementamos contadores "Mensagens Hoje" e "Últimos 30 Dias" cruzando a contagem de Timezones em tempo real para os medidores.

### 🟠 Dia 3: Ferramentas Interativas e Gestão Diária
**Objetivo:** Transformar um visualizador passivo em uma ferramenta de trabalho ativa para o Setor Jurídico / Vendas.
- **Tabela Tarefas & Lembretes:** Adicionada e linkada ao Supabase a nova entidade `tarefas`. Nasceu a aba **Tarefas** onde a operação pode lançar pendências com prazo de vencimento associadas ao número de telefone do Lead, concluindo manualmente.
- **Botão "Exportar Relatório CSV":** Primeira versão da extração de base ativa para subida em Campanhas de Anúncios.
- **Chat Estilo "Dark Mode":** Refinamento completo no visualizador de chat, com o Toggle Dark Mode nativo sendo salvo na máquina do cliente, aliviando o cansaço visual noturno do escritório.

### 🔴 Dia 4: Inteligência Artificial (O Cérebro do CRM)
**Objetivo:** Implementar LangChain e WebSockets (Realtime) blindados. Substituição de ações braçais pela IA.
- **Supabase Realtime (Canais):** Subscrição WebSockets nativa na tabela `mflow`. Resultado: as mensagens trocadas pelo WhatsApp e Chatwoot pipocam nos balões do chat do CRM *ao vivo*, atualizando o Dashboard sem carregar a página (Fim do botão atualizar).
- **Caçador de Abandonos (Anti-Fuga v7):** O n8n foi orquestrado para buscar diariamente (Dias Úteis às 9h) Leads "em silêncio" há mais de 24h. A OpenAI processa o chat inteiro em back-end, descobre por que a pessoa fugiu (Ex: "Achou parcelamento ruim") e empurra um Card automático para a tela "Tarefas" mandando o Vendedor agir.
- **O Fichamento Automático (IA Perfil do Asaas):** Remodelação total do JSON inteligente do n8n (Pagamento_Asaas_v2). No milissegundo em que a conta Asaas é gerada após o funil da Mariana, o nó OpenAI Langchain ("Bulletproof Prompt") entra em ação nos bastidores. Ele lê a entrevista daquele CPF, compila um Relatório de Dores de Venda em Terceira Pessoa e insere um Pop-Up (Tooltip) direto nos cards do **Kanban de Conversão**, para a sua equipe ligar pro cliente sabendo tudo sobre a vida dele sem ler 150 prints de WhatsApp.
- **Bugfixes Finais:** Limpeza do Cache de Navegadores forçando nomes de CSV por Segundo. Adição do mascote 🤖 ao identificar Autoria Base de Bots no CRM.

---

**Resumo da Obra:** Em quatro densos ciclos de desenvolvimento, o que era um rascunho de tela converteu-se em uma "Machine de Conversão Automática" alicerçada em Webhooks assíncronos, Bancos de Dados Reativos (Realtime DB) e Análise Quantitativa usando Modelos LML (Large Language Models, GPT-4o-Mini), gerando zero de atrito infraestrutural para a FVC Consultoria. 🚀
