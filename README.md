# Sky Ace 1942

Jogo de tiro vertical estilo *shmup* ambientado no Pacífico (~1942), com frontend em **HTML5 Canvas** e backend em **Python (FastAPI)** para ranking de placares em **SQLite**.

## Funcionalidades

- Missão com meta de abates, **escudo** (cargas com regeneração), **armas em evolução** conforme os abates, **bomba X** (área com cooldown), **MEGA bomba B** (super ataque em estoque), e dois encontros com chefão.
- Placar global persistido no servidor (`POST /api/scores`) e ranking (`GET /api/scores`).
- Som procedural (Web Audio), silhuetas inspiradas em aeronaves da época e HUD em estilo arcade.

## Requisitos

- **Python 3.10+** (recomendado 3.11 ou 3.12).
- Navegador moderno com Canvas 2D e `fetch`.

## Instalação e execução

No PowerShell (ou terminal equivalente), a partir da pasta do projeto:

```powershell
cd server
pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Abra no navegador: [http://127.0.0.1:8000](http://127.0.0.1:8000)

Documentação interativa da API: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

O banco SQLite é criado automaticamente em `server/data/aces.db` na primeira submissão de placar.

## Controles

| Ação        | Tecla                          |
|------------|---------------------------------|
| Movimento  | **W A S D** ou **setas**        |
| Atirar     | **Espaço**                      |
| Bomba área | **X** (cooldown)              |
| **MEGA bomba** | **B** (estoque por missão; aniquila inimigos na tela) |
| Pausa      | **P**                           |
| Som        | **M** (ligar/desligar)          |
| Abortar    | **Esc** (termina como derrota)  |

### Escudo e armas (durante a partida)

- **Escudo:** até 3 cargas; projéteis inimigos e colisões com caças gastam uma carga antes de descontar vidas. Cada carga recuperada após ~5,6 s (fila).
- **MEGA bomba (B):** estoque limitado por missão; limpa **todos** os inimigos e projéteis hostis visíveis (diferente da bomba **X**, que só enfraquece os alvos).
- **Armas:** evoluem automaticamente com os abates (marcadores em 5 / 10 / 16 / 22). A partir do nível final (**AP 20mm**), os disparos podem atravessar um inimigo. O HUD mostra o nome do armamento atual.

## API (resumo)

| Método | Caminho          | Descrição                |
|--------|------------------|--------------------------|
| GET    | `/api/health`    | Status do serviço        |
| GET    | `/api/scores`    | Leaderboard (`?limit=n`) |
| POST   | `/api/scores`    | Enviar resultado da partida (JSON) |

Arquivos estáticos do jogo são servidos na raiz (`/`); o cliente chama a API no mesmo *host*.

## Estrutura do repositório

```
Ace 1942/
├── server/
│   ├── main.py              # FastAPI: rotas e estáticos
│   ├── database.py          # Inicialização SQLite
│   ├── requirements.txt
│   ├── data/                # aces.db (gerado em runtime)
│   └── static/
│       ├── index.html       # SPA: menu, combate, resultado
│       └── game.js          # Lógica e renderização Canvas
├── pacific_ace/             # DESIGN.md — tokens de cor/tipografia
├── menu_principal/          # Protótipos HTML (referência UI)
├── gameplay_fase_1/
├── game_over/
├── vit_ria_da_miss_o/
└── ...
```

As pastas com `code.html` são protótipos visuais usados como referência de design; o jogo jogável servido pelo Python está em **`server/static/`**.

## Licença

Projeto de demonstração; ajuste a licença conforme o uso pretendido.
