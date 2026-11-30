# Ztime — reconstrução do site em React — documento de design

Data: 2026-11-29 · Status: **rascunho para aprovação** · Autor: sessão de brainstorming com o mantenedor

## 1. Intenção e porquê

O Ztime hoje é um app estático de um arquivo HTML, três módulos JS e CSS na mão.
A função está completa e honesta (timer MP4 frame-accurate, 100% no navegador), mas
a interface é um formulário genérico de painel claro — não parece o produto que é.

O pedido: **refazer o site inteiro em React, com UI melhor e sem UI slop**, usando
skills de processo e chegando a uma identidade visual própria.

O que "melhor" significa aqui, em concreto:

- uma identidade visual deliberada — não o visual padrão de biblioteca nenhuma;
- o mesmo conjunto de funções, nenhuma feature nova;
- a promessa do produto (offline, nada sobe, frame-accurate) intacta.

## 2. Goals / non-goals / anti-goals

**Goals**

1. Site inteiro (topo, app, rodapé) reconstruído em React com build Vite.
2. Identidade "Rig": console escuro de instrumento de tempo; monitor do timer como herói.
3. Sistema visual Material 3 (papéis de cor, shape scale, type scale, state layers, easing)
   implementado com os **componentes oficiais @material/web**.
4. Acento **cobalto** — sem dourado, uma única cor de sinal.
5. Motor de vídeo preservado: canvas por frame, WebCodecs em worker, mediabunny, 26 fontes vendadas.
6. Testes cobrindo a lógica pura (formatação de tempo, validação, plano de frames, estimativa).

**Non-goals**

- Features novas: presets salvos, sync, batch, áudio, legendas, mais formatos.
- Persistência de config entre sessões (localStorage) — fora de escopo.
- i18n, conta de usuário, analytics, qualquer chamada de rede.
- SSR, PWA, service worker.

**Anti-goals** (falha mesmo que "funcione")

- Cair em UI slop: cara de admin genérico, gradiente decorativo, glassmorphism,
  sombras empilhadas, emoji como ícone, cantos gigantes.
- Perder a garantia offline/no-upload (ex.: puxar fonte ou dependência de CDN em runtime).
- Quebrar a precisão de frame (o timer continua no grid exato do FPS).
- Visual padrão de biblioteca sem tematização.

## 3. Restrições

- Chrome/Edge/Safari 16.4+ para gerar vídeo (WebCodecs H.264); Firefox continua sem suporte —
  o app precisa falhar bem na hora de gerar, mantendo a config (como hoje).
- Stream-to-disk só onde existir File System Access API; o controle desaparece onde não há.
- 26 fontes monospaced vendadas + mediabunny vendado — licenças (OFL/UFL/MPL-2.0) preservadas.
- Publicação continua no GitHub Pages em `zash60.github.io/Ztime/`.
- O repositório passa a ter build step: `npm run dev` / `npm run build` / `npm run test`.

## 4. Abordagens consideradas

**4.1 Como o React entra na página**

| Opção | Prós | Contras |
|---|---|---|
| (a) Vite + React com build | JSX, fast refresh, testes, bundle enxuto; GH Pages trivial | fim do "abra o index.html"; toolchain de build |
| (b) React vendado em ESM + htm, sem build | mantém zero-build | sem JSX, sem fast refresh, vendoring manual do React |

**Escolha: (a)** — o rebuild é grande o bastante para justificar o toolchain, e o ecossistema
de testes (Vitest) é o que dá segurança para mexer no motor de vídeo.

**4.2 Sistema M3 — comparado ao vivo em spike descartável** (`.superpowers/brainstorm/`, prints em `screenshots/` do companion)

| Opção | Achados do spike |
|---|---|
| MUI v7 + tema M3 | monta rápido; aparência fica em "MUI padrão" (canto 4px, fundo transparente, Roboto default) até brigar token por token — é onde o slop mora |
| @material/web | M3 mais fiel de fábrica (campo, switch, ripple oficiais); custo real é a cola React (refs para value/selected, slot de headline, token completo) |
| tokens próprios | única identidade "Rig" de verdade, zero runtime de biblioteca; mais código nosso para manter |

