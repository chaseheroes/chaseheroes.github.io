# Site — Chase Heroes

Site estático (HTML, CSS e JS puros, sem build).

## Estrutura

- `index.html` — página com as seções Início, Personagens, Missões, Jogue e Redes
- `chase-heroes.html` — mesma página em um só arquivo (CSS, JS e logo embutidos); dá para abrir direto ou enviar sozinho
- `css/style.css` — estilos gerais, cabeçalho fixo, menu flutuante e seções
- `css/personagens.css` — estilos da seção Personagens
- `js/personagens.js` — dados e interação da seção Personagens
- `js/main.js` — cabeçalho/menu ao rolar, seção ativa e revelação das Missões
- `assets/banner.jpg` — banner (copiado de `discord-bot/assets`)
- `assets/logo.png` — logo do cabeçalho (fundo transparente)
- `assets/personagens/icones/` e `assets/personagens/artes/` — imagens dos personagens

## Seções

- **Início** — uma tela inteira. Feed de notícias/eventos (conteúdo de exemplo).
- **Personagens** — uma tela inteira. Passe o mouse (computador), toque (celular) ou use o teclado (setas, Home, End).
  - Dados dos 22 personagens ficam no topo de `js/personagens.js` (nome, classe, sistema, cor).
  - Imagens: `icones/<slug>.png` e `artes/<slug>.webp`. Sem imagem, o layout mostra um substituto.
- **Missões** — tela progressiva: rolar a página revela as missões uma a uma (conteúdo de exemplo).
- **Jogue** — meia tela de cima. Links de download por plataforma (trocar os `href="#"`).
- **Redes** — meia tela de baixo. Links das redes sociais (Discord já configurado; trocar os `href="#"`).

## Cabeçalho

- No topo: logo no cabeçalho e menu flutuando abaixo.
- Ao rolar: o menu sobe para o cabeçalho (no lugar da logo) e a logo vai para a esquerda do menu.
- No celular (telas menores que 760px), quando o menu sobe, a logo some e o menu fica centralizado.

## Como visualizar

Na pasta `site-chase-heroes`, rode:

```
python -m http.server 5500
```

Depois abra `http://127.0.0.1:5500` no navegador.

## Links já configurados

- Convite do Discord: `https://discord.gg/yXUvceKRPN`
