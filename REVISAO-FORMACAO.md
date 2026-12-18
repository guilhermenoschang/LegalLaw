# Revisão Legal Flow OS

Implementados: Formação com avaliações e tarefas, importação de questões, simulados cronometrados, erros e revisões; planejamento de TCC; escrita com feedback de IA; revisão constitucional; dashboard sem gráfico simulado; foco ativo entre telas; backup integrado e proteção da sincronização; API unificada.

Validação: build aprovado e oito verificações de lógica aprovadas. Não houve validação visual completa, testes com credenciais reais ou deploy. O build ainda alerta sobre tamanho do bundle.

Atualização: exporte backup. Copie as pastas deste pacote na raiz do repositório. Inclua server/ai-service.js. Execute npm ci e npm run build antes de publicar. Este pacote pressupõe a versão local atual, incluindo Biblioteca e src/lib/legalSearch.js. GitHub atual não foi comparado. Não envie .env, node_modules ou dist.

IA: configure GEMINI_API_KEY e GEMINI_MODEL disponíveis na conta; fallback opcional. Anthropic exige chave e modelo explícitos. Autenticação opcional via AI_REQUIRE_AUTH=true, FIREBASE_WEB_API_KEY e AI_ALLOWED_UIDS separados por vírgula. Sem essa configuração permanece o acesso anônimo legado. Não existe limite distribuído de requisições; configure acesso e cotas antes de expor publicamente.

Limitações: não há banco OAB preenchido, previsão de aprovação, plano adaptativo completo, histórico de emendas ou curadoria automática de jurisprudência. TCC não verifica originalidade, bibliografia ou ABNT. Cálculo de pena permanece aritmético, identificado como tal. Parser constitucional legado pode conter redações históricas; conferir fonte oficial. Firestore permanece documento único, com pausa acima de 800 KB; não resolve conflitos entre dispositivos. LocalStorage depende de espaço. Backups não incluem áudio bruto ou documentos originais. Dados demonstrativos antigos foram preservados. Cloudflare não foi implantado.

OAB: regra geral exige os dois últimos semestres ou último ano. 2027/2 fica como meta de preparação; conferir edital em https://examedeordem.oab.org.br/PerguntasFrequentes e calendário em https://examedeordem.oab.org.br/Calendario .

Próximas prioridades: testes de navegação e restauração completos, armazenamento por entidade, autenticação/cotas em produção e curadoria do banco de questões.