**Escolha: @material/web** — componentes oficiais M3, com uma camada fina de componentes
React nossos por cima (`src/ui/`). Os defeitos encontrados no spike (menu de select
nasce vazio; campo fechado nasce sem valor; menu branco com texto claro por token faltante)
viram receitas documentadas nessa camada — ver §6.

**4.3 Identidade visual** — três direções foram mockadas lado a lado (Rig / Estúdio / Terminal);
**escolha: Rig**. Acento: cinco rampas M3 completas sem dourado foram testadas ao vivo;
**escolha: cobalto**.

## 5. Aparência — regras do mundo "Rig"

- **Fundo e superfícies**: grafite escuro com subtom quente; elevação é **tonal**
  (surface-container-low/highest), nunca sombra. Nenhuma sombra em card/botão/painel.
- **Acento**: um único cobalto, reservado para estado — foco, switch ligado, botão primário,
  progresso. Nunca decoração. Nunca uma segunda cor de acento.
- **Formas (M3 shape scale)**: campos 4px, cartões 12px, botões e switch pílula (999px).
- **Tipografia**: escala M3 (display/headline/title/body/label). Rótulos e valores em
  **JetBrains Mono** (caixa alta, com letterspacing, micro 11–12px); corpo de texto descriptivo
  em sans do sistema. Os dígitos do timer no monitor usam a fonte escolhida pelo usuário.
- **Estado**: state layers do M3 (hover 8%, foco 10%, pressed 10%) + ripple nos componentes MW.
- **Movimento**: easing "emphasized" do M3 (0.2, 0, 0, 1), durações curtas (150–300ms);
  nada de animação decorativa infinita.
- **Layout**: topo enxuto (marca + promessa); app em duas colunas — configuração compacta
  à esquerda, monitor do timer à direita (herói, maior, moldura de 1px, legenda com
  dimensões reais); rodapé mínimo. Em telas < ~900px as colunas empilham.
- **Monitor**: sempre em volta do canvas real; moldura 1px; legenda mono com
  `LARG×ALT · #cor`. É a única área grande de cor viva da página — de propósito.

## 6. Decisões de arquitetura (minhas, ditas como minhas)

1. **TypeScript** em `src/` — o motor tem arestas (fps fracionário, grade de frames, WebCodecs);
   tipos pagam o custo. JS/JSX não.
2. **Camada de componentes React sobre MW** em `src/ui/` (TextField, Select, Switch, Button,
   Progress, Card, Menu). Receitas de cola descobertas no spike, obrigatórias nessa camada:
   - label da option vem de **conteúdo slotado** (`<div slot="headline">`), não de atributo;
   - `displayText` da option é setado por ref; o valor do select é reaplicado no tick
     seguinte (`el.select(value)`) porque o MW lê o displayText na primeira atualização interna;
   - `value`/`selected` entram por ref e voltam por eventos `input`/`change`;
   - o **conjunto completo** de tokens `--md-sys-color-*` é declarado (faltar um, ex.
     `surface-container`, faz menu abrir branco com texto claro).
3. **Motor preservado quase 1:1**, isolado em `src/lib/` e `src/workers/`:
   - `js/timer.js` → `src/lib/timer.ts` (roundMs, formatTime — funções puras, testadas);
   - `js/generator.js` → `src/lib/generator.ts` + plano de frames extraído p/ testar;
   - `js/encode-worker.js` → `src/workers/encode.worker.ts`, instanciado com
     `new Worker(new URL(...), { type: 'module' })` (padrão Vite);
   - `js/config.js` → painel React + `src/lib/config.ts` (parse/validate puros);
   - `js/preview.js` → `src/components/Monitor.tsx` (canvas + `document.fonts.load` antes de pintar).
4. **Vendoring**: `fonts/` e `vendor/mediabunny/` permanecem no repo. As 26 faces `.woff2`
   passam a morar em `src/styles/fonts/` com `fonts.css` ao lado usando `url()` relativos —
   o Vite processa, fingerprinta e serve sob o `base` correto (a opção `public/` quebraria
   silenciosamente com o base path do Pages). Os arquivos de licença (`fonts/*.txt`,
   `fonts/ATTRIBUTION.md`) ficam onde estão. O mediabunny vai para `src/vendor/` importado
   estaticamente pelo worker. Nada de CDN em runtime.
