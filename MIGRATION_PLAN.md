# Plano de Migração: Spotify MCP (Python -> TypeScript)

Este documento detalha o plano passo-a-passo para migrar a extensão Spotify MCP de Python para TypeScript, adicionando novas funcionalidades solicitadas.

## 🎯 Objetivos
1.  **Migrar Stack:** Substituir Python/`spotipy`/`venv` por Node.js/TypeScript/`spotify-web-api-node`.
2.  **Manter Paridade:** Reimplementar todas as ferramentas existentes.
3.  **Novas Funcionalidades:** Adicionar ferramentas para:
    *   Remover playlists.
    *   Remover músicas de uma playlist.
4.  **Modernizar Estrutura:** Utilizar o SDK oficial do MCP e tipagem estrita.

## 🛠️ Stack Tecnológica Nova
*   **Runtime:** Node.js (>=18)
*   **Linguagem:** TypeScript 5.x
*   **MCP SDK:** `@modelcontextprotocol/sdk`
*   **Spotify Client:** `spotify-web-api-node`
*   **Validação:** `zod` (para validação de argumentos das ferramentas)
*   **Dev Tools:** `eslint`, `prettier`, `rimraf`

## 📋 Passo a Passo

### Fase 1: Limpeza e Preparação
1.  [ ] Remover arquivos Python específicos (`pyproject.toml`, `.venv`, `src/spotify_mcp/`).
2.  [ ] Criar novo `package.json` e estrutura de diretórios (`src/`, `build/`).
3.  [ ] Configurar `tsconfig.json` para modo estrito (`strict: true`).

### Fase 2: Configuração do Projeto
1.  [ ] Instalar dependências:
    *   `@modelcontextprotocol/sdk`
    *   `spotify-web-api-node`
    *   `dotenv`
    *   `zod`
2.  [ ] Instalar dependências de desenvolvimento (`@types/node`, `typescript`, etc.).

### Fase 3: Reimplementação do Core
1.  [ ] Criar `src/auth.ts`: Gerenciamento do cliente Spotify e autenticação OAuth (com persistência de token similar ao Python).
2.  [ ] Criar `src/index.ts`: Ponto de entrada do servidor MCP.
3.  [ ] Definir schemas das ferramentas usando Zod para tipagem forte.

### Fase 4: Implementação das Ferramentas (Tools)

#### 4.1. Migração das Existentes
*   `list_my_playlists`
*   `get_playlist_tracks`
*   `create_playlist`
*   `update_playlist`
*   `add_track_to_playlist`
*   `search_spotify`
*   `get_my_profile`
*   `list_devices`
*   `get_current_playback`
*   `play_music`
*   `pause_music`
*   `next_track`
*   `previous_track`
*   `transfer_playback`

#### 4.2. Novas Ferramentas
*   **`unfollow_playlist`**: (Na API do Spotify, "deletar" playlist na verdade é deixar de seguir/unfollow).
*   **`remove_track_from_playlist`**: Remover itens específicos de uma playlist.

### Fase 5: Finalização
1.  [ ] Configurar script de build (`npm run build`).
2.  [ ] Atualizar `gemini-extension.json` para apontar para o novo executável Node (ex: `node build/index.js`).
3.  [ ] Atualizar documentação (`SPOTIFY.md` ou `README.md`) se necessário.

## ⚠️ Notas Importantes
*   **Compatibilidade de Ambiente:** O arquivo `.env` existente será reutilizado.
*   **Cache de Token:** O formato do cache de token pode mudar ligeiramente entre bibliotecas Python e JS. Será necessário re-autenticar na primeira execução.
