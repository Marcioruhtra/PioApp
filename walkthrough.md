# Auditoria e Correção Geral do Sistema (PioApp)

Resumo das melhorias, correções de segurança, sincronização de estado e correções de interface aplicadas em todo o sistema.

## 1. Infraestrutura, Backend e Firebase
- **Service Worker de Notificações (`public/firebase-messaging-sw.js`)**: Configuração do projeto Firebase alinhada com o projeto ativo da aplicação e caminhos dos ícones corrigidos para `/assets/aistudio/logo.png`.
- **Google Calendar (`src/services/googleCalendarService.ts`)**: Removida inicialização duplicada da aplicação Firebase; o serviço passou a reutilizar a instância centralizada de autenticação.
- **Endpoint Administrativo (`server.ts`)**: Adicionada verificação de token de sessão Firebase (`Authorization: Bearer`) e validação do perfil ativo (`admin_tecnico` ou `diretor`) antes de permitir a eliminação de contas no Firebase Auth.
- **Esquema do Banco (`firebase-blueprint.json`)**: Adicionada a definição da entidade e coleção `/messages/{messageId}` para refletir as regras de segurança ativas.

## 2. Gestão de Estado, Persistência e Segurança (`ClubContext` & Utilitários)
- **Proteção de Sessão (`src/services/accountSyncService.ts` e `src/context/ClubContext.tsx`)**: A palavra-passe deixou de ser guardada no objeto de sessão local (`sessionStorage`/`localStorage`).
- **Atualizações Atómicas e Sincronização em Nuvem**: Ações como renovação anual, cancelamento de recibos, regularização de quotas, criação/edição/eliminação em Módulos e Medalhas, sugestões, submissão/aprovação de comprovativos de pagamento e criação de contas passaram a ler o estado mais recente (`stateRef.current`) e persistir de forma consistente localmente e na nuvem (`commitState`).
- **Controlos de Permissão e Validações**:
  - Validação de permissão e montante positivo ao registar despesas (`createExpense`).
  - Verificação de permissão e bloqueio de período fiscal fechado ao aprovar comprovativos de pagamento.
  - Exigência de palavra-passe válida na criação de novas contas e no login (`LoginScreen.tsx`), impedindo acessos sem senha definida.
  - Identificadores únicos e sem colisões em sugestões, contas de utilizador, comprovativos e registos de auditoria automática de encerramento de período.
- **Fuso Horário Local e Cálculos Monetários (`src/utils/date.ts`, `src/utils/activityUtils.ts`, `ActivitiesModule.tsx`)**:
  - Corrigida a formatação de datas `AAAA-MM-DD` sem desvio de fuso horário UTC e uniformizado o uso de `getTodayISODate()` em calendários, backups, tarefas e formulários.
  - Substituída a multiplicação direta de decimais por `parseKzToCents()` nas contribuições e custos de atividades para evitar imprecisões em cêntimos.
- **Exportação CSV Segura (`src/utils/fileUpload.ts`, `ReportsModule.tsx`, `AssociateDirectorModule.tsx`)**:
  - Centralizada a geração de CSV via `buildSafeCsv()` e `triggerCsvDownload()`, neutralizando caracteres de fórmula no Excel e garantindo codificação UTF-8 com BOM e tratamento correto de aspas.

## 3. Interface, Modais, Impressão e Navegação
- **Controlo de Acesso por Módulo (`src/App.tsx`)**: Validação de permissões ao navegar e ao renderizar qualquer módulo da aplicação.
- **Estabilidade de Hooks (`src/components/modules/MessagingModule.tsx`)**: Movidos os hooks `useMemo` para antes do retorno condicional de permissão.
- **Painel Principal (`src/components/modules/DashboardModule.tsx`)**: O cartão de quotas do membro passou a apresentar os dados reais calculados por `calculateMemberQuotaSummary` e a lista de atividades foi limitada a 6 registos com estado vazio explícito.
- **Visualização de PDFs e Impressão**:
  - Criado o componente `Base64PdfFrame` (com `URL.createObjectURL` e limpeza automática de memória) e aplicado nos visualizadores de PDF em `MembersModule`, `MemberPortalModule`, `TreasuryModule` e `ProofDocumentViewerModal`.
  - Portais (`createPortal(..., document.body)`) aplicados em `PrintDocumentModal` e `ProofDocumentViewerModal`, e classes `print:hidden` adicionadas ao `Sidebar`, `MobileNav` e `DemoModeBanner`.
  - Corrigido o contraste em modo escuro no `DemoModeBanner`, a atualização em tempo real no `MemberDossierModal` após edições e a validação do ano fiscal (`2000–2100`) no `SettingsModule`.

## 4. Testes e Validação
- Suite automatizada ampliada (`TESTE 77` em `scripts/test_system.ts`) cobrindo datas locais, exportação CSV segura, sanitização de sessão e conversão monetária em Kwanzas.
- Compilação, análise estática (lint) e execução completa da suite de testes verificadas após as alterações.