5. **Substituição é dura, na mesma repo, em um commit de migração**: o app antigo (`js/`,
   `css/style.css`, `server.mjs`) é deletado depois que o build novo está verde — nunca
   convivindo com o entry `index.html`. O servidor estático morre: `npm run dev` (Vite) é o
   desenvolvimento, `vite preview` a prévia de produção. A troca da fonte do GitHub Pages
   (raiz do branch → GitHub Actions) é passo manual do mantenedor no Settings do repo.
6. **Estado de config**: um hook `useTimerConfig` com validação derivada; a UI é controlada.
7. **Controles nativos com fonte arbitrária**: o seletor de cor da fonte e o grupo recolhível
   "Typography" seguem **controles nativos** (`<input type=color>`, `<details>`) tematizados
   com tokens (borda, raio, foco cobalto; chevron girando). @material/web não tem color picker,
   e hex arbitrário é função existente — inventar um swatch-row seria trocar interação que
   ninguém pediu por risco de slop.
8. **Testes**: Vitest. Lógica pura primeiro (11 formatos × grade de fps, parse, limites,
   estimativa, plano de frames), depois um teste de integração do pipeline com WebCodecs mockado.
   TDD na implementação (skill `test-driven-development`).
9. **Deploy**: GitHub Actions builda e publica `dist/` no Pages, com `base: '/Ztime/'` no
   `vite.config.ts`. URL do demo preservada. Versões fixadas (ex.: `@material/web` 2.5.0)
   com `package-lock.json` commitado.
10. **Estrutura**:

```
index.html            entry (metas SEO/social preservadas)
src/main.tsx          bootstrap React
src/App.tsx           topo + app + rodapé
src/components/       Monitor, ConfigPanel, GenerateFlow
src/ui/               componentes React sobre @material/web
src/lib/              timer, config, generator, frame-plan, fonts (ensureFont)
src/workers/          encode.worker.ts
src/vendor/           mediabunny.min.mjs (+ LICENSE)
src/styles/           tokens.css (M3 cobalto) + rig.css
src/styles/fonts/     26 woff2 + fonts.css (url() relativos, processados pelo Vite)
fonts/                 licenças das fontes (txt + ATTRIBUTION.md) — onde já estão
public/screenshots/   assets do README
src/**/*.test.ts(x)   Vitest
docs/superpowers/     specs e plans (+ fixtures de referência)
.github/workflows/    deploy do Pages
```

11. **Fora do repo**: o diretório de spike `/root/spikes/m3-compare` é descartável e não é
    commitado — a rampa cobalto e as receitas de cola ficam pinadas no plano/testes, não
    dependem dele.
12. **Baseline antes de deletar**: o MP4 de referência (5s @30fps, 1920×1080) é gerado pelo
    app **atual** e guardado em `docs/superpowers/fixtures/` como primeira ação do plano —
    antes de qualquer deleção.

## 7. O que fica para o construtor

- Tabela exata de tokens M3 (rampa cobalto + papéis neutros) — partir dos valores do spike.
- Lista final de componentes `src/ui/` e suas props.
- Textos finais (hints, erros, rodapé) — manter os de hoje, ajustar tom.
- Breakpoints responsivos exatos.
- Mapeamento 1:1 de cada função de `js/*.js` para seu novo lar, com testes.
- README novo (estrutura, comandos, filosoficamente "vendado, sem CDN").
- Novos screenshots para o README depois da UI pronta.

## 8. Verificação (como saber que ficou pronto)

- `npm run test` verde (lógica pura + integração mockada).
- `npm run build` sem erros; `dist/` servido localmente gera um MP4 **equivalente** ao app
  atual no mesmo caso de referência (5s @30fps, 1920×1080): mesma duração
  (`frames/fps`), mesmo número de frames, mesmo fps de trilha, mesmo codec — **não** bytes
  idênticos (encoder H.264 de hardware não é determinístico entre máquinas; o fixture de
  referência vive em `docs/superpowers/fixtures/`).
- Selects, switch, botão e progresso verificados no browser (não só unitários).
- Chrome: gerar com sucesso (verificado nesta máquina); Firefox: falha elegante mantendo config.
  **Risco residual aceito**: Edge e Safari 16.4+ compartilham o mesmo caminho WebCodecs, mas
  não há como verificá-los nesta máquina (Android/proot) — documentados, não testados.
- Página sem chamadas de rede após o carregamento — offline total.